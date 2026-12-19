import Link from "next/link";
import { ArrowRight, PenLine } from "lucide-react";

const cardDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

function formatCardDate(iso) {
  if (!iso) return "";
  try {
    return cardDateFormatter.format(new Date(iso));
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

export default function PostCard({ post, canEdit = false }) {
  const author = post.profiles;
  const postHref = `/blog/${encodeURIComponent(post.slug)}`;
  const displayName = author?.display_name ?? "Legacy Leaders Member";

  return (
    <article className="group flex flex-col justify-between border border-[#e7dfce] bg-[#fffdf8] transition-all duration-300 hover:border-[#D89B2B]/60 hover:shadow-md">
      <Link href={postHref} className="block flex-1">
        {post.cover_image_url && (
          <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#e7dfce] bg-[#f6f1e8]">
            <img
              src={post.cover_image_url}
              alt={post.title}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          </div>
        )}

        <div className="p-6 pb-4">
          <div className="mb-2.5 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#667085]">
            {author?.role && (
              <span className="bg-[#f6f1e8] px-2 py-0.5 text-[#344059]">
                {author.role}
              </span>
            )}
            <span>{formatCardDate(post.created_at)}</span>
          </div>

          <h2 className="text-xl font-bold leading-snug text-[#344059] transition-colors group-hover:text-[#D89B2B]">
            {post.title}
          </h2>

          {post.excerpt && (
            <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[#667085]">
              {post.excerpt}
            </p>
          )}
        </div>
      </Link>

      <div className="mx-6 flex items-center justify-between gap-2 border-t border-[#e7dfce] py-4 text-xs">
        <Link href={postHref} className="flex min-w-0 flex-1 items-center gap-2.5">
          {author?.avatar_url ? (
            <img
              src={author.avatar_url}
              alt={displayName}
              className="h-7 w-7 shrink-0 rounded-full border border-[#e7dfce] object-cover"
            />
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f6f1e8] text-[10px] font-black uppercase text-[#344059]">
              {getInitials(displayName)}
            </span>
          )}
          <span className="truncate font-semibold text-[#344059]">{displayName}</span>
        </Link>

        {canEdit ? (
          <Link
            href={`${postHref}/edit`}
            className="inline-flex shrink-0 items-center gap-1 border border-[#344059]/30 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider !text-[#344059] transition-colors hover:border-[#D89B2B] hover:bg-[#D89B2B] hover:!text-white"
          >
            <PenLine size={12} />
            <span>Edit</span>
          </Link>
        ) : (
          <Link
            href={postHref}
            className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-widest !text-[#D89B2B] transition-transform group-hover:translate-x-0.5"
          >
            <span>Read</span>
            <ArrowRight size={13} />
          </Link>
        )}
      </div>
    </article>
  );
}
