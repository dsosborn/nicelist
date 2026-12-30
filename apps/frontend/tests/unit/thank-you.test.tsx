import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BuyDialog } from "@/components/BuyDialog";
import { ownerSlotLabel, ownerSlotTone, purchasedSummary } from "@/components/ShopperPokeSection";
import { ThankYouList, groupHeading, rowText } from "@/components/ThankYouList";
import { buildNicelistTools } from "@/lib/webmcp";
import { creditChanged, creditChoiceOf } from "@/lib/credit";
import type {
  OwnerGift,
  OwnerList,
  ShopperGift,
  ShopperSlot,
  ThankYouList as ThankYouData,
} from "@/lib/api";

const data: ThankYouData = {
  listId: "l1",
  openedAt: "2026-12-26T01:00:00.000Z",
  groups: [
    {
      id: "giver-1",
      kind: "GIVER",
      label: "the Smith family",
      avatarId: "tree",
      thanked: false,
      rows: [{ id: "mug#0001", giftId: "mug", title: "Mug", count: 2, amountCents: null }],
    },
    {
      id: "giver-2",
      kind: "FRIEND",
      label: "A friend",
      avatarId: null,
      thanked: true,
      rows: [{ id: "trip#0000", giftId: "trip", title: "Trip", count: 1, amountCents: 1500 }],
    },
    {
      id: "surprise",
      kind: "SURPRISE",
      label: "From someone who wanted to stay a surprise",
      avatarId: null,
      thanked: null,
      rows: [{ id: "book#0001", giftId: "book", title: "Book", count: 1, amountCents: null }],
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

describe("thank-you list", () => {
  it("labels each group exactly and formats rows", () => {
    expect(data.groups.map(groupHeading)).toEqual([
      "From the Smith family",
      "A friend",
      "From someone who wanted to stay a surprise",
      "Reserved, never marked bought",
    ]);
    expect(rowText(data.groups[0].rows[0])).toBe("Mug ×2");
    expect(rowText(data.groups[1].rows[0])).toBe("Trip, chipped in $15.00");
    expect(rowText(data.groups[2].rows[0])).toBe("Book");
  });

  it("offers Thanked only where someone can be thanked", () => {
    render(<ThankYouList data={data} onSetThanked={vi.fn()} />);
    expect(screen.getAllByRole("checkbox", { name: "Thanked" })).toHaveLength(2);
    const surprise = screen.getByRole("region", { name: "From someone who wanted to stay a surprise" });
    expect(within(surprise).queryByRole("checkbox")).toBeNull();
    const unconfirmed = screen.getByRole("region", { name: "Reserved, never marked bought" });
    expect(within(unconfirmed).queryByRole("checkbox")).toBeNull();
    const friend = screen.getByRole("region", { name: "A friend" });
    expect(within(friend).getByRole("checkbox", { name: "Thanked" })).toBeChecked();
  });

  it("calls setThanked right away and rolls back when saving fails", async () => {
    const user = userEvent.setup();
    const onSetThanked = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Nope"));
    render(<ThankYouList data={data} onSetThanked={onSetThanked} />);
    const smith = screen.getByRole("region", { name: "From the Smith family" });
    const box = within(smith).getByRole("checkbox", { name: "Thanked" });
    await user.click(box);
    expect(onSetThanked).toHaveBeenCalledWith("giver-1", true);
    expect(box).toBeChecked();

    const friend = screen.getByRole("region", { name: "A friend" });
    const friendBox = within(friend).getByRole("checkbox", { name: "Thanked" });
    await user.click(friendBox);
    expect(onSetThanked).toHaveBeenLastCalledWith("giver-2", false);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Nope"));
    expect(friendBox).toBeChecked();
  });
});

const slot = (over: Partial<ShopperSlot>): ShopperSlot => ({
  index: 1,
  status: "PURCHASED",
  shopperName: null,
  avatarId: null,
  shopperNote: null,
  claimId: null,
  mine: false,
  credit: null,
  fromLabel: null,
  ...over,
});

function ownerGift(over: Partial<OwnerGift>): OwnerGift {
  return {
    id: "g1",
    listId: "l1",
    kind: "CUSTOM",
    title: "Train",
    url: null,
    imageUrl: null,
    price: null,
    priceSource: null,
    priceBand: null,
    goalCents: null,
    notes: null,
    quantity: 2,
    timingPhrase: null,
    membershipPhrase: null,
    color: null,
    size: null,
    variants: [],
    image: null,
    createdAt: null,
    slots: null,
    shopperSlots: null,
    openCount: null,
    contributedCents: null,
    netCents: null,
    contributors: null,
    ...over,
  };
}

function ownerList(gifts: OwnerGift[], managing: boolean): OwnerList {
  return {
    id: "l1",
    name: "Leo",
    visibility: "PUBLIC",
    revealedAt: "2026-12-26T00:00:00Z",
    thanksOpenedAt: null,
    shareToken: "tok",
    recipientId: "kid",
    recipientName: "Leo",
    isChild: managing,
    year: 2026,
    readOnly: false,
    managing,
    gifts,
    pokes: [],
    managers: [],
  };
}

describe("purchased summary on managed lists", () => {
  it("counts a revealed child list from the managing view's slots", () => {
    const list = ownerList(
      [ownerGift({ shopperSlots: [slot({ index: 1 }), slot({ index: 2, status: "OPEN" })] })],
      true,
    );
    expect(purchasedSummary(list)).toBe("1 of 2 were purchased");
  });

  it("still counts an adult's own revealed list", () => {
    const list = ownerList(
      [ownerGift({ slots: [{ index: 1, status: "PURCHASED", shopperName: null }, { index: 2, status: "PURCHASED", shopperName: null }] })],
      false,
    );
    expect(purchasedSummary(list)).toBe("2 of 2 were purchased");
  });

  it("counts only purchased slots when reserved and open ones are mixed in", () => {
    const list = ownerList(
      [
        ownerGift({
          slots: [
            { index: 1, status: "PURCHASED", shopperName: null },
            { index: 2, status: "RESERVED", shopperName: null },
            { index: 3, status: "OPEN", shopperName: null },
          ],
        }),
      ],
      false,
    );
    expect(purchasedSummary(list)).toBe("1 of 3 were purchased");
  });
});

describe("owner slot labels after reveal", () => {
  it("labels each of the three states and never calls a reservation open", () => {
    expect(ownerSlotLabel("PURCHASED")).toBe("Purchased");
    expect(ownerSlotLabel("RESERVED")).toBe("Reserved, never marked bought");
    expect(ownerSlotLabel("OPEN")).toBe("Still open");
    expect(ownerSlotTone("PURCHASED")).toBe("bought");
    expect(ownerSlotTone("RESERVED")).toBe("taken");
    expect(ownerSlotTone("OPEN")).toBe("open");
  });
});

describe("credit choices", () => {
  it("defaults to on with no label and detects changes", () => {
    expect(creditChoiceOf(undefined)).toEqual({ credit: true, fromLabel: "" });
    expect(creditChoiceOf(slot({ credit: false }))).toEqual({ credit: false, fromLabel: "" });
    const saved = slot({ credit: true, fromLabel: "the Smith family" });
    expect(creditChanged(saved, { credit: true, fromLabel: " the Smith family " })).toBe(false);
    expect(creditChanged(saved, { credit: true, fromLabel: "the Smiths" })).toBe(true);
    expect(creditChanged(saved, { credit: false, fromLabel: "the Smith family" })).toBe(true);
    expect(creditChanged(slot({ credit: false }), { credit: false, fromLabel: "ignored" })).toBe(false);
    expect(creditChanged(slot({}), { credit: true, fromLabel: "" })).toBe(false);
  });
});

describe("Did you buy it? dialog", () => {
  const gift: ShopperGift = {
    ...ownerGift({}),
    slots: [slot({ status: "RESERVED", mine: true, shopperName: "Sam" })],
    openCount: 0,
  };

  it("starts with the name switch on and hides From while it is off", async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn();
    render(<BuyDialog gift={gift} note="" setNote={vi.fn()} onAnswer={onAnswer} onClose={vi.fn()} />);
    const toggle = screen.getByRole("switch", { name: "Let them know it's from you, for thank-you notes" });
    expect(toggle).toBeChecked();
    await user.type(screen.getByLabelText("From"), "the Smith family");
    await user.click(screen.getByRole("button", { name: "Yes" }));
    expect(onAnswer).toHaveBeenCalledWith(true, { credit: true, fromLabel: "the Smith family" });

    await user.click(toggle);
    expect(screen.queryByLabelText("From")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Yes" }));
    expect(onAnswer).toHaveBeenLastCalledWith(true, { credit: false, fromLabel: "the Smith family" });
  });

  it("shows no Buy button when the gift url is null", () => {
    const { container } = render(
      <BuyDialog gift={gift} note="" setNote={vi.fn()} onAnswer={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.queryByRole("link", { name: "Buy" })).toBeNull();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.getByRole("button", { name: "Yes" })).toBeTruthy();
  });
});

describe("agent tools", () => {
  const options = { signedIn: true, childSafe: false, shareToken: "tok" };
  it("registers thank-you tools for adults and hides them in the child view", () => {
    const names = buildNicelistTools(options).map((tool) => tool.name);
    expect(names).toContain("nicelist_thank_you_list");
    expect(names).toContain("nicelist_set_thanked");
    expect(names).toContain("nicelist_set_gift_credit");
    const opener = buildNicelistTools(options).find((tool) => tool.name === "nicelist_thank_you_list");
    expect(opener?.annotations?.destructiveHint).toBe(true);
    const child = buildNicelistTools({ ...options, childSafe: true }).map((tool) => tool.name);
    expect(child).not.toContain("nicelist_thank_you_list");
    expect(child).not.toContain("nicelist_set_thanked");
    expect(child).not.toContain("nicelist_set_gift_credit");
  });
});

describe("privacy note", () => {
  it("explains names on the thank-you list and the opt-out lock", async () => {
    const { AuthProvider } = await import("@/context/AuthContext");
    const { default: PrivacyPage } = await import("@/app/privacy/page");
    render(
      <AuthProvider>
        <PrivacyPage />
      </AuthProvider>,
    );
    expect(screen.getByText(/choose to see who gave what/i)).toBeInTheDocument();
    expect(screen.getByText(/After the owner opens it, that choice is locked/i)).toBeInTheDocument();
  });
});
