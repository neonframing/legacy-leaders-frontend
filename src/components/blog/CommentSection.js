"use client";

import { useState } from "react";
import Link from "next/link";
import { SignInButton, useAuth } from "@clerk/nextjs";
import { Loader2, MessageSquare, Trash2 } from "lucide-react";
import RichTextWithLinks from "@/components/RichTextWithLinks";

const commentDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

function formatCommentDate(iso) {
  if (!iso) return "";
  try {
    return commentDateFormatter.format(new Date(iso));
  } catch {
    return "";
  }
}

function getInitials(name) {
  const source = (name || "").trim();
  if (!source) return "?";
  const parts = source.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function CommentSection({
  postId,
  initialComments,
  isAdmin = false,
  currentProfileId = null,
}) {
  const { isLoaded, isSignedIn } = useAuth();
  const signedIn = Boolean(isLoaded && isSignedIn);

  const [comments, setComments] = useState(initialComments);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!content.trim()) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/blog/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, content }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }

      setComments((prev) => [...prev, data.comment]);
      setContent("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm("Delete this comment?")) return;
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch("/api/blog/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        setComments((prev) => prev.filter((c) => c.id !== id));
      } else {
        setError("Could not delete the comment.");
      }
    } catch {
      setError("Could not delete the comment.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="mt-14 border-t border-[#e7dfce] pt-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="h-[2px] w-8 bg-[#D89B2B]" />
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-[#344059]">
          <MessageSquare size={15} className="text-[#D89B2B]" />
          <span>Discussion ({comments.length})</span>
        </h3>
      </div>

      {/* Comment Composer */}
      {!isLoaded ? null : signedIn ? (
        <form onSubmit={handleSubmit} className="mb-8 border border-[#e7dfce] bg-[#fffdf8] p-5">
          <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
            Add a Comment
          </label>
          <textarea
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Share an encouraging note, takeaway, or question..."
            rows={3}
            className="mt-2 w-full border border-[#e7dfce] bg-white p-3.5 text-sm leading-relaxed text-[#344059] focus:border-[#D89B2B] focus:outline-none"
          />
          {error && (
            <p className="mt-2 text-xs font-medium text-red-600">
              {error}{" "}
              {error.includes("profile") && (
                <Link href="/blog/profile/edit" className="font-bold !underline">
                  Set up your profile
                </Link>
              )}
            </p>
          )}
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={submitting || !content.trim()}
              className="inline-flex cursor-pointer items-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-5 py-2.5 text-xs font-bold uppercase tracking-widest text-white transition-all hover:border-[#344059] hover:bg-[#344059] disabled:opacity-50"
            >
              {submitting && <Loader2 size={13} className="animate-spin" />}
              <span>{submitting ? "Posting..." : "Post Comment"}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border border-[#e7dfce] bg-[#fffdf8] p-5">
          <p className="text-sm text-[#667085]">
            Sign in with your Fellow or Mentor account to join the discussion.
          </p>
          <SignInButton mode="modal">
            <button
              type="button"
              className="cursor-pointer border border-[#344059] bg-[#344059] px-5 py-2.5 text-xs font-bold uppercase tracking-widest text-white transition-colors hover:border-[#D89B2B] hover:bg-[#D89B2B]"
            >
              Sign In to Comment
            </button>
          </SignInButton>
        </div>
      )}

      {/* Comment Thread */}
      <ul className="space-y-4">
        {comments.map((comment) => {
          const author = comment.profiles;
          const displayName = author?.display_name ?? "Community Member";
          const canDelete =
            isAdmin || Boolean(currentProfileId && comment.author_id === currentProfileId);

          return (
            <li key={comment.id} className="border border-[#e7dfce] bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {author?.avatar_url ? (
                    <img
                      src={author.avatar_url}
                      alt={displayName}
                      className="h-9 w-9 shrink-0 rounded-full border border-[#e7dfce] object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f6f1e8] text-xs font-black uppercase text-[#344059]">
                      {getInitials(displayName)}
                    </span>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {author?.username ? (
                        <Link
                          href={`/blog/profile/${encodeURIComponent(author.username)}`}
                          className="text-sm font-bold !text-[#344059] transition-colors hover:!text-[#D89B2B]"
                        >
                          {displayName}
                        </Link>
                      ) : (
                        <span className="text-sm font-bold text-[#344059]">{displayName}</span>
                      )}

                      {author?.role && (
                        <span className="bg-[#f6f1e8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#344059]">
                          {author.role}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] uppercase tracking-wider text-[#667085]">
                      {formatCommentDate(comment.created_at)}
                    </p>
                  </div>
                </div>

                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === comment.id}
                    onClick={() => handleDelete(comment.id)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:text-red-600 disabled:opacity-50"
                    title="Delete comment"
                  >
                    <Trash2 size={13} />
                    <span>{deletingId === comment.id ? "..." : "Delete"}</span>
                  </button>
                )}
              </div>

              <p className="mt-3.5 whitespace-pre-wrap text-sm leading-relaxed text-[#344059]">
                <RichTextWithLinks text={comment.content} />
              </p>
            </li>
          );
        })}

        {comments.length === 0 && (
          <p className="border border-dashed border-[#e7dfce] bg-[#fffdf8] py-8 text-center text-sm text-[#667085]">
            No comments yet. Be the first to share your thoughts!
          </p>
        )}
      </ul>
    </section>
  );
}
