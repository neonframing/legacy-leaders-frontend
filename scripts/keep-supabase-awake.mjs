#!/usr/bin/env node

// Pings Supabase PostgREST (and/or the deployed /api/health/supabase endpoint)
// so free-tier Supabase projects stay active and never auto-pause from inactivity.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function loadDotEnvIfNeeded() {
  for (const fileName of [".env.local", ".env"]) {
    const fullPath = path.join(projectRoot, fileName);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

async function main() {
  loadDotEnvIfNeeded();

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
  const siteHealthUrl = process.env.SITE_KEEPALIVE_URL || "";

  if (!supabaseUrl && !siteHealthUrl) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (or SITE_KEEPALIVE_URL)."
    );
    process.exit(1);
  }

  if (supabaseUrl && supabaseKey) {
    const started = Date.now();
    const res = await fetch(`${supabaseUrl}/rest/v1/posts?select=id&limit=1`, {
      method: "GET",
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`Supabase ping failed with HTTP ${res.status}: ${body}`);
      process.exit(1);
    }

    console.log(`Supabase PostgREST ping succeeded (HTTP ${res.status}, ${Date.now() - started}ms).`);
  }

  if (siteHealthUrl) {
    const started = Date.now();
    const res = await fetch(siteHealthUrl, { headers: { "Cache-Control": "no-cache" } });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`Site health check (${siteHealthUrl}) failed with HTTP ${res.status}: ${body}`);
      process.exit(1);
    }
    console.log(`Site health check succeeded (HTTP ${res.status}, ${Date.now() - started}ms).`);
  }
}

main().catch((err) => {
  console.error("Supabase keep-alive error:", err);
  process.exit(1);
});
