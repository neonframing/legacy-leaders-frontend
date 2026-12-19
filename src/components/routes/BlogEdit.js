import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PostForm from "@/components/blog/PostForm";
import { createClerkSupabaseServerClient } from "@/lib/supabaseClient";

export const blogEditMetadata = {
  title: "Edit Post | Legacy Leaders Blog",
};

export default async function EditBlogPostPage({ slug }) {
  const { userId } = await auth.protect();
  const supabase = createClerkSupabaseServerClient();

  const [{ data: post }, { data: profile }] = await Promise.all([
    supabase
      .from("posts")
      .select("id, author_id, title, slug, excerpt, content, cover_image_url")
      .eq("slug", slug)
      .is("audience", null)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id, username, display_name, role, avatar_url")
      .eq("clerk_user_id", userId)
      .maybeSingle(),
  ]);

  if (!post) notFound();
  if (!profile) redirect("/blog/profile/edit");
  if (post.author_id !== profile.id) {
    redirect(`/blog/${encodeURIComponent(post.slug)}`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-20 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/blog/${encodeURIComponent(post.slug)}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <ArrowLeft size={14} />
            <span>Back to Post</span>
          </Link>

          <span className="text-xs uppercase tracking-wider text-[#667085]">
            Editing as <strong className="text-[#344059]">{profile.display_name}</strong>
          </span>
        </div>

        <div className="mb-10">
          <div className="mb-2 flex items-center gap-3">
            <span className="h-[2px] w-8 bg-[#D89B2B]" />
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              Community Voices
            </span>
          </div>
          <h1 className="text-3xl font-black uppercase tracking-tight text-[#344059] sm:text-4xl">
            Edit Story
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#667085]">
            Update your headline, cover photo, or content below and save your changes.
          </p>
        </div>

        <PostForm initialPost={post} authorProfile={profile} />
      </main>
      <SiteFooter />
    </div>
  );
}
