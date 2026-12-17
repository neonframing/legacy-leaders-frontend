import { NextResponse } from "next/server";
import { verifyAdminAccess } from "@/lib/adminUsers";

export async function GET() {
  try {
    const access = await verifyAdminAccess();
    return NextResponse.json({ isAdmin: Boolean(access.allowed) }, { status: 200 });
  } catch {
    return NextResponse.json({ isAdmin: false }, { status: 200 });
  }
}
