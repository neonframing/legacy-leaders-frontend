import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { createClerkSupabaseServerClient } from "@/lib/supabaseClient";
import { getFileExtension } from "@/lib/programItemAttachments";

const STORAGE_BUCKET = "blog-images";
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// Block active web scripts and executables from being uploaded to public storage.
const BLOCKED_EXTENSIONS = new Set([
  "html",
  "htm",
  "xhtml",
  "svg",
  "svgz",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "exe",
  "msi",
  "bat",
  "cmd",
  "com",
  "scr",
  "sh",
  "bash",
  "zsh",
  "php",
  "py",
  "rb",
  "jar",
]);

const BLOCKED_MIMES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
  "text/javascript",
  "application/javascript",
  "application/x-msdownload",
  "application/x-executable",
  "application/x-sh",
]);

function buildStoragePath(userId, originalName) {
  const safeBase = (originalName || "attachment")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(-100);
  const rand = Math.random().toString(36).slice(2, 8);
  return `program-items/${userId}/${Date.now()}-${rand}-${safeBase}`;
}

function validateFileMeta(fileName, contentType, fileSize) {
  if (!fileName || typeof fileName !== "string") {
    return "File name is required.";
  }
  const ext = getFileExtension(fileName);
  const mime = (contentType || "").toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext) || BLOCKED_MIMES.has(mime)) {
    return "This file type is not allowed for security reasons.";
  }
  if (Number.isFinite(fileSize) && fileSize > MAX_FILE_SIZE) {
    return "File must be smaller than 50MB.";
  }
  return null;
}

async function requireAdmin() {
  const { userId } = await auth();
  if (!userId) {
    return { error: NextResponse.json({ error: "You must be signed in." }, { status: 401 }) };
  }
  const supabase = createClerkSupabaseServerClient();
  const { data: admin } = await supabase
    .from("admins")
    .select("clerk_user_id")
    .eq("clerk_user_id", userId)
    .maybeSingle();

  if (!admin) {
    return { error: NextResponse.json({ error: "Admins only." }, { status: 403 }) };
  }
  return { userId, supabase };
}

// POST /api/updates/upload
// - JSON body `{ fileName, contentType, fileSize }`: issues a Supabase Storage signed upload URL
//   so the browser can upload large media, PowerPoints, and Word documents directly to Storage.
// - Multipart FormData `{ file }`: direct server fallback upload.
export async function POST(request) {
  try {
    const authResult = await requireAdmin();
    if (authResult.error) return authResult.error;
    const { userId, supabase } = authResult;

    const reqContentType = request.headers.get("content-type") || "";

    if (reqContentType.includes("application/json")) {
      const { fileName, contentType, fileSize } = await request.json();
      const validationError = validateFileMeta(fileName, contentType, Number(fileSize));
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }

      const path = buildStoragePath(userId, fileName);
      const { data: signed, error: signError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUploadUrl(path);

      if (signError || !signed?.signedUrl) {
        console.error("Signed upload URL error:", signError);
        return NextResponse.json(
          { error: signError?.message || "Could not prepare upload." },
          { status: 400 }
        );
      }

      const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);

      return NextResponse.json(
        {
          signedUrl: signed.signedUrl,
          token: signed.token,
          path,
          publicUrl: pub.publicUrl,
        },
        { status: 200 }
      );
    }

    // Multipart FormData fallback
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }

    const validationError = validateFileMeta(file.name, file.type, file.size);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const path = buildStoragePath(userId, file.name);
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, { contentType: file.type || "application/octet-stream" });

    if (uploadError) {
      console.error("Attachment upload error:", uploadError);
      return NextResponse.json({ error: uploadError.message }, { status: 400 });
    }

    const { data: pub } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path);
    return NextResponse.json({ publicUrl: pub.publicUrl, path }, { status: 200 });
  } catch (error) {
    console.error("Program item upload error:", error);
    return NextResponse.json({ error: "An internal server error occurred." }, { status: 500 });
  }
}
