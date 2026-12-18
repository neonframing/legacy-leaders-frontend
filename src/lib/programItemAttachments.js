// Utilities for Program Item file attachments (media, PowerPoint, Word, Excel, PDF, etc.)
// and custom drag-and-drop ordering (`sort_order`).
// Supports native `attachments` / `sort_order` columns on `class_updates` AND transparent
// trailer fallbacks inside `content` so uploads and reordering work immediately even before
// running SQL migrations.

const ATTACHMENT_MARKER_PREFIX = "\n\n<!--ll-attachments:";
const ORDER_MARKER_PREFIX = "\n\n<!--ll-order:";
const MARKER_SUFFIX = "-->";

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

function decodeBase64UrlUtf8(payload) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(payload, "base64url").toString("utf8");
  }
  const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function parseContentTrailers(rawContent = "") {
  let content = rawContent || "";
  let embeddedAttachments = [];
  let embeddedSortOrder = null;

  for (let pass = 0; pass < 4 && content.endsWith(MARKER_SUFFIX); pass++) {
    const attIdx = content.lastIndexOf(ATTACHMENT_MARKER_PREFIX);
    const ordIdx = content.lastIndexOf(ORDER_MARKER_PREFIX);

    if (attIdx === -1 && ordIdx === -1) break;

    if (ordIdx > attIdx) {
      const payload = content.slice(
        ordIdx + ORDER_MARKER_PREFIX.length,
        content.length - MARKER_SUFFIX.length
      );
      if (/^-?\d+$/.test(payload)) {
        if (embeddedSortOrder === null) {
          embeddedSortOrder = Number.parseInt(payload, 10);
        }
        content = content.slice(0, ordIdx);
        continue;
      }
      break;
    }

    const payload = content.slice(
      attIdx + ATTACHMENT_MARKER_PREFIX.length,
      content.length - MARKER_SUFFIX.length
    );
    if (payload.includes(MARKER_SUFFIX)) break;
    try {
      const jsonStr = decodeBase64UrlUtf8(payload);
      embeddedAttachments = sanitizeAttachmentsList(JSON.parse(jsonStr));
      content = content.slice(0, attIdx);
    } catch {
      break;
    }
  }

  return { content, embeddedAttachments, embeddedSortOrder };
}

export function encodeProgramItemFallbackContent(
  rawContent,
  { attachments = [], sortOrder = null } = {}
) {
  const { content: stripped } = parseContentTrailers(rawContent || "");
  let out = stripped.trim();

  const cleanAtts = sanitizeAttachmentsList(attachments);
  if (cleanAtts.length > 0) {
    const b64 = Buffer.from(JSON.stringify(cleanAtts), "utf8").toString("base64url");
    out = `${out}${ATTACHMENT_MARKER_PREFIX}${b64}${MARKER_SUFFIX}`;
  }

  if (typeof sortOrder === "number" && Number.isFinite(sortOrder)) {
    out = `${out}${ORDER_MARKER_PREFIX}${Math.trunc(sortOrder)}${MARKER_SUFFIX}`;
  }

  return out;
}

export function encodeAttachmentsInContent(content, attachments) {
  return encodeProgramItemFallbackContent(content, { attachments, sortOrder: null });
}

export function normalizeProgramItemRow(row) {
  const { content, embeddedAttachments, embeddedSortOrder } = parseContentTrailers(
    row.content || ""
  );

  const columnAttachments = sanitizeAttachmentsList(row.attachments);
  const attachments = columnAttachments.length > 0 ? columnAttachments : embeddedAttachments;

  const columnSortOrder =
    typeof row.sort_order === "number" && Number.isFinite(row.sort_order)
      ? row.sort_order
      : null;
  const sort_order = columnSortOrder !== null ? columnSortOrder : embeddedSortOrder;

  return {
    ...row,
    content,
    attachments,
    sort_order,
  };
}

export function compareProgramItems(a, b) {
  const aHas = typeof a?.sort_order === "number" && Number.isFinite(a.sort_order);
  const bHas = typeof b?.sort_order === "number" && Number.isFinite(b.sort_order);
  if (aHas && bHas && a.sort_order !== b.sort_order) {
    return a.sort_order - b.sort_order;
  }
  if (!aHas && bHas) return -1;
  if (aHas && !bHas) return 1;
  return (b?.created_at || "").localeCompare(a?.created_at || "");
}
