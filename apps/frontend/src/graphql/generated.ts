// Generated from infra/schema.graphql by infra/scripts/generate-types.mjs. Do not edit by hand.

export type Visibility = "PUBLIC" | "FRIENDS" | "PRIVATE";
export type GiftKind = "PRODUCT" | "CUSTOM" | "EXPERIENCE" | "MEMBERSHIP";
export type TimingPhrase = "ANYTIME" | "THIS_SEASON" | "NEXT_SEASON" | "PICK_LATER";
export type MembershipPhrase = "ANNUAL" | "SEASON_PACKAGE" | "DIGITAL";
export type ClaimStatus = "OPEN" | "RESERVED" | "PURCHASED";
export type PriceBand = "UNDER_25" | "MID" | "OVER_75";
export type PriceSource = "OWNER" | "PAGE";
export type PersonKind = "FRIEND" | "CHILD" | "NAME";
export type ReceivedSource = "WISHLIST" | "SUGGESTION";
export type ThankYouGroupKind = "GIVER" | "FRIEND" | "SURPRISE" | "UNCONFIRMED";

export type Profile = {
  id: string;
  displayName: string;
  email: string;
  avatarId: string | null;
};

export type Poke = {
  id: string;
  senderName: string;
  avatarId: string | null;
  band: PriceBand;
  createdAt: string | null;
};

export type ProductChoice = {
  color: string | null;
  size: string | null;
};

export type OwnerSlot = {
  index: number;
  status: ClaimStatus;
  shopperName: string | null;
};

export type Contributor = {
  id: string;
  displayName: string;
  amountCents: number;
  mine: boolean;
};

export type OwnerGift = {
  id: string;
  listId: string | null;
  kind: GiftKind;
  title: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  priceSource: PriceSource | null;
  priceBand: PriceBand | null;
  goalCents: number | null;
  notes: string | null;
  quantity: number;
  timingPhrase: TimingPhrase | null;
  membershipPhrase: MembershipPhrase | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[] | null;
  image: string | null;
  createdAt: string | null;
  slots: OwnerSlot[] | null;
  shopperSlots: ShopperSlot[] | null;
  openCount: number | null;
  contributedCents: number | null;
  netCents: number | null;
  contributors: Contributor[] | null;
};

export type OwnerListSummary = {
  id: string;
  name: string;
  visibility: Visibility;
  revealedAt: string | null;
  thanksOpenedAt: string | null;
  shareToken: string;
  recipientId: string;
  recipientName: string;
  isChild: boolean;
  year: number;
  readOnly: boolean;
};

export type OwnerList = {
  id: string;
  name: string;
  visibility: Visibility;
  revealedAt: string | null;
  thanksOpenedAt: string | null;
  shareToken: string;
  recipientId: string;
  recipientName: string;
  isChild: boolean;
  year: number;
  readOnly: boolean;
  managing: boolean;
  gifts: OwnerGift[];
  pokes: Poke[];
  managers: FriendPerson[];
};

export type ShopperSlot = {
  index: number;
  status: ClaimStatus;
  shopperName: string | null;
  avatarId: string | null;
  shopperNote: string | null;
  claimId: string | null;
  mine: boolean;
  credit: boolean | null;
  fromLabel: string | null;
};

export type ShopperGift = {
  id: string;
  listId: string | null;
  kind: GiftKind;
  title: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  priceSource: PriceSource | null;
  priceBand: PriceBand | null;
  goalCents: number | null;
  notes: string | null;
  quantity: number;
  timingPhrase: TimingPhrase | null;
  membershipPhrase: MembershipPhrase | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[] | null;
  image: string | null;
  createdAt: string | null;
  slots: ShopperSlot[];
  openCount: number;
  contributedCents: number | null;
  netCents: number | null;
  contributors: Contributor[] | null;
};

export type ShopperList = {
  id: string;
  name: string;
  recipientName: string;
  recipientAvatarId: string | null;
  visibility: Visibility;
  revealed: boolean;
  creditLocked: boolean;
  gifts: ShopperGift[];
  openCount: number;
  commissionDisclosure: boolean;
  myPokes: Poke[];
  canPoke: boolean;
};

export type ThankYouRow = {
  id: string;
  giftId: string;
  title: string;
  count: number;
  amountCents: number | null;
};

export type ThankYouGroup = {
  id: string;
  kind: ThankYouGroupKind;
  label: string;
  avatarId: string | null;
  thanked: boolean | null;
  rows: ThankYouRow[];
};

export type ThankYouList = {
  listId: string;
  openedAt: string;
  groups: ThankYouGroup[];
};

export type GuestGift = {
  id: string;
  kind: GiftKind;
  title: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  priceSource: PriceSource | null;
  priceBand: PriceBand | null;
  goalCents: number | null;
  notes: string | null;
  quantity: number;
  timingPhrase: TimingPhrase | null;
  membershipPhrase: MembershipPhrase | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[] | null;
  image: string | null;
  createdAt: string | null;
  openCount: number;
  reservedCount: number;
  purchasedCount: number;
  contributedCents: number | null;
};

export type GuestList = {
  name: string;
  recipientName: string;
  recipientAvatarId: string | null;
  gifts: GuestGift[];
  commissionDisclosure: boolean;
};

export type FriendPerson = {
  userId: string;
  displayName: string;
  avatarId: string | null;
};

export type FriendsView = {
  friends: FriendPerson[];
  incoming: FriendPerson[];
  outgoing: FriendPerson[];
};

export type ShoppingPerson = {
  id: string;
  name: string;
  kind: PersonKind;
  refId: string | null;
  standingNote: string | null;
};

export type PlannedGift = {
  id: string;
  personId: string;
  kind: GiftKind;
  title: string | null;
  url: string | null;
  imageUrl: string | null;
  price: number | null;
  priceSource: PriceSource | null;
  notes: string | null;
  timingPhrase: TimingPhrase | null;
  membershipPhrase: MembershipPhrase | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[] | null;
  image: string | null;
  purchased: boolean;
  againNextYear: boolean;
};

export type SeasonGift = {
  id: string;
  personId: string;
  title: string | null;
  price: number | null;
  againNextYear: boolean;
};

export type ShoppingListSummary = {
  id: string;
  name: string;
};

export type ShoppingList = {
  id: string;
  name: string;
  year: number;
  people: ShoppingPerson[];
  plannedGifts: PlannedGift[];
  againClaimIds: string[];
  totalCents: number;
  lastYearTotalCents: number;
  history: SeasonGift[];
};

export type ProductPreview = {
  title: string | null;
  price: number | null;
  imageUrl: string | null;
  variantNote: string | null;
  url: string | null;
};

export type CheckoutLink = {
  url: string;
};

export type ShoppingPersonList = {
  id: string;
  name: string;
  revealed: boolean;
  readOnly: boolean;
};

export type ShoppingPersonGifts = {
  personId: string;
  listId: string | null;
  lists: ShoppingPersonList[];
  gifts: ShopperGift[];
  openCount: number;
  myPokes: Poke[];
};

export type GiftIdea = {
  title: string;
  price: number;
  reason: string;
  kind: GiftKind;
  timingPhrase: TimingPhrase | null;
  membershipPhrase: MembershipPhrase | null;
  ratingLine: string | null;
};

export type IdeaResult = {
  ideas: GiftIdea[];
  message: string | null;
};

export type ReceivedGift = {
  id: string;
  title: string;
  source: ReceivedSource;
  stars: number | null;
  ratingLine: string | null;
};

export type ProductPage = {
  title: string | null;
  price: number | null;
  color: string | null;
  size: string | null;
  variants: ProductChoice[];
  image: string | null;
  url: string | null;
};
