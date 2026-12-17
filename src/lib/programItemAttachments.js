// Utilities for Program Item file attachments (media, PowerPoint, Word, Excel, PDF, etc.).
// Supports native `attachments` JSONB column on `class_updates` AND a transparent trailer
// fallback inside `content` so uploads work immediately even before running SQL migrations.

const ATTACHMENT_MARKER_PREFIX = "\n\n<!--ll-attachments:";
const ATTACHMENT_MARKER_SUFFIX = "-->";

const IMAGE_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "avif"]);
const VIDEO_EXTS = new Set(["mp4", "webm", "mov", "m4v", "ogv"]);
const AUDIO_EXTS = new Set(["mp3", "wav", "m4a", "ogg", "aac", "flac"]);
const OFFICE_EXTS = new Set(["ppt", "pptx", "doc", "docx", "xls", "xlsx"]);

export function getFileExtension(name = "") {
  const base = name.split("?")[0].split("#")[0];
  const idx = base.lastIndexOf(".");
  return idx === -1 ? "" : base.slice(idx + 1).toLowerCase();
}

export function classifyAttachment(att = {}) {
  const mime = (att.type || "").toLowerCase();
  const ext = getFileExtension(att.name || att.url || "");

  if (mime.startsWith("image/") && ext !== "svg") return "image";
  if (IMAGE_EXTS.has(ext)) return "image";
  if (mime.startsWith("video/") || VIDEO_EXTS.has(ext)) return "video";
  if (mime.startsWith("audio/") || AUDIO_EXTS.has(ext)) return "audio";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (
    OFFICE_EXTS.has(ext) ||
    mime.includes("presentationml") ||
    mime.includes("powerpoint") ||
    mime.includes("wordprocessingml") ||
    mime.includes("msword") ||
    mime.includes("spreadsheetml") ||
    mime.includes("ms-excel")
  ) {
    return "office";
  }
  return "other";
}

export function getAttachmentBadgeLabel(att = {}) {
  const ext = getFileExtension(att.name || att.url || "");
  if (["ppt", "pptx"].includes(ext)) return "PPTX";
  if (["doc", "docx"].includes(ext)) return "DOCX";
  if (["xls", "xlsx"].includes(ext)) return "XLSX";
  if (ext === "pdf") return "PDF";
  if (ext) return ext.slice(0, 5).toUpperCase();
  const kind = classifyAttachment(att);
  return kind === "other" ? "FILE" : kind.toUpperCase();
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function buildDownloadUrl(url, fileName) {
  if (!url) return "#";
  try {
    const u = new URL(url);
    u.searchParams.set("download", fileName || "");
    return u.toString();
  } catch {
    const sep = url.includes("?") ? "&" : "?";
    return `${url}${sep}download=${encodeURIComponent(fileName || "")}`;
  }
}

export function buildOfficeEmbedUrl(url) {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
}

export function buildOfficeTabUrl(url) {
  return `https://view.officeapps.live.com/op/view.aspx?src=${encodeURIComponent(url)}`;
}

export function sanitizeAttachmentsList(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((a) => a && typeof a.url === "string" && a.url.startsWith("https://"))
    .map((a) => ({
      url: a.url.trim(),
      name: typeof a.name === "string" && a.name.trim() ? a.name.trim() : "Attachment",
      type: typeof a.type === "string" ? a.type.trim() : "application/octet-stream",
      size: Number.isFinite(Number(a.size)) ? Number(a.size) : 0,
      path: typeof a.path === "string" ? a.path.trim() : "",
    }));
}

export function encodeAttachmentsInContent(content, attachments) {
  const cleanText = (content || "").trim();
  const cleanAtts = sanitizeAttachmentsList(attachments);
  if (cleanAtts.length === 0) return cleanText;
  // Base64url-encode JSON so `--` inside filenames can never prematurely close the comment marker.
  const b64 = Buffer.from(JSON.stringify(cleanAtts), "utf8").toString("base64url");
  return `${cleanText}${ATTACHMENT_MARKER_PREFIX}${b64}${ATTACHMENT_MARKER_SUFFIX}`;
}

export function normalizeProgramItemRow(row) {
  let content = row.content || "";
  let embeddedAttachments = [];

  const markerIdx = content.lastIndexOf(ATTACHMENT_MARKER_PREFIX);
  if (markerIdx !== -1 && content.endsWith(ATTACHMENT_MARKER_SUFFIX)) {
    const payload = content.slice(
      markerIdx + ATTACHMENT_MARKER_PREFIX.length,
      content.length - ATTACHMENT_MARKER_SUFFIX.length
    );
    try {
      let jsonStr;
      if (typeof Buffer !== "undefined") {
        jsonStr = Buffer.from(payload, "base64url").toString("utf8");
      } else {
        const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
        const bin = atob(b64);
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        jsonStr = new TextDecoder().decode(bytes);
      }
      embeddedAttachments = sanitizeAttachmentsList(JSON.parse(jsonStr));
      content = content.slice(0, markerIdx);
    } catch {
      // Leave content untouched if payload wasn't valid attachment metadata
    }
  }

  const columnAttachments = sanitizeAttachmentsList(row.attachments);
  const attachments = columnAttachments.length > 0 ? columnAttachments : embeddedAttachments;

  return {
    ...row,
    content,
    attachments,
  };
}
