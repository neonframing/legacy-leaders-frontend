import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, ArrowRight, Clock, PenLine } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import CommentSection from "@/components/blog/CommentSection";
import DeletePostButton from "@/components/blog/DeletePostButton";
import SocialLinks from "@/components/blog/SocialLinks";
import RichTextWithLinks from "@/components/RichTextWithLinks";
import { supabasePublic, createClerkSupabaseServerClient } from "@/lib/supabaseClient";

const articleDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

function formatArticleDate(iso) {
  if (!iso) return "";
  try {
    return articleDateFormatter.format(new Date(iso));
  } catch {
    return "";
  }
}

function getInitials(name) {
  const source = (name || "").trim();
  if (!source) return "LL";
  const parts = source.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export async function postMetadata(slug) {
  const { data: post } = await supabasePublic
    .from("posts")
    .select("title, excerpt")
    .eq("slug", slug)
    .maybeSingle();

  return {
    title: post ? `${post.title} | Legacy Leaders Blog` : "Legacy Leaders Blog",
    description: post?.excerpt,
  };
}

export default async function BlogPostPage({ slug }) {
  const { data: post } = await supabasePublic
    .from("posts")
    .select(
      "id, title, slug, excerpt, content, cover_image_url, created_at, updated_at, profiles(clerk_user_id, username, display_name, avatar_url, role, bio, socials)"
    )
    .eq("slug", slug)
    .is("audience", null)
    .maybeSingle();

  if (!post) notFound();

  const [{ data: comments }, { userId }] = await Promise.all([
    supabasePublic
      .from("comments")
      .select("id, author_id, content, created_at, profiles(username, display_name, avatar_url, role)")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true }),
    auth(),
  ]);

  const author = post.profiles;
  const socials = author?.socials ?? {};
  const authorHref = author?.username
    ? `/blog/profile/${encodeURIComponent(author.username)}`
    : "/blog";
  const authorInitials = getInitials(author?.display_name || author?.username);

  const isAuthor = Boolean(userId && author?.clerk_user_id === userId);
  let isAdmin = false;
  let currentProfileId = null;

  if (userId) {
    const clerkDb = createClerkSupabaseServerClient();
    const [{ data: admin }, { data: viewerProfile }] = await Promise.all([
      clerkDb.from("admins").select("clerk_user_id").eq("clerk_user_id", userId).maybeSingle(),
      clerkDb.from("profiles").select("id").eq("clerk_user_id", userId).maybeSingle(),
    ]);
    isAdmin = Boolean(admin);
    currentProfileId = viewerProfile?.id ?? null;
  }

  const wordCount = (post.content || "").trim().split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const wasEdited =
    post.updated_at &&
    post.created_at &&
    new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() > 60_000;

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
        {/* Top Navigation & Author/Admin Actions */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <ArrowLeft size={14} />
            <span>Back to All Stories</span>
          </Link>

          {(isAuthor || isAdmin) && (
            <div className="flex flex-wrap items-center gap-2.5">
              {isAuthor && (
                <Link
                  href={`/blog/${encodeURIComponent(post.slug)}/edit`}
                  className="inline-flex items-center gap-1.5 border border-[#344059] px-4 py-2 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
                >
                  <PenLine size={13} />
                  <span>Edit Post</span>
                </Link>
              )}
              {isAdmin && <DeletePostButton postId={post.id} />}
            </div>
          )}
        </div>

        {/* Article Header */}
        <header>
          <div className="mb-3 flex flex-wrap items-center gap-2.5 text-xs font-bold uppercase tracking-widest text-[#667085]">
            {author?.role && (
              <span className="bg-[#344059] px-2.5 py-0.5 text-[10px] text-white">
                Legacy {author.role === "mentor" ? "Mentor" : "Fellow"}
              </span>
            )}
            <span>{formatArticleDate(post.created_at)}</span>
            <span>&middot;</span>
            <span className="inline-flex items-center gap-1">
              <Clock size={12} className="text-[#D89B2B]" />
              <span>{readMinutes} min read</span>
            </span>
            {wasEdited && (
              <>
                <span>&middot;</span>
                <span className="text-[#667085]/80">Updated</span>
              </>
            )}
          </div>

          <h1 className="text-3xl font-black leading-[1.12] tracking-tight text-[#344059] sm:text-4xl lg:text-[2.6rem]">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="mt-5 border-l-2 border-[#D89B2B] pl-4 text-base leading-relaxed text-[#667085] sm:text-lg">
              {post.excerpt}
            </p>
          )}

          {/* Compact Top Byline */}
          <div className="mt-6 flex items-center justify-between border-y border-[#e7dfce] py-4">
            <Link href={authorHref} className="group flex items-center gap-3">
              {author?.avatar_url ? (
                <img
                  src={author.avatar_url}
                  alt={author.display_name}
                  className="h-11 w-11 rounded-full border border-[#e7dfce] object-cover"
                />
              ) : (
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D89B2B]/40 bg-[#f6f1e8] text-sm font-black uppercase text-[#344059]">
                  {authorInitials}
                </span>
              )}
              <div>
                <p className="text-sm font-bold text-[#344059] transition-colors group-hover:text-[#D89B2B]">
                  {author?.display_name ?? "Legacy Leaders Member"}
                </p>
                {author?.username && (
                  <p className="font-mono text-xs text-[#667085]">@{author.username}</p>
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* Featured Cover Photo */}
        {post.cover_image_url && (
          <figure className="mt-8 overflow-hidden border border-[#e7dfce] bg-[#f6f1e8]">
            <div className="aspect-[16/9] w-full">
              <img
                src={post.cover_image_url}
                alt={post.title}
                className="h-full w-full object-cover"
              />
            </div>
          </figure>
        )}

        {/* Article Body */}
        <article className="mt-9 whitespace-pre-wrap text-base leading-[1.85] text-[#344059] sm:text-[17px]">
          <RichTextWithLinks text={post.content} />
        </article>

        {/* About the Author Footer Card */}
        {author && (
          <section className="mt-14 border border-[#e7dfce] border-l-4 border-l-[#D89B2B] bg-[#fffdf8] p-6 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-4">
                {author.avatar_url ? (
                  <img
                    src={author.avatar_url}
                    alt={author.display_name}
                    className="h-14 w-14 shrink-0 rounded-full border border-[#e7dfce] object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#D89B2B]/40 bg-[#f6f1e8] text-base font-black uppercase text-[#344059]">
                    {authorInitials}
                  </span>
                )}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                    Written By
                  </p>
                  <Link
                    href={authorHref}
                    className="mt-0.5 inline-block text-lg font-black uppercase tracking-tight !text-[#344059] transition-colors hover:!text-[#D89B2B]"
                  >
                    {author.display_name}
                  </Link>
                  {author.bio && (
                    <p className="mt-2 text-sm leading-relaxed text-[#667085]">{author.bio}</p>
                  )}
                  <SocialLinks socials={socials} compact />
                </div>
              </div>

              {author.username && (
                <Link
                  href={authorHref}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start border border-[#344059]/30 bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-all hover:border-[#344059] hover:bg-[#344059] hover:!text-white"
                >
                  <span>View Profile</span>
                  <ArrowRight size={13} />
                </Link>
              )}
            </div>
          </section>
        )}

        <CommentSection
          postId={post.id}
          initialComments={comments ?? []}
          isAdmin={isAdmin}
          currentProfileId={currentProfileId}
        />
      </main>
      <SiteFooter />
    </div>
  );
}
