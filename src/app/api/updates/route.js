import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabaseClient";
import { verifyAdminAccess } from "@/lib/adminUsers";
import {
  compareProgramItems,
  encodeAttachmentsInContent,
  encodeProgramItemFallbackContent,
  normalizeProgramItemRow,
  sanitizeAttachmentsList,
} from "@/lib/programItemAttachments";

const AUDIENCES = ["fellow", "mentor"];
const KINDS = ["update", "itinerary"];
const STORAGE_BUCKET = "blog-images";

function isMissingColumnError(error, columnName) {
  if (!error) return false;
  const msg = error.message || "";
  if (columnName) {
    return (
      (error.code === "PGRST204" || error.code === "42703") &&
      new RegExp(columnName, "i").test(msg)
    ) || new RegExp(`column.*${columnName}|'${columnName}'`, "i").test(msg);
  }
  return error.code === "PGRST204" || error.code === "42703";
}

function buildUpdatePayloadForExistingRow(existing, desired) {
  const hasAttachmentsCol = Object.prototype.hasOwnProperty.call(existing, "attachments");
  const hasSortOrderCol = Object.prototype.hasOwnProperty.call(existing, "sort_order");

  const payload = {
    audience: desired.audience,
    kind: desired.kind,
    title: desired.title,
    event_date: desired.event_date,
  };

  if (desired.kind === "itinerary") {
    payload.content = desired.content;
    if (hasAttachmentsCol) payload.attachments = [];
    if (hasSortOrderCol) payload.sort_order = null;
    return payload;
  }

  const atts = desired.attachments ?? [];
  const sortOrder =
    typeof desired.sort_order === "number" && Number.isFinite(desired.sort_order)
      ? Math.trunc(desired.sort_order)
      : null;

  if (hasAttachmentsCol) {
    payload.attachments = atts;
  }
  if (hasSortOrderCol) {
    payload.sort_order = sortOrder;
  }

  payload.content =
    hasAttachmentsCol && hasSortOrderCol
      ? desired.content
      : encodeProgramItemFallbackContent(desired.content, {
          attachments: hasAttachmentsCol ? [] : atts,
          sortOrder: hasSortOrderCol ? null : sortOrder,
        });

  return payload;
}

async function restoreRowWithoutDataLoss(supabase, existing) {
  const { error } = await supabase.from("class_updates").insert(existing);
  if (error && isMissingColumnError(error)) {
    const { attachments: _a, sort_order: _s, ...legacyRow } = existing;
    await supabase.from("class_updates").insert(legacyRow);
  }
}

async function persistExistingClassUpdateRow(supabase, existing, desired) {
  const payload = buildUpdatePayloadForExistingRow(existing, desired);

  let { data, error } = await supabase
    .from("class_updates")
    .update(payload)
    .eq("id", existing.id)
    .select("*")
    .maybeSingle();

  // Safety retry if schema cache disagrees with detected columns.
  if (isMissingColumnError(error, "attachments") || isMissingColumnError(error, "sort_order")) {
    const legacyPayload = {
      audience: desired.audience,
      kind: desired.kind,
      title: desired.title,
      event_date: desired.event_date,
      content:
        desired.kind === "itinerary"
          ? desired.content
          : encodeProgramItemFallbackContent(desired.content, {
              attachments: desired.attachments ?? [],
              sortOrder: desired.sort_order ?? null,
            }),
    };
    const retry = await supabase
      .from("class_updates")
      .update(legacyPayload)
      .eq("id", existing.id)
      .select("*")
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }

  // Transparent fallback if `Admins update updates` RLS policy has not yet been applied in Supabase.
  if (!error && !data) {
    const { data: deletedRows, error: deleteError } = await supabase
      .from("class_updates")
      .delete()
      .eq("id", existing.id)
      .select("id");

    if (deleteError || !deletedRows?.length) {
      return {
        data: null,
        error: deleteError || new Error("Could not update item. Please check admin permissions."),
        forbidden: true,
      };
    }

    let insertRes = await supabase
      .from("class_updates")
      .insert({
        id: existing.id,
        created_at: existing.created_at,
        ...payload,
      })
      .select("*")
      .single();

    if (
      isMissingColumnError(insertRes.error, "attachments") ||
      isMissingColumnError(insertRes.error, "sort_order")
    ) {
      const legacyPayload = {
        id: existing.id,
        created_at: existing.created_at,
        audience: desired.audience,
        kind: desired.kind,
        title: desired.title,
        event_date: desired.event_date,
        content:
          desired.kind === "itinerary"
            ? desired.content
            : encodeProgramItemFallbackContent(desired.content, {
                attachments: desired.attachments ?? [],
                sortOrder: desired.sort_order ?? null,
              }),
      };
      insertRes = await supabase.from("class_updates").insert(legacyPayload).select("*").single();
    }

    if (insertRes.error) {
      await restoreRowWithoutDataLoss(supabase, existing);
      return { data: null, error: insertRes.error, forbidden: false };
    }

    data = insertRes.data;
  }

  return { data, error, forbidden: false };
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
    if (isMissingColumnError(error, "attachments")) {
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
    let desired;

    if (kind === "itinerary") {
      if (!eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
        return NextResponse.json({ error: "Important dates need a valid date." }, { status: 400 });
      }
      desired = {
        audience,
        kind: "itinerary",
        title: cleanTitle,
        content: cleanContent,
        event_date: eventDate,
        attachments: [],
        sort_order: null,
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

      // Preserve the item's custom drag position unless it was moved to a different audience portal.
      const preservedSortOrder =
        audience === existing.audience ? normalizedExisting.sort_order : null;

      desired = {
        audience,
        kind: "update",
        title: cleanTitle,
        content: cleanContent,
        event_date: null,
        attachments: nextAttachments,
        sort_order: preservedSortOrder,
      };
    }

    const { data, error, forbidden } = await persistExistingClassUpdateRow(
      supabase,
      existing,
      desired
    );

    if (forbidden) {
      return NextResponse.json(
        { error: "Could not update item. Please check admin permissions." },
        { status: 403 }
      );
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

// PUT /api/updates — saves custom drag-and-drop ordering for an audience's Program Items.
export async function PUT(request) {
  try {
    const access = await verifyAdminAccess();
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.error || "Admins only." },
        { status: access.status || 403 }
      );
    }

    const { audience, orderedIds } = await request.json();

    if (!AUDIENCES.includes(audience) || !Array.isArray(orderedIds) || orderedIds.length === 0) {
      return NextResponse.json(
        { error: "Audience and orderedIds are required." },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdminClient();
    const { data: rows, error: listError } = await supabase
      .from("class_updates")
      .select("*")
      .eq("audience", audience)
      .order("created_at", { ascending: false });

    if (listError) {
      console.error("Program item reorder lookup error:", listError);
      return NextResponse.json({ error: "Could not load program items." }, { status: 400 });
    }

    const programRows = (rows ?? []).filter((r) => r.kind !== "itinerary");
    const rowById = new Map(programRows.map((r) => [r.id, r]));

    const seen = new Set();
    const finalRows = [];

    for (const rawId of orderedIds) {
      if (typeof rawId !== "string" || seen.has(rawId)) continue;
      const matched = rowById.get(rawId);
      if (matched) {
        seen.add(rawId);
        finalRows.push(matched);
      }
    }

    const remaining = programRows
      .filter((r) => !seen.has(r.id))
      .map(normalizeProgramItemRow)
      .sort(compareProgramItems);

    for (const normRem of remaining) {
      const orig = rowById.get(normRem.id);
      if (orig) finalRows.push(orig);
    }

    const updatesToRun = [];
    finalRows.forEach((rawRow, idx) => {
      const targetOrder = idx + 1;
      const norm = normalizeProgramItemRow(rawRow);
      const hasSortCol = Object.prototype.hasOwnProperty.call(rawRow, "sort_order");
      const alreadyMatches = hasSortCol
        ? rawRow.sort_order === targetOrder
        : norm.sort_order === targetOrder;

      if (!alreadyMatches) {
        updatesToRun.push({
          rawRow,
          desired: {
            audience: rawRow.audience,
            kind: rawRow.kind || "update",
            title: rawRow.title,
            content: norm.content,
            event_date: null,
            attachments: norm.attachments,
            sort_order: targetOrder,
          },
        });
      }
    });

    if (updatesToRun.length > 0) {
      const results = await Promise.all(
        updatesToRun.map(({ rawRow, desired }) =>
          persistExistingClassUpdateRow(supabase, rawRow, desired)
        )
      );
      const failed = results.find((r) => r.error || !r.data);
      if (failed) {
        console.error("Program item reorder save error:", failed.error);
        return NextResponse.json(
          { error: failed.error?.message || "Could not save item order." },
          { status: failed.forbidden ? 403 : 400 }
        );
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error("Program item reorder error:", error);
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
