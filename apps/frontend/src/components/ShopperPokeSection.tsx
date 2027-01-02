"use client";

import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Row } from "@/ui/Row";
import {
  bandCopy,
  pokeList,
  type OwnerList,
  type Poke,
  type PriceBand,
} from "@/lib/api";

export function ownerSlotLabel(status: string) {
  if (status === "PURCHASED") return "Purchased";
  if (status === "RESERVED") return "Reserved, never marked bought";
  return "Still open";
}

export function ownerSlotTone(status: string) {
  if (status === "PURCHASED") return "bought" as const;
  if (status === "RESERVED") return "taken" as const;
  return "open" as const;
}

export function purchasedSummary(list: OwnerList) {
  const slots = list.gifts.flatMap((gift) => gift.slots ?? gift.shopperSlots ?? []);
  const bought = slots.filter((slot) => slot.status === "PURCHASED").length;
  return `${bought} of ${slots.length || list.gifts.length} were purchased`;
}

export function ShopperPokeSection({
  listId,
  recipientName,
  bands,
  myPokes,
  onPoked,
}: {
  listId: string;
  recipientName: string;
  bands: PriceBand[];
  myPokes: Poke[];
  onPoked: () => Promise<void>;
}) {
  return (
    <Card as="section">
      {myPokes.map((poke) => (
        <p key={poke.id}>
          You poked {recipientName} for more ideas {bandCopy[poke.band]}
        </p>
      ))}
      <Row>
        {bands
          .filter((band) => !myPokes.some((poke) => poke.band === band))
          .map((band) => (
            <Button
              key={band}
              variant="quiet"
              onClick={async () => {
                await pokeList(listId, band);
                await onPoked();
              }}
            >
              Poke for more ideas {bandCopy[band]}
            </Button>
          ))}
      </Row>
    </Card>
  );
}
