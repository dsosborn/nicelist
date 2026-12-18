"use client";

import * as api from "@/lib/api";
import { isAmazonUrl } from "@/lib/amazon";
import { trackTrialEvent } from "@/lib/analytics";

export type Tool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<unknown>;
};

type ModelContext = {
  registerTool?: (tool: Tool) => { unregister?: () => void } | void;
  unregisterTool?: (name: string) => void;
};

export type Options = {
  signedIn: boolean;
  childSafe: boolean;
  shareToken: string | null;
};

const listeners = new Set<(value: boolean) => void>();
let childSafeValue = false;

export function setAgentChildSafe(value: boolean) {
  childSafeValue = value;
  for (const listener of listeners) listener(value);
}

export function subscribeChildSafe(listener: (value: boolean) => void) {
  listeners.add(listener);
  listener(childSafeValue);
  return () => {
    listeners.delete(listener);
  };
}

function context(): ModelContext | null {
  if (typeof document === "undefined") return null;
  const host = document as Document & { modelContext?: ModelContext };
  return host.modelContext ?? null;
}

function text(value: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function failure(error: unknown) {
  const message =
    error instanceof Error ? error.message : "Something went wrong.";
  return { isError: true, content: [{ type: "text", text: message }] };
}

async function run(work: () => Promise<unknown>) {
  try {
    return text(await work());
  } catch (error) {
    return failure(error);
  }
}

function str(input: Record<string, unknown>, key: string) {
  return input[key] == null ? undefined : String(input[key]);
}

const AMAZON_NOTE =
  " On Amazon links the image and price are ignored, because Amazon's terms don't allow copying them.";

function giftInput(input: Record<string, unknown>): api.GiftInput {
  const url = str(input, "url");
  const amazon = isAmazonUrl(url);
  return {
    kind: String(input.kind || "CUSTOM") as api.GiftKind,
    title: str(input, "title"),
    url,
    imageUrl: amazon ? null : (str(input, "imageUrl") ?? null),
    price: amazon || input.price == null ? null : Number(input.price),
    priceSource: null,
    goalCents: input.goalCents == null ? null : Number(input.goalCents),
    notes: str(input, "notes"),
    quantity: input.quantity == null ? undefined : Number(input.quantity),
    timingPhrase:
      (str(input, "timingPhrase") as api.TimingPhrase | undefined) ?? null,
    membershipPhrase:
      (str(input, "membershipPhrase") as api.MembershipPhrase | undefined) ??
      null,
  };
}

const giftProps = {
  kind: { type: "string" },
  title: { type: "string" },
  url: { type: "string" },
  imageUrl: { type: "string" },
  price: { type: "number" },
  goalCents: { type: "number" },
  notes: { type: "string" },
  quantity: { type: "number" },
  timingPhrase: { type: "string" },
  membershipPhrase: { type: "string" },
};

async function listIdForGift(personId: string, giftId: string): Promise<string> {
  const lists = await api.fetchShoppingPersonLists(personId);
  const found = lists.find((list) => list.gifts.some((gift) => gift.id === giftId));
  if (!found) {
    throw new Error("That gift is not on a wishlist you can open for this person.");
  }
  return found.id;
}

async function listIdForPoke(personId: string): Promise<string> {
  const lists = await api.fetchShoppingPersonLists(personId);
  const open = lists.find((list) => !list.revealed && !list.readOnly) ?? lists[0];
  if (!open) {
    throw new Error("That person does not have a wishlist you can open.");
  }
  return open.id;
}

export function buildNicelistTools(options: Options): Tool[] {
  const tools: Tool[] = [];

  if (!options.signedIn && options.shareToken) {
    const token = options.shareToken;
    tools.push({
      name: "nicelist_guest_list",
      description: "Read a public list. Names of shoppers are not included.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: () => run(() => api.fetchGuestList(token)),
    });
  }

  if (options.signedIn) {
    tools.push(
      {
        name: "nicelist_lists",
        description:
          "List the signed-in adult's lists and their children's lists. No claim details.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: () => run(() => api.fetchMyLists()),
      },
      {
        name: "nicelist_read_list",
        description:
          "Read a list this adult manages. Their own list never includes buyer names. After reveal, each quantity is shown as purchased, reserved but never marked bought, or still open, without buyer names. Names for thank-you notes come only from nicelist_thank_you_list.",
        inputSchema: {
          type: "object",
          properties: { id: { type: "string" } },
          required: ["id"],
        },
        annotations: { readOnlyHint: true },
        execute: (input) =>
          run(async () => {
            const list = await api.fetchMyList(String(input.id));
            if (!list) return null;
            if (options.childSafe) {
              return {
                ...list,
                pokes: [],
                gifts: list.gifts.map((gift) => ({
                  ...gift,
                  slots: null,
                  shopperSlots: null,
                  openCount: null,
                  contributedCents: null,
                  netCents: null,
                  contributors: null,
                })),
              };
            }
            return list;
          }),
      },
      {
        name: "nicelist_add_gift",
        description:
          "Add a product, custom gift, experience, or membership to a managed list. This does not reserve it." +
          AMAZON_NOTE,
        inputSchema: {
          type: "object",
          properties: { listId: { type: "string" }, ...giftProps },
          required: ["listId", "kind"],
        },
        execute: (input) =>
          run(() => api.addGift(String(input.listId), giftInput(input))),
      },
      {
        name: "nicelist_edit_gift",
        description: "Edit a gift's title, link, notes, price, or quantity." + AMAZON_NOTE,
        inputSchema: {
          type: "object",
          properties: {
            listId: { type: "string" },
            id: { type: "string" },
            ...giftProps,
          },
          required: ["listId", "id"],
        },
        execute: (input) =>
          run(() =>
            api.updateGift(
              String(input.listId),
              String(input.id),
              giftInput(input),
            ),
          ),
      },
      {
        name: "nicelist_delete_gift",
        description: "Delete a gift from a managed list.",
        inputSchema: {
          type: "object",
          properties: { listId: { type: "string" }, id: { type: "string" } },
          required: ["listId", "id"],
        },
        annotations: { destructiveHint: true },
        execute: (input) =>
          run(() => api.deleteGift(String(input.listId), String(input.id))),
      },
      {
        name: "nicelist_delete_list",
        description: "Delete a list this adult manages.",
        inputSchema: {
          type: "object",
          properties: { id: { type: "string" } },
          required: ["id"],
        },
        annotations: { destructiveHint: true },
        execute: (input) => run(() => api.deleteList(String(input.id))),
      },
      {
        name: "nicelist_rename_list",
        description: "Rename a list this adult manages.",
        inputSchema: {
          type: "object",
          properties: { id: { type: "string" }, name: { type: "string" } },
          required: ["id", "name"],
        },
        execute: (input) =>
          run(() => api.renameList(String(input.id), String(input.name))),
      },
      {
        name: "nicelist_visibility",
        description: "Set a list to PUBLIC, FRIENDS, or PRIVATE.",
        inputSchema: {
          type: "object",
          properties: {
            id: { type: "string" },
            visibility: { type: "string" },
          },
          required: ["id", "visibility"],
        },
        execute: (input) =>
          run(() =>
            api.setListVisibility(
              String(input.id),
              String(input.visibility) as api.Visibility,
            ),
          ),
      },
      {
        name: "nicelist_share_link",
        description: "Copy the share link and who that link lets in.",
        inputSchema: {
          type: "object",
          properties: { id: { type: "string" } },
          required: ["id"],
        },
        annotations: { readOnlyHint: true },
        execute: (input) =>
          run(async () => {
            const list = await api.fetchMyList(String(input.id));
            if (!list) return { error: "This list wasn't found." };
            trackTrialEvent("copy_share_link");
            const origin =
              typeof location === "undefined" ? "" : location.origin;
            return {
              url: `${origin}/list?t=${list.shareToken}`,
              who: api.visibilityCopy[list.visibility],
            };
          }),
      },
      {
        name: "nicelist_add_child",
        description: "Add a child by name. This creates that child's list.",
        inputSchema: {
          type: "object",
          properties: { name: { type: "string" } },
          required: ["name"],
        },
        execute: (input) => run(() => api.addChild(String(input.name))),
      },
      {
        name: "nicelist_invite_comanager",
        description: "Invite another adult to manage a child's list.",
        inputSchema: {
          type: "object",
          properties: {
            childId: { type: "string" },
            email: { type: "string" },
          },
          required: ["childId", "email"],
        },
        execute: (input) =>
          run(() =>
            api.inviteCoManager(String(input.childId), String(input.email)),
          ),
      },
      {
        name: "nicelist_remove_comanager",
        description: "Remove a co-manager from a child's list.",
        inputSchema: {
          type: "object",
          properties: {
            childId: { type: "string" },
            userId: { type: "string" },
          },
          required: ["childId", "userId"],
        },
        annotations: { destructiveHint: true },
        execute: (input) =>
          run(() =>
            api.removeCoManager(String(input.childId), String(input.userId)),
          ),
      },
      {
        name: "nicelist_reveal",
        description:
          "Reveal a list. This ends the surprise. Afterward the owner sees each quantity as purchased, reserved but never marked bought, or still open, without buyer names.",
        inputSchema: {
          type: "object",
          properties: { id: { type: "string" } },
          required: ["id"],
        },
        annotations: { destructiveHint: true },
        execute: (input) => run(() => api.revealList(String(input.id))),
      },
      {
        name: "nicelist_preview_product",
        description:
          "Read title, price, image, and a variant note from one product URL. A failure returns empty fields and the URL stays as pasted. Amazon links return only the title and variant note.",
        inputSchema: {
          type: "object",
          properties: { url: { type: "string" } },
          required: ["url"],
        },
        annotations: { readOnlyHint: true },
        execute: (input) => run(() => api.previewProduct(String(input.url))),
      },
      {
        name: "nicelist_chip_in",
        description:
          "Start a contribution toward a custom gift's goal. The owner does not see the amount until reveal.",
        inputSchema: {
          type: "object",
          properties: {
            listId: { type: "string" },
            giftId: { type: "string" },
            amountCents: { type: "number" },
          },
          required: ["listId", "giftId", "amountCents"],
        },
        annotations: { destructiveHint: true },
        execute: (input) =>
          run(() =>
            api.startContribution(
              String(input.listId),
              String(input.giftId),
              Number(input.amountCents),
            ),
          ),
      },
      {
        name: "nicelist_refund_contribution",
        description: "Refund the signed-in shopper's own contribution before reveal.",
        inputSchema: {
          type: "object",
          properties: {
            listId: { type: "string" },
            contributionId: { type: "string" },
          },
          required: ["listId", "contributionId"],
        },
        annotations: { destructiveHint: true },
        execute: (input) =>
          run(() =>
            api.refundContribution(
              String(input.listId),
              String(input.contributionId),
            ),
          ),
      },
      {
        name: "nicelist_receive_balance",
        description:
          "After reveal, transfer the net contribution balance to the owner's connected account.",
        inputSchema: {
          type: "object",
          properties: { listId: { type: "string" } },
          required: ["listId"],
        },
        annotations: { destructiveHint: true },
        execute: (input) => run(() => api.receiveBalance(String(input.listId))),
      },
      {
        name: "nicelist_next_season",
        description:
          "Start the next wishlist year and shopping list. People and standing notes come along. Plans, claims, and the total do not.",
        inputSchema: { type: "object", properties: {} },
        annotations: { destructiveHint: true },
        execute: () => run(() => api.startNextSeason()),
      },
      {
        name: "nicelist_friends",
        description: "List friends and pending requests by display name.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: () => run(() => api.fetchFriends()),
      },
      {
        name: "nicelist_friend_request",
        description: "Send a friend request by email.",
        inputSchema: {
          type: "object",
          properties: { email: { type: "string" } },
          required: ["email"],
        },
        execute: (input) =>
          run(() => api.sendFriendRequest(String(input.email))),
      },
      {
        name: "nicelist_accept_friend",
        description: "Accept a friend request.",
        inputSchema: {
          type: "object",
          properties: { userId: { type: "string" } },
          required: ["userId"],
        },
        execute: (input) =>
          run(() => api.acceptFriendRequest(String(input.userId))),
      },
      {
        name: "nicelist_decline_friend",
        description: "Decline a friend request.",
        inputSchema: {
          type: "object",
          properties: { userId: { type: "string" } },
          required: ["userId"],
        },
        execute: (input) =>
          run(() => api.declineFriendRequest(String(input.userId))),
      },
      {
        name: "nicelist_cancel_friend",
        description: "Cancel a friend request you sent.",
        inputSchema: {
          type: "object",
          properties: { userId: { type: "string" } },
          required: ["userId"],
        },
        execute: (input) =>
          run(() => api.cancelFriendRequest(String(input.userId))),
      },
      {
        name: "nicelist_remove_friend",
        description: "End a friendship.",
        inputSchema: {
          type: "object",
          properties: { userId: { type: "string" } },
          required: ["userId"],
        },
        annotations: { destructiveHint: true },
        execute: (input) => run(() => api.removeFriend(String(input.userId))),
      },
    );

    if (!options.childSafe) {
      tools.push(
        {
          name: "nicelist_ideas",
          description:
            "Ask for a few gift ideas in a price band. Nothing is saved.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              band: { type: "string" },
            },
            required: ["listId", "band"],
          },
          annotations: { readOnlyHint: true },
          execute: (input) =>
            run(() =>
              api.askForIdeas(
                String(input.listId),
                input.band as api.PriceBand,
              ),
            ),
        },
        {
          name: "nicelist_pokes",
          description:
            "Read open pokes on a list this adult manages: the friend's display name and the price band. No claim fields.",
          inputSchema: {
            type: "object",
            properties: { listId: { type: "string" } },
            required: ["listId"],
          },
          annotations: { readOnlyHint: true },
          execute: (input) =>
            run(async () => {
              const list = await api.fetchMyList(String(input.listId));
              return list?.pokes ?? [];
            }),
        },
        {
          name: "nicelist_dismiss_poke",
          description: "Dismiss an open poke on a list this adult manages.",
          inputSchema: {
            type: "object",
            properties: { listId: { type: "string" }, id: { type: "string" } },
            required: ["listId", "id"],
          },
          execute: (input) =>
            run(() =>
              api.dismissPoke(String(input.listId), String(input.id)),
            ),
        },
        {
          name: "nicelist_thank_you_list",
          description:
            "After reveal, open the thank-you list for a list this adult manages: who gave what, for thank-you notes. The first call opens it for good, and from then on givers can no longer switch their name off. Opted-out gifts are not named.",
          inputSchema: {
            type: "object",
            properties: { listId: { type: "string" } },
            required: ["listId"],
          },
          annotations: { destructiveHint: true },
          execute: (input) =>
            run(() => api.openThankYouList(String(input.listId))),
        },
        {
          name: "nicelist_set_thanked",
          description:
            "Mark a giver group on the opened thank-you list as thanked, or clear the mark. Only the owner sees this.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              groupId: { type: "string" },
              thanked: { type: "boolean" },
            },
            required: ["listId", "groupId", "thanked"],
          },
          execute: (input) =>
            run(async () => {
              await api.setThanked(
                String(input.listId),
                String(input.groupId),
                Boolean(input.thanked),
              );
              return { ok: true };
            }),
        },
        {
          name: "nicelist_rate",
          description: "After reveal, rate a purchased gift from 1 to 5 stars.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              giftId: { type: "string" },
              stars: { type: "number" },
            },
            required: ["listId", "giftId", "stars"],
          },
          execute: (input) =>
            run(() =>
              api.rateGift(
                String(input.listId),
                String(input.giftId),
                Number(input.stars),
              ),
            ),
        },
        {
          name: "nicelist_rate_suggestion",
          description:
            "Rate a purchased suggestion that was not on the list, from 1 to 5 stars.",
          inputSchema: {
            type: "object",
            properties: { id: { type: "string" }, stars: { type: "number" } },
            required: ["id", "stars"],
          },
          execute: (input) =>
            run(() =>
              api.rateSuggestion(String(input.id), Number(input.stars)),
            ),
        },
        {
          name: "nicelist_shopping",
          description: "Read this shopper's Christmas shopping list.",
          inputSchema: { type: "object", properties: {} },
          annotations: { readOnlyHint: true },
          execute: () => run(() => api.fetchShoppingList()),
        },
        {
          name: "nicelist_add_person",
          description:
            "Add a person to the shopping list. Kind is FRIEND, CHILD, or NAME.",
          inputSchema: {
            type: "object",
            properties: {
              name: { type: "string" },
              kind: { type: "string" },
              refId: { type: "string" },
            },
            required: ["name", "kind"],
          },
          execute: (input) =>
            run(() =>
              api.addShoppingPerson(
                String(input.name),
                String(input.kind) as api.PersonKind,
                str(input, "refId"),
              ),
            ),
        },
        {
          name: "nicelist_remove_person",
          description:
            "Remove a person and their private planned gifts from the shopping list.",
          inputSchema: {
            type: "object",
            properties: { personId: { type: "string" } },
            required: ["personId"],
          },
          annotations: { destructiveHint: true },
          execute: (input) =>
            run(() => api.removeShoppingPerson(String(input.personId))),
        },
        {
          name: "nicelist_add_planned_gift",
          description:
            "Add a private planned gift. It never appears on the recipient's list." +
            AMAZON_NOTE,
          inputSchema: {
            type: "object",
            properties: { personId: { type: "string" }, ...giftProps },
            required: ["personId"],
          },
          execute: (input) =>
            run(() =>
              api.addPlannedGift(String(input.personId), giftInput(input)),
            ),
        },
        {
          name: "nicelist_edit_planned_gift",
          description: "Edit a private planned gift." + AMAZON_NOTE,
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              id: { type: "string" },
              title: { type: "string" },
              url: { type: "string" },
              price: { type: "number" },
              notes: { type: "string" },
            },
            required: ["personId", "id"],
          },
          execute: (input) =>
            run(() =>
              api.updatePlannedGift(String(input.personId), String(input.id), {
                title: str(input, "title"),
                url: str(input, "url"),
                price:
                  input.price == null || isAmazonUrl(str(input, "url"))
                    ? null
                    : Number(input.price),
                notes: str(input, "notes"),
              }),
            ),
        },
        {
          name: "nicelist_delete_planned_gift",
          description: "Delete a private planned gift.",
          inputSchema: {
            type: "object",
            properties: { personId: { type: "string" }, id: { type: "string" } },
            required: ["personId", "id"],
          },
          annotations: { destructiveHint: true },
          execute: (input) =>
            run(() =>
              api.deletePlannedGift(String(input.personId), String(input.id)),
            ),
        },
        {
          name: "nicelist_shopping_ideas",
          description:
            "Ask for a few gift ideas for a person on the shopping list. Nothing is saved.",
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              band: { type: "string" },
            },
            required: ["personId", "band"],
          },
          annotations: { readOnlyHint: true },
          execute: (input) =>
            run(() =>
              api.askForShoppingIdeas(
                String(input.personId),
                input.band as api.PriceBand,
              ),
            ),
        },
        {
          name: "nicelist_shopping_poke",
          description:
            "Poke a friend on the shopping list for more ideas in a thin price band.",
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              band: { type: "string" },
            },
            required: ["personId", "band"],
          },
          annotations: { destructiveHint: true },
          execute: (input) =>
            run(async () => {
              const listId = await listIdForPoke(String(input.personId));
              return api.pokeList(listId, input.band as api.PriceBand);
            }),
        },
        {
          name: "nicelist_shopping_reserve",
          description:
            "Reserve a wishlist gift that appears under a person on the shopping list.",
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              giftId: { type: "string" },
              note: { type: "string" },
            },
            required: ["personId", "giftId"],
          },
          execute: (input) =>
            run(async () => {
              const listId = await listIdForGift(String(input.personId), String(input.giftId));
              return api.reserveGift(
                listId,
                String(input.giftId),
                str(input, "note"),
              );
            }),
        },
        {
          name: "nicelist_shopping_set_purchased",
          description:
            "Mark a wishlist gift under a shopping-list person purchased or set it back to reserved.",
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              giftId: { type: "string" },
              slot: { type: "number" },
              purchased: { type: "boolean" },
              note: { type: "string" },
            },
            required: ["personId", "giftId", "slot", "purchased"],
          },
          execute: (input) =>
            run(async () => {
              const listId = await listIdForGift(String(input.personId), String(input.giftId));
              return api.setPurchased(
                listId,
                String(input.giftId),
                Number(input.slot),
                Boolean(input.purchased),
                str(input, "note"),
              );
            }),
        },
        {
          name: "nicelist_shopping_release",
          description:
            "Release this shopper's claim on a gift under a shopping-list person.",
          inputSchema: {
            type: "object",
            properties: {
              personId: { type: "string" },
              giftId: { type: "string" },
              slot: { type: "number" },
            },
            required: ["personId", "giftId", "slot"],
          },
          execute: (input) =>
            run(async () => {
              const listId = await listIdForGift(String(input.personId), String(input.giftId));
              return api.releaseGift(
                listId,
                String(input.giftId),
                Number(input.slot),
              );
            }),
        },
        {
          name: "nicelist_delete_shopping_list",
          description: "Delete the shopping list. Wishlist claims stay.",
          inputSchema: { type: "object", properties: {} },
          annotations: { destructiveHint: true },
          execute: () => run(() => api.deleteShoppingList()),
        },
      );
    }

    if (options.shareToken && !options.childSafe) {
      const token = options.shareToken;
      tools.push(
        {
          name: "nicelist_shop_list",
          description:
            "Read the list this person is shopping, open gifts first, with who claimed each gift and how many are still open.",
          inputSchema: { type: "object", properties: {} },
          annotations: { readOnlyHint: true },
          execute: () => run(() => api.fetchShopList(token)),
        },
        {
          name: "nicelist_reserve",
          description:
            "Reserve a quantity on the list being shopped. A taken quantity returns an already taken error.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              giftId: { type: "string" },
              note: { type: "string" },
            },
            required: ["listId", "giftId"],
          },
          execute: (input) =>
            run(() =>
              api.reserveGift(
                String(input.listId),
                String(input.giftId),
                str(input, "note"),
              ),
            ),
        },
        {
          name: "nicelist_set_purchased",
          description:
            "Mark this shopper's claim purchased or set it back to reserved, or save the one line other shoppers see.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              giftId: { type: "string" },
              slot: { type: "number" },
              purchased: { type: "boolean" },
              note: { type: "string" },
            },
            required: ["listId", "giftId", "slot", "purchased"],
          },
          execute: (input) =>
            run(() =>
              api.setPurchased(
                String(input.listId),
                String(input.giftId),
                Number(input.slot),
                Boolean(input.purchased),
                str(input, "note"),
              ),
            ),
        },
        {
          name: "nicelist_set_gift_credit",
          description:
            "Choose whether the owner's thank-you list names this shopper for a claimed gift, and what name to show. Works before and after reveal until the owner opens the thank-you list.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              giftId: { type: "string" },
              slot: { type: "number" },
              credit: { type: "boolean" },
              fromLabel: { type: "string" },
            },
            required: ["listId", "giftId", "slot", "credit"],
          },
          execute: (input) =>
            run(() =>
              api.setGiftCredit(
                String(input.listId),
                String(input.giftId),
                Number(input.slot),
                Boolean(input.credit),
                str(input, "fromLabel"),
              ),
            ),
        },
        {
          name: "nicelist_release",
          description: "Release this shopper's claim.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              giftId: { type: "string" },
              slot: { type: "number" },
            },
            required: ["listId", "giftId", "slot"],
          },
          execute: (input) =>
            run(() =>
              api.releaseGift(
                String(input.listId),
                String(input.giftId),
                Number(input.slot),
              ),
            ),
        },
        {
          name: "nicelist_poke",
          description:
            "Poke a friend for more ideas in a thin price band on the list being shopped.",
          inputSchema: {
            type: "object",
            properties: {
              listId: { type: "string" },
              band: { type: "string" },
            },
            required: ["listId", "band"],
          },
          annotations: { destructiveHint: true },
          execute: (input) =>
            run(() =>
              api.pokeList(
                String(input.listId),
                input.band as api.PriceBand,
              ),
            ),
        },
      );
    }
  }

  return tools;
}

export function registerNicelistTools(signal: AbortSignal, options: Options) {
  const model = context();
  if (!model?.registerTool) return;
  const tools = buildNicelistTools(options);
  const handles = tools.map((tool) => ({
    name: tool.name,
    handle: model.registerTool?.(tool),
  }));
  const abort = () => {
    for (const item of handles) {
      item.handle?.unregister?.();
      model.unregisterTool?.(item.name);
    }
  };
  if (signal.aborted) abort();
  else signal.addEventListener("abort", abort, { once: true });
}
