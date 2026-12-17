import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { createSupabaseAdminClient } from "@/lib/supabaseClient";
import {
  checkAdminDbWriteReady,
  generateUniqueUsername,
  loadAdminDashboardData,
  verifyAdminAccess,
} from "@/lib/adminUsers";

function extractClerkError(err, fallback = "Request failed.") {
  const first = err?.errors?.[0];
  return first?.longMessage || first?.message || err?.message || fallback;
}

const DB_SETUP_ERROR_MSG =
  "Database admin policies are not enabled yet. Copy and run the one-time SQL snippet at the top of the Admin page (or set SUPABASE_SERVICE_ROLE_KEY).";

export async function GET() {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }
    const dashboard = await loadAdminDashboardData(access.userId);
    return NextResponse.json(dashboard, { status: 200 });
  } catch (err) {
    console.error("Admin GET users error:", err);
    return NextResponse.json({ error: extractClerkError(err, "Failed to load users.") }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const mode = body.mode === "create" ? "create" : "invite";
    const cleanEmail = String(body.email ?? "").trim().toLowerCase();
    const role = body.role === "mentor" ? "mentor" : "fellow";
    const isAdmin = Boolean(body.isAdmin);

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const client = await clerkClient();

    if (mode === "invite") {
      const redirectUrl = new URL("/sign-up", request.url).toString();
      await client.invitations.createInvitation({
        emailAddress: cleanEmail,
        redirectUrl,
        publicMetadata: { role, isAdmin },
        ignoreExisting: false,
      });

      const dashboard = await loadAdminDashboardData(access.userId);
      return NextResponse.json(
        { ok: true, message: `Invitation sent to ${cleanEmail}.`, dashboard },
        { status: 200 }
      );
    }

    // Direct account creation in Clerk + immediate Supabase profile (& optional admin) row
    const dbReady = await checkAdminDbWriteReady();
    if (!dbReady) {
      return NextResponse.json({ error: DB_SETUP_ERROR_MSG }, { status: 400 });
    }

    const cleanDisplayName = String(body.displayName ?? "").trim();
    const password = String(body.password ?? "");

    if (!cleanDisplayName) {
      return NextResponse.json({ error: "Display name is required." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Temporary password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const nameParts = cleanDisplayName.split(/\s+/);
    const firstName = nameParts[0] || "";
    const lastName = nameParts.slice(1).join(" ");

    const adminDb = createSupabaseAdminClient();
    const blogUsername = await generateUniqueUsername(
      adminDb,
      body.username || cleanDisplayName || cleanEmail.split("@")[0]
    );

    const createParams = {
      emailAddress: [cleanEmail],
      firstName,
      ...(lastName ? { lastName } : {}),
      password,
      publicMetadata: { role, isAdmin },
      skipLegalChecks: true,
    };

    let createdUser;
    try {
      createdUser = await client.users.createUser(createParams);
    } catch (clerkErr) {
      // Retry with a Clerk-valid username if the Clerk instance requires usernames
      const needsClerkUsername = clerkErr?.errors?.some(
        (e) => e?.meta?.paramName === "username" || /username/i.test(e?.message ?? "")
      );
      if (!needsClerkUsername) throw clerkErr;

      let clerkHandle = blogUsername.replace(/-/g, "_").replace(/[^a-z0-9_]/g, "");
      if (clerkHandle.length < 4) clerkHandle = `${clerkHandle}_user`;
      createdUser = await client.users.createUser({
        ...createParams,
        username: `${clerkHandle}_${Math.random().toString(36).slice(2, 6)}`,
      });
    }

    const { error: profileErr } = await adminDb.from("profiles").insert({
      clerk_user_id: createdUser.id,
      username: blogUsername,
      display_name: cleanDisplayName,
      role,
      avatar_url: createdUser.imageUrl || null,
      socials: {},
    });

    if (profileErr) {
      await client.users.deleteUser(createdUser.id).catch(() => {});
      return NextResponse.json({ error: profileErr.message }, { status: 400 });
    }

    if (isAdmin) {
      const { error: adminErr } = await adminDb
        .from("admins")
        .upsert({ clerk_user_id: createdUser.id }, { onConflict: "clerk_user_id" });
      if (adminErr) {
        return NextResponse.json({ error: adminErr.message }, { status: 400 });
      }
    }

    const dashboard = await loadAdminDashboardData(access.userId);
    return NextResponse.json(
      { ok: true, message: `Created account for ${cleanDisplayName}.`, dashboard },
      { status: 200 }
    );
  } catch (err) {
    console.error("Admin POST user error:", err);
    return NextResponse.json(
      { error: extractClerkError(err, "Could not add user.") },
      { status: 400 }
    );
  }
}

export async function PATCH(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const { action, clerkUserId, profileId } = body;
    const client = await clerkClient();
    const adminDb = createSupabaseAdminClient();

    if (action === "toggleAdmin") {
      if (!clerkUserId) {
        return NextResponse.json(
          { error: "This profile has no linked Clerk login account." },
          { status: 400 }
        );
      }

      const makeAdmin = Boolean(body.makeAdmin);
      if (!makeAdmin && clerkUserId === access.userId) {
        return NextResponse.json(
          { error: "You cannot remove your own admin access." },
          { status: 400 }
        );
      }

      const dbReady = await checkAdminDbWriteReady();
      if (!dbReady) {
        return NextResponse.json({ error: DB_SETUP_ERROR_MSG }, { status: 400 });
      }

      if (makeAdmin) {
        const { error } = await adminDb
          .from("admins")
          .upsert({ clerk_user_id: clerkUserId }, { onConflict: "clerk_user_id" });
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      } else {
        const { data: allAdmins } = await adminDb.from("admins").select("clerk_user_id");
        if ((allAdmins?.length ?? 0) <= 1) {
          return NextResponse.json(
            { error: "At least one admin must remain on the site." },
            { status: 400 }
          );
        }
        const { error } = await adminDb.from("admins").delete().eq("clerk_user_id", clerkUserId);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      }

      await client.users
        .updateUserMetadata(clerkUserId, { publicMetadata: { isAdmin: makeAdmin } })
        .catch(() => {});

      const dashboard = await loadAdminDashboardData(access.userId);
      return NextResponse.json(
        {
          ok: true,
          message: makeAdmin ? "Promoted user to Admin." : "Removed Admin access.",
          dashboard,
        },
        { status: 200 }
      );
    }

    if (action === "updateRole") {
      const role = body.role;
      if (!["fellow", "mentor"].includes(role)) {
        return NextResponse.json({ error: "Role must be 'fellow' or 'mentor'." }, { status: 400 });
      }

      const dbReady = await checkAdminDbWriteReady();
      if (!dbReady) {
        return NextResponse.json({ error: DB_SETUP_ERROR_MSG }, { status: 400 });
      }

      if (profileId) {
        const { error } = await adminDb
          .from("profiles")
          .update({ role, updated_at: new Date().toISOString() })
          .eq("id", profileId);
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      } else if (clerkUserId) {
        const cu = await client.users.getUser(clerkUserId);
        const primaryEmail =
          cu.emailAddresses?.find((e) => e.id === cu.primaryEmailAddressId)?.emailAddress ||
          cu.emailAddresses?.[0]?.emailAddress ||
          "member";
        const fullName =
          [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim() ||
          primaryEmail.split("@")[0];
        const username = await generateUniqueUsername(
          adminDb,
          cu.username || fullName || primaryEmail.split("@")[0]
        );
        const { error } = await adminDb.from("profiles").insert({
          clerk_user_id: clerkUserId,
          username,
          display_name: fullName,
          role,
          avatar_url: cu.imageUrl || null,
          socials: {},
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      } else {
        return NextResponse.json({ error: "Target user not found." }, { status: 400 });
      }

      if (clerkUserId) {
        await client.users
          .updateUserMetadata(clerkUserId, { publicMetadata: { role } })
          .catch(() => {});
      }

      const dashboard = await loadAdminDashboardData(access.userId);
      return NextResponse.json(
        { ok: true, message: `Updated role to ${role}.`, dashboard },
        { status: 200 }
      );
    }

    if (action === "toggleBan") {
      if (!clerkUserId) {
        return NextResponse.json(
          { error: "This profile has no linked Clerk login account." },
          { status: 400 }
        );
      }
      if (clerkUserId === access.userId) {
        return NextResponse.json({ error: "You cannot block your own account." }, { status: 400 });
      }

      const ban = Boolean(body.ban);
      if (ban) {
        await client.users.banUser(clerkUserId);
      } else {
        await client.users.unbanUser(clerkUserId);
      }

      const dashboard = await loadAdminDashboardData(access.userId);
      return NextResponse.json(
        {
          ok: true,
          message: ban ? "User login blocked." : "User login unblocked.",
          dashboard,
        },
        { status: 200 }
      );
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("Admin PATCH user error:", err);
    return NextResponse.json(
      { error: extractClerkError(err, "Could not update user.") },
      { status: 400 }
    );
  }
}

export async function DELETE(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const { invitationId, clerkUserId, profileId } = body;
    const client = await clerkClient();
    const adminDb = createSupabaseAdminClient();

    if (invitationId) {
      await client.invitations.revokeInvitation(invitationId);
      const dashboard = await loadAdminDashboardData(access.userId);
      return NextResponse.json(
        { ok: true, message: "Invitation revoked.", dashboard },
        { status: 200 }
      );
    }

    if (clerkUserId && clerkUserId === access.userId) {
      return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
    }

    if (profileId || clerkUserId) {
      const dbReady = await checkAdminDbWriteReady();
      if (!dbReady) {
        return NextResponse.json({ error: DB_SETUP_ERROR_MSG }, { status: 400 });
      }
    }

    if (clerkUserId) {
      await adminDb.from("admins").delete().eq("clerk_user_id", clerkUserId);
      await adminDb.from("profiles").delete().eq("clerk_user_id", clerkUserId);
      await client.users.deleteUser(clerkUserId).catch((err) => {
        if (err?.status !== 404) throw err;
      });
    } else if (profileId) {
      const { error } = await adminDb.from("profiles").delete().eq("id", profileId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      return NextResponse.json({ error: "User identifier is required." }, { status: 400 });
    }

    const dashboard = await loadAdminDashboardData(access.userId);
    return NextResponse.json(
      { ok: true, message: "User removed from Clerk and Supabase.", dashboard },
      { status: 200 }
    );
  } catch (err) {
    console.error("Admin DELETE user error:", err);
    return NextResponse.json(
      { error: extractClerkError(err, "Could not remove user.") },
      { status: 400 }
    );
  }
}
