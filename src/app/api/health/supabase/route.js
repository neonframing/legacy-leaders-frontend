import { NextResponse } from "next/server";
import { supabasePublic } from "@/lib/supabaseClient";

export const dynamic = "force-dynamic";

// Lightweight public keep-alive & health-check endpoint.
// Executes a minimal PostgREST query against Supabase so free-tier projects
// do not pause after 7 days of low traffic.
export async function GET() {
  const startedAt = Date.now();

  try {
    const { error } = await supabasePublic
      .from("posts")
      .select("id", { head: true, count: "exact" })
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          status: "unhealthy",
          error: error.message,
          latencyMs: Date.now() - startedAt,
          checkedAt: new Date().toISOString(),
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        latencyMs: Date.now() - startedAt,
        checkedAt: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        status: "unhealthy",
        error: err?.message || "Supabase health check failed.",
        latencyMs: Date.now() - startedAt,
        checkedAt: new Date().toISOString(),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
