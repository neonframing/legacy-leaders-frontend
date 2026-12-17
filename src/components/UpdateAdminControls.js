"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Film, Image as ImageIcon, Loader2, Music, Paperclip, Upload, X } from "lucide-react";
import {
  classifyAttachment,
  formatFileSize,
  getAttachmentBadgeLabel,
} from "@/lib/programItemAttachments";

const inputClass =
  "w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none";

const ACCEPT_FILES = [
  "image/*",
  "video/*",
  "audio/*",
  ".pdf",
  ".ppt",
  ".pptx",
  ".ppsx",
  ".key",
  ".odp",
  ".doc",
  ".docx",
  ".rtf",
  ".odt",
  ".pages",
  ".xls",
  ".xlsx",
  ".csv",
  ".ods",
  ".numbers",
  ".txt",
  ".md",
  ".zip",
].join(",");

function AttachmentTypeIcon({ att }) {
  const kind = classifyAttachment(att);
  if (kind === "image") return <ImageIcon size={16} className="text-[#D89B2B]" />;
  if (kind === "video") return <Film size={16} className="text-[#D89B2B]" />;
  if (kind === "audio") return <Music size={16} className="text-[#D89B2B]" />;
  return <FileText size={16} className="text-[#344059]" />;
}

async function uploadSingleAttachment(file) {
  // Step 1: Request an admin-authorized signed upload URL from the server.
  const signRes = await fetch("/api/updates/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      fileSize: file.size,
    }),
  });
  const signData = await signRes.json();
  if (!signRes.ok) {
    throw new Error(signData.error || `Could not upload ${file.name}.`);
  }

  // Step 2: Upload the file directly from the browser to Supabase Storage.
  const uploadForm = new FormData();
  uploadForm.append("cacheControl", "3600");
  uploadForm.append("", file);

  const putRes = await fetch(signData.signedUrl, {
    method: "PUT",
    headers: { "x-upsert": "false" },
    body: uploadForm,
  });

  if (putRes.ok) {
    return {
      url: signData.publicUrl,
      path: signData.path,
      name: file.name,
      type: file.type || "application/octet-stream",
      size: file.size,
    };
  }

  // Fallback to multipart server upload if direct signed PUT fails.
  const fallbackForm = new FormData();
  fallbackForm.append("file", file);
  const fbRes = await fetch("/api/updates/upload", {
    method: "POST",
    body: fallbackForm,
  });
  const fbData = await fbRes.json();
  if (!fbRes.ok) {
    throw new Error(fbData.error || `Failed to upload ${file.name}.`);
  }

  return {
    url: fbData.publicUrl,
    path: fbData.path,
    name: file.name,
    type: file.type || "application/octet-stream",
    size: file.size,
  };
}

export function UpdateForm({ audience, onSuccess }) {
  const router = useRouter();
  const fileInputRef = useRef(null);
  const [form, setForm] = useState({ kind: "update", title: "", content: "", eventDate: "" });
  const [attachments, setAttachments] = useState([]);
  const [uploadingFiles, setUploadingFiles] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const audienceLabel = audience === "fellow" ? "Fellows" : "Mentors";

  async function handleFilesSelected(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setError(null);
    const pendingIds = files.map((f) => ({
      id: `${f.name}-${Date.now()}-${Math.random()}`,
      name: f.name,
      size: f.size,
    }));
    setUploadingFiles((prev) => [...prev, ...pendingIds]);

    await Promise.all(
      files.map(async (file, idx) => {
        const pendingId = pendingIds[idx].id;
        try {
          const uploaded = await uploadSingleAttachment(file);
          setAttachments((prev) => [...prev, uploaded]);
        } catch (err) {
          setError(err.message || `Failed to upload ${file.name}.`);
        } finally {
          setUploadingFiles((prev) => prev.filter((p) => p.id !== pendingId));
        }
      })
    );
  }

  function removeAttachment(index) {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (uploadingFiles.length > 0) return;

    if (!form.title.trim()) {
      setError("Please enter a title.");
      return;
    }

    if (form.kind === "itinerary") {
      if (!form.eventDate) {
        setError("Please select a date.");
        return;
      }
    } else if (!form.content.trim() && attachments.length === 0) {
      setError("Please add details or attach at least one file.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          kind: form.kind,
          title: form.title,
          content: form.content,
          eventDate: form.kind === "itinerary" ? form.eventDate : null,
          attachments: form.kind === "update" ? attachments : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      setForm((p) => ({ ...p, title: "", content: "", eventDate: "" }));
      setAttachments([]);
      onSuccess?.();
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const isUploading = uploadingFiles.length > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4 border border-[#e7dfce] bg-[#fffdf8] p-6">
      <div>
        <h2 className="text-lg font-bold text-[#344059]">Add to {audienceLabel} Page (Admin)</h2>
        <p className="mt-0.5 text-xs text-[#667085]">
          {form.kind === "update"
            ? `Share program materials, updates, slides, documents, or media with ${audienceLabel.toLowerCase()}.`
            : `Add an important date visible only on the ${audienceLabel} page (main Google Calendar events appear automatically on both pages).`}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
        <select
          value={form.kind}
          onChange={(e) => {
            setForm((p) => ({ ...p, kind: e.target.value }));
            setError(null);
          }}
          className={inputClass}
        >
          <option value="update">Program Item</option>
          <option value="itinerary">Important Date ({audienceLabel} only)</option>
        </select>

        {form.kind === "itinerary" && (
          <input
            type="date"
            required
            value={form.eventDate}
            onChange={(e) => setForm((p) => ({ ...p, eventDate: e.target.value }))}
            className={inputClass}
          />
        )}
      </div>

      <input
        value={form.title}
        onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
        required
        placeholder={form.kind === "update" ? "Program item title" : "Event or deadline title"}
        className={inputClass}
      />

      <textarea
        value={form.content}
        onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
        rows={form.kind === "update" ? 5 : 4}
        placeholder={
          form.kind === "update"
            ? "Details, notes, or instructions (optional if attaching files)..."
            : "Time, location, or notes (optional)..."
        }
        className={inputClass}
      />

      {/* Multi-file Dropzone for Program Items */}
      {form.kind === "update" && (
        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#344059]">
            <Paperclip size={14} className="text-[#D89B2B]" />
            Attachments (Optional)
          </label>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-4 py-6 text-center transition-colors ${
              dragOver
                ? "border-[#D89B2B] bg-[#fdf6e8]"
                : "border-[#e7dfce] bg-white hover:border-[#D89B2B]/70"
            }`}
          >
            <Upload size={22} className="mb-2 text-[#D89B2B]" />
            <p className="text-sm font-medium text-[#344059]">
              Drag &amp; drop files here, or <span className="text-[#D89B2B] underline">browse</span>
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              PowerPoints (.pptx), Word docs (.docx), PDFs, spreadsheets, images, videos, or audio (up to 50MB each)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPT_FILES}
              className="hidden"
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {(attachments.length > 0 || uploadingFiles.length > 0) && (
            <ul className="mt-3 space-y-2">
              {attachments.map((att, idx) => (
                <li
                  key={`${att.url}-${idx}`}
                  className="flex items-center justify-between gap-3 border border-[#e7dfce] bg-white px-3 py-2.5 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AttachmentTypeIcon att={att} />
                    <span className="rounded-xs bg-[#f6f1e8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#344059]">
                      {getAttachmentBadgeLabel(att)}
                    </span>
                    <span className="truncate font-medium text-[#344059]">{att.name}</span>
                    {att.size > 0 && (
                      <span className="flex-shrink-0 text-xs text-[#667085]">
                        ({formatFileSize(att.size)})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeAttachment(idx)}
                    className="flex-shrink-0 p-1 text-[#667085] transition-colors hover:text-red-600"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}

              {uploadingFiles.map((u) => (
                <li
                  key={u.id}
                  className="flex items-center justify-between gap-3 border border-[#e7dfce] bg-white/70 px-3 py-2.5 text-sm text-[#667085]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Loader2 size={16} className="animate-spin text-[#D89B2B]" />
                    <span className="truncate">Uploading {u.name}...</span>
                    {u.size > 0 && (
                      <span className="flex-shrink-0 text-xs">({formatFileSize(u.size)})</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting || (form.kind === "update" && isUploading)}
        className="border border-[#D89B2B] bg-[#D89B2B] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#D89B2B] disabled:opacity-50"
      >
        {form.kind === "update" && isUploading
          ? "Uploading files..."
          : submitting
            ? "Posting..."
            : form.kind === "update"
              ? "Post Program Item"
              : "Post Important Date"}
      </button>
    </form>
  );
}

export function DeleteUpdateButton({ id }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    if (!window.confirm("Delete this item?")) return;
    setBusy(true);
    await fetch("/api/updates", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={busy}
      className="flex-shrink-0 text-xs font-semibold uppercase tracking-wider text-red-600 hover:underline disabled:opacity-50"
    >
      Delete
    </button>
  );
}
