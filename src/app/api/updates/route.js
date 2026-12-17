import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createClerkSupabaseServerClient } from "@/lib/supabaseClient";
import {
  encodeAttachmentsInContent,
  normalizeProgramItemRow,
  sanitizeAttachmentsList,
} from "@/lib/programItemAttachments";

const AUDIENCES = ["fellow", "mentor"];
const KINDS = ["update", "itinerary"];
const STORAGE_BUCKET = "blog-images";

// Row Level Security restricts both handlers to admins; a non-admin write affects no rows or errors.
export async function POST(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
    }

    const {
      audience,
      kind = "update",
      title,
      content = "",
      eventDate,
      attachments: rawAttachments = [],
    } = await request.json();

    const cleanTitle = title?.trim();
    const cleanContent = content?.trim() ?? "";

    if (!AUDIENCES.includes(audience) || !KINDS.includes(kind) || !cleanTitle) {
      return NextResponse.json({ error: "Audience, type, and title are required." }, { status: 400 });
    }

    const supabase = createClerkSupabaseServerClient();

    if (kind === "itinerary") {
      if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        return NextResponse.json({ error: "Important dates need a valid date." }, { status: 400 });
      }

      const { data, error } = await supabase
        .from("class_updates")
        .insert({
          audience,
          kind: "itinerary",
          title: cleanTitle,
          content: cleanContent,
          event_date: eventDate,
        })
        .select()
        .single();

      if (error) {
        console.error("Important date insert error:", error);
        return NextResponse.json({ error: "Admins only." }, { status: 403 });
      }
      return NextResponse.json({ update: data }, { status: 200 });
    }

    const attachments = sanitizeAttachmentsList(rawAttachments);
    if (!cleanContent && attachments.length === 0) {
      return NextResponse.json(
        { error: "Program items require details or at least one attachment." },
        { status: 400 }
      );
    }

    // First attempt inserting with the native `attachments` JSONB column.
    let { data, error } = await supabase
      .from("class_updates")
      .insert({
        audience,
        kind: "update",
        title: cleanTitle,
        content: cleanContent,
        event_date: null,
        attachments,
      })
      .select()
      .single();

    // Transparent fallback if `attachments` column has not yet been migrated in Supabase.
    if (error && (error.code === "PGRST204" || /attachments/i.test(error.message || ""))) {
      const fallbackContent = encodeAttachmentsInContent(cleanContent, attachments);
      const retry = await supabase
        .from("class_updates")
        .insert({
          audience,
          kind: "update",
          title: cleanTitle,
          content: fallbackContent,
          event_date: null,
        })
        .select()
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error("Program item insert error:", error);
      return NextResponse.json({ error: "Admins only." }, { status: 403 });
    }
    return NextResponse.json({ update: normalizeProgramItemRow(data) }, { status: 200 });
  } catch (error) {
    console.error("Class update error:", error);
    return NextResponse.json({ error: "An internal server error occurred." }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
    }

    const { id } = await request.json();
    if (!id) {
      return NextResponse.json({ error: "id is required." }, { status: 400 });
    }

    const supabase = createClerkSupabaseServerClient();
    const { data, error } = await supabase.from("class_updates").delete().eq("id", id).select("*");
    if (error || !data?.length) {
      return NextResponse.json({ error: "Not allowed." }, { status: 403 });
    }

    // Best-effort cleanup of any attached files stored in Supabase Storage.
    const removedRow = normalizeProgramItemRow(data[0]);
    const storagePaths = removedRow.attachments.map((a) => a.path).filter(Boolean);
    if (storagePaths.length > 0) {
      await supabase.storage.from(STORAGE_BUCKET).remove(storagePaths).catch(() => {});
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Class update delete error:", error);
    return NextResponse.json({ error: "An internal server error occurred." }, { status: 500 });
  }
}
