"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Loader2, Lock, PenLine } from "lucide-react";
import ImageDropzone from "@/components/blog/ImageDropzone";
import SocialLinks, {
  SOCIAL_CONFIG,
  normalizeSocialUrl,
} from "@/components/blog/SocialLinks";
import { normalizeUsername } from "@/lib/username";

const BIO_MAX_LENGTH = 500;

function getInitials(displayName, username) {
  const source = (displayName || username || "").trim();
  if (!source) return "";
  const parts = source.split(/[\s-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function ProfileForm({ initialProfile, suggestedProfile, roleLocked = false }) {
  const router = useRouter();
  const isEditing = Boolean(initialProfile?.username);
  const seed = initialProfile ?? suggestedProfile;

  const [form, setForm] = useState({
    username: seed?.username ? normalizeUsername(seed.username) : "",
    displayName: seed?.display_name ?? "",
    role: seed?.role ?? "fellow",
    bio: initialProfile?.bio ?? "",
    avatarUrl: seed?.avatar_url ?? "",
    socials: {
      linkedin: initialProfile?.socials?.linkedin ?? "",
      instagram: initialProfile?.socials?.instagram ?? "",
      facebook: initialProfile?.socials?.facebook ?? "",
      x: initialProfile?.socials?.x ?? "",
      website: initialProfile?.socials?.website ?? "",
    },
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const usernamePreview = normalizeUsername(form.username);
  const initials = getInitials(form.displayName, usernamePreview);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (error) setError(null);
  }

  function handleUsernameBlur() {
    setForm((prev) => ({ ...prev, username: normalizeUsername(prev.username) }));
  }

  function handleSocialChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, socials: { ...prev.socials, [name]: value } }));
  }

  function handleSocialBlur(field) {
    setForm((prev) => {
      const raw = prev.socials[field];
      const normalized = normalizeSocialUrl(field, raw);
      if (!raw.trim() || !normalized) return prev;
      return {
        ...prev,
        socials: { ...prev.socials, [field]: normalized },
      };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const cleanUsername = normalizeUsername(form.username);
    const cleanDisplayName = form.displayName.trim();

    if (!cleanUsername) {
      setError("Please enter a username with at least one letter or number.");
      return;
    }
    if (!cleanDisplayName) {
      setError("Please enter your display name.");
      return;
    }

    const cleanedSocials = {};
    for (const { key, label } of SOCIAL_CONFIG) {
      const raw = (form.socials[key] ?? "").trim();
      if (!raw) continue;
      const normalized = normalizeSocialUrl(key, raw);
      if (!normalized) {
        setError(`Please enter a valid URL or handle for ${label}.`);
        return;
      }
      cleanedSocials[key] = normalized;
    }

    setForm((prev) => ({
      ...prev,
      username: cleanUsername,
      displayName: cleanDisplayName,
      socials: {
        linkedin: cleanedSocials.linkedin ?? "",
        instagram: cleanedSocials.instagram ?? "",
        facebook: cleanedSocials.facebook ?? "",
        x: cleanedSocials.x ?? "",
        website: cleanedSocials.website ?? "",
      },
    }));
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/blog/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          username: cleanUsername,
          displayName: cleanDisplayName,
          socials: cleanedSocials,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }

      router.push(`/blog/profile/${encodeURIComponent(data.profile.username)}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const cancelHref = isEditing
    ? `/blog/profile/${encodeURIComponent(initialProfile.username)}`
    : "/blog";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* --- 1. IDENTITY & PHOTO --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-6 border-b border-[#e7dfce] pb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              01 &middot; Identity
            </p>
            <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
              Profile Photo &amp; Name
            </h2>
          </div>

          <div className="space-y-5">
            <ImageDropzone
              label="Profile Photo"
              avatar
              initials={initials}
              value={form.avatarUrl}
              onChange={(url) => setForm((prev) => ({ ...prev, avatarUrl: url }))}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                  Display Name *
                </label>
                <input
                  name="displayName"
                  value={form.displayName}
                  onChange={handleChange}
                  required
                  placeholder="e.g. Mary Jane Smith"
                  className="mt-1.5 w-full border border-[#e7dfce] bg-white p-3 text-sm text-[#344059] focus:border-[#D89B2B] focus:outline-none"
                />
                <p className="mt-1 text-xs text-[#667085]">
                  Shown on your blog posts, comments, and member profile.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                  Username *
                </label>
                <div className="mt-1.5 flex items-stretch border border-[#e7dfce] bg-white focus-within:border-[#D89B2B]">
                  <span className="inline-flex select-none items-center border-r border-[#e7dfce] bg-[#f6f1e8] px-3 font-mono text-sm font-semibold text-[#667085]">
                    @
                  </span>
                  <input
                    name="username"
                    value={form.username}
                    onChange={handleChange}
                    onBlur={handleUsernameBlur}
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="jane-doe"
                    className="w-full bg-transparent p-3 text-sm text-[#344059] focus:outline-none"
                  />
                </div>
                <p className="mt-1 truncate text-xs text-[#667085]">
                  URL:{" "}
                  <span className="font-mono text-[#344059]">
                    /blog/profile/{usernamePreview || "your-username"}
                  </span>
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                Program Role
              </label>
              {roleLocked ? (
                <>
                  <div className="mt-1.5 flex items-center justify-between border border-[#e7dfce] bg-[#f6f1e8] px-4 py-3 text-sm text-[#344059]">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2 w-2 rounded-full bg-[#D89B2B]" />
                      <span className="font-bold uppercase tracking-wider">
                        Legacy {form.role === "mentor" ? "Mentor" : "Fellow"}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 border border-[#344059]/20 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#667085]">
                      <Lock size={11} />
                      <span>Admin Managed</span>
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#667085]">
                    Please contact an administrator if your role needs to be updated.
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-1.5 grid gap-3 sm:grid-cols-2">
                    {[
                      {
                        value: "fellow",
                        title: "Legacy Fellow",
                        subtitle: "Cohort member developing leadership & career impact",
                      },
                      {
                        value: "mentor",
                        title: "Legacy Mentor",
                        subtitle: "Advisor & sponsor guiding emerging leaders",
                      },
                    ].map((opt) => {
                      const active = form.role === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, role: opt.value }))}
                          className={`flex cursor-pointer items-start justify-between gap-3 border p-4 text-left transition-all ${
                            active
                              ? "border-[#D89B2B] bg-white shadow-xs"
                              : "border-[#e7dfce] bg-white/70 hover:border-[#344059]/40"
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold uppercase tracking-wider text-[#344059]">
                              {opt.title}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[#667085]">
                              {opt.subtitle}
                            </p>
                          </div>
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border ${
                              active
                                ? "border-[#D89B2B] bg-[#D89B2B] text-white"
                                : "border-[#e7dfce] bg-white"
                            }`}
                          >
                            {active && <Check size={12} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {!initialProfile && (
                    <p className="mt-1.5 text-xs text-[#667085]">
                      Note: Once your profile is created, only an administrator can change your role.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        {/* --- 2. BIO --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-4 flex items-end justify-between gap-4 border-b border-[#e7dfce] pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
                02 &middot; About You
              </p>
              <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
                Bio &amp; Background
              </h2>
            </div>
            <span className="font-mono text-xs text-[#667085]">
              {form.bio.length} / {BIO_MAX_LENGTH}
            </span>
          </div>

          <textarea
            name="bio"
            value={form.bio}
            onChange={handleChange}
            maxLength={BIO_MAX_LENGTH}
            rows={4}
            placeholder="Share your profession, cohort, interests, or what purposeful leadership means to you..."
            className="w-full border border-[#e7dfce] bg-white p-3.5 text-sm leading-relaxed text-[#344059] focus:border-[#D89B2B] focus:outline-none"
          />
        </section>

        {/* --- 3. SOCIAL & WEB LINKS --- */}
        <section className="border border-[#e7dfce] bg-[#fffdf8] p-6 sm:p-8">
          <div className="mb-5 border-b border-[#e7dfce] pb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
              03 &middot; Connect
            </p>
            <h2 className="mt-1 text-lg font-black uppercase tracking-tight text-[#344059]">
              Social &amp; Web Links
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Optional &mdash; enter a full link or an @handle and we&apos;ll format it automatically.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {SOCIAL_CONFIG.map(({ key, label, Icon, placeholder }) => (
              <div
                key={key}
                className={key === "website" ? "sm:col-span-2" : ""}
              >
                <label className="block text-xs font-bold uppercase tracking-wider text-[#344059]">
                  {label}
                </label>
                <div className="mt-1.5 flex items-stretch border border-[#e7dfce] bg-white focus-within:border-[#D89B2B]">
                  <span className="inline-flex items-center border-r border-[#e7dfce] bg-[#f6f1e8] px-3 text-[#344059]">
                    <Icon size={15} />
                  </span>
                  <input
                    name={key}
                    value={form.socials[key]}
                    onChange={handleSocialChange}
                    onBlur={() => handleSocialBlur(key)}
                    placeholder={placeholder}
                    className="w-full bg-transparent p-3 text-sm text-[#344059] focus:outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {error && (
          <div className="border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {error}
          </div>
        )}

        {/* --- ACTIONS --- */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-2 border border-[#D89B2B] bg-[#D89B2B] px-7 py-3.5 text-xs font-bold uppercase tracking-widest text-white transition-all hover:border-[#344059] hover:bg-[#344059] disabled:opacity-50"
          >
            {submitting && <Loader2 size={15} className="animate-spin" />}
            <span>
              {submitting
                ? "Saving Profile..."
                : isEditing
                  ? "Save Changes"
                  : "Create Profile"}
            </span>
          </button>

          <Link
            href={cancelHref}
            className="border border-[#344059] bg-transparent px-6 py-3.5 text-xs font-bold uppercase tracking-widest !text-[#344059] transition-all hover:bg-[#344059] hover:!text-white"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* --- LIVE PROFILE CARD PREVIEW --- */}
      <aside className="space-y-4 lg:sticky lg:top-28">
        <div className="border border-[#e7dfce] border-t-4 border-t-[#D89B2B] bg-[#fffdf8] p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D89B2B]">
            Live Preview
          </p>

          <div className="mt-4 flex items-center gap-3.5">
            {form.avatarUrl ? (
              <img
                src={form.avatarUrl}
                alt={form.displayName || "Profile preview"}
                className="h-16 w-16 shrink-0 rounded-full border border-[#e7dfce] object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#D89B2B]/40 bg-[#f6f1e8] text-lg font-black uppercase tracking-wider text-[#344059]">
                {initials || "?"}
              </div>
            )}

            <div className="min-w-0">
              <p className="truncate text-lg font-bold text-[#344059]">
                {form.displayName.trim() || "Your Name"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="bg-[#344059] px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white">
                  {form.role === "mentor" ? "Mentor" : "Fellow"}
                </span>
                <span className="truncate font-mono text-xs text-[#667085]">
                  @{usernamePreview || "username"}
                </span>
              </div>
            </div>
          </div>

          <p
            className={`mt-4 text-sm leading-relaxed ${
              form.bio.trim() ? "whitespace-pre-wrap text-[#344059]" : "italic text-[#667085]"
            }`}
          >
            {form.bio.trim() || "Your bio will appear here on your public profile and blog posts."}
          </p>

          <SocialLinks socials={form.socials} compact />
        </div>

        {isEditing && (
          <div className="border border-[#e7dfce] bg-white p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#667085]">
              Quick Actions
            </p>
            <Link
              href="/blog/new"
              className="flex items-center justify-between border border-[#e7dfce] bg-[#fffdf8] px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-colors hover:border-[#D89B2B] hover:!text-[#D89B2B]"
            >
              <span className="inline-flex items-center gap-2">
                <PenLine size={13} className="text-[#D89B2B]" />
                <span>Write a Blog Post</span>
              </span>
              <ArrowUpRight size={14} />
            </Link>
            <Link
              href={form.role === "mentor" ? "/mentors" : "/fellows"}
              className="flex items-center justify-between border border-[#e7dfce] bg-[#fffdf8] px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider !text-[#344059] transition-colors hover:border-[#D89B2B] hover:!text-[#D89B2B]"
            >
              <span>Open {form.role === "mentor" ? "Mentors" : "Fellows"} Portal</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
