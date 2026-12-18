"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Film,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Music,
  PenLine,
  Plus,
  Presentation,
  Search,
  X,
} from "lucide-react";
import { UpdateForm, DeleteUpdateButton } from "@/components/UpdateAdminControls";
import RichTextWithLinks from "@/components/RichTextWithLinks";
import {
  buildDownloadUrl,
  buildOfficeEmbedUrl,
  buildOfficeTabUrl,
  classifyAttachment,
  formatFileSize,
  getAttachmentBadgeLabel,
  getFileExtension,
} from "@/lib/programItemAttachments";

const IMPORTANT_DATES_PER_PAGE = 5;
const PAST_DATES_PER_PAGE = 5;
const PROGRAM_ITEMS_PER_PAGE = 5;

// Fixed locale and UTC so server and client render identical text for YYYY-MM-DD dates.
const fmt = (opts) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts });
const parseDay = (s) => new Date(`${s}T00:00:00Z`);

function PaginationControls({ page, totalItems, pageSize, onPageChange, compact = false }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const safePage = Math.min(page, totalPages);

  return (
    <nav
      aria-label="Pagination"
      className={`flex items-center justify-between gap-2 border border-[#e7dfce] bg-[#fffdf8] ${
        compact ? "mt-3 px-3 py-2" : "mt-4 px-4 py-2.5"
      }`}
    >
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, safePage - 1))}
        disabled={safePage <= 1}
        className="inline-flex items-center gap-1 border border-[#344059] px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#344059]"
      >
        <ChevronLeft size={14} />
        <span>Prev</span>
      </button>

      <div className="text-center text-xs text-[#667085]">
        <span className="font-bold text-[#344059]">
          Page {safePage} of {totalPages}
        </span>
      </div>

      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        disabled={safePage >= totalPages}
        className="inline-flex items-center gap-1 border border-[#344059] px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#344059]"
      >
        <span>Next</span>
        <ChevronRight size={14} />
      </button>
    </nav>
  );
}

function ExpandableText({ text, lines = 3 }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 160 || text.split("\n").length > lines;
  const clamp = lines === 2 ? "line-clamp-2" : "line-clamp-3";
  return (
    <div>
      <p className={`whitespace-pre-wrap text-sm leading-relaxed ${open ? "" : clamp}`}>
        <RichTextWithLinks text={text} />
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-1 text-xs font-semibold uppercase tracking-wider text-[#D89B2B] hover:underline"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

function FileKindIcon({ att, size = 18 }) {
  const ext = getFileExtension(att.name || att.url || "");
  const kind = classifyAttachment(att);
  if (["ppt", "pptx", "key", "odp"].includes(ext)) {
    return <Presentation size={size} className="flex-shrink-0 text-[#D89B2B]" />;
  }
  if (["xls", "xlsx", "csv", "ods", "numbers"].includes(ext)) {
    return <FileSpreadsheet size={size} className="flex-shrink-0 text-[#217346]" />;
  }
  if (kind === "image") return <ImageIcon size={size} className="flex-shrink-0 text-[#D89B2B]" />;
  if (kind === "video") return <Film size={size} className="flex-shrink-0 text-[#D89B2B]" />;
  if (kind === "audio") return <Music size={size} className="flex-shrink-0 text-[#D89B2B]" />;
  return <FileText size={size} className="flex-shrink-0 text-[#344059]" />;
}

function canPreviewInModal(att) {
  const kind = classifyAttachment(att);
  return kind === "image" || kind === "video" || kind === "audio" || kind === "pdf" || kind === "office";
}

function AttachmentPreviewModal({ att, onClose }) {
  useEffect(() => {
    function handleKey(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!att) return null;

  const kind = classifyAttachment(att);
  const downloadUrl = buildDownloadUrl(att.url, att.name);
  const openTabUrl = kind === "office" ? buildOfficeTabUrl(att.url) : att.url;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={att.name}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e7dfce] bg-[#fffdf8] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <FileKindIcon att={att} size={18} />
            <span className="rounded-xs bg-[#f6f1e8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#344059]">
              {getAttachmentBadgeLabel(att)}
            </span>
            <span className="truncate text-sm font-bold text-[#344059]">{att.name}</span>
            {att.size > 0 && (
              <span className="hidden text-xs text-[#667085] sm:inline">
                ({formatFileSize(att.size)})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <a
              href={openTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#344059] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white"
            >
              <ExternalLink size={13} />
              <span className="hidden sm:inline">Open in Tab</span>
            </a>
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1.5 border border-[#D89B2B] bg-[#D89B2B] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-transparent hover:text-[#D89B2B]"
            >
              <Download size={13} />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="ml-1 p-1.5 text-[#344059] transition-colors hover:bg-gray-100"
              aria-label="Close preview"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-auto bg-[#f6f1e8]">
          {kind === "image" && (
            <div className="flex min-h-[50vh] items-center justify-center p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={att.url}
                alt={att.name}
                className="max-h-[78vh] max-w-full object-contain shadow-sm"
              />
            </div>
          )}

          {kind === "video" && (
            <div className="flex min-h-[50vh] items-center justify-center bg-black p-4">
              <video src={att.url} controls autoPlay className="max-h-[78vh] w-full" />
            </div>
          )}

          {kind === "audio" && (
            <div className="flex min-h-[30vh] flex-col items-center justify-center gap-4 p-8">
              <Music size={40} className="text-[#D89B2B]" />
              <p className="text-sm font-semibold text-[#344059]">{att.name}</p>
              <audio src={att.url} controls autoPlay className="w-full max-w-md" />
            </div>
          )}

          {kind === "pdf" && (
            <iframe
              src={att.url}
              title={att.name}
              className="h-[78vh] w-full border-0 bg-white"
            />
          )}

          {kind === "office" && (
            <iframe
              src={buildOfficeEmbedUrl(att.url)}
              title={att.name}
              className="h-[78vh] w-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ImportantDateItem({
  item,
  audience,
  isAdmin,
  muted,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onSaved,
}) {
  if (isEditing && isAdmin && item.is_manual) {
    return (
      <UpdateForm
        key={item.id}
        audience={audience}
        initialItem={item}
        onSuccess={onSaved}
        onCancel={onCancelEdit}
        compact
      />
    );
  }

  const d = parseDay(item.event_date);
  const audienceBadge = audience === "fellow" ? "Fellows Only" : "Mentors Only";

  return (
    <article className={`flex gap-4 border border-[#e7dfce] bg-[#fffdf8] p-4 ${muted ? "opacity-70" : ""}`}>
      <div className="flex h-16 w-14 flex-shrink-0 flex-col items-center justify-center bg-[#344059] text-white">
        <span className="text-[10px] font-semibold uppercase tracking-widest">
          {fmt({ month: "short" }).format(d)}
        </span>
        <span className="text-2xl font-black leading-none">{fmt({ day: "numeric" }).format(d)}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="break-words font-bold leading-snug">{item.title}</h3>
          {isAdmin && item.is_manual && (
            <div className="flex flex-shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={onStartEdit}
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:text-[#D89B2B] hover:underline"
              >
                <PenLine size={12} />
                <span>Edit</span>
              </button>
              <DeleteUpdateButton id={item.id} />
            </div>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-xs uppercase tracking-wider text-[#667085]">
            {fmt({ weekday: "long" }).format(d)}
            {item.time_label ? ` · ${item.time_label}` : ""}
          </p>
          {item.is_manual ? (
            <span className="rounded-xs bg-[#f6f1e8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#D89B2B]">
              {audienceBadge}
            </span>
          ) : isAdmin ? (
            <span
              title="Synced automatically from Google Calendar — edit this event in Google Calendar"
              className="rounded-xs bg-[#eef2f6] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#667085]"
            >
              Google Calendar
            </span>
          ) : null}
        </div>
        {item.location && (
          <p className="mt-1 flex items-start gap-1 text-xs text-[#667085]">
            <MapPin size={13} className="mt-0.5 flex-shrink-0 text-[#D89B2B]" />
            <span className="break-words">{item.location}</span>
          </p>
        )}
        {item.content && (
          <div className="mt-2">
            <ExpandableText text={item.content} lines={2} />
          </div>
        )}
      </div>
    </article>
  );
}

function ProgramItemAttachments({ attachments, onPreview }) {
  if (!attachments || attachments.length === 0) return null;

  const images = attachments.filter((a) => classifyAttachment(a) === "image");
  const videos = attachments.filter((a) => classifyAttachment(a) === "video");
  const audios = attachments.filter((a) => classifyAttachment(a) === "audio");
  const files = attachments.filter((a) => {
    const k = classifyAttachment(a);
    return k !== "image" && k !== "video" && k !== "audio";
  });

  return (
    <div className="mt-4 space-y-4">
      {/* Inline Image Previews */}
      {images.length > 0 && (
        <div className={`grid gap-3 ${images.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
          {images.map((att, idx) => (
            <div
              key={`${att.url}-${idx}`}
              className="overflow-hidden border border-[#e7dfce] bg-white"
            >
              <button
                type="button"
                onClick={() => onPreview(att)}
                className="group relative flex aspect-[16/10] w-full cursor-pointer items-center justify-center overflow-hidden bg-[#f6f1e8]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={att.url}
                  alt={att.name}
                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                  loading="lazy"
                />
              </button>
              <div className="flex items-center justify-between gap-2 border-t border-[#e7dfce] px-3 py-2">
                <span className="truncate text-xs font-medium text-[#344059]">{att.name}</span>
                <div className="flex flex-shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onPreview(att)}
                    className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#344059] hover:text-[#D89B2B]"
                  >
                    <Eye size={13} /> View
                  </button>
                  <a
                    href={buildDownloadUrl(att.url, att.name)}
                    className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#D89B2B] hover:underline"
                  >
                    <Download size={13} /> Download
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inline Video Players */}
      {videos.map((att, idx) => (
        <div key={`${att.url}-${idx}`} className="overflow-hidden border border-[#e7dfce] bg-white">
          <video
            src={att.url}
            controls
            preload="metadata"
            className="max-h-[400px] w-full bg-black"
          />
          <div className="flex items-center justify-between gap-2 border-t border-[#e7dfce] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Film size={15} className="flex-shrink-0 text-[#D89B2B]" />
              <span className="truncate text-xs font-medium text-[#344059]">{att.name}</span>
              {att.size > 0 && (
                <span className="flex-shrink-0 text-xs text-[#667085]">
                  ({formatFileSize(att.size)})
                </span>
              )}
            </div>
            <div className="flex flex-shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => onPreview(att)}
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#344059] hover:text-[#D89B2B]"
              >
                <Eye size={13} /> View
              </button>
              <a
                href={buildDownloadUrl(att.url, att.name)}
                className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#D89B2B] hover:underline"
              >
                <Download size={13} /> Download
              </a>
            </div>
          </div>
        </div>
      ))}

      {/* Inline Audio Players */}
      {audios.map((att, idx) => (
        <div key={`${att.url}-${idx}`} className="border border-[#e7dfce] bg-white p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Music size={15} className="flex-shrink-0 text-[#D89B2B]" />
              <span className="truncate text-xs font-medium text-[#344059]">{att.name}</span>
              {att.size > 0 && (
                <span className="flex-shrink-0 text-xs text-[#667085]">
                  ({formatFileSize(att.size)})
                </span>
              )}
            </div>
            <a
              href={buildDownloadUrl(att.url, att.name)}
              className="inline-flex flex-shrink-0 items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#D89B2B] hover:underline"
            >
              <Download size={13} /> Download
            </a>
          </div>
          <audio src={att.url} controls preload="metadata" className="w-full" />
        </div>
      ))}

      {/* Document & File Attachments (PowerPoint, Word, Excel, PDF, etc.) */}
      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((att, idx) => {
            const previewable = canPreviewInModal(att);
            return (
              <div
                key={`${att.url}-${idx}`}
                className="flex flex-col gap-3 border border-[#e7dfce] bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileKindIcon att={att} size={18} />
                  <span className="rounded-xs bg-[#f6f1e8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#344059]">
                    {getAttachmentBadgeLabel(att)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#344059]">{att.name}</p>
                    {att.size > 0 && (
                      <p className="text-xs text-[#667085]">{formatFileSize(att.size)}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-shrink-0 items-center gap-2">
                  {previewable ? (
                    <button
                      type="button"
                      onClick={() => onPreview(att)}
                      className="inline-flex items-center gap-1.5 border border-[#344059] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white"
                    >
                      <Eye size={13} />
                      <span>View</span>
                    </button>
                  ) : (
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 border border-[#344059] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white"
                    >
                      <ExternalLink size={13} />
                      <span>View</span>
                    </a>
                  )}
                  <a
                    href={buildDownloadUrl(att.url, att.name)}
                    className="inline-flex items-center gap-1.5 border border-[#D89B2B] bg-[#D89B2B] px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-transparent hover:text-[#D89B2B]"
                  >
                    <Download size={13} />
                    <span>Download</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function UpdateItem({
  item,
  audience,
  isAdmin,
  onPreview,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onSaved,
  canReorder,
  isFirst,
  isLast,
  isDragging,
  isDragArmed,
  onArmDrag,
  onDisarmDrag,
  onDragStart,
  onDragOver,
  onDragEnd,
  onGripTouchStart,
  onGripTouchMove,
  onGripTouchEnd,
  onMoveUp,
  onMoveDown,
}) {
  if (isEditing && isAdmin) {
    return (
      <UpdateForm
        key={item.id}
        audience={audience}
        initialItem={item}
        onSuccess={onSaved}
        onCancel={onCancelEdit}
      />
    );
  }

  return (
    <article
      data-program-item-id={item.id}
      draggable={Boolean(canReorder && isDragArmed)}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      className={`border bg-[#fffdf8] p-5 transition-all sm:p-6 ${
        isDragging
          ? "border-[#D89B2B] bg-[#fdf6e8] opacity-75 shadow-lg ring-2 ring-[#D89B2B]/40"
          : "border-[#e7dfce]"
      }`}
    >
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {isAdmin && (
            <button
              type="button"
              disabled={!canReorder}
              onMouseDown={onArmDrag}
              onMouseUp={onDisarmDrag}
              onMouseLeave={() => {
                if (!isDragging) onDisarmDrag();
              }}
              onTouchStart={onGripTouchStart}
              onTouchMove={onGripTouchMove}
              onTouchEnd={onGripTouchEnd}
              onTouchCancel={onGripTouchEnd}
              title={
                canReorder
                  ? "Drag to reorder program item"
                  : "Finish editing or clear search to reorder items"
              }
              aria-label={`Drag to reorder ${item.title}`}
              className={`mt-0.5 -ml-1 flex-shrink-0 touch-none rounded-xs p-1 transition-colors ${
                canReorder
                  ? "cursor-grab text-[#667085] hover:bg-[#f6f1e8] hover:text-[#D89B2B] active:cursor-grabbing"
                  : "cursor-not-allowed text-[#667085]/35"
              }`}
            >
              <GripVertical size={18} />
            </button>
          )}
          <h3 className="break-words text-lg font-bold leading-snug sm:text-xl">{item.title}</h3>
        </div>

        {isAdmin && (
          <div className="flex flex-shrink-0 items-center gap-2 sm:gap-3">
            <div className="flex items-center border border-[#e7dfce] bg-white">
              <button
                type="button"
                onClick={onMoveUp}
                disabled={!canReorder || isFirst}
                title="Move up"
                aria-label={`Move ${item.title} up`}
                className="p-1 text-[#344059] transition-colors hover:bg-[#f6f1e8] hover:text-[#D89B2B] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#344059]"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                onClick={onMoveDown}
                disabled={!canReorder || isLast}
                title="Move down"
                aria-label={`Move ${item.title} down`}
                className="border-l border-[#e7dfce] p-1 text-[#344059] transition-colors hover:bg-[#f6f1e8] hover:text-[#D89B2B] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#344059]"
              >
                <ArrowDown size={13} />
              </button>
            </div>
            <button
              type="button"
              onClick={onStartEdit}
              className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:text-[#D89B2B] hover:underline"
            >
              <PenLine size={13} />
              <span>Edit</span>
            </button>
            <DeleteUpdateButton id={item.id} />
          </div>
        )}
      </div>
      {item.content && (
        <div className="mt-3">
          <ExpandableText text={item.content} />
        </div>
      )}
      <ProgramItemAttachments attachments={item.attachments} onPreview={onPreview} />
    </article>
  );
}

export default function ClassPageContent({
  audience,
  programItems = [],
  upcomingDates = [],
  pastDates = [],
  calendarError = null,
  isAdmin,
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [tab, setTab] = useState("itinerary");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [datesPage, setDatesPage] = useState(1);
  const [pastPage, setPastPage] = useState(1);
  const [updatesPage, setUpdatesPage] = useState(1);
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const [customOrderIds, setCustomOrderIds] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [dragArmedId, setDragArmedId] = useState(null);
  const [reorderAllMode, setReorderAllMode] = useState(false);
  const [orderSaveStatus, setOrderSaveStatus] = useState(null);

  const orderedProgramItems = useMemo(() => {
    if (!customOrderIds) return programItems;
    const byId = new Map(programItems.map((item) => [item.id, item]));
    const ordered = [];
    const seen = new Set();
    for (const id of customOrderIds) {
      const found = byId.get(id);
      if (found && !seen.has(id)) {
        seen.add(id);
        ordered.push(found);
      }
    }
    const brandNew = programItems.filter((item) => !seen.has(item.id));
    return [...brandNew, ...ordered];
  }, [programItems, customOrderIds]);

  const orderedItemsRef = useRef(orderedProgramItems);
  const preDragIdsRef = useRef(null);
  const dragCancelledRef = useRef(false);
  const saveSeqRef = useRef(0);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    orderedItemsRef.current = orderedProgramItems;
  }, [orderedProgramItems]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!draggingId) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        dragCancelledRef.current = true;
        if (preDragIdsRef.current) {
          setCustomOrderIds(preDragIdsRef.current);
        }
        setDraggingId(null);
        setDragArmedId(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [draggingId]);

  const canReorder = Boolean(isAdmin && !query.trim() && !editingId);

  const persistOrder = useCallback(
    async (nextIds, previousIds) => {
      const seq = ++saveSeqRef.current;
      if (savedTimerRef.current) {
        clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
      setOrderSaveStatus("saving");
      try {
        const res = await fetch("/api/updates", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ audience, orderedIds: nextIds }),
        });
        if (!res.ok) {
          throw new Error("Could not save item order");
        }
        if (seq === saveSeqRef.current) {
          setOrderSaveStatus("saved");
          savedTimerRef.current = setTimeout(() => {
            setOrderSaveStatus((cur) => (cur === "saved" ? null : cur));
          }, 1800);
          startTransition(() => {
            router.refresh();
          });
        }
      } catch {
        if (seq === saveSeqRef.current) {
          if (previousIds) setCustomOrderIds(previousIds);
          setOrderSaveStatus("error");
        }
      }
    },
    [audience, router]
  );

  function reorderOverTarget(activeId, overId, clientY, overRect) {
    if (!activeId || !overId || activeId === overId) return;
    const current = orderedItemsRef.current;
    const dragIdx = current.findIndex((i) => i.id === activeId);
    const overIdx = current.findIndex((i) => i.id === overId);
    if (dragIdx === -1 || overIdx === -1 || dragIdx === overIdx) return;

    if (overRect && Number.isFinite(clientY)) {
      const midY = overRect.top + overRect.height / 2;
      if (dragIdx < overIdx && clientY < midY) return;
      if (dragIdx > overIdx && clientY > midY) return;
    }

    const nextItems = [...current];
    const [moved] = nextItems.splice(dragIdx, 1);
    nextItems.splice(overIdx, 0, moved);
    orderedItemsRef.current = nextItems;
    setCustomOrderIds(nextItems.map((i) => i.id));
  }

  function finalizeDrag() {
    const prevIds = preDragIdsRef.current;
    const cancelled = dragCancelledRef.current;
    preDragIdsRef.current = null;
    dragCancelledRef.current = false;
    setDraggingId(null);
    setDragArmedId(null);

    if (!prevIds) return;
    if (cancelled) {
      setCustomOrderIds(prevIds);
      return;
    }

    const finalIds = orderedItemsRef.current.map((i) => i.id);
    if (finalIds.join(",") !== prevIds.join(",")) {
      persistOrder(finalIds, prevIds);
    }
  }

  function handleDragStart(e, itemId) {
    if (!canReorder || dragArmedId !== itemId) {
      e.preventDefault();
      return;
    }
    preDragIdsRef.current = orderedItemsRef.current.map((i) => i.id);
    dragCancelledRef.current = false;
    setDraggingId(itemId);
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", itemId);
    } catch {
      // Ignore Safari/Firefox strict dataTransfer errors
    }
  }

  function handleCardDragOver(e, overId) {
    if (!draggingId || !canReorder) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (draggingId === overId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    reorderOverTarget(draggingId, overId, e.clientY, rect);
  }

  function handleGripTouchStart(itemId) {
    if (!canReorder) return;
    preDragIdsRef.current = orderedItemsRef.current.map((i) => i.id);
    dragCancelledRef.current = false;
    setDraggingId(itemId);
  }

  function handleGripTouchMove(e, activeId) {
    if (!canReorder || !preDragIdsRef.current) return;
    const touch = e.touches?.[0];
    if (!touch) return;
    const targetEl = document
      .elementFromPoint(touch.clientX, touch.clientY)
      ?.closest("[data-program-item-id]");
    const overId = targetEl?.getAttribute("data-program-item-id");
    if (overId && overId !== activeId) {
      reorderOverTarget(activeId, overId, touch.clientY, targetEl.getBoundingClientRect());
    }
  }

  function moveItemByStep(itemId, delta) {
    if (!canReorder) return;
    const current = orderedItemsRef.current;
    const currentIds = current.map((i) => i.id);
    const idx = currentIds.indexOf(itemId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentIds.length) return;

    const nextItems = [...current];
    const [moved] = nextItems.splice(idx, 1);
    nextItems.splice(targetIdx, 0, moved);

    const nextIds = nextItems.map((i) => i.id);
    orderedItemsRef.current = nextItems;
    setCustomOrderIds(nextIds);

    if (!reorderAllMode) {
      const targetPage = Math.floor(targetIdx / PROGRAM_ITEMS_PER_PAGE) + 1;
      setUpdatesPage(targetPage);
    }

    persistOrder(nextIds, currentIds);
  }

  const { upcoming, past, updates } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchDate = (i) =>
      !q || `${i.title} ${i.content} ${i.location || ""} ${i.time_label || ""}`.toLowerCase().includes(q);
    const matchUpdate = (u) => {
      if (!q) return true;
      const fileNames = (u.attachments || []).map((a) => a.name).join(" ");
      return `${u.title} ${u.content} ${fileNames}`.toLowerCase().includes(q);
    };

    return {
      upcoming: upcomingDates.filter(matchDate),
      past: pastDates.filter(matchDate),
      updates: orderedProgramItems.filter(matchUpdate),
    };
  }, [upcomingDates, pastDates, orderedProgramItems, query]);

  const totalDatesPages = Math.max(1, Math.ceil(upcoming.length / IMPORTANT_DATES_PER_PAGE));
  const safeDatesPage = Math.min(datesPage, totalDatesPages);
  const visibleUpcoming = upcoming.slice(
    (safeDatesPage - 1) * IMPORTANT_DATES_PER_PAGE,
    safeDatesPage * IMPORTANT_DATES_PER_PAGE
  );

  const totalPastPages = Math.max(1, Math.ceil(past.length / PAST_DATES_PER_PAGE));
  const safePastPage = Math.min(pastPage, totalPastPages);
  const visiblePast = past.slice(
    (safePastPage - 1) * PAST_DATES_PER_PAGE,
    safePastPage * PAST_DATES_PER_PAGE
  );

  const totalUpdatesPages = Math.max(1, Math.ceil(updates.length / PROGRAM_ITEMS_PER_PAGE));
  const safeUpdatesPage = Math.min(updatesPage, totalUpdatesPages);
  const showAllUpdates = Boolean(isAdmin && reorderAllMode && !query.trim());
  const visibleUpdates = showAllUpdates
    ? updates
    : updates.slice(
        (safeUpdatesPage - 1) * PROGRAM_ITEMS_PER_PAGE,
        safeUpdatesPage * PROGRAM_ITEMS_PER_PAGE
      );

  const months = [];
  for (const item of visibleUpcoming) {
    const key = item.event_date.slice(0, 7);
    const last = months[months.length - 1];
    if (last?.key === key) last.items.push(item);
    else months.push({ key, items: [item] });
  }

  const tabClass = (name) =>
    `flex-1 border-b-2 px-4 py-3 text-sm font-semibold uppercase tracking-wider transition-colors ${
      tab === name ? "border-[#D89B2B] text-[#344059]" : "border-transparent text-[#667085]"
    }`;

  return (
    <>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setDatesPage(1);
              setPastPage(1);
              setUpdatesPage(1);
            }}
            placeholder="Search important dates, program items, and attachments"
            className="w-full border border-[#e7dfce] bg-white py-3 pl-9 pr-3 text-sm focus:border-[#D89B2B] focus:outline-none"
          />
        </label>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center justify-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-5 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#D89B2B]"
          >
            <Plus size={16} /> {showForm ? "Close" : "Add New"}
          </button>
        )}
      </div>

      {isAdmin && showForm && (
        <div className="mt-4">
          <UpdateForm audience={audience} onSuccess={() => setShowForm(false)} />
        </div>
      )}

      {/* Tabs on small screens; both columns side by side on large screens */}
      <div className="mt-6 flex border-b border-[#e7dfce] lg:hidden">
        <button type="button" onClick={() => setTab("itinerary")} className={tabClass("itinerary")}>
          Important Dates ({upcoming.length})
        </button>
        <button type="button" onClick={() => setTab("updates")} className={tabClass("updates")}>
          Program Items ({updates.length})
        </button>
      </div>

      <div className="mt-6 grid gap-10 lg:grid-cols-5">
        <section
          className={`${tab === "itinerary" ? "block" : "hidden"} lg:col-span-2 lg:block lg:self-start`}
        >
          <h2 className="mb-4 hidden text-2xl font-black uppercase tracking-tight lg:block">Important Dates</h2>
          {months.map((m) => (
            <div key={m.key} className="mb-6">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                {fmt({ month: "long", year: "numeric" }).format(parseDay(`${m.key}-01`))}
              </h3>
              <div className="space-y-3">
                {m.items.map((i) => (
                  <ImportantDateItem
                    key={i.id}
                    item={i}
                    audience={audience}
                    isAdmin={isAdmin}
                    isEditing={editingId === i.id}
                    onStartEdit={() => setEditingId(i.id)}
                    onCancelEdit={() => setEditingId(null)}
                    onSaved={() => setEditingId(null)}
                  />
                ))}
              </div>
            </div>
          ))}
          {upcoming.length === 0 && (
            <div>
              <p className="text-[#667085]">No upcoming important dates.</p>
              {isAdmin && calendarError === "not_public" && !query.trim() && (
                <p className="mt-2 border border-[#e7dfce] bg-[#fffdf8] p-3 text-xs leading-relaxed text-[#667085]">
                  <strong className="text-[#344059]">Admin tip:</strong> To automatically sync Important Dates from Google Calendar, enable{" "}
                  <em>&ldquo;Make available to public&rdquo;</em> under your Google Calendar&apos;s Settings &rarr; Access permissions for events, or set{" "}
                  <code className="text-[#344059]">GOOGLE_CALENDAR_ICAL_URL</code> to your calendar&apos;s Secret address in iCal format.
                </p>
              )}
            </div>
          )}

          <PaginationControls
            page={safeDatesPage}
            totalItems={upcoming.length}
            pageSize={IMPORTANT_DATES_PER_PAGE}
            onPageChange={setDatesPage}
            compact
          />

          {past.length > 0 && (
            <div className="mt-6 border-t border-[#e7dfce] pt-4">
              <button
                type="button"
                onClick={() => setShowPast((s) => !s)}
                className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-[0.2em] text-[#667085]"
              >
                Past events ({past.length})
                <ChevronDown size={16} className={`transition-transform ${showPast ? "rotate-180" : ""}`} />
              </button>
              {showPast && (
                <div className="mt-3">
                  <div className="space-y-3">
                    {visiblePast.map((i) => (
                      <ImportantDateItem
                        key={i.id}
                        item={i}
                        audience={audience}
                        isAdmin={isAdmin}
                        muted
                        isEditing={editingId === i.id}
                        onStartEdit={() => setEditingId(i.id)}
                        onCancelEdit={() => setEditingId(null)}
                        onSaved={() => setEditingId(null)}
                      />
                    ))}
                  </div>
                  <PaginationControls
                    page={safePastPage}
                    totalItems={past.length}
                    pageSize={PAST_DATES_PER_PAGE}
                    onPageChange={setPastPage}
                    compact
                  />
                </div>
              )}
            </div>
          )}
        </section>

        <section className={`${tab === "updates" ? "block" : "hidden"} lg:col-span-3 lg:block`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="hidden text-2xl font-black uppercase tracking-tight lg:block">
              Program Items
            </h2>

            {isAdmin && updates.length > 1 && (
              <div className="ml-auto flex flex-wrap items-center gap-3 text-xs">
                {orderSaveStatus === "saving" && (
                  <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#667085]">
                    <Loader2 size={13} className="animate-spin text-[#D89B2B]" />
                    Saving order...
                  </span>
                )}
                {orderSaveStatus === "saved" && (
                  <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#217346]">
                    <Check size={13} />
                    Order saved
                  </span>
                )}
                {orderSaveStatus === "error" && (
                  <span className="font-semibold uppercase tracking-wider text-red-600">
                    Could not save order
                  </span>
                )}
                {!orderSaveStatus && canReorder && (
                  <span className="hidden text-[#667085] sm:inline">
                    Drag grip handle to organize
                  </span>
                )}
                {orderedProgramItems.length > PROGRAM_ITEMS_PER_PAGE && !query.trim() && (
                  <button
                    type="button"
                    onClick={() => setReorderAllMode((v) => !v)}
                    className="border border-[#344059] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white"
                  >
                    {reorderAllMode
                      ? "Paginated View"
                      : `Show All to Reorder (${orderedProgramItems.length})`}
                  </button>
                )}
              </div>
            )}
          </div>

          <div
            className="space-y-4"
            onDragOver={(e) => {
              if (draggingId && canReorder) e.preventDefault();
            }}
            onDrop={(e) => {
              if (draggingId && canReorder) e.preventDefault();
            }}
          >
            {visibleUpdates.map((u) => {
              const globalIdx = orderedProgramItems.findIndex((p) => p.id === u.id);
              return (
                <UpdateItem
                  key={u.id}
                  item={u}
                  audience={audience}
                  isAdmin={isAdmin}
                  onPreview={setPreviewAttachment}
                  isEditing={editingId === u.id}
                  onStartEdit={() => setEditingId(u.id)}
                  onCancelEdit={() => setEditingId(null)}
                  onSaved={() => setEditingId(null)}
                  canReorder={canReorder}
                  isFirst={globalIdx <= 0}
                  isLast={globalIdx === -1 || globalIdx >= orderedProgramItems.length - 1}
                  isDragging={draggingId === u.id}
                  isDragArmed={dragArmedId === u.id}
                  onArmDrag={() => canReorder && setDragArmedId(u.id)}
                  onDisarmDrag={() => setDragArmedId(null)}
                  onDragStart={(e) => handleDragStart(e, u.id)}
                  onDragOver={(e) => handleCardDragOver(e, u.id)}
                  onDragEnd={finalizeDrag}
                  onGripTouchStart={() => handleGripTouchStart(u.id)}
                  onGripTouchMove={(e) => handleGripTouchMove(e, u.id)}
                  onGripTouchEnd={finalizeDrag}
                  onMoveUp={() => moveItemByStep(u.id, -1)}
                  onMoveDown={() => moveItemByStep(u.id, 1)}
                />
              );
            })}
            {updates.length === 0 && <p className="text-[#667085]">No program items found.</p>}
          </div>

          {!showAllUpdates && (
            <PaginationControls
              page={safeUpdatesPage}
              totalItems={updates.length}
              pageSize={PROGRAM_ITEMS_PER_PAGE}
              onPageChange={setUpdatesPage}
            />
          )}
        </section>
      </div>

      <AttachmentPreviewModal
        att={previewAttachment}
        onClose={() => setPreviewAttachment(null)}
      />
    </>
  );
}
