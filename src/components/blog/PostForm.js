"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Link2, PenLine } from "lucide-react";
import ImageDropzone from "@/components/blog/ImageDropzone";
import RichTextWithLinks from "@/components/RichTextWithLinks";

function ensureUrlProtocol(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return `mailto:${trimmed}`;
  return `https://${trimmed}`;
}

export default function PostForm({ initialPost = null }) {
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

  function handleChange(e) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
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
    setLinkText(selected);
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
      setError("Title and content are required.");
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

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-4">
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Title</label>
        <input
          name="title"
          value={form.title}
          onChange={handleChange}
          required
          className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Excerpt</label>
        <input
          name="excerpt"
          value={form.excerpt}
          onChange={handleChange}
          placeholder="A short summary of your post"
          className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
        />
      </div>
      <ImageDropzone label="Cover Image" value={form.coverImageUrl} onChange={handleCoverImageChange} />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="block text-sm font-semibold text-[#344059]">Content</label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openLinkInserter}
              className="inline-flex items-center gap-1.5 border border-[#e7dfce] bg-[#fffdf8] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:border-[#D89B2B] hover:text-[#D89B2B]"
              title="Insert hyperlink (Cmd/Ctrl + K)"
            >
              <Link2 size={14} className="text-[#D89B2B]" />
              <span>Insert Link</span>
            </button>
            <button
              type="button"
              onClick={() => setMode((m) => (m === "write" ? "preview" : "write"))}
              className="inline-flex items-center gap-1.5 border border-[#e7dfce] bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:border-[#344059]"
            >
              {mode === "write" ? (
                <>
                  <Eye size={14} />
                  <span>Preview</span>
                </>
              ) : (
                <>
                  <PenLine size={14} />
                  <span>Write</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showLinkBox && (
          <div className="mt-2 space-y-3 border border-[#D89B2B]/50 bg-[#fffdf8] p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#344059]">Add Hyperlink</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#667085]">Text to display</label>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="e.g. Register here"
                  className="mt-1 w-full border border-[#e7dfce] bg-white p-2.5 text-sm focus:border-[#D89B2B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085]">Link URL</label>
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
                  className="mt-1 w-full border border-[#e7dfce] bg-white p-2.5 text-sm focus:border-[#D89B2B] focus:outline-none"
                />
              </div>
            </div>
            {linkError && <p className="text-xs text-red-600">{linkError}</p>}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleInsertLink}
                className="border border-[#D89B2B] bg-[#D89B2B] px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-transparent hover:text-[#D89B2B]"
              >
                Insert
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLinkBox(false);
                  setLinkError(null);
                }}
                className="border border-[#e7dfce] bg-white px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#344059]"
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
            required
            rows={12}
            className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
          />
        ) : (
          <div className="mt-1.5 min-h-[260px] whitespace-pre-wrap border border-[#e7dfce] bg-[#fffdf8] p-4 text-sm leading-relaxed text-[#344059]">
            {form.content.trim() ? (
              <RichTextWithLinks text={form.content} />
            ) : (
              <span className="text-[#667085]">Nothing to preview yet. Switch back to Write to add content.</span>
            )}
          </div>
        )}
        <p className="mt-1 text-xs text-[#667085]">
          Tip: Highlight words and click <strong>Insert Link</strong> (or paste any URL directly) to create a clickable link.
        </p>
      </div>
      {error && (
        <p className="text-sm text-red-600">
          {error}{" "}
          {error.includes("profile") && (
            <Link href="/blog/profile/edit" className="underline">
              Set up your profile
            </Link>
          )}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="cursor-pointer border border-[#D89B2B] bg-[#D89B2B] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#D89B2B] disabled:opacity-50"
        >
          {isEditing
            ? submitting
              ? "Saving..."
              : "Save Changes"
            : submitting
              ? "Publishing..."
              : "Publish Post"}
        </button>
        {isEditing && initialPost?.slug && (
          <Link
            href={`/blog/${encodeURIComponent(initialPost.slug)}`}
            className="border border-[#344059] bg-transparent px-6 py-3 text-sm font-semibold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
          >
            Cancel
          </Link>
        )}
      </div>
    </form>
  );
}
