"use client";

import { CalendarPlus, ExternalLink } from "lucide-react";

function resolveCalendarId(calendarId, customEmbedUrl) {
  if (calendarId) return calendarId.trim();
  if (customEmbedUrl) {
    try {
      return new URL(customEmbedUrl).searchParams.get("src")?.trim() || "";
    } catch {
      return "";
    }
  }
  return "";
}

export default function GoogleCalendar({
  calendarId = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ID || "",
  customEmbedUrl = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_EMBED_URL || "",
  timeZone = "America/Chicago",
  title = "Community Calendar",
}) {
  const resolvedId = resolveCalendarId(calendarId, customEmbedUrl);
  const encodedTz = encodeURIComponent(timeZone);

  // Minimal embed view: month grid + Today/Prev/Next & month label only (no tabs, print, calendar list, or timezone footer)
  let embedUrl = customEmbedUrl;
  if (!embedUrl) {
    const baseParams = `ctz=${encodedTz}&mode=MONTH&wkst=1&showTitle=0&showNav=1&showDate=1&showPrint=0&showTabs=0&showCalendars=0&showTz=0&bgcolor=%23ffffff`;
    embedUrl = resolvedId
      ? `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(resolvedId)}&${baseParams}`
      : `https://calendar.google.com/calendar/embed?${baseParams}`;
  }

  const subscribeUrl = resolvedId
    ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(resolvedId)}`
    : "https://calendar.google.com";

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1.5 flex items-center gap-3">
            <span className="h-[2px] w-8 bg-[#D89B2B]" />
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              Schedule
            </span>
          </div>
          <h2 className="text-2xl font-black uppercase tracking-tight text-[#344059] sm:text-3xl">
            {title}
          </h2>
        </div>

        <a
          href={subscribeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-5 py-2.5 text-xs font-bold uppercase tracking-widest !text-white transition-all hover:border-[#344059] hover:bg-[#344059]"
        >
          <CalendarPlus size={15} />
          <span>Add to My Calendar</span>
          <ExternalLink size={12} className="opacity-80" />
        </a>
      </div>

      <div className="relative overflow-hidden border border-[#e7dfce] bg-white">
        <div className="aspect-[4/3] w-full sm:aspect-[16/10] md:h-[580px]">
          <iframe
            src={embedUrl}
            style={{ borderWidth: 0 }}
            width="100%"
            height="100%"
            frameBorder="0"
            scrolling="no"
            title="Legacy Leaders Calendar"
            className="h-full min-h-[460px] w-full"
            loading="lazy"
          />
        </div>
      </div>
    </div>
  );
}
