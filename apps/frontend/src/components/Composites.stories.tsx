import { useState } from "react";
import { BuyDialog } from "@/components/BuyDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { GiftForm } from "@/components/GiftForm";
import { ListMenu } from "@/components/ListMenu";
import {
  MembershipRadio,
  TimingRadio,
  VisibilityRadio,
} from "@/components/PhraseRadio";
import { ShopperPokeSection } from "@/components/ShopperPokeSection";
import { ThankYouList } from "@/components/ThankYouList";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Container } from "@/ui/Container";
import { Status } from "@/ui/Status";
import type {
  MembershipPhrase,
  ShopperGift,
  ThankYouList as ThankYouData,
  TimingPhrase,
  Visibility,
} from "@/lib/api";

const meta = {
  title: "Nicelist/Trial Composites",
};

export default meta;

const sampleGift: ShopperGift = {
  id: "gift-1",
  listId: "list-1",
  kind: "PRODUCT",
  imageUrl: null,
  goalCents: null,
  contributedCents: null,
  netCents: null,
  contributors: null,
  title: "Navy cable sweater",
  url: "https://www.amazon.com/dp/B00SWEATER?tag=nicelist-20&ascsubtag=claim-1",
  price: 4500,
  priceSource: null,
  priceBand: null,
  notes: "Size M, navy",
  quantity: 1,
  timingPhrase: null,
  membershipPhrase: null,
  color: "Navy",
  size: "M",
  variants: [{ color: "Navy", size: "M" }],
  image: "https://cdn.example/sweater.jpg",
  createdAt: "2026-11-01T00:00:00.000Z",
  openCount: 0,
  slots: [
    {
      index: 1,
      status: "RESERVED",
      shopperName: "Sam",
      avatarId: null,
      shopperNote: "getting the blue one",
      claimId: "claim-1",
      mine: true,
      credit: null,
      fromLabel: null,
    },
  ],
};

export const DidYouBuyItDialog = {
  render: function RenderBuyDialog() {
    const [open, setOpen] = useState(true);
    const [status, setStatus] = useState<"RESERVED" | "PURCHASED">("RESERVED");
    const [note, setNote] = useState("");
    return (
      <Container>
        <p data-testid="gift-status">
          Status: {status === "PURCHASED" ? "Purchased" : "Reserved"}
        </p>
        <Button onClick={() => setOpen(true)}>Did you buy it?</Button>
        {open ? (
          <BuyDialog
            gift={sampleGift}
            note={note}
            setNote={setNote}
            onAnswer={(bought) => {
              if (bought) setStatus("PURCHASED");
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Container>
    );
  },
};

export const DestructiveConfirmDialog = {
  render: function RenderConfirmDialog() {
    const [deleted, setDeleted] = useState(false);
    return (
      <Container>
        <p data-testid="delete-state">{deleted ? "Deleted" : "Kept"}</p>
        <ConfirmDialog
          title="Delete this gift?"
          description="This also removes its reservation."
          confirmLabel="Delete gift"
          onConfirm={() => setDeleted(true)}
        >
          <Button variant="quiet">Delete gift</Button>
        </ConfirmDialog>
      </Container>
    );
  },
};

export const SentenceRadios = {
  render: function RenderRadios() {
    const [visibility, setVisibility] = useState<Visibility>("PUBLIC");
    const [timing, setTiming] = useState<TimingPhrase>("ANYTIME");
    const [membership, setMembership] = useState<MembershipPhrase>("ANNUAL");
    return (
      <Container>
        <VisibilityRadio value={visibility} onChange={setVisibility} />
        <TimingRadio value={timing} onChange={setTiming} />
        <MembershipRadio value={membership} onChange={setMembership} />
      </Container>
    );
  },
};

export const SwitchListMenu = {
  render: function RenderListMenu() {
    return (
      <Container>
        <ListMenu
          currentId="l1"
          lists={[
            {
              id: "l1",
              name: "Christmas",
              visibility: "PUBLIC",
              revealedAt: null,
              thanksOpenedAt: null,
              shareToken: "t1",
              recipientId: "u1",
              recipientName: "Ada",
              isChild: false,
              year: 2026,
              readOnly: false,
            },
            {
              id: "l2",
              name: "Leo",
              visibility: "PUBLIC",
              revealedAt: null,
              thanksOpenedAt: null,
              shareToken: "t2",
              year: 2026,
              readOnly: false,
              recipientId: "c1",
              recipientName: "Leo",
              isChild: true,
            },
          ]}
        />
      </Container>
    );
  },
};

export const AddGiftDisclosure = {
  render: function RenderGiftForm() {
    return (
      <Container>
        <GiftForm onAdd={async () => {}} />
      </Container>
    );
  },
};

export const PokesAndStatusWords = {
  render: function RenderPokes() {
    return (
      <Container>
        <Card>
          <strong>The navy sweater at the shop on Oak</strong>
          <p>Oak Street Menswear, size 10, the blue one</p>
          <Status tone="open">Available</Status>
          <Status tone="taken">Taken by Sam — getting the blue one</Status>
          <Status tone="bought">Bought by Jo</Status>
        </Card>
        <ShopperPokeSection
          listId="l1"
          recipientName="Sam"
          bands={["UNDER_25", "MID"]}
          myPokes={[
            {
              id: "p1",
              senderName: "Ada",
              avatarId: null,
              band: "UNDER_25",
              createdAt: "2026-11-05T00:00:00Z",
            },
          ]}
          onPoked={async () => {}}
        />
      </Container>
    );
  },
};

const sampleThanks: ThankYouData = {
  listId: "list-1",
  openedAt: "2026-12-26T01:00:00.000Z",
  groups: [
    {
      id: "giver-1",
      kind: "GIVER",
      label: "the Smith family",
      avatarId: "tree",
      thanked: false,
      rows: [{ id: "mug#0001", giftId: "mug", title: "Oak mug", count: 2, amountCents: null }],
    },
    {
      id: "giver-2",
      kind: "FRIEND",
      label: "A friend",
      avatarId: null,
      thanked: false,
      rows: [{ id: "trip#0000", giftId: "trip", title: "Trip", count: 1, amountCents: 1500 }],
    },
    {
      id: "surprise",
      kind: "SURPRISE",
      label: "From someone who wanted to stay a surprise",
      avatarId: null,
      thanked: null,
      rows: [{ id: "book#0001", giftId: "book", title: "Field guide", count: 1, amountCents: null }],
    },
    {
      id: "unconfirmed",
      kind: "UNCONFIRMED",
      label: "Reserved, never marked bought",
      avatarId: null,
      thanked: null,
      rows: [{ id: "scarf#0001", giftId: "scarf", title: "Scarf", count: 1, amountCents: null }],
    },
  ],
};

export const WhoGaveWhat = {
  render: function RenderThankYouList() {
    const [calls, setCalls] = useState<string[]>([]);
    return (
      <Container>
        <p data-testid="thanked-calls">{calls.join(", ") || "none"}</p>
        <ThankYouList
          data={sampleThanks}
          onSetThanked={async (groupId, thanked) => {
            setCalls((current) => current.concat([`${groupId}:${thanked}`]));
          }}
        />
      </Container>
    );
  },
};
