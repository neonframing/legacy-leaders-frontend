"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import ImageDropzone from "@/components/blog/ImageDropzone";
import { normalizeUsername } from "@/lib/username";

const socialFields = ["instagram", "facebook", "linkedin", "x", "website"];

export default function ProfileForm({ initialProfile, suggestedProfile, roleLocked = false }) {
  const router = useRouter();
  const seed = initialProfile ?? suggestedProfile;
  const [form, setForm] = useState({
    username: seed?.username ? normalizeUsername(seed.username) : "",
    displayName: seed?.display_name ?? "",
    role: seed?.role ?? "fellow",
    bio: initialProfile?.bio ?? "",
    avatarUrl: seed?.avatar_url ?? "",
    socials: {
      instagram: initialProfile?.socials?.instagram ?? "",
      facebook: initialProfile?.socials?.facebook ?? "",
      linkedin: initialProfile?.socials?.linkedin ?? "",
      x: initialProfile?.socials?.x ?? "",
      website: initialProfile?.socials?.website ?? "",
    },
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const usernamePreview = normalizeUsername(form.username);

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

    setForm((prev) => ({ ...prev, username: cleanUsername, displayName: cleanDisplayName }));
    setSubmitting(true);
    setError(null);

    try {
      const cleanedSocials = Object.fromEntries(
        Object.entries(form.socials).map(([k, v]) => [k, (v ?? "").trim()])
      );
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
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-4">
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Username</label>
        <input
          name="username"
          value={form.username}
          onChange={handleChange}
          onBlur={handleUsernameBlur}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="e.g. jane-doe"
          className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
        />
        <p className="mt-1 text-xs text-[#667085]">
          Profile URL: <span className="font-mono text-[#344059]">/blog/profile/{usernamePreview || "your-username"}</span> (spaces automatically convert to hyphens)
        </p>
      </div>
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Display Name</label>
        <input
          name="displayName"
          value={form.displayName}
          onChange={handleChange}
          required
          placeholder="e.g. Mary Jane Smith"
          className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
        />
      </div>
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Role</label>
        {roleLocked ? (
          <>
            <div className="mt-1 flex items-center justify-between border border-[#e7dfce] bg-[#f6f1e8] p-3 text-sm text-[#344059]">
              <span className="font-semibold capitalize">{form.role}</span>
              <span className="inline-flex items-center gap-1 text-xs uppercase tracking-wider text-[#667085]">
                <Lock size={13} />
                <span>Admin Managed</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-[#667085]">
              Please contact an administrator if your role needs to be changed.
            </p>
          </>
        ) : (
          <>
            <select
              name="role"
              value={form.role}
              onChange={handleChange}
              className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
            >
              <option value="fellow">Fellow</option>
              <option value="mentor">Mentor</option>
            </select>
            {!initialProfile && (
              <p className="mt-1 text-xs text-[#667085]">
                Once your profile is created, only an administrator can change your role.
              </p>
            )}
          </>
        )}
      </div>
      <ImageDropzone
        label="Profile Picture"
        avatar
        value={form.avatarUrl}
        onChange={(url) => setForm((prev) => ({ ...prev, avatarUrl: url }))}
      />
      <div>
        <label className="block text-sm font-semibold text-[#344059]">Bio</label>
        <textarea
          name="bio"
          value={form.bio}
          onChange={handleChange}
          rows={4}
          className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {socialFields.map((field) => (
          <div key={field}>
            <label className="block text-sm font-semibold capitalize text-[#344059]">{field}</label>
            <input
              name={field}
              value={form.socials[field]}
              onChange={handleSocialChange}
              placeholder="https://..."
              className="mt-1 w-full border border-[#e7dfce] bg-white p-3 text-sm focus:border-[#D89B2B] focus:outline-none"
            />
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="border border-[#D89B2B] bg-[#D89B2B] px-6 py-3 text-sm font-semibold uppercase tracking-wider text-white transition-all hover:bg-transparent hover:text-[#D89B2B] disabled:opacity-50"
      >
        {submitting ? "Saving..." : "Save Profile"}
      </button>
    </form>
  );
}
