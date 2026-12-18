import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import {
  createClerkSupabaseServerClient,
  createSupabaseAdminClient,
  hasSupabaseServiceRoleKey,
} from "@/lib/supabaseClient";
import { normalizeUsername } from "@/lib/username";

export const ADMIN_RLS_SQL_SNIPPET = `-- Run once in Supabase Dashboard > SQL Editor to allow /admin role & profile management
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.admins where clerk_user_id = (select auth.jwt()->>'sub')
  );
$$;

drop policy if exists "Admins read self" on public.admins;
drop policy if exists "Admins read all admins" on public.admins;
create policy "Admins read all admins" on public.admins
  for select using (clerk_user_id = (select auth.jwt()->>'sub') or public.is_admin());

drop policy if exists "Admins insert admins" on public.admins;
create policy "Admins insert admins" on public.admins
  for insert with check (public.is_admin());

drop policy if exists "Admins delete admins" on public.admins;
create policy "Admins delete admins" on public.admins
  for delete using (public.is_admin());

drop policy if exists "Admins insert profiles" on public.profiles;
create policy "Admins insert profiles" on public.profiles
  for insert with check (public.is_admin());

drop policy if exists "Admins update profiles" on public.profiles;
create policy "Admins update profiles" on public.profiles
  for update using (public.is_admin());

drop policy if exists "Admins delete profiles" on public.profiles;
create policy "Admins delete profiles" on public.profiles
  for delete using (public.is_admin());

drop policy if exists "Admins update updates" on public.class_updates;
create policy "Admins update updates" on public.class_updates
  for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update
  using (clerk_user_id = (select auth.jwt()->>'sub'))
  with check (
    clerk_user_id = (select auth.jwt()->>'sub')
    and (
      public.is_admin()
      or role = (
        select p.role from public.profiles p
        where p.clerk_user_id = (select auth.jwt()->>'sub')
      )
    )
  );`;

// Verifies the caller is signed in and is an authorized admin.
export async function verifyAdminAccess() {
  const { userId } = await auth();
  if (!userId) {
    return { allowed: false, status: 401, userId: null, error: "You must be signed in." };
  }

  const clerkSupabase = createClerkSupabaseServerClient();
  const { data: adminRow } = await clerkSupabase
    .from("admins")
    .select("clerk_user_id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (adminRow) {
    return { allowed: true, status: 200, userId };
  }

  // Also honor backend-only Clerk publicMetadata.isAdmin (set via admin invitation / direct creation),
  // and backfill public.admins if service-role access is configured.
  const user = await currentUser();
  if (user?.publicMetadata?.isAdmin === true) {
    if (hasSupabaseServiceRoleKey()) {
      const adminDb = createSupabaseAdminClient();
      await adminDb
        .from("admins")
        .upsert({ clerk_user_id: userId }, { onConflict: "clerk_user_id" });
    }
    return { allowed: true, status: 200, userId };
  }

  return { allowed: false, status: 403, userId, error: "Admin access required." };
}

// Checks whether Supabase is ready for multi-user admin writes (either via SUPABASE_SERVICE_ROLE_KEY
// or the public.is_admin() RLS migration in supabase/schema.sql).
export async function checkAdminDbWriteReady() {
  if (hasSupabaseServiceRoleKey()) return true;
  const clerkSupabase = createClerkSupabaseServerClient();
  const { data, error } = await clerkSupabase.rpc("is_admin");
  if (error) return false;
  return Boolean(data);
}

// Generates a unique URL-safe username slug in public.profiles.
export async function generateUniqueUsername(supabase, rawCandidate) {
  let base = normalizeUsername(rawCandidate);
  if (!base || base === "edit") base = "member";

  const { data: existing } = await supabase
    .from("profiles")
    .select("username")
    .ilike("username", `${base}%`);

  const taken = new Set((existing ?? []).map((r) => (r.username ?? "").toLowerCase()));
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function getPrimaryEmail(clerkUser) {
  if (!clerkUser) return "";
  const primary = clerkUser.emailAddresses?.find(
    (e) => e.id === clerkUser.primaryEmailAddressId
  );
  return primary?.emailAddress || clerkUser.emailAddresses?.[0]?.emailAddress || "";
}

function getClerkFullName(clerkUser) {
  if (!clerkUser) return "";
  return [clerkUser.firstName, clerkUser.lastName]
    .map((p) => (p ?? "").trim())
    .filter(Boolean)
    .join(" ");
}

async function fetchAllClerkUsers(client) {
  const all = [];
  const limit = 100;
  let offset = 0;
  while (offset < 500) {
    const page = await client.users.getUserList({
      limit,
      offset,
      orderBy: "-created_at",
    });
    const batch = page?.data ?? [];
    all.push(...batch);
    if (batch.length < limit) break;
    offset += limit;
  }
  return all;
}

// Loads a unified view of Clerk accounts, Supabase profiles, Supabase admins, and pending Clerk invitations.
export async function loadAdminDashboardData(currentUserId) {
  const client = await clerkClient();
  const adminDb = createSupabaseAdminClient();

  const [dbSetupReady, clerkUsers, invitationsRes, profilesRes, adminsRes] = await Promise.all([
    checkAdminDbWriteReady(),
    fetchAllClerkUsers(client),
    client.invitations
      .getInvitationList({ status: "pending", limit: 100 })
      .catch(() => ({ data: [] })),
    adminDb
      .from("profiles")
      .select("id, clerk_user_id, username, display_name, role, avatar_url, created_at")
      .order("created_at", { ascending: false }),
    adminDb.from("admins").select("clerk_user_id"),
  ]);

  const profiles = profilesRes.data ?? [];
  const adminIds = new Set((adminsRes.data ?? []).map((r) => r.clerk_user_id));

  // Auto-sync any invited user whose Clerk publicMetadata grants admin or a default profile role
  // once database admin policies / service role are active.
  if (dbSetupReady) {
    for (const cu of clerkUsers) {
      const meta = cu.publicMetadata ?? {};
      if (meta.isAdmin === true && !adminIds.has(cu.id)) {
        const { error } = await adminDb
          .from("admins")
          .upsert({ clerk_user_id: cu.id }, { onConflict: "clerk_user_id" });
        if (!error) adminIds.add(cu.id);
      }

      const hasProfile = profiles.some((p) => p.clerk_user_id === cu.id);
      if (!hasProfile && (meta.role === "fellow" || meta.role === "mentor")) {
        const email = getPrimaryEmail(cu);
        const fullName = getClerkFullName(cu) || email.split("@")[0] || "Member";
        const username = await generateUniqueUsername(
          adminDb,
          cu.username || fullName || email.split("@")[0]
        );
        const { data: createdProfile } = await adminDb
          .from("profiles")
          .insert({
            clerk_user_id: cu.id,
            username,
            display_name: fullName,
            role: meta.role,
            avatar_url: cu.imageUrl || null,
            socials: {},
          })
          .select("id, clerk_user_id, username, display_name, role, avatar_url, created_at")
          .maybeSingle();
        if (createdProfile) profiles.push(createdProfile);
      }
    }
  }

  const profileByClerkId = new Map();
  for (const p of profiles) {
    if (p.clerk_user_id) profileByClerkId.set(p.clerk_user_id, p);
  }

  const seenClerkIds = new Set();
  const unifiedUsers = [];

  for (const cu of clerkUsers) {
    seenClerkIds.add(cu.id);
    const prof = profileByClerkId.get(cu.id) ?? null;
    const email = getPrimaryEmail(cu);
    const clerkName = getClerkFullName(cu);
    const meta = cu.publicMetadata ?? {};
    const isAdmin = adminIds.has(cu.id) || meta.isAdmin === true;

    unifiedUsers.push({
      key: cu.id,
      clerkUserId: cu.id,
      hasClerkAccount: true,
      profileId: prof?.id ?? null,
      username: prof?.username ?? null,
      displayName: prof?.display_name || clerkName || email.split("@")[0] || "Unnamed User",
      email,
      role: prof?.role ?? (meta.role === "mentor" ? "mentor" : meta.role === "fellow" ? "fellow" : null),
      hasProfile: Boolean(prof),
      isAdmin,
      banned: Boolean(cu.banned),
      isSelf: cu.id === currentUserId,
      avatarUrl: prof?.avatar_url || cu.imageUrl || null,
      createdAt: cu.createdAt
        ? new Date(cu.createdAt).toISOString()
        : prof?.created_at ?? null,
      lastSignInAt: cu.lastSignInAt ? new Date(cu.lastSignInAt).toISOString() : null,
    });
  }

  // Include any Supabase-only profile rows (e.g. seeded profiles or accounts deleted directly in Clerk)
  for (const prof of profiles) {
    if (prof.clerk_user_id && seenClerkIds.has(prof.clerk_user_id)) continue;
    const isAdmin = prof.clerk_user_id ? adminIds.has(prof.clerk_user_id) : false;
    unifiedUsers.push({
      key: `profile-${prof.id}`,
      clerkUserId: prof.clerk_user_id ?? null,
      hasClerkAccount: false,
      profileId: prof.id,
      username: prof.username,
      displayName: prof.display_name || prof.username || "Member",
      email: "",
      role: prof.role ?? null,
      hasProfile: true,
      isAdmin,
      banned: false,
      isSelf: prof.clerk_user_id === currentUserId,
      avatarUrl: prof.avatar_url || null,
      createdAt: prof.created_at ?? null,
      lastSignInAt: null,
    });
  }

  const invitations = (invitationsRes?.data ?? []).map((inv) => ({
    id: inv.id,
    emailAddress: inv.emailAddress,
    status: inv.status,
    role: inv.publicMetadata?.role ?? "fellow",
    isAdmin: Boolean(inv.publicMetadata?.isAdmin),
    createdAt: inv.createdAt ? new Date(inv.createdAt).toISOString() : null,
    expiresAt: inv.expiresAt ? new Date(inv.expiresAt).toISOString() : null,
  }));

  const adminCount = unifiedUsers.filter((u) => u.isAdmin).length;

  return {
    dbSetupReady,
    hasServiceRoleKey: hasSupabaseServiceRoleKey(),
    users: unifiedUsers,
    invitations,
    stats: {
      totalUsers: unifiedUsers.length,
      admins: adminCount,
      fellows: unifiedUsers.filter((u) => u.role === "fellow").length,
      mentors: unifiedUsers.filter((u) => u.role === "mentor").length,
      pendingInvites: invitations.length,
    },
  };
}
