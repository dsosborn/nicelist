const wine = "#6e2430";
const gold = "#e2b657";
const goldDeep = "#a67c2d";
const cream = "#fff6e8";
const ivory = "#f3e2c4";

function GiftShapes() {
  return (
    <>
      <circle cx="32" cy="32" r="32" fill={wine} />
      <circle cx="32" cy="32" r="29" fill="none" stroke={gold} strokeWidth="1.5" />
      <rect x="15" y="28" width="34" height="22" rx="3" fill={cream} />
      <rect x="15" y="23" width="34" height="8" rx="2" fill={ivory} />
      <rect x="29" y="16" width="6" height="34" fill={gold} />
      <rect x="15" y="34" width="34" height="6" fill={gold} />
      <path d="M32 23c-7-12-18-7-11 1 4 3 11-1 11-1z" fill={gold} />
      <path d="M32 23c7-12 18-7 11 1-4 3-11-1-11-1z" fill="#f0d48a" />
      <circle cx="32" cy="23" r="3" fill={goldDeep} />
    </>
  );
}

export function BrandMark() {
  return (
    <svg viewBox="0 0 64 64" width="24" height="24" aria-hidden="true">
      <GiftShapes />
    </svg>
  );
}

export function AvatarMark({ id }: { id: "gift" }) {
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" data-avatar={id}>
      <GiftShapes />
    </svg>
  );
}
