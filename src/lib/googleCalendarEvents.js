// Fetches and parses events from a public (or secret-iCal) Google Calendar feed
// so Important Dates stay automatically synced in sequential order without requiring an API key.

const DEFAULT_TIME_ZONE = "America/Chicago";
const WEEKDAY_INDEX = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const INDEX_TO_WEEKDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

// Unfold RFC 5545 folded lines at the raw byte level BEFORE UTF-8 decoding
// so multi-byte UTF-8 characters split at 75 octets are never corrupted.
function decodeAndUnfoldIcs(arrayBuffer) {
  const src = new Uint8Array(arrayBuffer);
  const out = new Uint8Array(src.length);
  let w = 0;

  for (let i = 0; i < src.length; i++) {
    // CRLF followed by space (0x20) or tab (0x09)
    if (
      src[i] === 0x0d &&
      i + 2 < src.length &&
      src[i + 1] === 0x0a &&
      (src[i + 2] === 0x20 || src[i + 2] === 0x09)
    ) {
      i += 2;
      continue;
    }
    // LF followed by space (0x20) or tab (0x09)
    if (src[i] === 0x0a && i + 1 < src.length && (src[i + 1] === 0x20 || src[i + 1] === 0x09)) {
      i += 1;
      continue;
    }
    out[w++] = src[i];
  }

  return new TextDecoder("utf-8").decode(out.subarray(0, w));
}

function parseContentLine(line) {
  let inQuotes = false;
  let colonIdx = -1;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ":" && !inQuotes) {
      colonIdx = i;
      break;
    }
  }
  if (colonIdx === -1) return null;

  const left = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);

  const parts = [];
  let cur = "";
  inQuotes = false;
  for (let i = 0; i < left.length; i++) {
    const ch = left[i];
    if (ch === '"') inQuotes = !inQuotes;
    if (ch === ";" && !inQuotes) {
      parts.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  parts.push(cur);

  const name = parts[0].toUpperCase();
  const params = {};
  for (let i = 1; i < parts.length; i++) {
    const eq = parts[i].indexOf("=");
    if (eq === -1) continue;
    const k = parts[i].slice(0, eq).toUpperCase();
    let v = parts[i].slice(eq + 1);
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
      v = v.slice(1, -1);
    }
    params[k] = v;
  }

  return { name, params, value };
}

function unescapeIcsText(raw) {
  if (!raw) return "";
  return raw.replace(/\\([nN,;\\])/g, (_, ch) => {
    if (ch === "n" || ch === "N") return "\n";
    return ch;
  });
}

function cleanEventDescription(raw) {
  let text = unescapeIcsText(raw);
  if (!text) return "";

  if (/<(br|p|div|li|ul|ol|a|b|strong|i|em|span|h[1-6])\b/i.test(text)) {
    text = text
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h[1-6])>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<\/li>/gi, "\n")
      .replace(/<[^>]+>/g, "");
  }

  text = text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

const dtfCache = new Map();
function getPartsFormatter(timeZone) {
  let fmt = dtfCache.get(timeZone);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: DEFAULT_TIME_ZONE,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    }
    dtfCache.set(timeZone, fmt);
  }
  return fmt;
}

function getZonedParts(epochMs, timeZone) {
  const parts = getPartsFormatter(timeZone).formatToParts(new Date(epochMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

// Converts a local wall-clock time in an IANA timezone to an exact UTC epoch timestamp.
function wallTimeToUtcMs(year, month, day, hour, minute, second, timeZone) {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const p1 = getZonedParts(guessUtc, timeZone);
  const offset1 = Date.UTC(p1.year, p1.month - 1, p1.day, p1.hour, p1.minute, p1.second) - guessUtc;
  const refined = guessUtc - offset1;
  const p2 = getZonedParts(refined, timeZone);
  const offset2 = Date.UTC(p2.year, p2.month - 1, p2.day, p2.hour, p2.minute, p2.second) - refined;
  return guessUtc - offset2;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatYmd(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function addDaysYmd(year, month, day, deltaDays) {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

// Parses an iCal date or date-time value.
function parseIcsDateTime(value, params = {}, calendarTimeZone = DEFAULT_TIME_ZONE) {
  if (!value) return null;
  const v = value.trim();

  // All-day date: YYYYMMDD
  if (params.VALUE === "DATE" || /^\d{8}$/.test(v)) {
    const year = Number(v.slice(0, 4));
    const month = Number(v.slice(4, 6));
    const day = Number(v.slice(6, 8));
    const utcMs = wallTimeToUtcMs(year, month, day, 0, 0, 0, calendarTimeZone);
    return {
      isAllDay: true,
      year,
      month,
      day,
      hour: 0,
      minute: 0,
      second: 0,
      ymd: formatYmd(year, month, day),
      utcMs,
      tzid: calendarTimeZone,
      key: v.slice(0, 8),
    };
  }

  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!m) return null;

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6]);
  const isUtc = Boolean(m[7]);
  const tzid = isUtc ? "UTC" : params.TZID || calendarTimeZone;
  const utcMs = isUtc
    ? Date.UTC(year, month - 1, day, hour, minute, second)
    : wallTimeToUtcMs(year, month, day, hour, minute, second, tzid);

  return {
    isAllDay: false,
    year,
    month,
    day,
    hour,
    minute,
    second,
    isUtc,
    tzid,
    utcMs,
    key: `${formatYmd(year, month, day)}_${Math.round(utcMs / 1000)}`,
  };
}

function parseDurationMs(dur) {
  if (!dur) return 0;
  const m = dur.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  const weeks = Number(m[2] || 0);
  const days = Number(m[3] || 0);
  const hours = Number(m[4] || 0);
  const minutes = Number(m[5] || 0);
  const seconds = Number(m[6] || 0);
  return sign * (((weeks * 7 + days) * 24 + hours) * 3600 + minutes * 60 + seconds) * 1000;
}

function parseRRule(rruleStr) {
  const rule = {};
  for (const part of rruleStr.split(";")) {
    const [k, v] = part.split("=");
    if (k && v) rule[k.toUpperCase()] = v;
  }
  return rule;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function weekdayOfYmd(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// Resolves BYDAY entries like "TU", "2TU", "-1FR" within a given year/month.
function matchingDaysInMonth(year, month, byDayTokens) {
  const totalDays = daysInMonth(year, month);
  const results = new Set();

  for (const token of byDayTokens) {
    const m = token.match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
    if (!m) continue;
    const nth = m[1] ? Number(m[1]) : null;
    const targetDow = WEEKDAY_INDEX[m[2]];
    const matching = [];
    for (let d = 1; d <= totalDays; d++) {
      if (weekdayOfYmd(year, month, d) === targetDow) matching.push(d);
    }
    if (nth === null) {
      for (const d of matching) results.add(d);
    } else if (nth > 0 && nth <= matching.length) {
      results.add(matching[nth - 1]);
    } else if (nth < 0 && Math.abs(nth) <= matching.length) {
      results.add(matching[matching.length + nth]);
    }
  }

  return Array.from(results).sort((a, b) => a - b);
}

// Expands a master recurring VEVENT into concrete occurrence start objects within [windowStartMs, windowEndMs].
function expandRecurrence(dtStart, rruleStr, exdateKeys, calendarTimeZone, windowStartMs, windowEndMs) {
  const rule = parseRRule(rruleStr);
  const freq = rule.FREQ;
  if (!["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(freq)) {
    return [dtStart];
  }

  const interval = Math.max(1, Number(rule.INTERVAL || 1));
  const maxCount = rule.COUNT ? Number(rule.COUNT) : Infinity;
  const untilParsed = rule.UNTIL ? parseIcsDateTime(rule.UNTIL, {}, calendarTimeZone) : null;
  const untilMs = untilParsed
    ? untilParsed.isAllDay
      ? wallTimeToUtcMs(untilParsed.year, untilParsed.month, untilParsed.day, 23, 59, 59, calendarTimeZone)
      : untilParsed.utcMs
    : Infinity;

  const hardLimitMs = Math.min(untilMs, windowEndMs);
  const byDay = rule.BYDAY ? rule.BYDAY.split(",") : null;
  const byMonthDay = rule.BYMONTHDAY ? rule.BYMONTHDAY.split(",").map(Number) : null;

  const occurrences = [];
  let generatedCount = 0;
  const MAX_ITERATIONS = 1000;

  function makeOccurrence(year, month, day) {
    if (dtStart.isAllDay) {
      const utcMs = wallTimeToUtcMs(year, month, day, 0, 0, 0, calendarTimeZone);
      const ymd = formatYmd(year, month, day);
      return {
        ...dtStart,
        year,
        month,
        day,
        ymd,
        utcMs,
        key: `${year}${pad2(month)}${pad2(day)}`,
      };
    }
    const tz = dtStart.isUtc ? "UTC" : dtStart.tzid || calendarTimeZone;
    const utcMs =
      tz === "UTC"
        ? Date.UTC(year, month - 1, day, dtStart.hour, dtStart.minute, dtStart.second)
        : wallTimeToUtcMs(year, month, day, dtStart.hour, dtStart.minute, dtStart.second, tz);
    return {
      ...dtStart,
      year,
      month,
      day,
      utcMs,
      key: `${formatYmd(year, month, day)}_${Math.round(utcMs / 1000)}`,
    };
  }

  function tryPush(year, month, day) {
    if (generatedCount >= maxCount) return false;
    const occ = makeOccurrence(year, month, day);
    if (occ.utcMs < dtStart.utcMs - 1000) return true;
    if (occ.utcMs > untilMs) return false;
    generatedCount++;
    if (occ.utcMs > hardLimitMs) return false;

    const dateOnlyKey = `${year}${pad2(month)}${pad2(day)}`;
    if (!exdateKeys.has(occ.key) && !exdateKeys.has(dateOnlyKey) && occ.utcMs >= windowStartMs) {
      occurrences.push(occ);
    }
    return generatedCount < maxCount;
  }

  if (freq === "DAILY") {
    let cur = { year: dtStart.year, month: dtStart.month, day: dtStart.day };
    for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      if (!byDay || byDay.includes(INDEX_TO_WEEKDAY[weekdayOfYmd(cur.year, cur.month, cur.day)])) {
        if (!tryPush(cur.year, cur.month, cur.day)) break;
      }
      cur = addDaysYmd(cur.year, cur.month, cur.day, interval);
      if (makeOccurrence(cur.year, cur.month, cur.day).utcMs > hardLimitMs) break;
    }
  } else if (freq === "WEEKLY") {
    const targetDows = byDay
      ? byDay
          .map((t) => WEEKDAY_INDEX[t.replace(/^[+-]?\d+/, "")])
          .filter((n) => n !== undefined)
          .sort((a, b) => a - b)
      : [weekdayOfYmd(dtStart.year, dtStart.month, dtStart.day)];

    const startDow = weekdayOfYmd(dtStart.year, dtStart.month, dtStart.day);
    let weekSunday = addDaysYmd(dtStart.year, dtStart.month, dtStart.day, -startDow);

    outerWeekly: for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      for (const dow of targetDows) {
        const d = addDaysYmd(weekSunday.year, weekSunday.month, weekSunday.day, dow);
        const occMs = makeOccurrence(d.year, d.month, d.day).utcMs;
        if (occMs < dtStart.utcMs - 1000) continue;
        if (!tryPush(d.year, d.month, d.day)) break outerWeekly;
      }
      weekSunday = addDaysYmd(weekSunday.year, weekSunday.month, weekSunday.day, 7 * interval);
      if (makeOccurrence(weekSunday.year, weekSunday.month, weekSunday.day).utcMs > hardLimitMs) break;
    }
  } else if (freq === "MONTHLY") {
    let year = dtStart.year;
    let month = dtStart.month;
    outerMonthly: for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
      let days = [];
      if (byDay) {
        days = matchingDaysInMonth(year, month, byDay);
      } else if (byMonthDay) {
        const maxD = daysInMonth(year, month);
        days = byMonthDay
          .map((d) => (d > 0 ? d : maxD + 1 + d))
          .filter((d) => d >= 1 && d <= maxD)
          .sort((a, b) => a - b);
      } else {
        const maxD = daysInMonth(year, month);
        if (dtStart.day <= maxD) days = [dtStart.day];
      }

      for (const d of days) {
        const occMs = makeOccurrence(year, month, d).utcMs;
        if (occMs < dtStart.utcMs - 1000) continue;
        if (!tryPush(year, month, d)) break outerMonthly;
      }

      const totalMonths = year * 12 + (month - 1) + interval;
      year = Math.floor(totalMonths / 12);
      month = (totalMonths % 12) + 1;
      if (makeOccurrence(year, month, 1).utcMs > hardLimitMs) break;
    }
  } else if (freq === "YEARLY") {
    let year = dtStart.year;
    for (let iter = 0; iter < 100; iter++) {
      const maxD = daysInMonth(year, dtStart.month);
      if (dtStart.day <= maxD) {
        if (!tryPush(year, dtStart.month, dtStart.day)) break;
      }
      year += interval;
      if (makeOccurrence(year, dtStart.month, 1).utcMs > hardLimitMs) break;
    }
  }

  return occurrences;
}

export function parseGoogleCalendarIcs(icsText, { displayTimeZone = DEFAULT_TIME_ZONE, nowMs = Date.now() } = {}) {
  const lines = icsText.split(/\r?\n/);
  let calendarTimeZone = displayTimeZone;
  const rawEvents = [];

  let current = null;
  let alarmDepth = 0;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line) continue;

    if (!current) {
      if (line === "BEGIN:VEVENT") {
        current = { exdates: [] };
        alarmDepth = 0;
      } else if (line.toUpperCase().startsWith("X-WR-TIMEZONE:")) {
        const tz = line.slice("X-WR-TIMEZONE:".length).trim();
        if (tz) calendarTimeZone = tz;
      }
      continue;
    }

    if (line === "BEGIN:VALARM") {
      alarmDepth++;
      continue;
    }
    if (line === "END:VALARM") {
      alarmDepth = Math.max(0, alarmDepth - 1);
      continue;
    }
    if (alarmDepth > 0) continue;

    if (line === "END:VEVENT") {
      rawEvents.push(current);
      current = null;
      continue;
    }

    const parsed = parseContentLine(line);
    if (!parsed) continue;
    const { name, params, value } = parsed;

    switch (name) {
      case "UID":
        current.uid = value.trim();
        break;
      case "SUMMARY":
        current.summary = unescapeIcsText(value).trim();
        break;
      case "DESCRIPTION":
        current.description = cleanEventDescription(value);
        break;
      case "LOCATION":
        current.location = unescapeIcsText(value).trim();
        break;
      case "STATUS":
        current.status = value.trim().toUpperCase();
        break;
      case "DTSTART":
        current.dtStartRaw = { value, params };
        break;
      case "DTEND":
        current.dtEndRaw = { value, params };
        break;
      case "DURATION":
        current.durationRaw = value.trim();
        break;
      case "RRULE":
        current.rrule = value.trim();
        break;
      case "RECURRENCE-ID":
        current.recurrenceIdRaw = { value, params };
        break;
      case "EXDATE":
        for (const v of value.split(",")) {
          current.exdates.push({ value: v.trim(), params });
        }
        break;
      default:
        break;
    }
  }

  // Track single-occurrence overrides/cancellations keyed by `${uid}::${recurrenceKey}`
  const overriddenKeys = new Set();
  for (const ev of rawEvents) {
    if (ev.uid && ev.recurrenceIdRaw) {
      const rec = parseIcsDateTime(ev.recurrenceIdRaw.value, ev.recurrenceIdRaw.params, calendarTimeZone);
      if (rec) {
        overriddenKeys.add(`${ev.uid}::${rec.key}`);
        overriddenKeys.add(`${ev.uid}::${rec.year}${pad2(rec.month)}${pad2(rec.day)}`);
      }
    }
  }

  const windowStartMs = nowMs - 90 * 24 * 3600 * 1000;
  const windowEndMs = nowMs + 400 * 24 * 3600 * 1000;

  const timeFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: displayTimeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  });

  const todayParts = getZonedParts(nowMs, displayTimeZone);
  const todayYmd = formatYmd(todayParts.year, todayParts.month, todayParts.day);

  const upcoming = [];
  const past = [];

  for (const ev of rawEvents) {
    if (ev.status === "CANCELLED" || !ev.dtStartRaw) continue;

    const dtStart = parseIcsDateTime(ev.dtStartRaw.value, ev.dtStartRaw.params, calendarTimeZone);
    if (!dtStart) continue;

    const dtEnd = ev.dtEndRaw
      ? parseIcsDateTime(ev.dtEndRaw.value, ev.dtEndRaw.params, calendarTimeZone)
      : null;

    let durationMs = 0;
    let allDaySpanDays = 1;
    if (dtStart.isAllDay) {
      if (dtEnd && dtEnd.isAllDay) {
        const startDayUtc = Date.UTC(dtStart.year, dtStart.month - 1, dtStart.day);
        const endDayUtc = Date.UTC(dtEnd.year, dtEnd.month - 1, dtEnd.day);
        allDaySpanDays = Math.max(1, Math.round((endDayUtc - startDayUtc) / (24 * 3600 * 1000)));
      }
    } else if (dtEnd) {
      durationMs = Math.max(0, dtEnd.utcMs - dtStart.utcMs);
    } else if (ev.durationRaw) {
      durationMs = Math.max(0, parseDurationMs(ev.durationRaw));
    }

    const exdateKeys = new Set();
    for (const ex of ev.exdates) {
      const parsedEx = parseIcsDateTime(ex.value, ex.params, calendarTimeZone);
      if (parsedEx) {
        exdateKeys.add(parsedEx.key);
      }
    }

    const starts =
      ev.rrule && !ev.recurrenceIdRaw
        ? expandRecurrence(dtStart, ev.rrule, exdateKeys, calendarTimeZone, windowStartMs, windowEndMs)
        : [dtStart];

    for (const occStart of starts) {
      if (ev.rrule && !ev.recurrenceIdRaw && ev.uid) {
        const dateOnlyKey = `${occStart.year}${pad2(occStart.month)}${pad2(occStart.day)}`;
        if (overriddenKeys.has(`${ev.uid}::${occStart.key}`) || overriddenKeys.has(`${ev.uid}::${dateOnlyKey}`)) {
          continue;
        }
      }

      if (occStart.utcMs < windowStartMs || occStart.utcMs > windowEndMs) continue;

      let eventDate;
      let timeLabel;
      let isUpcoming;

      if (occStart.isAllDay) {
        eventDate = occStart.ymd;
        const lastDay = addDaysYmd(occStart.year, occStart.month, occStart.day, allDaySpanDays - 1);
        const endDate = formatYmd(lastDay.year, lastDay.month, lastDay.day);
        if (allDaySpanDays > 1) {
          const endUtc = new Date(Date.UTC(lastDay.year, lastDay.month - 1, lastDay.day));
          timeLabel = `All day · Thru ${shortDateFormatter.format(endUtc)}`;
        } else {
          timeLabel = "All day";
        }
        isUpcoming = endDate >= todayYmd;
      } else {
        const zonedStart = getZonedParts(occStart.utcMs, displayTimeZone);
        eventDate = formatYmd(zonedStart.year, zonedStart.month, zonedStart.day);
        const startLabel = timeFormatter.format(new Date(occStart.utcMs));
        if (durationMs > 0) {
          const endMs = occStart.utcMs + durationMs;
          const endLabel = timeFormatter.format(new Date(endMs));
          timeLabel = `${startLabel} – ${endLabel}`;
          isUpcoming = endMs >= nowMs;
        } else {
          timeLabel = startLabel;
          isUpcoming = eventDate >= todayYmd;
        }
      }

      const item = {
        id: `${ev.uid || ev.summary || "event"}-${occStart.key}`,
        title: ev.summary || "(Untitled Event)",
        content: ev.description || "",
        location: ev.location || "",
        event_date: eventDate,
        time_label: timeLabel,
        start_ms: occStart.utcMs,
      };

      if (isUpcoming) upcoming.push(item);
      else past.push(item);
    }
  }

  // Sequential order: whatever is next on the calendar first!
  upcoming.sort((a, b) => a.start_ms - b.start_ms || a.title.localeCompare(b.title));
  // Past events: most recent first.
  past.sort((a, b) => b.start_ms - a.start_ms || a.title.localeCompare(b.title));

  return { upcoming, past };
}

function resolveIcsUrl({ calendarId, customEmbedUrl, iCalUrl }) {
  if (iCalUrl) return iCalUrl;

  let resolvedId = calendarId;
  if (!resolvedId && customEmbedUrl) {
    try {
      resolvedId = new URL(customEmbedUrl).searchParams.get("src") || "";
    } catch {
      resolvedId = "";
    }
  }

  if (!resolvedId) return "";
  return `https://calendar.google.com/calendar/ical/${encodeURIComponent(resolvedId)}/public/basic.ics`;
}

export async function fetchGoogleCalendarEvents({
  calendarId = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ID || "",
  customEmbedUrl = process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_EMBED_URL || "",
  iCalUrl = process.env.GOOGLE_CALENDAR_ICAL_URL || process.env.NEXT_PUBLIC_GOOGLE_CALENDAR_ICAL_URL || "",
  timeZone = DEFAULT_TIME_ZONE,
} = {}) {
  const url = resolveIcsUrl({ calendarId, customEmbedUrl, iCalUrl });
  if (!url) {
    return { upcoming: [], past: [], calendarError: "unconfigured" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        upcoming: [],
        past: [],
        calendarError: res.status === 404 || res.status === 403 ? "not_public" : `http_${res.status}`,
      };
    }

    const buf = await res.arrayBuffer();
    const icsText = decodeAndUnfoldIcs(buf);
    if (!icsText.includes("BEGIN:VCALENDAR")) {
      return { upcoming: [], past: [], calendarError: "invalid_ics" };
    }

    const { upcoming, past } = parseGoogleCalendarIcs(icsText, { displayTimeZone: timeZone });
    return { upcoming, past, calendarError: null };
  } catch (error) {
    console.error("Failed to fetch Google Calendar iCal feed:", error);
    return { upcoming: [], past: [], calendarError: "network_error" };
  }
}
