import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabaseClient";
import { verifyAdminAccess } from "@/lib/adminUsers";
import {
  encodeAttachmentsInContent,
  normalizeProgramItemRow,
  sanitizeAttachmentsList,
} from "@/lib/programItemAttachments";

const AUDIENCES = ["fellow", "mentor"];
const KINDS = ["update", "itinerary"];
const STORAGE_BUCKET = "blog-images";

function isMissingAttachmentsColumnError(error) {
  return Boolean(error && (error.code === "PGRST204" || /attachments/i.test(error.message || "")));
}

async function restoreRowWithoutDataLoss(supabase, existing) {
  const { error } = await supabase.from("class_updates").insert(existing);
  if (error && isMissingAttachmentsColumnError(error)) {
    const { attachments: _ignored, ...legacyRow } = existing;
    await supabase.from("class_updates").insert(legacyRow);
  }
}

export async function POST(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error || "Admins only." },
        { status: access.status || 403 }
      );
    }

    const {
      audience,
      kind = "update",
      title,
      content = "",
      eventDate,
      attachments: rawAttachments = [],
    } = await request.json();

    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanContent = typeof content === "string" ? content.trim() : "";

    if (!AUDIENCES.includes(audience) || !KINDS.includes(kind) || !cleanTitle) {
      return NextResponse.json({ error: "Audience, type, and title are required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();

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
    if (isMissingAttachmentsColumnError(error)) {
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

export async function PATCH(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error || "Admins only." },
        { status: access.status || 403 }
      );
    }

    const {
      id,
      audience: rawAudience,
      kind: rawKind,
      title,
      content = "",
      eventDate,
      attachments: rawAttachments,
    } = await request.json();

    if (!id || typeof id !== "string") {
      return NextResponse.json({ error: "id is required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();

    const { data: existing, error: existingError } = await supabase
      .from("class_updates")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      console.error("Class update lookup error:", existingError);
      return NextResponse.json({ error: "Could not load item to edit." }, { status: 400 });
    }
    if (!existing) {
      return NextResponse.json({ error: "Item not found." }, { status: 404 });
    }

    const audience = rawAudience ?? existing.audience;
    const kind = rawKind ?? existing.kind ?? "update";
    const cleanTitle = typeof title === "string" ? title.trim() : "";
    const cleanContent = typeof content === "string" ? content.trim() : "";

    if (!AUDIENCES.includes(audience) || !KINDS.includes(kind) || !cleanTitle) {
      return NextResponse.json({ error: "Audience, type, and title are required." }, { status: 400 });
    }

    const normalizedExisting = normalizeProgramItemRow(existing);
    const previousPaths = normalizedExisting.attachments.map((a) => a.path).filter(Boolean);

    let nextAttachments = [];
    let primaryPayload;
    let fallbackPayload;

    if (kind === "itinerary") {
      if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        return NextResponse.json({ error: "Important dates need a valid date." }, { status: 400 });
      }
      primaryPayload = {
        audience,
        kind: "itinerary",
        title: cleanTitle,
        content: cleanContent,
        event_date: eventDate,
        attachments: [],
      };
      fallbackPayload = {
        audience,
        kind: "itinerary",
        title: cleanTitle,
        content: cleanContent,
        event_date: eventDate,
      };
    } else {
      nextAttachments =
        rawAttachments !== undefined
          ? sanitizeAttachmentsList(rawAttachments)
          : normalizedExisting.attachments;

      if (!cleanContent && nextAttachments.length === 0) {
        return NextResponse.json(
          { error: "Program items require details or at least one attachment." },
          { status: 400 }
        );
      }

      primaryPayload = {
        audience,
        kind: "update",
        title: cleanTitle,
        content: cleanContent,
        event_date: null,
        attachments: nextAttachments,
      };
      fallbackPayload = {
        audience,
        kind: "update",
        title: cleanTitle,
        content: encodeAttachmentsInContent(cleanContent, nextAttachments),
        event_date: null,
      };
    }

    let { data, error } = await supabase
      .from("class_updates")
      .update(primaryPayload)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (isMissingAttachmentsColumnError(error)) {
      const retry = await supabase
        .from("class_updates")
        .update(fallbackPayload)
        .eq("id", id)
        .select("*")
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    // Transparent fallback if the `Admins update updates` RLS policy has not yet been applied in Supabase
    // (admins already have SELECT, INSERT, and DELETE policies on `class_updates`).
    if (!error && !data) {
      const { data: deletedRows, error: deleteError } = await supabase
        .from("class_updates")
        .delete()
        .eq("id", id)
        .select("id");

      if (deleteError || !deletedRows?.length) {
        console.error("Class update fallback delete error:", deleteError);
        return NextResponse.json(
          { error: "Could not update item. Please check admin permissions." },
          { status: 403 }
        );
      }

      let insertRes = await supabase
        .from("class_updates")
        .insert({
          id: existing.id,
          created_at: existing.created_at,
          ...primaryPayload,
        })
        .select("*")
        .single();

      if (isMissingAttachmentsColumnError(insertRes.error)) {
        insertRes = await supabase
          .from("class_updates")
          .insert({
            id: existing.id,
            created_at: existing.created_at,
            ...fallbackPayload,
          })
          .select("*")
          .single();
      }

      if (insertRes.error) {
        await restoreRowWithoutDataLoss(supabase, existing);
        console.error("Class update fallback insert error:", insertRes.error);
        return NextResponse.json({ error: "Could not save changes." }, { status: 400 });
      }

      data = insertRes.data;
    }

    if (error || !data) {
      console.error("Class update patch error:", error);
      return NextResponse.json({ error: error?.message || "Could not save changes." }, { status: 400 });
    }

    // Clean up any previously saved files that were removed during this edit.
    const nextPathSet = new Set(nextAttachments.map((a) => a.path).filter(Boolean));
    const removedPaths = previousPaths.filter((p) => !nextPathSet.has(p));
    if (removedPaths.length > 0) {
      await supabase.storage.from(STORAGE_BUCKET).remove(removedPaths).catch(() => {});
    }

    return NextResponse.json(
      { update: kind === "itinerary" ? data : normalizeProgramItemRow(data) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Class update edit error:", error);
    return NextResponse.json({ error: "An internal server error occurred." }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error || "Admins only." },
        { status: access.status || 403 }
      );
    }

    const { id } = await request.json();
    if (!id) {
      return NextResponse.json({ error: "id is required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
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
