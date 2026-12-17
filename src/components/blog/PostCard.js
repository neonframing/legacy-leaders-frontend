import Link from "next/link";
import { PenLine } from "lucide-react";

export default function PostCard({ post, canEdit = false }) {
  const author = post.profiles;
  const postHref = `/blog/${encodeURIComponent(post.slug)}`;

  return (
    <div className="flex flex-col justify-between border border-[#e7dfce] bg-[#fffdf8] p-6 transition-shadow hover:shadow-lg">
      <Link href={postHref} className="block flex-1">
        {post.cover_image_url && (
          <div className="mb-4 flex aspect-[16/10] w-full items-center justify-center overflow-hidden bg-[#f6f1e8]">
            <img
              src={post.cover_image_url}
              alt={post.title}
              className="h-full w-full object-contain"
            />
          </div>
        )}
        <h2 className="text-xl font-bold text-[#344059]">{post.title}</h2>
        {post.excerpt && <p className="mt-2 text-sm text-[#667085]">{post.excerpt}</p>}
      </Link>

      <div className="mt-4 flex items-center justify-between gap-2 text-xs uppercase tracking-wider text-[#667085]">
        <Link href={postHref} className="flex min-w-0 flex-1 items-center gap-2">
          {author?.avatar_url && (
            <img src={author.avatar_url} alt={author.display_name} className="h-6 w-6 rounded-full object-cover" />
          )}
          <span className="truncate">{author?.display_name ?? "Unknown"}</span>
          <span>&middot;</span>
          <span className="capitalize">{author?.role}</span>
          <span>&middot;</span>
          <span>{new Date(post.created_at).toLocaleDateString()}</span>
        </Link>

        {canEdit && (
          <Link
            href={`${postHref}/edit`}
            className="inline-flex shrink-0 items-center gap-1 border border-[#344059]/30 bg-white px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider !text-[#344059] transition-colors hover:border-[#D89B2B] hover:bg-[#D89B2B] hover:!text-white"
          >
            <PenLine size={12} />
            <span>Edit</span>
          </Link>
        )}
      </div>
    </div>
  );
}
