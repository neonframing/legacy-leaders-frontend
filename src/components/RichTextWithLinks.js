"use client";

import { createElement, Fragment } from "react";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

// Match either:
// 1) Markdown link: [label](url) — allowing balanced brackets/parentheses
// 2) Bare URL: https://..., http://..., or www....
const LINK_TOKEN_REGEX =
  /\[((?:[^\[\]\n]|\[[^\[\]\n]*\])+)\]\(((?:https?:\/\/|mailto:|www\.)[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)|((?:https?:\/\/|www\.)[^\s<]+)/gi;

const TRAILING_PUNCT_REGEX = /[.,!?;:'"]+$/;

export function normalizeSafeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  let candidate = rawUrl.trim();
  if (!candidate) return null;
  if (/^www\./i.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function tokenizeTextWithLinks(text) {
  if (!text) return [];
  const tokens = [];
  let lastIndex = 0;

  LINK_TOKEN_REGEX.lastIndex = 0;
  let match;
  while ((match = LINK_TOKEN_REGEX.exec(text)) !== null) {
    const matchStart = match.index;
    if (matchStart > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, matchStart) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      // Markdown [label](url)
      const safeHref = normalizeSafeUrl(match[2]);
      if (safeHref) {
        tokens.push({ type: "link", label: match[1], href: safeHref });
      } else {
        tokens.push({ type: "text", value: match[0] });
      }
      lastIndex = matchStart + match[0].length;
    } else if (match[3] !== undefined) {
      // Bare URL — strip trailing sentence punctuation (and unmatched closing parens)
      let rawUrl = match[3];
      let trailing = "";

      const punctMatch = rawUrl.match(TRAILING_PUNCT_REGEX);
      if (punctMatch) {
        trailing = punctMatch[0] + trailing;
        rawUrl = rawUrl.slice(0, -punctMatch[0].length);
      }

      // Balance parentheses so "(see https://example.com)" doesn't swallow the closing ")"
      const openParens = (rawUrl.match(/\(/g) || []).length;
      let closeParens = (rawUrl.match(/\)/g) || []).length;
      while (closeParens > openParens && rawUrl.endsWith(")")) {
        trailing = ")" + trailing;
        rawUrl = rawUrl.slice(0, -1);
        closeParens--;
      }

      const safeHref = normalizeSafeUrl(rawUrl);
      if (safeHref) {
        tokens.push({ type: "link", label: rawUrl, href: safeHref });
        if (trailing) tokens.push({ type: "text", value: trailing });
      } else {
        tokens.push({ type: "text", value: match[0] });
      }
      lastIndex = matchStart + match[0].length;
    }
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }

  return tokens;
}

export default function RichTextWithLinks({
  text,
  linkClassName = "font-medium !text-[#D89B2B] !underline underline-offset-2 break-words transition-colors hover:!text-[#344059]",
}) {
  const tokens = tokenizeTextWithLinks(text);
  return tokens.map((tok, idx) => {
    if (tok.type === "link") {
      const isMailto = tok.href.toLowerCase().startsWith("mailto:");
      return createElement(
        "a",
        {
          key: idx,
          href: tok.href,
          ...(isMailto ? {} : { target: "_blank", rel: "noopener noreferrer" }),
          onClick: (e) => e.stopPropagation(),
          className: linkClassName,
        },
        tok.label
      );
    }
    return createElement(Fragment, { key: idx }, tok.value);
  });
}
