"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, Link2, Loader2, Trash2, Upload } from "lucide-react";

export default function ImageDropzone({
  label,
  value,
  onChange,
  avatar = false,
  initials = "",
}) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [error, setError] = useState(null);

  async function uploadFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      setError("Please choose an image file (JPEG, PNG, WEBP, or GIF).");
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/blog/upload", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Upload failed.");
        return;
      }

      onChange(data.url);
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) uploadFile(file);
        e.target.value = "";
      }}
    />
  );

  if (avatar) {
    return (
      <div>
        {label && (
          <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
            {label}
          </label>
        )}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`mt-2 flex flex-col gap-4 border p-4 transition-colors sm:flex-row sm:items-center ${
            dragOver
              ? "border-[#D89B2B] bg-[#fdf6e8]"
              : "border-[#e7dfce] bg-white"
          }`}
        >
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="group relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-full border-2 border-[#D89B2B]/40 bg-[#f6f1e8] focus:outline-none"
            title="Click to upload profile photo"
          >
            {value ? (
              <img src={value} alt="Avatar preview" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-xl font-black uppercase tracking-wider text-[#344059]">
                {initials || <Camera size={22} className="text-[#667085]" />}
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-[#344059]/60 text-white opacity-0 transition-opacity group-hover:opacity-100">
              {uploading ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#344059] bg-[#344059] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:border-[#D89B2B] hover:bg-[#D89B2B] disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Upload size={13} />
                )}
                <span>{uploading ? "Uploading..." : value ? "Change Photo" : "Upload Photo"}</span>
              </button>

              {value && !uploading && (
                <button
                  type="button"
                  onClick={() => onChange("")}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#e7dfce] bg-[#fffdf8] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:border-red-300 hover:text-red-600"
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-[#667085]">
              Drag and drop an image or click to browse. JPEG, PNG, WEBP, or GIF up to 5MB.
            </p>
          </div>
          {fileInput}
        </div>
        {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div>
      {label && (
        <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
          {label}
        </label>
      )}

      {value ? (
        <div className="mt-2 border border-[#e7dfce] bg-white p-3">
          <div className="group relative aspect-[16/9] w-full overflow-hidden bg-[#f6f1e8]">
            <img src={value} alt="Cover preview" className="h-full w-full object-cover" />
            <div className="absolute inset-0 flex items-center justify-center gap-2.5 bg-[#344059]/60 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-white bg-white px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#344059] transition-colors hover:border-[#D89B2B] hover:bg-[#D89B2B] hover:text-white"
              >
                <Upload size={13} />
                <span>Replace Photo</span>
              </button>
              <button
                type="button"
                onClick={() => onChange("")}
                className="inline-flex cursor-pointer items-center gap-1 border border-white/80 bg-transparent px-3 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:border-red-500 hover:bg-red-600"
              >
                <Trash2 size={13} />
                <span>Remove</span>
              </button>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#667085]">
            <span>Cover photo ready</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="cursor-pointer font-semibold uppercase tracking-wider text-[#344059] hover:text-[#D89B2B]"
              >
                {uploading ? "Uploading..." : "Change"}
              </button>
              <button
                type="button"
                onClick={() => onChange("")}
                className="cursor-pointer font-semibold uppercase tracking-wider text-red-600 hover:underline"
              >
                Remove
              </button>
            </div>
          </div>
          {fileInput}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`${label ? "mt-2" : ""} flex cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-9 text-center transition-colors ${
            dragOver
              ? "border-[#D89B2B] bg-[#fdf6e8]"
              : "border-[#e7dfce] bg-white hover:border-[#D89B2B]/60"
          }`}
        >
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#f6f1e8] text-[#D89B2B]">
            {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}
          </div>
          <p className="text-sm font-semibold text-[#344059]">
            {uploading ? "Uploading cover photo..." : "Drag & drop a cover photo, or click to browse"}
          </p>
          <p className="mt-1 text-xs text-[#667085]">
            Recommended 16:9 landscape &middot; JPEG, PNG, WEBP, or GIF up to 5MB
          </p>
          {fileInput}
        </div>
      )}

      {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}

      <div className="mt-2">
        {!showUrlInput && !value ? (
          <button
            type="button"
            onClick={() => setShowUrlInput(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:text-[#D89B2B]"
          >
            <Link2 size={12} />
            <span>Or paste an image URL</span>
          </button>
        ) : showUrlInput ? (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              className="w-full border border-[#e7dfce] bg-white p-2.5 text-xs text-[#344059] focus:border-[#D89B2B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowUrlInput(false)}
              className="shrink-0 cursor-pointer border border-[#e7dfce] bg-white px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#667085] hover:text-[#344059]"
            >
              Done
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
