import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PostForm from "@/components/blog/PostForm";
import { createClerkSupabaseServerClient } from "@/lib/supabaseClient";

export const blogNewMetadata = {
  title: "New Post | Legacy Leaders Blog",
};

export default async function NewBlogPostPage() {
  const { userId } = await auth.protect();

  const supabase = createClerkSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name, role, avatar_url")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!profile) redirect("/blog/profile/edit");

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

          <span className="text-xs uppercase tracking-wider text-[#667085]">
            Publishing as <strong className="text-[#344059]">{profile.display_name}</strong>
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
            Write a New Story
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[#667085]">
            Share a reflection, a career milestone, or a leadership takeaway with fellow members and mentors.
          </p>
        </div>

        <PostForm authorProfile={profile} />
      </main>
      <SiteFooter />
    </div>
  );
}
