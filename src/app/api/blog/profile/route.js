import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import {
  createClerkSupabaseServerClient,
  createSupabaseAdminClient,
  hasSupabaseServiceRoleKey,
} from "@/lib/supabaseClient";
import { normalizeUsername } from "@/lib/username";
import { normalizeSocialUrl } from "@/components/blog/SocialLinks";


// Creates or updates the signed-in user's blog profile (bio, socials, role, etc).
export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
    }

    const body = await request.json();
    const { username, displayName, role, bio, avatarUrl, socials } = body;

    const cleanUsername = normalizeUsername(username);
    const cleanDisplayName = typeof displayName === "string" ? displayName.trim() : "";

    if (!cleanUsername || !cleanDisplayName || !role) {
      return NextResponse.json(
        { error: "A valid username, display name, and role are required." },
        { status: 400 }
      );
    }

    if (cleanUsername === "edit") {
      return NextResponse.json(
        { error: "That username is reserved. Please choose another one." },
        { status: 400 }
      );
    }

    if (!["fellow", "mentor"].includes(role)) {
      return NextResponse.json({ error: "role must be 'fellow' or 'mentor'." }, { status: 400 });
    }

    const user = await currentUser();
    const supabase = createClerkSupabaseServerClient();

    const [{ data: existingProfile }, { data: adminRow }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, role")
        .eq("clerk_user_id", userId)
        .maybeSingle(),
      supabase
        .from("admins")
        .select("clerk_user_id")
        .eq("clerk_user_id", userId)
        .maybeSingle(),
    ]);

    const isAdmin = Boolean(adminRow) || user?.publicMetadata?.isAdmin === true;
    const assignedMetaRole =
      user?.publicMetadata?.role === "fellow" || user?.publicMetadata?.role === "mentor"
        ? user.publicMetadata.role
        : null;

    let effectiveRole = role;
    if (!isAdmin) {
      if (existingProfile) {
        if (role !== existingProfile.role) {
          return NextResponse.json(
            {
              error:
                "Your role cannot be changed after profile creation. Please contact an administrator to update your role.",
            },
            { status: 403 }
          );
        }
        effectiveRole = existingProfile.role;
      } else if (assignedMetaRole && role !== assignedMetaRole) {
        return NextResponse.json(
          {
            error:
              "Your role was assigned by an administrator. Please contact an administrator if it needs to be changed.",
          },
          { status: 403 }
        );
      }
    }

    const normalizedSocials = {};
    if (socials && typeof socials === "object") {
      for (const key of ["instagram", "facebook", "linkedin", "x", "website"]) {
        const cleanUrl = normalizeSocialUrl(key, socials[key]);
        if (cleanUrl) normalizedSocials[key] = cleanUrl;
      }
    }

    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          clerk_user_id: userId,
          username: cleanUsername,
          display_name: cleanDisplayName,
          role: effectiveRole,
          bio: typeof bio === "string" ? bio.trim() || null : null,
          avatar_url: avatarUrl || user?.imageUrl || null,
          socials: normalizedSocials,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "clerk_user_id" }
      )
      .select()
      .single();

    if (error) {
      console.error("Profile upsert error:", error);
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "That username is already taken. Please choose another one." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (user?.publicMetadata?.isAdmin === true && hasSupabaseServiceRoleKey()) {
      await createSupabaseAdminClient()
        .from("admins")
        .upsert({ clerk_user_id: userId }, { onConflict: "clerk_user_id" });
    }

    return NextResponse.json({ profile: data }, { status: 200 });
  } catch (error) {
    console.error("Profile submission error:", error);
    return NextResponse.json({ error: "An internal server error occurred." }, { status: 500 });
  }
}
