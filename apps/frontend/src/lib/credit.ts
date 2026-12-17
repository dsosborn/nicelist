import type { ShopperGift, ShopperSlot } from "@/lib/api";

export type CreditChoice = { credit: boolean; fromLabel: string };

export const creditLockedCopy = "They've opened their thank-you list.";

export function myClaimSlot(gift: ShopperGift): ShopperSlot | undefined {
  return (
    gift.slots.find((item) => item.mine && item.status === "RESERVED") ||
    gift.slots.find((item) => item.mine && item.status !== "OPEN")
  );
}

export function creditChoiceOf(
  slot: Pick<ShopperSlot, "credit" | "fromLabel"> | undefined,
): CreditChoice {
  return { credit: slot?.credit !== false, fromLabel: slot?.fromLabel ?? "" };
}

export function creditChanged(
  slot: Pick<ShopperSlot, "credit" | "fromLabel"> | undefined,
  next: CreditChoice,
) {
  const before = creditChoiceOf(slot);
  if (before.credit !== next.credit) return true;
  if (!next.credit) return false;
  return before.fromLabel.trim() !== next.fromLabel.trim();
}
