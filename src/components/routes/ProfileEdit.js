import Link from "next/link";
import { auth, currentUser } from "@clerk/nextjs/server";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ProfileForm from "@/components/blog/ProfileForm";
import { createClerkSupabaseServerClient } from "@/lib/supabaseClient";
import { normalizeUsername } from "@/lib/username";

export const profileEditMetadata = {
  title: "Edit Profile | Legacy Leaders Blog",
};

export default async function EditBlogProfilePage() {
  const { userId } = await auth.protect();
  const supabase = createClerkSupabaseServerClient();

  const [{ data: profile }, { data: adminRow }, user] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, display_name, role, bio, avatar_url, socials")
      .eq("clerk_user_id", userId)
      .maybeSingle(),
    supabase
      .from("admins")
      .select("clerk_user_id")
      .eq("clerk_user_id", userId)
      .maybeSingle(),
    currentUser(),
  ]);

  const isAdmin = Boolean(adminRow) || user?.publicMetadata?.isAdmin === true;
  const metaRole = user?.publicMetadata?.role;
  const hasAdminAssignedRole = metaRole === "fellow" || metaRole === "mentor";

  let suggestedProfile = null;
  if (!profile) {
    const fullName = [user?.firstName, user?.lastName]
      .map((part) => (part ?? "").trim())
      .filter(Boolean)
      .join(" ");
    const invitedRole = metaRole === "mentor" ? "mentor" : "fellow";
    suggestedProfile = {
      username: normalizeUsername(user?.username || fullName),
      display_name: fullName,
      role: invitedRole,
      avatar_url: user?.imageUrl ?? "",
    };
  }

  const roleLocked = !isAdmin && (Boolean(profile) || hasAdminAssignedRole);

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <ArrowLeft size={14} />
            <span>Back to Blog</span>
          </Link>

          {profile?.username && (
            <Link
              href={`/blog/profile/${encodeURIComponent(profile.username)}`}
              className="inline-flex items-center gap-1.5 border border-[#344059] px-4 py-2 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
            >
              <span>View Public Profile</span>
              <ArrowUpRight size={13} />
            </Link>
          )}
        </div>

        <div className="mb-10">
          <div className="mb-2 flex items-center gap-3">
            <span className="h-[2px] w-8 bg-[#D89B2B]" />
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              {profile ? "Member Profile" : "Welcome to Legacy Leaders"}
            </span>
          </div>
          <h1 className="text-3xl font-black uppercase tracking-tight text-[#344059] sm:text-4xl">
            {profile ? "Edit Your Profile" : "Set Up Your Profile"}
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#667085]">
            {profile
              ? "Keep your photo, bio, and social links up to date so fellow members and mentors can connect with you."
              : "Choose your public @username and introduce yourself to the Legacy Leaders community."}
          </p>
        </div>

        <ProfileForm
          initialProfile={profile}
          suggestedProfile={suggestedProfile}
          roleLocked={roleLocked}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
