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
      .select("id")
      .eq("clerk_user_id", userId)
      .maybeSingle(),
  ]);

  if (!post) notFound();
  if (!profile) redirect("/blog/profile/edit");
  if (post.author_id !== profile.id) {
    redirect(`/blog/${encodeURIComponent(post.slug)}`);
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pb-16 pt-28 lg:pb-24 lg:pt-40">
        <div className="mx-auto max-w-2xl">
          <Link
            href={`/blog/${encodeURIComponent(post.slug)}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <ArrowLeft size={14} />
            <span>Back to Post</span>
          </Link>
          <h1 className="mt-3 text-3xl font-bold text-[#344059]">Edit Post</h1>
          <p className="mt-2 text-[#667085]">Update your post details below and save your changes.</p>
        </div>
        <div className="mt-8">
          <PostForm initialPost={post} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
