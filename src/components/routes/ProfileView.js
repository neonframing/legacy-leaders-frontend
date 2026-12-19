import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ArrowLeft, PenLine, Plus } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import PostCard from "@/components/blog/PostCard";
import SocialLinks from "@/components/blog/SocialLinks";
import { supabasePublic } from "@/lib/supabaseClient";
import { normalizeUsername } from "@/lib/username";

function getInitials(displayName, username) {
  const source = (displayName || username || "").trim();
  if (!source) return "?";
  const parts = source.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

async function findProfileByUsername(rawUsername, columns) {
  const trimmed = String(rawUsername ?? "").trim();
  if (!trimmed) return null;

  const { data: exact } = await supabasePublic
    .from("profiles")
    .select(columns)
    .eq("username", trimmed)
    .maybeSingle();
  if (exact) return exact;

  const normalized = normalizeUsername(trimmed);
  if (normalized && normalized !== trimmed) {
    const { data: slugMatch } = await supabasePublic
      .from("profiles")
      .select(columns)
      .eq("username", normalized)
      .maybeSingle();
    if (slugMatch) return slugMatch;
  }

  // Fallback for legacy rows saved with spaces or mixed case before slug normalization
  const escapedPattern = trimmed.replace(/[%_\\]/g, "\\$&").replace(/-/g, " ");
  const { data: legacyRows } = await supabasePublic
    .from("profiles")
    .select(columns)
    .ilike("username", escapedPattern)
    .limit(1);
  return legacyRows?.[0] ?? null;
}

export async function profileMetadata(username) {
  const profile = await findProfileByUsername(username, "display_name");

  return { title: profile ? `${profile.display_name} | Legacy Leaders Blog` : "Legacy Leaders Blog" };
}

export default async function BlogProfilePage({ username }) {
  const [{ userId }, profile] = await Promise.all([
    auth(),
    findProfileByUsername(
      username,
      "id, clerk_user_id, username, display_name, role, bio, avatar_url, socials"
    ),
  ]);

  if (!profile) notFound();
  const isOwnProfile = Boolean(userId && profile.clerk_user_id === userId);

  const { data: posts } = await supabasePublic
    .from("posts")
    .select("id, title, slug, excerpt, cover_image_url, created_at")
    .eq("author_id", profile.id)
    .is("audience", null)
    .order("created_at", { ascending: false });

  const socials = profile.socials ?? {};
  const postsWithProfile = (posts ?? []).map((post) => ({ ...post, profiles: profile }));
  const initials = getInitials(profile.display_name, profile.username);

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 pb-20 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <ArrowLeft size={14} />
            <span>Back to Blog</span>
          </Link>

          {isOwnProfile && (
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/blog/profile/edit"
                className="inline-flex items-center gap-1.5 border border-[#344059] px-4 py-2 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
              >
                <PenLine size={13} />
                <span>Edit Profile</span>
              </Link>
              <Link
                href="/blog/new"
                className="inline-flex items-center gap-1.5 border border-[#D89B2B] bg-[#D89B2B] px-4 py-2 text-xs font-bold uppercase tracking-wider !text-white transition-all hover:border-[#344059] hover:bg-[#344059]"
              >
                <Plus size={14} />
                <span>New Post</span>
              </Link>
            </div>
          )}
        </div>

        <section className="border border-[#e7dfce] border-l-4 border-l-[#D89B2B] bg-[#fffdf8] p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.display_name}
                className="h-20 w-20 shrink-0 rounded-full border-2 border-[#D89B2B]/40 object-cover sm:h-24 sm:w-24"
              />
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 border-[#D89B2B]/40 bg-[#f6f1e8] text-2xl font-black uppercase tracking-wider text-[#344059] sm:h-24 sm:w-24">
                {initials}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-black uppercase tracking-tight text-[#344059] sm:text-3xl">
                  {profile.display_name}
                </h1>
                <span className="bg-[#344059] px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
                  Legacy {profile.role === "mentor" ? "Mentor" : "Fellow"}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-[#667085]">@{profile.username}</p>
            </div>
          </div>

          {profile.bio && (
            <p className="mt-5 whitespace-pre-wrap text-sm leading-relaxed text-[#344059] sm:text-base">
              {profile.bio}
            </p>
          )}

          <SocialLinks socials={socials} />
        </section>

        <section className="mt-12">
          <div className="mb-6 flex items-center gap-3">
            <span className="h-[2px] w-8 bg-[#D89B2B]" />
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-[#344059]">
              Published Posts ({postsWithProfile.length})
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            {postsWithProfile.map((post) => (
              <PostCard key={post.id} post={post} canEdit={isOwnProfile} />
            ))}
            {postsWithProfile.length === 0 && (
              <p className="text-sm text-[#667085]">No posts published yet.</p>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
