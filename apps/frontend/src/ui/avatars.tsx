import type { ReactNode } from "react";

export const AVATARS = [
  { id: "gift", label: "Gift" },
  { id: "tree", label: "Tree" },
  { id: "stocking", label: "Stocking" },
  { id: "wreath", label: "Wreath" },
  { id: "candle", label: "Candle" },
  { id: "ornament", label: "Ornament" },
  { id: "cocoa", label: "Cocoa" },
  { id: "star", label: "Star" },
  { id: "mitten", label: "Mitten" },
  { id: "holly", label: "Holly" },
] as const;

export type AvatarId = (typeof AVATARS)[number]["id"];

const gold = "#e2b657";
const goldDeep = "#a67c2d";
const cream = "#fff6e8";
const ivory = "#f3e2c4";
const ruby = "#d4524a";
const wine = "#6e2430";
const berry = "#b4333a";
const forest = "#143528";
const leaf = "#3e9a5c";
const pine = "#1f5c38";
const emerald = "#2f7d4a";

function ground(color: string) {
  return (
    <>
      <circle cx="32" cy="32" r="32" fill={color} />
      <circle cx="32" cy="32" r="29" fill="none" stroke={gold} strokeWidth="1.5" />
    </>
  );
}

const marks: Record<AvatarId, ReactNode> = {
  gift: (
    <>
      {ground(wine)}
      <rect x="15" y="28" width="34" height="22" rx="3" fill={cream} />
      <rect x="15" y="23" width="34" height="8" rx="2" fill={ivory} />
      <rect x="29" y="16" width="6" height="34" fill={gold} />
      <rect x="15" y="34" width="34" height="6" fill={gold} />
      <path d="M32 23c-7-12-18-7-11 1 4 3 11-1 11-1z" fill={gold} />
      <path d="M32 23c7-12 18-7 11 1-4 3-11-1-11-1z" fill="#f0d48a" />
      <circle cx="32" cy="23" r="3" fill={goldDeep} />
    </>
  ),
  tree: (
    <>
      {ground(forest)}
      <path d="M32 14 42 28H22z" fill={leaf} />
      <path d="M32 22 46 38H18z" fill={emerald} />
      <path d="M32 30 50 48H14z" fill={pine} />
      <rect x="28" y="46" width="8" height="8" rx="1" fill="#c4a574" />
      <path d="m32 6 2.2 5.2 5.6.4-4.3 3.6 1.4 5.4L32 17.6 27.1 20.6 28.5 15.2 24.2 11.6l5.6-.4z" fill={gold} />
      <circle cx="24" cy="42" r="2.2" fill={gold} />
      <circle cx="40" cy="40" r="2.2" fill={ruby} />
      <circle cx="33" cy="44" r="2" fill={cream} />
    </>
  ),
  stocking: (
    <>
      {ground(wine)}
      <path
        d="M22 16h16v16c0 5 3 7 6 10 4 4 6 8 2 12-3 3-8 4-12 4H26c-7 0-12-5-8-11 3-4 6-6 6-11V16z"
        fill={ruby}
      />
      <path d="M38 46c6 0 10-3 10-7 0-3-2-5-6-8" fill={gold} />
      <rect x="20" y="12" width="20" height="10" rx="2" fill={cream} />
      <rect x="20" y="18" width="20" height="3" fill={gold} />
      <path d="M26 15h3M31 15h3" stroke={goldDeep} strokeWidth="1.4" />
    </>
  ),
  wreath: (
    <>
      {ground(forest)}
      <circle cx="32" cy="30" r="14" fill="none" stroke={emerald} strokeWidth="8" />
      <circle cx="32" cy="30" r="14" fill="none" stroke={leaf} strokeWidth="3" />
      <circle cx="21" cy="24" r="2.4" fill={gold} />
      <circle cx="43" cy="26" r="2.4" fill={ruby} />
      <circle cx="40" cy="40" r="2.4" fill={gold} />
      <circle cx="23" cy="38" r="2.4" fill={ruby} />
      <path d="M27 42c3 8 10 8 10 8s-3-6 0-9c-3 2-7 2-10 1z" fill={ruby} />
      <path d="M37 42c-3 8-10 8-10 8s3-6 0-9c3 2 7 2 10 1z" fill={berry} />
      <circle cx="32" cy="46" r="2.2" fill={gold} />
    </>
  ),
  candle: (
    <>
      {ground("#4a2c22")}
      <rect x="22" y="40" width="20" height="8" rx="2" fill={gold} />
      <rect x="26" y="22" width="12" height="22" rx="2" fill={cream} />
      <rect x="26" y="22" width="12" height="4" fill={ivory} />
      <path d="M32 22c-5-7-1-14 0-18 5 5 4 12 0 18z" fill="#f6c453" />
      <path d="M32 20c-2-3 0-8 0-10 2 3 1 7 0 10z" fill={cream} />
      <circle cx="32" cy="44" r="1.6" fill={goldDeep} />
    </>
  ),
  ornament: (
    <>
      {ground("#3a1d28")}
      <path d="M32 8v5" stroke={gold} strokeWidth="2" strokeLinecap="round" />
      <rect x="28" y="12" width="8" height="6" rx="1.5" fill={gold} />
      <circle cx="32" cy="36" r="16" fill={ruby} />
      <path d="M18 36h28" stroke={gold} strokeWidth="2.5" />
      <ellipse cx="26" cy="30" rx="4" ry="8" fill={cream} opacity="0.55" />
      <circle cx="40" cy="42" r="2" fill={gold} />
      <circle cx="32" cy="15" r="1.6" fill={goldDeep} />
    </>
  ),
  cocoa: (
    <>
      {ground("#4a3024")}
      <path d="M14 28h26v14a8 8 0 0 1-8 8h-10a8 8 0 0 1-8-8z" fill={cream} />
      <path d="M40 32h5a5 5 0 0 1 0 10h-5" fill="none" stroke={gold} strokeWidth="3" />
      <ellipse cx="27" cy="30" rx="12" ry="4" fill="#6b4226" />
      <ellipse cx="23" cy="28" rx="4" ry="2" fill={cream} />
      <path d="M20 22c0-6 5-6 5 0" fill="none" stroke={cream} strokeWidth="2" strokeLinecap="round" />
      <path d="M29 20c0-6 5-6 5 0" fill="none" stroke={cream} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  star: (
    <>
      {ground("#1e3a46")}
      <path
        d="m32 8 5.2 12.2 13.2.8-10.2 8.4 3.2 12.8L32 35.6 20.6 42.2 23.8 29.4 13.6 21l13.2-.8z"
        fill={gold}
      />
      <path
        d="m32 16 2.6 6.2 6.6.4-5.1 4.2 1.6 6.4L32 29.6 26.3 33.2 27.9 26.8 22.8 22.6l6.6-.4z"
        fill="#fff1c4"
      />
    </>
  ),
  mitten: (
    <>
      {ground(wine)}
      <ellipse cx="22" cy="36" rx="8" ry="9" fill={berry} />
      <path d="M24 24c0-6 6-10 10-4 2-6 12-4 12 6v14c0 7-5 12-12 12h-4c-6 0-10-4-10-10V34h4z" fill={ruby} />
      <rect x="22" y="42" width="22" height="10" rx="2" fill={cream} />
      <rect x="22" y="42" width="22" height="3.5" fill={gold} />
      <circle cx="46" cy="18" r="1.4" fill={cream} />
      <circle cx="50" cy="24" r="1" fill={gold} />
    </>
  ),
  holly: (
    <>
      {ground(forest)}
      <path d="M8 34c6-16 16-16 24-4 8-12 18-12 24 4-10 6-16 2-24 6-8-4-14 0-24-6z" fill={emerald} />
      <path d="M14 32c4-8 10-8 14 0-6 2-10 0-14 0z" fill={leaf} />
      <path d="M36 32c4-8 10-8 14 0-6 2-10 0-14 0z" fill={leaf} />
      <circle cx="26" cy="40" r="4" fill={ruby} />
      <circle cx="32" cy="44" r="4.2" fill={berry} />
      <circle cx="38" cy="40" r="4" fill={ruby} />
      <circle cx="24.5" cy="38.5" r="1.3" fill={gold} />
      <circle cx="30.5" cy="42.5" r="1.3" fill={cream} />
      <circle cx="36.5" cy="38.5" r="1.3" fill={gold} />
    </>
  ),
};

export function isAvatarId(value: string | null | undefined): value is AvatarId {
  return AVATARS.some((item) => item.id === value);
}

export function AvatarMark({ id }: { id: AvatarId }) {
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      {marks[id]}
    </svg>
  );
}
