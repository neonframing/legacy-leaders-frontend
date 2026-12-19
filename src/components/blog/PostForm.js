"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Eye, Image as ImageIcon, Link2, Loader2, PenLine, Sparkles } from "lucide-react";
import ImageDropzone from "@/components/blog/ImageDropzone";
import RichTextWithLinks from "@/components/RichTextWithLinks";

const EXCERPT_MAX_LENGTH = 220;

function ensureUrlProtocol(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return `https://${trimmed}`;
}

function getInitials(name) {
  const source = (name || "").trim();
  if (!source) return "LL";
  const parts = source.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export default function PostForm({ initialPost = null, authorProfile = null }) {
  const router = useRouter();
  const isEditing = Boolean(initialPost?.id);
  const textareaRef = useRef(null);
  const selectionRef = useRef({ start: 0, end: 0 });

  const [form, setForm] = useState({
    title: initialPost?.title ?? "",
    excerpt: initialPost?.excerpt ?? "",
    content: initialPost?.content ?? "",
    coverImageUrl: initialPost?.cover_image_url ?? "",
  });
  const [mode, setMode] = useState("write"); // "write" | "preview"
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const { wordCount, readMinutes } = useMemo(() => {
    const trimmed = form.content.trim();
    if (!trimmed) return { wordCount: 0, readMinutes: 1 };
    const words = trimmed.split(/\s+/).length;
    return { wordCount: words, readMinutes: Math.max(1, Math.ceil(words / 200)) };
  }, [form.content]);

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (error) setError(null);
  }

  function handleCoverImageChange(url) {
    setForm((prev) => ({ ...prev, coverImageUrl: url }));
  }

  function openLinkInserter() {
    setMode("write");
    const el = textareaRef.current;
    const start = el ? el.selectionStart : form.content.length;
    const end = el ? el.selectionEnd : form.content.length;
    selectionRef.current = { start, end };
    const selected = form.content.slice(start, end);
    setLinkText(selected.trim());
    setLinkUrl("");
    setLinkError(null);
    setShowLinkBox(true);
  }

  function handleInsertLink() {
    const normalizedUrl = ensureUrlProtocol(linkUrl);
    if (!normalizedUrl) {
      setLinkError("Please enter a URL (e.g. https://example.com).");
      return;
    }
    let finalUrl = normalizedUrl;
    try {
      const parsed = new URL(normalizedUrl);
      if (!["http:", "https:", "mailto:"].includes(parsed.protocol)) {
        setLinkError("Only http://, https://, or email links are supported.");
        return;
      }
      finalUrl = parsed.protocol === "mailto:" ? normalizedUrl : parsed.toString();
    } catch {
      setLinkError("Please enter a valid URL.");
      return;
    }

    const label = linkText.trim() || finalUrl.replace(/^mailto:/i, "");
    const { start, end } = selectionRef.current;
    const selectedSlice = form.content.slice(start, end);
    const leadingWs = selectedSlice ? (selectedSlice.match(/^\s+/)?.[0] ?? "") : "";
    const trailingWs =
      selectedSlice && selectedSlice.trim() ? (selectedSlice.match(/\s+$/)?.[0] ?? "") : "";
    const snippet = `${leadingWs}[${label}](${finalUrl})${trailingWs}`;

    setForm((prev) => {
      const before = prev.content.slice(0, start);
      const after = prev.content.slice(end);
      return { ...prev, content: `${before}${snippet}${after}` };
    });

    setShowLinkBox(false);
    setLinkText("");
    setLinkUrl("");
    setLinkError(null);

    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        const cursor = start + snippet.length;
        el.setSelectionRange(cursor, cursor);
      }
    });
  }

  function handleTextareaKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openLinkInserter();
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      setError("Title and story content are required.");
      return;
    }
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/blog/posts", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEditing ? { id: initialPost.id, ...form } : form),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }

      router.push(`/blog/${encodeURIComponent(data.post.slug)}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const cancelHref =
    isEditing && initialPost?.slug ? `/blog/${encodeURIComponent(initialPost.slug)}` : "/blog";
  const authorName = authorProfile?.display_name || "You";
  const authorRole = authorProfile?.role || "fellow";
  const authorInitials = getInitials(authorName);
  const autoExcerpt =
    form.excerpt.trim() ||
    (form.content.trim()
      ? `${form.content.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim().slice(0, 140)}${
          form.content.trim().length > 140 ? "..." : ""
        }`
      : "");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* --- 1. HEADLINE & SUMMARY --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-5 border-b border-[#e7dfce] pb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              01 &middot; Headline
            </p>
            <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
              Title &amp; Summary
            </h2>
          </div>

          <div className="space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                Post Title *
              </label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                required
                placeholder="e.g. Takeaways From Our Fall Leadership Retreat"
                className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3.5 text-base font-bold text-[#344059] placeholder:font-normal focus:border-[#D89B2B] focus:outline-none sm:text-lg"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                  Short Summary (Excerpt)
                </label>
                <span className="font-mono text-xs text-[#667085]">
                  {form.excerpt.length} / {EXCERPT_MAX_LENGTH}
                </span>
              </div>
              <textarea
                name="excerpt"
                value={form.excerpt}
                onChange={handleChange}
                maxLength={EXCERPT_MAX_LENGTH}
                rows={2}
                placeholder="Optional one- or two-sentence teaser shown on the blog feed..."
                className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm leading-relaxed text-[#344059] focus:border-[#D89B2B] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* --- 2. COVER IMAGE --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-5 border-b border-[#e7dfce] pb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              02 &middot; Visual
            </p>
            <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
              Cover Photo
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Optional &mdash; adds a featured banner to your post card and article header.
            </p>
          </div>

          <ImageDropzone value={form.coverImageUrl} onChange={handleCoverImageChange} />
        </section>

        {/* --- 3. STORY BODY --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#e7dfce] pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                03 &middot; Story
              </p>
              <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
                Article Content *
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openLinkInserter}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#e7dfce] bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#344059] transition-colors hover:border-[#D89B2B] hover:text-[#D89B2B]"
                title="Insert hyperlink (Cmd/Ctrl + K)"
              >
                <Link2 size={14} className="text-[#D89B2B]" />
                <span>Insert Link</span>
              </button>

              <div className="inline-flex border border-[#e7dfce] bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setMode("write")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${
                    mode === "write"
                      ? "bg-[#344059] text-white"
                      : "text-[#667085] hover:text-[#344059]"
                  }`}
                >
                  <PenLine size={13} />
                  <span>Write</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("preview")}
                  className={`inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 text-xs font-bold uppercase tracking-wider transition-colors ${
                    mode === "preview"
                      ? "bg-[#344059] text-white"
                      : "text-[#667085] hover:text-[#344059]"
                  }`}
                >
                  <Eye size={13} />
                  <span>Preview</span>
                </button>
              </div>
            </div>
          </div>

          {showLinkBox && (
            <div className="mb-4 space-y-3 border border-[#D89B2B]/60 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase tracking-wider text-[#344059]">
                Insert Hyperlink
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#667085]">
                    Text to display
                  </label>
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="e.g. Register here"
                    className="mt-1 w-full border border-[#e7dfce] bg-[#fffdf8] p-2.5 text-sm focus:border-[#D89B2B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085]">
                    Destination URL
                  </label>
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => {
                      setLinkUrl(e.target.value);
                      setLinkError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleInsertLink();
                      }
                    }}
                    placeholder="https://example.com"
                    autoFocus
                    className="mt-1 w-full border border-[#e7dfce] bg-[#fffdf8] p-2.5 text-sm focus:border-[#D89B2B] focus:outline-none"
                  />
                </div>
              </div>
              {linkError && <p className="text-xs font-medium text-red-600">{linkError}</p>}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleInsertLink}
                  className="cursor-pointer border border-[#D89B2B] bg-[#D89B2B] px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-[#344059] hover:bg-[#344059]"
                >
                  Insert Link
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkBox(false);
                    setLinkError(null);
                  }}
                  className="cursor-pointer border border-[#e7dfce] bg-white px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#344059]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {mode === "write" ? (
            <textarea
              ref={textareaRef}
              name="content"
              value={form.content}
              onChange={handleChange}
              onKeyDown={handleTextareaKeyDown}
              rows={14}
              placeholder="Write your reflection, takeaways, or story here..."
              className="w-full border border-[#e7dfce] bg-white p-4 text-[15px] leading-[1.8] text-[#344059] focus:border-[#D89B2B] focus:outline-none"
            />
          ) : (
            <div className="min-h-[320px] whitespace-pre-wrap border border-[#e7dfce] bg-white p-5 text-[15px] leading-[1.85] text-[#344059]">
              {form.content.trim() ? (
                <RichTextWithLinks text={form.content} />
              ) : (
                <span className="italic text-[#667085]">
                  Nothing to preview yet. Switch back to Write to start drafting your post.
                </span>
              )}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
            <span>
              Tip: Highlight text and press <strong className="text-[#344059]">⌘K / Ctrl+K</strong>{" "}
              (or click <strong className="text-[#344059]">Insert Link</strong>) to add a link.
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Clock size={12} className="text-[#D89B2B]" />
              <span>
                {wordCount} {wordCount === 1 ? "word" : "words"} &middot; {readMinutes} min read
              </span>
            </span>
          </div>
        </section>

        {error && (
          <div className="border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}{" "}
            {error.includes("profile") && (
              <Link href="/blog/profile/edit" className="font-bold !underline">
                Set up your profile
              </Link>
            )}
          </div>
        )}

        {/* --- SUBMIT BAR --- */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-7 py-3.5 text-xs font-bold uppercase tracking-widest text-white transition-all hover:border-[#344059] hover:bg-[#344059] disabled:opacity-50"
          >
            {submitting && <Loader2 size={15} className="animate-spin" />}
            <span>
              {isEditing
                ? submitting
                  ? "Saving Changes..."
                  : "Save Changes"
                : submitting
                  ? "Publishing..."
                  : "Publish Post"}
            </span>
          </button>

          <Link
            href={cancelHref}
            className="border border-[#344059] bg-transparent px-6 py-3.5 text-xs font-bold uppercase tracking-widest !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* --- STICKY LIVE CARD PREVIEW & WRITING TIPS --- */}
      <aside className="space-y-4 lg:sticky lg:top-28">
        <div className="border border-[#e7dfce] border-t-4 border-t-[#D89B2B] bg-[#fffdf8] p-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
            Feed Card Preview
          </p>

          <div className="mt-3.5 border border-[#e7dfce] bg-white p-4">
            {form.coverImageUrl ? (
              <div className="mb-3.5 aspect-[16/10] w-full overflow-hidden bg-[#f6f1e8]">
                <img
                  src={form.coverImageUrl}
                  alt="Cover preview"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="mb-3.5 flex aspect-[16/10] w-full flex-col items-center justify-center border border-dashed border-[#e7dfce] bg-[#f6f1e8]/60 text-[#667085]">
                <ImageIcon size={20} className="text-[#D89B2B]/70" />
                <span className="mt-1 text-[11px] uppercase tracking-wider">Optional Cover</span>
              </div>
            )}

            <h3 className="line-clamp-2 text-base font-bold leading-snug text-[#344059]">
              {form.title.trim() || "Your Post Headline"}
            </h3>

            <p
              className={`mt-1.5 line-clamp-3 text-xs leading-relaxed ${
                autoExcerpt ? "text-[#667085]" : "italic text-[#667085]/70"
              }`}
            >
              {autoExcerpt || "Your summary or opening lines will appear here on the blog feed."}
            </p>

            <div className="mt-4 flex items-center gap-2 border-t border-[#e7dfce] pt-3 text-[11px] uppercase tracking-wider text-[#667085]">
              {authorProfile?.avatar_url ? (
                <img
                  src={authorProfile.avatar_url}
                  alt={authorName}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#f6f1e8] text-[9px] font-black text-[#344059]">
                  {authorInitials}
                </span>
              )}
              <span className="truncate font-semibold text-[#344059]">{authorName}</span>
              <span>&middot;</span>
              <span className="capitalize">{authorRole}</span>
            </div>
          </div>
        </div>

        <div className="border border-[#e7dfce] bg-white p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#344059]">
            <Sparkles size={13} className="text-[#D89B2B]" />
            <span>Writing Prompts</span>
          </p>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#667085]">
            <li>&bull; Share one concrete lesson from a mentor session, workshop, or retreat.</li>
            <li>&bull; Break longer reflections into short paragraphs or numbered takeaways.</li>
            <li>&bull; Paste any full URL or use Insert Link to credit resources and events.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
