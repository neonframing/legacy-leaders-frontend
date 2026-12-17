"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

function generateTempPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(14);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 10000);
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export default function AdminDashboardClient({ initialDashboard, sqlSnippet }) {
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [addMode, setAddMode] = useState("invite"); // "invite" | "create"
  const [addForm, setAddForm] = useState({
    email: "",
    displayName: "",
    password: "",
    role: "fellow",
    isAdmin: false,
  });
  const [adding, setAdding] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all"); // "all" | "admins" | "fellows" | "mentors" | "blocked"
  const [busyKey, setBusyKey] = useState(null);
  const [feedback, setFeedback] = useState(null); // { type: "success" | "error", text: string }
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedPw, setCopiedPw] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (dashboard.users ?? []).filter((u) => {
      if (filter === "admins" && !u.isAdmin) return false;
      if (filter === "fellows" && u.role !== "fellow") return false;
      if (filter === "mentors" && u.role !== "mentor") return false;
      if (filter === "blocked" && !u.banned) return false;
      if (!q) return true;
      return (
        (u.displayName ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.username ?? "").toLowerCase().includes(q)
      );
    });
  }, [dashboard.users, search, filter]);

  async function refreshDashboard() {
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Failed to refresh users." });
        return;
      }
      setDashboard(data);
    } catch {
      setFeedback({ type: "error", text: "Network error while refreshing." });
    } finally {
      setRefreshing(false);
    }
  }

  async function handleAddUser(e) {
    e.preventDefault();
    setAdding(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: addMode,
          email: addForm.email,
          displayName: addForm.displayName,
          password: addForm.password,
          role: addForm.role,
          isAdmin: addForm.isAdmin,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not add user." });
        return;
      }

      if (data.dashboard) setDashboard(data.dashboard);
      setAddForm({
        email: "",
        displayName: "",
        password: "",
        role: "fellow",
        isAdmin: false,
      });
      setFeedback({ type: "success", text: data.message || "User added." });
    } catch {
      setFeedback({ type: "error", text: "Something went wrong. Please try again." });
    } finally {
      setAdding(false);
    }
  }

  async function runPatchAction(actionKey, payload) {
    setBusyKey(actionKey);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Update failed." });
        return;
      }
      if (data.dashboard) setDashboard(data.dashboard);
      setFeedback({ type: "success", text: data.message || "Updated." });
    } catch {
      setFeedback({ type: "error", text: "Network error. Please try again." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteUser(user) {
    const label = user.displayName || user.email || user.username || "this user";
    const confirmed = window.confirm(
      `Permanently remove ${label}? This will delete their login account, blog profile, posts, and comments.`
    );
    if (!confirmed) return;

    setBusyKey(`delete-${user.key}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clerkUserId: user.clerkUserId,
          profileId: user.profileId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not remove user." });
        return;
      }
      if (data.dashboard) setDashboard(data.dashboard);
      setFeedback({ type: "success", text: data.message || "User removed." });
    } catch {
      setFeedback({ type: "error", text: "Network error. Please try again." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRevokeInvite(inv) {
    if (!window.confirm(`Revoke pending invitation for ${inv.emailAddress}?`)) return;
    setBusyKey(`invite-${inv.id}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId: inv.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not revoke invitation." });
        return;
      }
      if (data.dashboard) setDashboard(data.dashboard);
      setFeedback({ type: "success", text: "Invitation revoked." });
    } catch {
      setFeedback({ type: "error", text: "Network error. Please try again." });
    } finally {
      setBusyKey(null);
    }
  }

  async function copySqlSnippet() {
    try {
      await navigator.clipboard.writeText(sqlSnippet);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // Fallback ignored
    }
  }

  async function handleGeneratePassword() {
    const pw = generateTempPassword();
    setAddForm((prev) => ({ ...prev, password: pw }));
    try {
      await navigator.clipboard.writeText(pw);
      setCopiedPw(true);
      setTimeout(() => setCopiedPw(false), 2500);
    } catch {
      // Clipboard optional
    }
  }

  const stats = dashboard.stats ?? {
    totalUsers: 0,
    admins: 0,
    fellows: 0,
    mentors: 0,
    pendingInvites: 0,
  };

  return (
    <div className="space-y-10">
      {/* --- ONE-TIME DB POLICY BANNER (only shown until SQL snippet or SUPABASE_SERVICE_ROLE_KEY is active) --- */}
      {!dashboard.dbSetupReady && (
        <div className="border-l-4 border-[#D89B2B] bg-[#fffdf8] p-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                One-Time Database Policy Setup
              </p>
              <h2 className="mt-1 text-lg font-bold text-[#344059]">
                Enable Admin Role &amp; Profile Writes in Supabase
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-[#667085]">
                Email invitations and login blocking already work immediately. To let this page also
                promote/demote admins and create or delete profiles in Supabase, paste the SQL below
                once into <strong>Supabase Dashboard &rarr; SQL Editor</strong> (or set{" "}
                <code className="bg-[#f6f1e8] px-1.5 py-0.5 text-xs text-[#344059]">
                  SUPABASE_SERVICE_ROLE_KEY
                </code>{" "}
                in your environment), then click <strong>Re-check Setup</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copySqlSnippet}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#344059] bg-[#344059] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-[#D89B2B] hover:border-[#D89B2B]"
              >
                {copiedSql ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedSql ? "Copied SQL" : "Copy SQL"}</span>
              </button>
              <button
                type="button"
                onClick={refreshDashboard}
                disabled={refreshing}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#344059] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:bg-[#344059] hover:text-white disabled:opacity-50"
              >
                <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                <span>Re-check Setup</span>
              </button>
            </div>
          </div>
          <details className="mt-4">
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-[#344059] hover:text-[#D89B2B]">
              View SQL Snippet
            </summary>
            <pre className="mt-2 max-h-56 overflow-auto border border-[#e7dfce] bg-white p-3 text-xs text-[#344059]">
              {sqlSnippet}
            </pre>
          </details>
        </div>
      )}

      {/* --- STATS BAR --- */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {[
          { label: "Total Users", value: stats.totalUsers },
          { label: "Admins", value: stats.admins },
          { label: "Fellows", value: stats.fellows },
          { label: "Mentors", value: stats.mentors },
          { label: "Pending Invites", value: stats.pendingInvites },
        ].map((card) => (
          <div key={card.label} className="border border-[#e7dfce] bg-[#fffdf8] p-4">
            <p className="text-2xl font-black tracking-tight text-[#344059]">{card.value}</p>
            <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-[#667085]">
              {card.label}
            </p>
          </div>
        ))}
      </div>

      {/* --- FEEDBACK BANNER --- */}
      {feedback && (
        <div
          className={`border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-red-300 bg-red-50 text-red-700"
              : "border-emerald-300 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* --- ADD USER / ADMIN PANEL --- */}
      <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e7dfce] pb-5">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black uppercase tracking-tight text-[#344059]">
              <UserPlus size={20} className="text-[#D89B2B]" />
              <span>Add User or Admin</span>
            </h2>
            <p className="mt-1 text-sm text-[#667085]">
              Send an email invitation link or create an account directly with a temporary password.
            </p>
          </div>

          <div className="inline-flex border border-[#e7dfce] bg-white p-1">
            <button
              type="button"
              onClick={() => setAddMode("invite")}
              className={`inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                addMode === "invite"
                  ? "bg-[#344059] text-white"
                  : "text-[#667085] hover:text-[#344059]"
              }`}
            >
              <Mail size={14} />
              <span>Email Invite</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode("create")}
              className={`inline-flex cursor-pointer items-center gap-1.5 px-3.5 py-2 text-xs font-bold uppercase tracking-wider transition-colors ${
                addMode === "create"
                  ? "bg-[#344059] text-white"
                  : "text-[#667085] hover:text-[#344059]"
              }`}
            >
              <KeyRound size={14} />
              <span>Create Directly</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAddUser} className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={addForm.email}
                onChange={(e) => setAddForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="member@example.com"
                className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
              />
            </div>

            {addMode === "create" && (
              <>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                    Full Name (Display Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={addForm.displayName}
                    onChange={(e) => setAddForm((p) => ({ ...p, displayName: e.target.value }))}
                    placeholder="e.g. Mary Jane Smith"
                    className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                      Temporary Password *
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-[#D89B2B] hover:underline"
                    >
                      {copiedPw ? "Generated & Copied!" : "Generate"}
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={addForm.password}
                    onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="At least 8 characters"
                    className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 font-mono text-sm focus:border-[#D89B2B] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                Member Role
              </label>
              <select
                value={addForm.role}
                onChange={(e) => setAddForm((p) => ({ ...p, role: e.target.value }))}
                className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
              >
                <option value="fellow">Fellow</option>
                <option value="mentor">Mentor</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
              <input
                type="checkbox"
                checked={addForm.isAdmin}
                onChange={(e) => setAddForm((p) => ({ ...p, isAdmin: e.target.checked }))}
                className="h-4 w-4 accent-[#D89B2B]"
              />
              <span className="text-sm font-semibold text-[#344059]">
                Grant Admin Access (can moderate posts, manage updates, and manage users)
              </span>
            </label>

            <button
              type="submit"
              disabled={adding}
              className="inline-flex cursor-pointer items-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-6 py-3 text-xs font-bold uppercase tracking-widest text-white transition-all hover:bg-[#344059] hover:border-[#344059] disabled:opacity-50"
            >
              {adding ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
              <span>
                {adding
                  ? addMode === "invite"
                    ? "Sending Invite..."
                    : "Creating User..."
                  : addMode === "invite"
                    ? "Send Invitation"
                    : "Create User"}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* --- PENDING INVITATIONS --- */}
      {dashboard.invitations?.length > 0 && (
        <section className="border border-[#e7dfce] bg-white p-6">
          <h3 className="text-sm font-bold uppercase tracking-[0.18em] text-[#344059]">
            Pending Email Invitations ({dashboard.invitations.length})
          </h3>
          <div className="mt-4 divide-y divide-[#e7dfce]">
            {dashboard.invitations.map((inv) => {
              const isBusy = busyKey === `invite-${inv.id}`;
              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-sm font-semibold text-[#344059]">{inv.emailAddress}</span>
                    <span className="border border-[#e7dfce] bg-[#f6f1e8] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#344059]">
                      {inv.role}
                    </span>
                    {inv.isAdmin && (
                      <span className="bg-[#D89B2B] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                        + Admin
                      </span>
                    )}
                    {inv.createdAt && (
                      <span className="text-xs text-[#667085]">
                        Invited {new Date(inv.createdAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRevokeInvite(inv)}
                    className="cursor-pointer border border-red-300 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-red-600 transition-colors hover:bg-red-600 hover:text-white disabled:opacity-50"
                  >
                    {isBusy ? "Revoking..." : "Revoke"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* --- USERS & ADMINS DIRECTORY --- */}
      <section className="border border-[#e7dfce] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="flex items-center gap-2 text-lg font-black uppercase tracking-tight text-[#344059]">
            <Users size={20} className="text-[#D89B2B]" />
            <span>Members &amp; Admins ({filteredUsers.length})</span>
          </h2>

          <button
            type="button"
            onClick={refreshDashboard}
            disabled={refreshing}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#e7dfce] bg-[#fffdf8] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-[#344059] transition-colors hover:border-[#344059] disabled:opacity-50"
          >
            <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search & Filter Controls */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, or @username..."
              className="w-full border border-[#e7dfce] bg-[#fffdf8] py-2.5 pl-9 pr-3 text-sm focus:border-[#D89B2B] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "admins", label: "Admins" },
              { id: "fellows", label: "Fellows" },
              { id: "mentors", label: "Mentors" },
              { id: "blocked", label: "Blocked" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                  filter === tab.id
                    ? "border-[#344059] bg-[#344059] text-white"
                    : "border-[#e7dfce] bg-white text-[#667085] hover:text-[#344059]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* User Rows */}
        <div className="mt-6 divide-y divide-[#e7dfce]">
          {filteredUsers.map((user) => {
            const adminBusy = busyKey === `admin-${user.key}`;
            const roleBusy = busyKey === `role-${user.key}`;
            const banBusy = busyKey === `ban-${user.key}`;
            const deleteBusy = busyKey === `delete-${user.key}`;
            const rowBusy = adminBusy || roleBusy || banBusy || deleteBusy;

            return (
              <div
                key={user.key}
                className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
              >
                {/* Left: User Identity */}
                <div className="flex min-w-0 items-start gap-3.5">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.displayName}
                      className="h-11 w-11 shrink-0 rounded-full border border-[#e7dfce] object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f6f1e8] text-sm font-bold uppercase text-[#344059]">
                      {(user.displayName || "?").slice(0, 1)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#344059]">{user.displayName}</span>
                      {user.isSelf && (
                        <span className="border border-[#344059]/30 bg-[#f6f1e8] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#344059]">
                          You
                        </span>
                      )}
                      {user.isAdmin && (
                        <span className="bg-[#D89B2B] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Admin
                        </span>
                      )}
                      {user.banned && (
                        <span className="bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          Blocked
                        </span>
                      )}
                      {!user.hasProfile && (
                        <span className="border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-800">
                          No Blog Profile Yet
                        </span>
                      )}
                      {!user.hasClerkAccount && (
                        <span className="border border-gray-300 bg-gray-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-600">
                          Profile Only
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667085]">
                      {user.email && <span>{user.email}</span>}
                      {user.username && (
                        <Link
                          href={`/blog/profile/${encodeURIComponent(user.username)}`}
                          className="font-mono !text-[#D89B2B] hover:!underline"
                        >
                          @{user.username}
                        </Link>
                      )}
                      {user.createdAt && (
                        <span>Joined {new Date(user.createdAt).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Role & Admin Actions */}
                <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                  {/* Role Selector (Fellow / Mentor) */}
                  <select
                    aria-label={`Role for ${user.displayName}`}
                    value={user.role || ""}
                    disabled={rowBusy}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      if (!nextRole) return;
                      runPatchAction(`role-${user.key}`, {
                        action: "updateRole",
                        clerkUserId: user.clerkUserId,
                        profileId: user.profileId,
                        role: nextRole,
                      });
                    }}
                    className="h-8 border border-[#e7dfce] bg-[#fffdf8] px-2.5 text-xs font-semibold uppercase tracking-wider text-[#344059] focus:border-[#D89B2B] focus:outline-none disabled:opacity-50"
                  >
                    {!user.role && <option value="">Assign Role...</option>}
                    <option value="fellow">Fellow</option>
                    <option value="mentor">Mentor</option>
                  </select>

                  {/* Promote / Demote Admin */}
                  {user.hasClerkAccount && (
                    <button
                      type="button"
                      disabled={rowBusy || (user.isSelf && user.isAdmin)}
                      title={
                        user.isSelf && user.isAdmin
                          ? "You cannot remove your own admin status"
                          : user.isAdmin
                            ? "Remove Admin privileges"
                            : "Promote to Admin"
                      }
                      onClick={() =>
                        runPatchAction(`admin-${user.key}`, {
                          action: "toggleAdmin",
                          clerkUserId: user.clerkUserId,
                          makeAdmin: !user.isAdmin,
                        })
                      }
                      className={`inline-flex h-8 cursor-pointer items-center gap-1.5 border px-3 text-xs font-semibold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        user.isAdmin
                          ? "border-[#344059]/30 bg-white text-[#344059] hover:border-[#344059] hover:bg-[#344059] hover:text-white"
                          : "border-[#D89B2B] bg-[#fffdf8] text-[#D89B2B] hover:bg-[#D89B2B] hover:text-white"
                      }`}
                    >
                      {user.isAdmin ? <ShieldOff size={13} /> : <Shield size={13} />}
                      <span>
                        {adminBusy
                          ? "Saving..."
                          : user.isAdmin
                            ? "Remove Admin"
                            : "Make Admin"}
                      </span>
                    </button>
                  )}

                  {/* Block / Unblock Login */}
                  {user.hasClerkAccount && !user.isSelf && (
                    <button
                      type="button"
                      disabled={rowBusy}
                      onClick={() =>
                        runPatchAction(`ban-${user.key}`, {
                          action: "toggleBan",
                          clerkUserId: user.clerkUserId,
                          ban: !user.banned,
                        })
                      }
                      className="inline-flex h-8 cursor-pointer items-center gap-1 border border-[#e7dfce] bg-white px-2.5 text-xs font-semibold uppercase tracking-wider text-[#667085] transition-colors hover:border-[#344059] hover:text-[#344059] disabled:opacity-40"
                    >
                      {user.banned ? <UserCheck size={13} /> : <Ban size={13} />}
                      <span>{banBusy ? "..." : user.banned ? "Unblock" : "Block"}</span>
                    </button>
                  )}

                  {/* Delete User */}
                  {!user.isSelf && (
                    <button
                      type="button"
                      disabled={rowBusy}
                      onClick={() => handleDeleteUser(user)}
                      className="inline-flex h-8 cursor-pointer items-center gap-1 border border-red-300 bg-white px-2.5 text-xs font-semibold uppercase tracking-wider text-red-600 transition-colors hover:border-red-600 hover:bg-red-600 hover:text-white disabled:opacity-40"
                    >
                      <Trash2 size={13} />
                      <span>{deleteBusy ? "Removing..." : "Remove"}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {filteredUsers.length === 0 && (
            <p className="py-8 text-center text-sm text-[#667085]">
              No users match your current search or filter.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
