import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import {
  ADMIN_RLS_SQL_SNIPPET,
  loadAdminDashboardData,
  verifyAdminAccess,
} from "@/lib/adminUsers";

export const metadata = {
  title: "Admin User Management | Legacy Leaders",
};

export default async function AdminPage() {
  await auth.protect();
  const access = await verifyAdminAccess();

  let initialDashboard = null;
  let loadError = null;

  if (access.allowed) {
    try {
      initialDashboard = await loadAdminDashboardData(access.userId);
    } catch (err) {
      console.error("Failed to load admin dashboard:", err);
      loadError = err?.message || "Unable to load user directory.";
    }
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#344059] selection:bg-[#D89B2B] selection:text-white flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-16 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-3">
              <span className="h-[2px] w-8 bg-[#D89B2B]" />
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                Administration
              </span>
            </div>
            <h1 className="text-3xl font-black uppercase tracking-tight text-[#344059] sm:text-4xl">
              Users &amp; Admins
            </h1>
            <p className="mt-2 text-base text-[#667085]">
              Invite or create accounts, assign Fellow and Mentor roles, manage admin access, and remove users.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/blog"
              className="border border-[#344059] px-4 py-2 text-xs font-semibold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
            >
              Blog
            </Link>
            <Link
              href="/fellows"
              className="border border-[#344059] px-4 py-2 text-xs font-semibold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
            >
              Fellows Portal
            </Link>
            <Link
              href="/mentors"
              className="border border-[#344059] px-4 py-2 text-xs font-semibold uppercase tracking-wider !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
            >
              Mentors Portal
            </Link>
          </div>
        </div>

        {!access.allowed ? (
          <div className="border border-[#e7dfce] bg-[#fffdf8] p-8">
            <h2 className="text-xl font-bold text-[#344059]">Admin Access Required</h2>
            <p className="mt-2 text-sm text-[#667085]">
              Your account does not have administrator permissions. Contact an existing Legacy Leaders
              admin to be added.
            </p>
            <Link
              href="/blog"
              className="mt-5 inline-block border border-[#344059] bg-[#344059] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider !text-white transition-colors hover:bg-[#D89B2B] hover:border-[#D89B2B]"
            >
              Back to Blog
            </Link>
          </div>
        ) : loadError ? (
          <div className="border border-red-300 bg-red-50 p-6 text-sm text-red-700">
            {loadError}
          </div>
        ) : (
          <AdminDashboardClient
            initialDashboard={initialDashboard}
            sqlSnippet={ADMIN_RLS_SQL_SNIPPET}
          />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
