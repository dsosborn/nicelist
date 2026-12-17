import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  bandCopy,
  dollars,
  giftBand,
  giftPriceText,
  membershipCopy,
  thinBands,
  timingCopy,
  visibilityCopy,
  type OwnerList,
} from "@/lib/api";
import { buildNicelistTools } from "@/lib/webmcp";
import { GiftForm } from "@/components/GiftForm";
import { VisibilityRadio, TimingRadio, MembershipRadio } from "@/components/PhraseRadio";
import { purchasedSummary } from "@/components/ShopperPokeSection";
import { buildTrialEvent, scrubPageAddress } from "@/lib/analytics";
import { AuthProvider } from "@/context/AuthContext";
import PrivacyPage from "@/app/privacy/page";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchShoppingPersonLists: vi.fn(),
    reserveGift: vi.fn(),
  };
});

describe("trial copy and helpers", () => {
  it("uses the exact visibility, timing, membership, and poke band sentences", () => {
    expect(visibilityCopy).toEqual({
      PUBLIC: "Anyone with the link can shop this",
      FRIENDS: "Only friends can open this",
      PRIVATE: "Only me",
    });
    expect(timingCopy).toEqual({
      ANYTIME: "Anytime",
      THIS_SEASON: "This season",
      NEXT_SEASON: "Next season",
      PICK_LATER: "We'll pick a date later",
    });
    expect(membershipCopy).toEqual({
      ANNUAL: "Annual",
      SEASON_PACKAGE: "Season package",
      DIGITAL: "Digital",
    });
    expect(bandCopy).toEqual({
      UNDER_25: "under $25",
      MID: "from $25 to $75",
      OVER_75: "over $75",
    });
    expect(dollars(2499)).toBe("$24.99");
  });

  it("identifies thin price bands and ignores unpriced gifts", () => {
    const priced = (price: number | null | undefined) => ({ price });
    expect(thinBands([null, undefined, 1000, 1500, 2000].map(priced))).toEqual(["MID", "OVER_75"]);
    expect(thinBands([1000, 1500].map(priced))).toContain("UNDER_25");
  });

  it("counts an owner-picked tier, even on a gift with no price", () => {
    const amazon = { price: null, priceBand: "MID" as const };
    expect(thinBands([amazon, amazon, amazon])).toEqual(["UNDER_25", "OVER_75"]);
    expect(giftBand({ price: 1000, priceBand: "OVER_75" })).toBe("OVER_75");
    expect(giftBand({ price: 1000 })).toBe("UNDER_25");
  });

  it("sends Amazon shoppers to Amazon for the price and shows the owner's tier", () => {
    const amazon = "https://www.amazon.com/dp/B0KETTLE";
    expect(giftPriceText({ url: amazon, price: null })).toBe("See price on Amazon");
    expect(giftPriceText({ url: amazon, price: null, priceBand: "MID" })).toBe(
      "See price on Amazon · budget from $25 to $75",
    );
    expect(giftPriceText({ url: "https://shop.example/mug", price: 1842 })).toBe("$18.42");
    expect(giftPriceText({ url: "https://shop.example/mug", price: null })).toBeNull();
  });

  it("adds the as-of time to an Amazon API price only after an hour", () => {
    const amazon = "https://www.amazon.com/dp/B0KETTLE";
    const now = Date.parse("2026-12-17T12:00:00.000Z");
    const fresh = { url: amazon, price: 2599, priceAsOf: "2026-12-17T11:30:00.000Z" };
    expect(giftPriceText(fresh, now)).toBe("$25.99");
    expect(giftPriceText({ ...fresh, priceAsOf: "2026-12-17T10:59:00.000Z" }, now)).toMatch(/^\$25\.99 \(as of .+\)$/);
  });

  it("formats the reveal summary without shopper names", () => {
    const list: OwnerList = {
      id: "l1",
      name: "Christmas",
      visibility: "PUBLIC",
      revealedAt: "2026-12-26T00:00:00Z",
      thanksOpenedAt: null,
      shareToken: "tok",
      recipientId: "u1",
      recipientName: "Ada",
      isChild: false,
      year: 2026,
      readOnly: false,
      managing: false,
      pokes: [],
      managers: [],
      gifts: [
        {
          id: "g1",
          listId: "list-1",
          kind: "PRODUCT",
          title: "Sweater",
          url: "https://shop.example/s",
          imageUrl: null,
          goalCents: null,
          contributedCents: null,
          netCents: null,
          contributors: null,
          price: 4000,
          priceSource: null,
          priceBand: null,
          notes: null,
          quantity: 2,
          timingPhrase: null,
          membershipPhrase: null,
          color: null,
          size: null,
          variants: [],
          image: null,
          createdAt: null,
          slots: [
            { index: 1, status: "PURCHASED", shopperName: "Sam" },
            { index: 2, status: "OPEN", shopperName: null },
          ],
          shopperSlots: null,
          openCount: null,
        },
      ],
    };
    expect(purchasedSummary(list)).toBe("1 of 2 were purchased");
  });
});

describe("GiftForm validation and request shaping", () => {
  it("validates product links and custom titles and keeps exact URLs", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn().mockResolvedValue(undefined);
    render(<GiftForm onAdd={onAdd} />);

    await user.click(screen.getByRole("button", { name: "Add gift" }));
    await user.click(screen.getByRole("button", { name: "Add gift" }));
    expect(screen.getByRole("alert")).toHaveTextContent("A product needs a link.");
    expect(onAdd).not.toHaveBeenCalled();

    const url = "https://localshop.example/sweater?size=10&color=navy#top";
    await user.type(screen.getByLabelText("Product link"), url);
    await user.click(screen.getByRole("button", { name: "Add gift" }));
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "PRODUCT",
        url,
        title: "",
        quantity: 1,
      }),
    );

    await user.click(screen.getByRole("button", { name: "Add gift" }));
    await user.click(screen.getByRole("button", { name: "Custom gift" }));
    await user.click(screen.getByRole("button", { name: "Add gift" }));
    expect(screen.getByRole("alert")).toHaveTextContent("A title is required.");
  });

  it("renders radio groups with selection written in words", () => {
    render(
      <>
        <VisibilityRadio value="PUBLIC" onChange={() => {}} />
        <TimingRadio value="NEXT_SEASON" onChange={() => {}} />
        <MembershipRadio value="SEASON_PACKAGE" onChange={() => {}} />
      </>,
    );
    expect(screen.getByText(/Anyone with the link can shop this \(Selected\)/)).toBeInTheDocument();
    expect(screen.getByText(/Next season \(Selected\)/)).toBeInTheDocument();
    expect(screen.getByText(/Season package \(Selected\)/)).toBeInTheDocument();
  });
});

describe("WebMCP tool registry", () => {
  it("registers one read-only tool for a guest on a public list", () => {
    const tools = buildNicelistTools({ signedIn: false, childSafe: false, shareToken: "tok" });
    expect(tools.map((t) => t.name)).toEqual(["nicelist_guest_list"]);
    expect(tools[0].annotations?.readOnlyHint).toBe(true);
  });

  it("registers shopper tools only when viewing a share link and hides claim tools in child-safe view", () => {
    const ownerOnly = buildNicelistTools({ signedIn: true, childSafe: false, shareToken: null });
    expect(ownerOnly.some((t) => t.name === "nicelist_reserve")).toBe(false);
    expect(ownerOnly.some((t) => t.name === "nicelist_shopping_reserve")).toBe(true);
    expect(ownerOnly.some((t) => t.name === "nicelist_pokes")).toBe(true);

    const shoppingShare = buildNicelistTools({ signedIn: true, childSafe: false, shareToken: "tok" });
    expect(shoppingShare.some((t) => t.name === "nicelist_reserve")).toBe(true);
    const poke = shoppingShare.find((t) => t.name === "nicelist_poke");
    expect(poke?.annotations?.destructiveHint).toBe(true);
    const dismiss = shoppingShare.find((t) => t.name === "nicelist_dismiss_poke");
    expect(dismiss?.annotations?.destructiveHint).toBeUndefined();

    const childSafe = buildNicelistTools({ signedIn: true, childSafe: true, shareToken: "tok" });
    expect(childSafe.some((t) => t.name === "nicelist_ideas")).toBe(false);
    expect(childSafe.some((t) => t.name === "nicelist_pokes")).toBe(false);
    expect(childSafe.some((t) => t.name === "nicelist_rate")).toBe(false);
    expect(childSafe.some((t) => t.name === "nicelist_shop_list")).toBe(false);
  });
});

describe("browser-agent shopping tools with a friend who has several lists", () => {
  const listView = (id: string, giftIds: string[]) => ({
    id,
    name: id,
    revealed: false,
    readOnly: false,
    gifts: giftIds.map((giftId) => ({ id: giftId })) as never,
    myPokes: [],
  });

  beforeEach(async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchShoppingPersonLists).mockReset();
    vi.mocked(api.reserveGift).mockReset();
    vi.mocked(api.fetchShoppingPersonLists).mockResolvedValue([
      listView("list-a", ["gift-a"]),
      listView("list-b", ["gift-b"]),
    ]);
    vi.mocked(api.reserveGift).mockResolvedValue({ id: "ok" } as never);
  });

  function reserveTool() {
    const tools = buildNicelistTools({ signedIn: true, childSafe: false, shareToken: null });
    return tools.find((t) => t.name === "nicelist_shopping_reserve")!;
  }

  it("reserves a gift on the list that holds it, not the person's first list", async () => {
    const api = await import("@/lib/api");
    await reserveTool().execute({ personId: "p1", giftId: "gift-b", note: "blue" });
    expect(api.reserveGift).toHaveBeenCalledWith("list-b", "gift-b", "blue");
  });

  it("refuses a gift that is on none of the person's lists", async () => {
    const api = await import("@/lib/api");
    const result = await reserveTool().execute({ personId: "p1", giftId: "gift-private" });
    expect(api.reserveGift).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).toContain("not on a wishlist you can open");
  });
});

describe("Analytics scrubber and privacy note", () => {
  it("strips share tokens, list ids, emails, and hashes from page_location and omits all PII", () => {
    expect(
      scrubPageAddress("https://nicelist.co/list?t=secret-token&id=list-99#gift-1"),
    ).toBe("https://nicelist.co/list");
    const event = buildTrialEvent(
      "reserve_gift",
      "https://nicelist.co/list?t=secret-token",
    );
    expect(event).toEqual({
      event: "reserve_gift",
      page_location: "https://nicelist.co/list",
    });
    expect(JSON.stringify(event)).not.toContain("secret-token");
  });

  it("renders the required privacy note disclosures for pokes, Tag Manager, and the Chrome extension", () => {
    render(
      <AuthProvider>
        <PrivacyPage />
      </AuthProvider>,
    );
    expect(
      screen.getByText(/poke the editors to add more gifts in a price band/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Google Tag Manager and Google Analytics/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Nicelist Chrome extension/i),
    ).toBeInTheDocument();
  });
});
