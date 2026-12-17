import Link from "next/link";
import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { Shield } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PostCard from "@/components/blog/PostCard";
import { createClerkSupabaseServerClient, supabasePublic } from "@/lib/supabaseClient";

export const blogIndexMetadata = {
  title: "Blog | Legacy Leaders",
  description: "Stories, updates, and reflections from Legacy Leaders Fellows and Mentors.",
};

export default async function BlogPage() {
  const [{ userId }, { data: posts, error }] = await Promise.all([
    auth(),
    supabasePublic
      .from("posts")
      .select(
        "id, title, slug, excerpt, cover_image_url, created_at, profiles(clerk_user_id, display_name, avatar_url, role)"
      )
      .is("audience", null)
      .order("created_at", { ascending: false }),
  ]);

  let isAdmin = false;
  if (userId) {
    const { data: adminRow } = await createClerkSupabaseServerClient()
      .from("admins")
      .select("clerk_user_id")
      .eq("clerk_user_id", userId)
      .maybeSingle();
    isAdmin = Boolean(adminRow);
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-16 pt-28 lg:pb-24 lg:pt-36">
        {/* Fellows & Mentors Blog Section */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <span className="w-8 h-[2px] bg-[#D89B2B]"></span>
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                  Community Voices
                </span>
              </div>
              <h1 className="text-3xl font-black uppercase tracking-tight text-[#344059] sm:text-4xl">
                Fellows &amp; Mentors Blog
              </h1>
              <p className="mt-2 text-base text-gray-600 leading-relaxed">
                Stories, wins, and lessons from our community.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <Show when="signed-in">
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 border border-[#344059] bg-[#344059] px-5 py-3 text-sm font-semibold uppercase tracking-wider !text-white transition-all hover:bg-[#D89B2B] hover:border-[#D89B2B]"
                  >
                    <Shield size={15} />
                    <span>Admin</span>
                  </Link>
                )}
                <Link
                  href="/blog/profile/edit"
                  className="border border-[#344059] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-[#344059] transition-all hover:bg-[#344059] hover:text-white"
                >
                  Edit Profile
                </Link>
                <Link
                  href="/blog/new"
                  className="border border-[#D89B2B] bg-[#D89B2B] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#D89B2B]"
                >
                  New Post
                </Link>
                <UserButton
                  appearance={{
                    elements: {
                      userButtonPopoverActionButton__manageAccount: { display: "none" },
                    },
                  }}
                />
              </Show>
              <Show when="signed-out">
                <SignInButton mode="modal">
                  <button className="border border-[#344059] bg-[#344059] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#344059]">
                    Sign In to Post
                  </button>
                </SignInButton>
              </Show>
            </div>
          </div>

          {error && <p className="mt-10 text-red-600">Unable to load posts. Please try again later.</p>}

          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {posts?.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                canEdit={Boolean(userId && post.profiles?.clerk_user_id === userId)}
              />
            ))}
            {posts?.length === 0 && (
              <p className="text-[#667085]">No posts yet. Be the first to share something!</p>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
