import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import GoogleCalendar from "@/components/GoogleCalendar";
import ClassPageContent from "@/components/ClassPageContent";
import { createClerkSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabaseClient";
import { verifyAdminAccess } from "@/lib/adminUsers";
import { fetchGoogleCalendarEvents } from "@/lib/googleCalendarEvents";
import { compareProgramItems, normalizeProgramItemRow } from "@/lib/programItemAttachments";

function getChicagoTodayYmd() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

// Shared server page for /fellows and /mentors. `audience` is "fellow" or "mentor".
export default async function ClassUpdatesPage({ audience, heading }) {
  const { userId } = await auth.protect();
  const clerkSupabase = createClerkSupabaseServerClient();

  const [adminAccess, { data: profile }] = await Promise.all([
    verifyAdminAccess(),
    clerkSupabase.from("profiles").select("role").eq("clerk_user_id", userId).maybeSingle(),
  ]);

  const isAdmin = adminAccess.allowed;
  if (!isAdmin && !profile) redirect("/blog/profile/edit");
  const allowed = isAdmin || profile?.role === audience;
  const supabase = isAdmin ? createSupabaseAdminClient() : clerkSupabase;

  let programItems = [];
  let upcomingDates = [];
  let pastDates = [];
  let calendarError = null;

  if (allowed) {
    const [{ data: rows }, calendarData] = await Promise.all([
      supabase
        .from("class_updates")
        .select("*")
        .eq("audience", audience)
        .order("created_at", { ascending: false }),
      fetchGoogleCalendarEvents(),
    ]);

    const allRows = rows ?? [];
    programItems = allRows
      .filter((r) => r.kind !== "itinerary")
      .map(normalizeProgramItemRow)
      .sort(compareProgramItems);

    const todayChicago = getChicagoTodayYmd();
    const manualUpcoming = [];
    const manualPast = [];

    for (const r of allRows) {
      if (r.kind !== "itinerary" || !r.event_date) continue;
      const item = {
        id: r.id,
        audience: r.audience,
        kind: "itinerary",
        title: r.title,
        content: r.content || "",
        location: "",
        event_date: r.event_date,
        time_label: "",
        start_ms: 0,
        is_manual: true,
      };
      if (r.event_date >= todayChicago) manualUpcoming.push(item);
      else manualPast.push(item);
    }

    upcomingDates = [...calendarData.upcoming, ...manualUpcoming].sort(
      (a, b) =>
        a.event_date.localeCompare(b.event_date) ||
        (a.start_ms ?? 0) - (b.start_ms ?? 0) ||
        a.title.localeCompare(b.title)
    );

    pastDates = [...calendarData.past, ...manualPast].sort(
      (a, b) =>
        b.event_date.localeCompare(a.event_date) ||
        (b.start_ms ?? 0) - (a.start_ms ?? 0) ||
        a.title.localeCompare(b.title)
    );

    calendarError = calendarData.calendarError;
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#344059] flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-24 sm:px-6 lg:pb-24 lg:pt-36">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-black uppercase tracking-tight sm:text-4xl">{heading}</h1>
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 border border-[#344059] bg-[#344059] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider !text-white transition-colors hover:bg-[#D89B2B] hover:border-[#D89B2B]"
            >
              <Shield size={14} />
              <span>Manage Users &amp; Admins</span>
            </Link>
          )}
        </div>
        {!allowed ? (
          <p className="mt-6 text-[#667085]">
            This page is only available to {audience}s. Please contact an administrator if your
            role needs to be updated
            {profile?.role ? (
              <>
                , or head to your{" "}
                <Link
                  href={profile.role === "mentor" ? "/mentors" : "/fellows"}
                  className="font-semibold !text-[#D89B2B] !underline"
                >
                  {profile.role === "mentor" ? "Mentors" : "Fellows"} portal
                </Link>
              </>
            ) : null}
            .
          </p>
        ) : (
          <>
            <p className="mt-2 text-[#667085]">Important dates and program items from the Legacy Leaders team.</p>
            <section className="mt-10">
              <GoogleCalendar />
            </section>
            <div className="my-12 border-t border-[#e7dfce]" />
            <ClassPageContent
              audience={audience}
              programItems={programItems}
              upcomingDates={upcomingDates}
              pastDates={pastDates}
              calendarError={calendarError}
              isAdmin={isAdmin}
            />
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
