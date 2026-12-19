import { ArrowUpRight, Facebook, Globe, Instagram, Linkedin, Twitter } from "lucide-react";

const PLATFORM_BASES = {
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  linkedin: "https://www.linkedin.com/in/",
  x: "https://x.com/",
};

export function normalizeSocialUrl(field, rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) return "";

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.toString() : "";
    } catch {
      return "";
    }
  }

  // Reject unsafe schemes like javascript: or data:
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return "";

  // Bare domain/path like "linkedin.com/in/jane" or "myportfolio.com"
  if (trimmed.includes(".") && !trimmed.startsWith("@")) {
    try {
      return new URL(`https://${trimmed}`).toString();
    } catch {
      return "";
    }
  }

  // Handle-style input like "@janedoe" or "janedoe" for social platforms
  const base = PLATFORM_BASES[field];
  if (base) {
    const cleanHandle = trimmed.replace(/^@+/, "").replace(/^\/+|\/+$/g, "");
    return cleanHandle ? `${base}${cleanHandle}` : "";
  }

  return "";
}

export const SOCIAL_CONFIG = [
  { key: "linkedin", label: "LinkedIn", Icon: Linkedin, placeholder: "linkedin.com/in/yourname" },
  { key: "instagram", label: "Instagram", Icon: Instagram, placeholder: "@handle or instagram.com/..." },
  { key: "facebook", label: "Facebook", Icon: Facebook, placeholder: "facebook.com/yourname" },
  { key: "x", label: "X / Twitter", Icon: Twitter, placeholder: "@handle or x.com/..." },
  { key: "website", label: "Website", Icon: Globe, placeholder: "yourwebsite.com" },
];

export default function SocialLinks({ socials, compact = false }) {
  const links = SOCIAL_CONFIG.map((item) => ({
    ...item,
    href: normalizeSocialUrl(item.key, socials?.[item.key]),
  })).filter((item) => Boolean(item.href));

  if (links.length === 0) return null;

  return (
    <div className={`${compact ? "mt-3 gap-2" : "mt-5 gap-2.5"} flex flex-wrap`}>
      {links.map(({ key, label, Icon, href }) => (
        <a
          key={key}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center border border-[#e7dfce] bg-white font-semibold uppercase tracking-wider !text-[#344059] transition-all hover:border-[#D89B2B] hover:bg-[#D89B2B] hover:!text-white ${
            compact ? "gap-1.5 px-2.5 py-1 text-[10px]" : "gap-2 px-3.5 py-2 text-xs"
          }`}
        >
          <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
          <span>{label}</span>
          {!compact && <ArrowUpRight className="h-3 w-3 opacity-60" />}
        </a>
      ))}
    </div>
  );
}
