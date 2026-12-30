"use client";

import "@/lib/amplify";

import { generateClient } from "aws-amplify/api";
import { trackTrialEvent } from "@/lib/analytics";
import { isAmazonUrl } from "@/lib/amazon";
import { detailsFromUrl, mergeProduct, type ProductMeta } from "@/lib/productPage";
import type {
  ClaimStatus,
  FriendPerson,
  FriendsView,
  GiftIdea,
  GiftKind,
  GuestGift,
  GuestList,
  IdeaResult,
  MembershipPhrase,
  OwnerGift,
  OwnerList,
  OwnerListSummary,
  OwnerSlot,
  PersonKind,
  PlannedGift,
  Poke,
  PriceBand,
  PriceSource,
  Profile,
  ReceivedGift,
  ReceivedSource,
  ShopperGift,
  ShopperList,
  ShopperSlot,
  ShoppingList,
  ShoppingPerson,
  ShoppingPersonGifts,
  ThankYouGroup,
  ThankYouGroupKind,
  ThankYouList,
  ThankYouRow,
  TimingPhrase,
  Visibility,
} from "@/graphql/generated";

export type {
  ClaimStatus,
  FriendPerson,
  FriendsView,
  GiftIdea,
  GiftKind,
  GuestGift,
  GuestList,
  IdeaResult,
  MembershipPhrase,
  OwnerGift,
  OwnerList,
  OwnerSlot,
  PersonKind,
  PlannedGift,
  Poke,
  PriceBand,
  Profile,
  ReceivedGift,
  ReceivedSource,
  ShopperGift,
  ShopperList,
  ShopperSlot,
  ShoppingList,
  ShoppingPerson,
  ShoppingPersonGifts,
  ThankYouGroup,
  ThankYouGroupKind,
  ThankYouList,
  ThankYouRow,
  TimingPhrase,
  Visibility,
};
export type ListSummary = OwnerListSummary;

const client = generateClient();

type GqlError = { message?: string };
type GqlResult<T> = { data?: T; errors?: GqlError[] };

export const LIST_NOT_FOUND = "This list wasn't found.";

export class ApiError extends Error {}

function messageOf(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object" && "errors" in err) {
    const errors = (err as { errors?: { message?: string }[] }).errors;
    if (errors && errors[0] && errors[0].message) return errors[0].message;
  }
  return "Something went wrong.";
}

export async function gql<T>(
  query: string,
  variables?: Record<string, unknown>,
  authMode: "userPool" | "apiKey" = "userPool",
): Promise<T> {
  let result: GqlResult<T>;
  try {
    result = (await client.graphql({
      query,
      variables,
      authMode,
    })) as GqlResult<T>;
  } catch (err) {
    throw new ApiError(messageOf(err));
  }
  if (result.errors?.length) {
    throw new ApiError(result.errors[0].message || "Something went wrong.");
  }
  if (!result.data) throw new ApiError("Something went wrong.");
  return result.data;
}

export type GiftInput = {
  kind: GiftKind;
  title?: string;
  url?: string;
  imageUrl?: string | null;
  price?: number | null;
  priceSource?: PriceSource | null;
  priceBand?: PriceBand | null;
  goalCents?: number | null;
  notes?: string;
  quantity?: number;
  timingPhrase?: TimingPhrase | null;
  membershipPhrase?: MembershipPhrase | null;
  color?: string | null;
  size?: string | null;
  variants?: { color: string | null; size: string | null }[];
  image?: string | null;
};

export type ProductPreview = {
  title: string | null;
  price: number | null;
  imageUrl: string | null;
  variantNote: string | null;
  url: string | null;
};

const summaryFields = `
  id name visibility revealedAt thanksOpenedAt shareToken recipientId recipientName isChild year readOnly
`;

const contributorFields = `id displayName amountCents mine`;

const ownerGiftFields = `
  id listId kind title url imageUrl price priceSource priceBand goalCents notes quantity timingPhrase membershipPhrase image createdAt
  slots { index status }
  shopperSlots { index status shopperName avatarId shopperNote claimId mine credit fromLabel }
  openCount contributedCents netCents
  contributors { ${contributorFields} }
`;

const pokeFields = `id senderName avatarId band createdAt`;

const ownerListFields = `
  ${summaryFields}
  managing
  gifts { ${ownerGiftFields} }
  pokes { ${pokeFields} }
  managers { userId displayName avatarId }
`;

const profileFields = `id displayName email avatarId`;

export async function fetchMe() {
  const data = await gql<{ me: Profile }>(`query { me { ${profileFields} } }`);
  return data.me;
}

export async function updateProfile(displayName: string) {
  const data = await gql<{ updateProfile: Profile }>(
    `mutation ($displayName: String!) { updateProfile(displayName: $displayName) { ${profileFields} } }`,
    { displayName },
  );
  return data.updateProfile;
}

export async function setAvatar(avatarId: string) {
  const data = await gql<{ setAvatar: Profile }>(
    `mutation ($avatarId: String!) { setAvatar(avatarId: $avatarId) { ${profileFields} } }`,
    { avatarId },
  );
  return data.setAvatar;
}

export async function fetchMyLists() {
  const data = await gql<{ myLists: ListSummary[] }>(
    `query { myLists { ${summaryFields} } }`,
  );
  return data.myLists;
}

export async function fetchMyList(id: string) {
  const data = await gql<{ myList: OwnerList | null }>(
    `query ($id: ID!) { myList(id: $id) { ${ownerListFields} } }`,
    { id },
  );
  return data.myList;
}

export async function createList(name: string) {
  const data = await gql<{ createList: ListSummary }>(
    `mutation ($name: String!) { createList(name: $name) { ${summaryFields} } }`,
    { name },
  );
  trackTrialEvent("create_list");
  return data.createList;
}

export async function renameList(id: string, name: string) {
  const data = await gql<{ renameList: ListSummary }>(
    `mutation ($id: ID!, $name: String!) { renameList(id: $id, name: $name) { ${summaryFields} } }`,
    { id, name },
  );
  return data.renameList;
}

export async function setListVisibility(id: string, visibility: Visibility) {
  const data = await gql<{ setListVisibility: ListSummary }>(
    `mutation ($id: ID!, $visibility: Visibility!) { setListVisibility(id: $id, visibility: $visibility) { ${summaryFields} } }`,
    { id, visibility },
  );
  return data.setListVisibility;
}

export async function rotateShareToken(id: string) {
  const data = await gql<{ rotateShareToken: ListSummary }>(
    `mutation ($id: ID!) { rotateShareToken(id: $id) { ${summaryFields} } }`,
    { id },
  );
  return data.rotateShareToken;
}

export async function deleteList(id: string) {
  const data = await gql<{ deleteList: ListSummary }>(
    `mutation ($id: ID!) { deleteList(id: $id) { ${summaryFields} } }`,
    { id },
  );
  return data.deleteList;
}

export async function revealList(id: string) {
  const data = await gql<{ revealList: OwnerList }>(
    `mutation ($id: ID!) { revealList(id: $id) { ${ownerListFields} } }`,
    { id },
  );
  trackTrialEvent("reveal_list");
  return data.revealList;
}

export async function addChild(name: string) {
  const data = await gql<{ addChild: ListSummary }>(
    `mutation ($name: String!) { addChild(name: $name) { ${summaryFields} } }`,
    { name },
  );
  return data.addChild;
}

export async function removeChild(childId: string) {
  await gql(`mutation ($childId: ID!) { removeChild(childId: $childId) }`, { childId });
}

export async function inviteCoManager(childId: string, email: string) {
  await gql(
    `mutation ($childId: ID!, $email: String!) { inviteCoManager(childId: $childId, email: $email) }`,
    { childId, email },
  );
}

export async function removeCoManager(childId: string, userId: string) {
  await gql(
    `mutation ($childId: ID!, $userId: ID!) { removeCoManager(childId: $childId, userId: $userId) }`,
    { childId, userId },
  );
}

function giftVars(input: GiftInput) {
  return {
    kind: input.kind,
    title: input.title ?? null,
    url: input.url ?? null,
    imageUrl: input.imageUrl ?? null,
    goalCents: input.goalCents ?? null,
    price: input.price ?? null,
    priceSource: input.price != null ? (input.priceSource ?? null) : null,
    priceBand: input.priceBand ?? null,
    notes: input.notes ?? null,
    quantity: input.quantity ?? null,
    timingPhrase: input.timingPhrase ?? null,
    membershipPhrase: input.membershipPhrase ?? null,
    image: input.image ?? null,
  };
}

const giftArgs = `
  $kind: GiftKind!
  $title: String
  $url: String
  $imageUrl: String
  $price: Int
  $priceSource: PriceSource
  $priceBand: PriceBand
  $goalCents: Int
  $notes: String
  $quantity: Int
  $timingPhrase: TimingPhrase
  $membershipPhrase: MembershipPhrase
  $image: String
`;

const giftPass = `
  kind: $kind
  title: $title
  url: $url
  imageUrl: $imageUrl
  price: $price
  priceSource: $priceSource
  priceBand: $priceBand
  goalCents: $goalCents
  notes: $notes
  quantity: $quantity
  timingPhrase: $timingPhrase
  membershipPhrase: $membershipPhrase
  image: $image
`;

export async function readProduct(url: string) {
  const data = await gql<{ readProduct: ProductMeta }>(
    `query ($url: String!) {
      readProduct(url: $url) { title price color size image url variants { color size } }
    }`,
    { url },
  );
  return data.readProduct;
}

async function withProductMeta(input: GiftInput): Promise<GiftInput> {
  const url = input.url?.trim();
  if (!url) return input;
  let remote: ProductMeta | null = null;
  try {
    remote = await readProduct(url);
  } catch {
    remote = null;
  }
  const amazon = isAmazonUrl(url);
  const meta = mergeProduct(detailsFromUrl(url), remote);
  if (amazon) {
    meta.price = null;
    meta.image = null;
  }
  const detail = [meta.color, meta.size].filter(Boolean).join(" · ");
  const notes = input.notes?.trim() || "";
  const withDetail =
    !detail || notes.toLowerCase().includes(detail.toLowerCase())
      ? input.notes
      : notes
        ? `${notes}\n${detail}`
        : detail;
  const typedPrice = input.price != null;
  const pagePrice = !typedPrice && meta.price != null;
  return {
    ...input,
    url: amazon && remote?.url ? remote.url : input.url,
    title: input.title?.trim() ? input.title : meta.title || input.title,
    price: typedPrice ? input.price : meta.price,
    priceSource: pagePrice ? "PAGE" : input.priceSource,
    notes: withDetail,
    image: amazon ? null : input.image || meta.image,
    imageUrl: amazon ? null : input.imageUrl,
  };
}

export async function addGift(listId: string, input: GiftInput) {
  const data = await gql<{ addGift: OwnerGift }>(
    `mutation ($listId: ID!, ${giftArgs}) { addGift(listId: $listId, ${giftPass}) { ${ownerGiftFields} } }`,
    { listId, ...giftVars(await withProductMeta(input)) },
  );
  trackTrialEvent("add_gift");
  return data.addGift;
}

export async function updateGift(
  listId: string,
  id: string,
  input: Omit<GiftInput, "kind"> & { kind?: GiftKind },
) {
  const data = await gql<{ updateGift: OwnerGift }>(
    `mutation ($listId: ID!, $id: ID!, $title: String, $url: String, $imageUrl: String, $price: Int, $priceSource: PriceSource, $priceBand: PriceBand, $goalCents: Int, $notes: String, $quantity: Int, $timingPhrase: TimingPhrase, $membershipPhrase: MembershipPhrase, $image: String) {
      updateGift(listId: $listId, id: $id, title: $title, url: $url, imageUrl: $imageUrl, price: $price, priceSource: $priceSource, priceBand: $priceBand, goalCents: $goalCents, notes: $notes, quantity: $quantity, timingPhrase: $timingPhrase, membershipPhrase: $membershipPhrase, image: $image) {
        ${ownerGiftFields}
      }
    }`,
    {
      listId,
      id,
      title: input.title ?? null,
      url: input.url ?? null,
      imageUrl: input.imageUrl ?? null,
      price: input.price ?? null,
      priceSource: input.price != null ? (input.priceSource ?? null) : null,
      priceBand: input.priceBand,
      goalCents: input.goalCents ?? null,
      notes: input.notes ?? null,
      quantity: input.quantity ?? null,
      timingPhrase: input.timingPhrase ?? null,
      membershipPhrase: input.membershipPhrase ?? null,
      image: input.image ?? null,
    },
  );
  return data.updateGift;
}

export async function deleteGift(listId: string, id: string) {
  await gql(
    `mutation ($listId: ID!, $id: ID!) { deleteGift(listId: $listId, id: $id) { id } }`,
    { listId, id },
  );
}

const shopperGiftFields = `
  id listId kind title url imageUrl price priceSource priceBand goalCents notes quantity timingPhrase membershipPhrase image createdAt
  openCount contributedCents netCents
  contributors { ${contributorFields} }
  slots { index status shopperName avatarId shopperNote claimId mine credit fromLabel }
`;

export async function fetchGuestList(token: string) {
  const data = await gql<{ guestList: GuestList | null }>(
    `query ($token: String!) {
      guestList(token: $token) {
        name recipientName recipientAvatarId commissionDisclosure
        gifts { id kind title url imageUrl price priceSource priceBand goalCents notes quantity timingPhrase membershipPhrase image createdAt openCount reservedCount purchasedCount contributedCents }
      }
    }`,
    { token },
    "apiKey",
  );
  return data.guestList;
}

export async function fetchShopList(token: string) {
  const data = await gql<{ shopList: ShopperList | null }>(
    `query ($token: String!) {
      shopList(token: $token) {
        id name recipientName recipientAvatarId visibility revealed creditLocked openCount commissionDisclosure canPoke
        myPokes { ${pokeFields} }
        gifts { ${shopperGiftFields} }
      }
    }`,
    { token },
  );
  return data.shopList;
}

export async function reserveGift(listId: string, giftId: string, note?: string) {
  const data = await gql<{ reserveGift: ShopperGift }>(
    `mutation ($listId: ID!, $giftId: ID!, $note: String) {
      reserveGift(listId: $listId, giftId: $giftId, note: $note) { ${shopperGiftFields} }
    }`,
    { listId, giftId, note: note ?? null },
  );
  trackTrialEvent("reserve_gift");
  return data.reserveGift;
}

export async function setPurchased(
  listId: string,
  giftId: string,
  slot: number,
  purchased: boolean,
  note?: string,
  personId?: string,
) {
  const data = await gql<{ setPurchased: ShopperGift }>(
    `mutation ($listId: ID!, $giftId: ID!, $slot: Int!, $purchased: Boolean!, $note: String, $personId: ID) {
      setPurchased(listId: $listId, giftId: $giftId, slot: $slot, purchased: $purchased, note: $note, personId: $personId) { ${shopperGiftFields} }
    }`,
    { listId, giftId, slot, purchased, note: note ?? null, personId: personId ?? null },
  );
  if (purchased) trackTrialEvent("mark_purchased");
  return data.setPurchased;
}

export async function releaseGift(listId: string, giftId: string, slot: number) {
  const data = await gql<{ releaseGift: ShopperGift }>(
    `mutation ($listId: ID!, $giftId: ID!, $slot: Int!) {
      releaseGift(listId: $listId, giftId: $giftId, slot: $slot) { ${shopperGiftFields} }
    }`,
    { listId, giftId, slot },
  );
  return data.releaseGift;
}

export async function setGiftCredit(
  listId: string,
  giftId: string,
  slot: number,
  credit: boolean,
  fromLabel?: string,
) {
  const data = await gql<{ setGiftCredit: ShopperGift }>(
    `mutation ($listId: ID!, $giftId: ID!, $slot: Int!, $credit: Boolean!, $fromLabel: String) {
      setGiftCredit(listId: $listId, giftId: $giftId, slot: $slot, credit: $credit, fromLabel: $fromLabel) { ${shopperGiftFields} }
    }`,
    { listId, giftId, slot, credit, fromLabel: fromLabel?.trim() || null },
  );
  return data.setGiftCredit;
}

const thankYouFields = `
  listId openedAt
  groups { id kind label avatarId thanked rows { id giftId title count amountCents } }
`;

export async function fetchThankYouList(listId: string) {
  const data = await gql<{ thankYouList: ThankYouList | null }>(
    `query ($listId: ID!) { thankYouList(listId: $listId) { ${thankYouFields} } }`,
    { listId },
  );
  return data.thankYouList;
}

export async function openThankYouList(listId: string) {
  const data = await gql<{ openThankYouList: ThankYouList }>(
    `mutation ($listId: ID!) { openThankYouList(listId: $listId) { ${thankYouFields} } }`,
    { listId },
  );
  return data.openThankYouList;
}

export async function setThanked(listId: string, groupId: string, thanked: boolean) {
  await gql(
    `mutation ($listId: ID!, $groupId: ID!, $thanked: Boolean!) { setThanked(listId: $listId, groupId: $groupId, thanked: $thanked) }`,
    { listId, groupId, thanked },
  );
}

export async function pokeList(listId: string, band: PriceBand) {
  const data = await gql<{ pokeList: Poke }>(
    `mutation ($listId: ID!, $band: PriceBand!) {
      pokeList(listId: $listId, band: $band) { ${pokeFields} }
    }`,
    { listId, band },
  );
  return data.pokeList;
}

export async function dismissPoke(listId: string, id: string) {
  await gql(
    `mutation ($listId: ID!, $id: ID!) { dismissPoke(listId: $listId, id: $id) }`,
    { listId, id },
  );
}

const friendFields = `userId displayName avatarId`;
const friendsQuery = `query { friends { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`;

export async function fetchFriends() {
  const data = await gql<{ friends: FriendsView }>(friendsQuery);
  return data.friends;
}

export async function sendFriendRequest(email: string) {
  const data = await gql<{ sendFriendRequest: FriendsView }>(
    `mutation ($email: String!) { sendFriendRequest(email: $email) { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`,
    { email },
  );
  return data.sendFriendRequest;
}

export async function acceptFriendRequest(userId: string) {
  const data = await gql<{ acceptFriendRequest: FriendsView }>(
    `mutation ($userId: ID!) { acceptFriendRequest(userId: $userId) { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`,
    { userId },
  );
  return data.acceptFriendRequest;
}

export async function declineFriendRequest(userId: string) {
  const data = await gql<{ declineFriendRequest: FriendsView }>(
    `mutation ($userId: ID!) { declineFriendRequest(userId: $userId) { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`,
    { userId },
  );
  return data.declineFriendRequest;
}

export async function cancelFriendRequest(userId: string) {
  const data = await gql<{ cancelFriendRequest: FriendsView }>(
    `mutation ($userId: ID!) { cancelFriendRequest(userId: $userId) { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`,
    { userId },
  );
  return data.cancelFriendRequest;
}

export async function removeFriend(userId: string) {
  const data = await gql<{ removeFriend: FriendsView }>(
    `mutation ($userId: ID!) { removeFriend(userId: $userId) { friends { ${friendFields} } incoming { ${friendFields} } outgoing { ${friendFields} } } }`,
    { userId },
  );
  return data.removeFriend;
}

const shoppingFields = `
  id name year totalCents lastYearTotalCents againClaimIds
  people { id name kind refId standingNote }
  plannedGifts { id personId kind title url imageUrl price priceSource notes timingPhrase membershipPhrase image purchased againNextYear }
  history { id personId title price againNextYear }
`;

export type ShoppingListSummary = { id: string; name: string };

export async function fetchShoppingLists() {
  const data = await gql<{ myShoppingLists: ShoppingListSummary[] }>(
    `query { myShoppingLists { id name } }`,
  );
  return data.myShoppingLists;
}

export async function createShoppingList(name: string) {
  const data = await gql<{ createShoppingList: ShoppingListSummary }>(
    `mutation ($name: String!) { createShoppingList(name: $name) { id name } }`,
    { name },
  );
  return data.createShoppingList;
}

export async function fetchShoppingList(id?: string) {
  const data = await gql<{ shoppingList: ShoppingList }>(
    `query ($id: ID) { shoppingList(id: $id) { ${shoppingFields} } }`,
    { id: id ?? null },
  );
  return data.shoppingList;
}

export async function renameShoppingList(name: string, id?: string) {
  const data = await gql<{ renameShoppingList: ShoppingList }>(
    `mutation ($name: String!, $id: ID) { renameShoppingList(name: $name, id: $id) { ${shoppingFields} } }`,
    { name, id: id ?? null },
  );
  return data.renameShoppingList;
}

export async function addShoppingPerson(
  name: string,
  kind: PersonKind,
  refId?: string,
  shoppingListId?: string,
) {
  const data = await gql<{ addShoppingPerson: ShoppingPerson }>(
    `mutation ($name: String!, $kind: PersonKind!, $refId: ID, $shoppingListId: ID) {
      addShoppingPerson(name: $name, kind: $kind, refId: $refId, shoppingListId: $shoppingListId) { id name kind refId standingNote }
    }`,
    { name, kind, refId: refId ?? null, shoppingListId: shoppingListId ?? null },
  );
  return data.addShoppingPerson;
}

export async function removeShoppingPerson(personId: string, shoppingListId?: string) {
  await gql(
    `mutation ($personId: ID!, $shoppingListId: ID) { removeShoppingPerson(personId: $personId, shoppingListId: $shoppingListId) }`,
    { personId, shoppingListId: shoppingListId ?? null },
  );
}

export async function setStandingNote(personId: string, note: string, shoppingListId?: string) {
  const data = await gql<{ setStandingNote: ShoppingPerson }>(
    `mutation ($personId: ID!, $note: String!, $shoppingListId: ID) {
      setStandingNote(personId: $personId, note: $note, shoppingListId: $shoppingListId) { id name kind refId standingNote }
    }`,
    { personId, note, shoppingListId: shoppingListId ?? null },
  );
  return data.setStandingNote;
}

export async function addPlannedGift(personId: string, input: GiftInput, shoppingListId?: string) {
  const data = await gql<{ addPlannedGift: PlannedGift }>(
    `mutation ($personId: ID!, $shoppingListId: ID, $kind: GiftKind!, $title: String, $url: String, $imageUrl: String, $price: Int, $priceSource: PriceSource, $notes: String, $timingPhrase: TimingPhrase, $membershipPhrase: MembershipPhrase, $image: String) {
      addPlannedGift(personId: $personId, shoppingListId: $shoppingListId, kind: $kind, title: $title, url: $url, imageUrl: $imageUrl, price: $price, priceSource: $priceSource, notes: $notes, timingPhrase: $timingPhrase, membershipPhrase: $membershipPhrase, image: $image) {
        id personId kind title url imageUrl price priceSource notes timingPhrase membershipPhrase image purchased againNextYear
      }
    }`,
    { personId, shoppingListId: shoppingListId ?? null, ...giftVars(await withProductMeta(input)) },
  );
  return data.addPlannedGift;
}

export async function updatePlannedGift(
  personId: string,
  id: string,
  input: Pick<GiftInput, "title" | "url" | "price" | "priceSource" | "notes" | "timingPhrase" | "membershipPhrase">,
  shoppingListId?: string,
) {
  const data = await gql<{ updatePlannedGift: PlannedGift }>(
    `mutation ($personId: ID!, $id: ID!, $shoppingListId: ID, $title: String, $url: String, $price: Int, $priceSource: PriceSource, $notes: String, $timingPhrase: TimingPhrase, $membershipPhrase: MembershipPhrase) {
      updatePlannedGift(personId: $personId, id: $id, shoppingListId: $shoppingListId, title: $title, url: $url, price: $price, priceSource: $priceSource, notes: $notes, timingPhrase: $timingPhrase, membershipPhrase: $membershipPhrase) {
        id personId kind title url price priceSource notes timingPhrase membershipPhrase image purchased againNextYear
      }
    }`,
    {
      personId,
      id,
      shoppingListId: shoppingListId ?? null,
      title: input.title ?? null,
      url: input.url ?? null,
      price: input.price ?? null,
      priceSource: input.price != null ? (input.priceSource ?? null) : null,
      notes: input.notes ?? null,
      timingPhrase: input.timingPhrase ?? null,
      membershipPhrase: input.membershipPhrase ?? null,
    },
  );
  return data.updatePlannedGift;
}

export async function deletePlannedGift(personId: string, id: string, shoppingListId?: string) {
  await gql(
    `mutation ($personId: ID!, $id: ID!, $shoppingListId: ID) { deletePlannedGift(personId: $personId, id: $id, shoppingListId: $shoppingListId) { id } }`,
    { personId, id, shoppingListId: shoppingListId ?? null },
  );
}

export async function setPlannedPurchased(
  personId: string,
  id: string,
  purchased: boolean,
  shoppingListId?: string,
) {
  const data = await gql<{ setPlannedPurchased: PlannedGift }>(
    `mutation ($personId: ID!, $id: ID!, $purchased: Boolean!, $shoppingListId: ID) {
      setPlannedPurchased(personId: $personId, id: $id, purchased: $purchased, shoppingListId: $shoppingListId) {
        id personId kind title url price priceSource notes timingPhrase membershipPhrase image purchased againNextYear
      }
    }`,
    { personId, id, purchased, shoppingListId: shoppingListId ?? null },
  );
  return data.setPlannedPurchased;
}

export async function setAgainNextYear(
  claimId: string,
  personId: string,
  again: boolean,
  title?: string,
  price?: number | null,
  shoppingListId?: string,
) {
  await gql(
    `mutation ($claimId: ID!, $personId: ID!, $again: Boolean!, $title: String, $price: Int, $shoppingListId: ID) {
      setAgainNextYear(claimId: $claimId, personId: $personId, again: $again, title: $title, price: $price, shoppingListId: $shoppingListId)
    }`,
    { claimId, personId, again, title: title ?? null, price: price ?? null, shoppingListId: shoppingListId ?? null },
  );
}

export async function deleteShoppingList(id?: string) {
  await gql(`mutation ($id: ID) { deleteShoppingList(id: $id) }`, { id: id ?? null });
}

export async function fetchShoppingPerson(
  personId: string,
  shoppingListId?: string,
  listId?: string,
) {
  const data = await gql<{ shoppingPerson: ShoppingPersonGifts | null }>(
    `query ($personId: ID!, $shoppingListId: ID, $listId: ID) {
      shoppingPerson(personId: $personId, shoppingListId: $shoppingListId, listId: $listId) {
        personId listId lists { id name revealed readOnly } openCount myPokes { ${pokeFields} } gifts { ${shopperGiftFields} }
      }
    }`,
    { personId, shoppingListId: shoppingListId ?? null, listId: listId ?? null },
  );
  return data.shoppingPerson;
}

export type ShoppingPersonListView = {
  id: string;
  name: string;
  revealed: boolean;
  readOnly: boolean;
  gifts: ShopperGift[];
  myPokes: Poke[];
};

export async function fetchShoppingPersonLists(
  personId: string,
  shoppingListId?: string,
): Promise<ShoppingPersonListView[]> {
  const first = await fetchShoppingPerson(personId, shoppingListId);
  if (!first) return [];
  const headers = first.lists ?? [];
  const others = await Promise.all(
    headers
      .filter((header) => header.id !== first.listId)
      .map((header) => fetchShoppingPerson(personId, shoppingListId, header.id)),
  );
  const rest = new Map(
    headers
      .filter((header) => header.id !== first.listId)
      .map((header, index) => [header.id, others[index]] as const),
  );
  return headers.map((header) => {
    const view = header.id === first.listId ? first : rest.get(header.id);
    return {
      id: header.id,
      name: header.name,
      revealed: header.revealed,
      readOnly: header.readOnly,
      gifts: view?.gifts ?? [],
      myPokes: view?.myPokes ?? [],
    };
  });
}

export async function askForIdeas(listId: string, band: PriceBand) {
  const data = await gql<{ askForIdeas: IdeaResult }>(
    `mutation ($listId: ID!, $band: PriceBand!) {
      askForIdeas(listId: $listId, band: $band) {
        message
        ideas { title price reason kind timingPhrase membershipPhrase ratingLine }
      }
    }`,
    { listId, band },
  );
  return data.askForIdeas;
}

export async function askForShoppingIdeas(personId: string, band: PriceBand, shoppingListId?: string) {
  const data = await gql<{ askForShoppingIdeas: IdeaResult }>(
    `mutation ($personId: ID!, $band: PriceBand!, $shoppingListId: ID) {
      askForShoppingIdeas(personId: $personId, band: $band, shoppingListId: $shoppingListId) {
        message
        ideas { title price reason kind timingPhrase membershipPhrase ratingLine }
      }
    }`,
    { personId, band, shoppingListId: shoppingListId ?? null },
  );
  return data.askForShoppingIdeas;
}

export async function fetchReceivedGifts() {
  const data = await gql<{ receivedGifts: ReceivedGift[] }>(
    `query { receivedGifts { id title source stars ratingLine } }`,
  );
  return data.receivedGifts;
}

export async function rateGift(listId: string, giftId: string, stars: number) {
  const data = await gql<{ rateGift: ReceivedGift }>(
    `mutation ($listId: ID!, $giftId: ID!, $stars: Int!) { rateGift(listId: $listId, giftId: $giftId, stars: $stars) { id title source stars ratingLine } }`,
    { listId, giftId, stars },
  );
  return data.rateGift;
}

export async function rateSuggestion(id: string, stars: number) {
  const data = await gql<{ rateSuggestion: ReceivedGift }>(
    `mutation ($id: ID!, $stars: Int!) { rateSuggestion(id: $id, stars: $stars) { id title source stars ratingLine } }`,
    { id, stars },
  );
  return data.rateSuggestion;
}

export async function previewProduct(url: string): Promise<ProductPreview> {
  const data = await gql<{ previewProduct: ProductPreview }>(
    `mutation ($url: String!) { previewProduct(url: $url) { title price imageUrl variantNote url } }`,
    { url },
  );
  return data.previewProduct;
}

export async function setGiftGoal(listId: string, id: string, goalCents: number | null) {
  const data = await gql<{ setGiftGoal: OwnerGift }>(
    `mutation ($listId: ID!, $id: ID!, $goalCents: Int) { setGiftGoal(listId: $listId, id: $id, goalCents: $goalCents) { ${ownerGiftFields} } }`,
    { listId, id, goalCents },
  );
  return data.setGiftGoal;
}

export async function startContribution(listId: string, giftId: string, amountCents: number) {
  const data = await gql<{ startContribution: { url: string } }>(
    `mutation ($listId: ID!, $giftId: ID!, $amountCents: Int!) { startContribution(listId: $listId, giftId: $giftId, amountCents: $amountCents) { url } }`,
    { listId, giftId, amountCents },
  );
  return data.startContribution.url;
}

export async function refundContribution(listId: string, contributionId: string) {
  await gql(
    `mutation ($listId: ID!, $contributionId: ID!) { refundContribution(listId: $listId, contributionId: $contributionId) }`,
    { listId, contributionId },
  );
}

export async function startPayoutOnboarding() {
  const data = await gql<{ startPayoutOnboarding: { url: string } }>(
    `mutation { startPayoutOnboarding { url } }`,
  );
  return data.startPayoutOnboarding.url;
}

export async function receiveBalance(listId: string) {
  await gql(`mutation ($listId: ID!) { receiveBalance(listId: $listId) }`, { listId });
}

export async function startNextSeason() {
  const data = await gql<{ startNextSeason: ShoppingList }>(
    `mutation { startNextSeason { ${shoppingFields} } }`,
  );
  return data.startNextSeason;
}

export function watchList(
  kind: "shopper" | "owner",
  listId: string,
  onChange: () => void,
) {
  if (typeof window !== "undefined" && (window as Window & { __nicelistTestAuth?: boolean }).__nicelistTestAuth) {
    return () => {};
  }
  const field = kind === "shopper" ? "onShopperGift" : "onOwnerGift";
  const query = `subscription ($listId: ID!) { ${field}(listId: $listId) { listId } }`;
  try {
    const result = client.graphql({ query, variables: { listId }, authMode: "userPool" }) as {
      subscribe?: (observer: { next: () => void; error: () => void }) => { unsubscribe: () => void };
    };
    if (!result.subscribe) return () => {};
    const sub = result.subscribe({
      next: () => onChange(),
      error: () => {},
    });
    return () => sub.unsubscribe();
  } catch {
    return () => {};
  }
}

export function bandOf(price: number | null | undefined): PriceBand | null {
  if (price === null || price === undefined) return null;
  if (price < 2500) return "UNDER_25";
  if (price <= 7500) return "MID";
  return "OVER_75";
}

type Priced = { price?: number | null; priceBand?: PriceBand | null };

export function giftBand(gift: Priced) {
  return gift.priceBand ?? bandOf(gift.price);
}

export function thinBands(gifts: Priced[]) {
  const counts: Record<PriceBand, number> = { UNDER_25: 0, MID: 0, OVER_75: 0 };
  for (const gift of gifts) {
    const band = giftBand(gift);
    if (band) counts[band] += 1;
  }
  return (Object.keys(counts) as PriceBand[]).filter((band) => counts[band] < 3);
}

export function dollars(cents: number | null | undefined) {
  if (cents === null || cents === undefined) return "";
  return `$${(cents / 100).toFixed(2)}`;
}

export const visibilityCopy: Record<Visibility, string> = {
  PUBLIC: "Anyone with the link can shop this",
  FRIENDS: "Only friends can open this",
  PRIVATE: "Only me",
};

export const timingCopy: Record<TimingPhrase, string> = {
  ANYTIME: "Anytime",
  THIS_SEASON: "This season",
  NEXT_SEASON: "Next season",
  PICK_LATER: "We'll pick a date later",
};

export const membershipCopy: Record<MembershipPhrase, string> = {
  ANNUAL: "Annual",
  SEASON_PACKAGE: "Season package",
  DIGITAL: "Digital",
};

export const bandCopy: Record<PriceBand, string> = {
  UNDER_25: "under $25",
  MID: "from $25 to $75",
  OVER_75: "over $75",
};

const AS_OF_AFTER_MS = 60 * 60 * 1000;

// Amazon gifts never show an exact price, so the shopper is sent to Amazon, with the owner's budget
// tier if they picked one. An API-sourced price (priceAsOf) must carry its time once it is an hour old.
export function giftPriceText(
  gift: Priced & { url: string | null; priceAsOf?: string | null },
  now = Date.now(),
) {
  if (!isAmazonUrl(gift.url)) return gift.price != null ? dollars(gift.price) : null;
  const stale = gift.priceAsOf && now - Date.parse(gift.priceAsOf) > AS_OF_AFTER_MS;
  const price =
    gift.price == null
      ? "See price on Amazon"
      : `${dollars(gift.price)}${stale ? ` (as of ${new Date(gift.priceAsOf!).toLocaleString()})` : ""}`;
  return gift.priceBand ? `${price} · budget ${bandCopy[gift.priceBand]}` : price;
}
