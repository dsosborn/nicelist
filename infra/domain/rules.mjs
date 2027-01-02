const LIMITS = {
  title: 200,
  url: 2048,
  imageUrl: 2048,
  notes: 1000,
  shopperNote: 200,
  fromLabel: 80,
  standingNote: 500,
  name: 80,
  displayName: 80,
  quantityMax: 10,
  priceMax: 10000000,
  deleteClaims: 75,
  deleteGifts: 50,
  ideaCap: 20,
  ratingCohort: 10,
};

const DEFAULT_YEAR = 2026;

// Option A from issue #12: an Amazon gift never stores or shows an exact price, not even one the
// list owner typed. An owner may pick a budget tier (priceBand) instead. Set to true to bring back
// owner-typed Amazon prices (Option B).
const AMAZON_OWNER_PRICE_ALLOWED = false;

const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const BANDS = { UNDER_25: 1, MID: 1, OVER_75: 1 };
const AVATARS = {
  gift: 1,
  tree: 1,
  stocking: 1,
  wreath: 1,
  candle: 1,
  ornament: 1,
  cocoa: 1,
  star: 1,
  mitten: 1,
  holly: 1,
};
const AVATAR_IDS = [
  "gift",
  "tree",
  "stocking",
  "wreath",
  "candle",
  "ornament",
  "cocoa",
  "star",
  "mitten",
  "holly",
];

function digitAt(value, index) {
  if (value.length <= index) return -1;
  return "0123456789".indexOf(value.slice(index, index + 1));
}

function leadingInt(text) {
  const value = "" + (text === undefined || text === null ? "" : text);
  const a = digitAt(value, 0);
  if (a < 0) return 0;
  const b = digitAt(value, 1);
  if (b < 0) return a;
  const c = digitAt(value, 2);
  if (c < 0) return a * 10 + b;
  const d = digitAt(value, 3);
  if (d < 0) return a * 100 + b * 10 + c;
  return a * 1000 + b * 100 + c * 10 + d;
}

function roundedInt(sum, count) {
  const half = (count - (count % 2)) / 2;
  const total = sum + half;
  return (total - (total % count)) / count;
}

function clean(value) {
  if (value === undefined || value === null) return "";
  return ("" + value).trim();
}

function slotKey(giftId, slot) {
  const raw = "" + slot;
  const pad = raw.length >= 4 ? raw : "0000".substring(raw.length) + raw;
  return giftId + "#" + pad;
}

function pokeKey(senderId, band) {
  return "POKE#" + senderId + "#" + band;
}

function contains(list, value) {
  if (!list) return false;
  return list.some((item) => item === value);
}

function managerIdsOf(list) {
  if (list && list.managerIds && list.managerIds.length) return list.managerIds;
  if (list && list.ownerId) return [list.ownerId];
  return [];
}

function canManage(list, userId) {
  if (!list || !userId) return false;
  return contains(managerIdsOf(list), userId);
}

function ownerSeesClaims(list, userId) {
  if (!canManage(list, userId)) return false;
  if (list.recipientId !== userId) return true;
  return !!list.revealedAt;
}

function canView(list, userId, friendIds) {
  if (!list || !userId) return false;
  if (canManage(list, userId)) return true;
  if (list.visibility === "PRIVATE") return false;
  if (list.visibility === "PUBLIC") return true;
  if (list.visibility === "FRIENDS") {
    return managerIdsOf(list).some((id) => contains(friendIds, id));
  }
  return false;
}

function canShop(list, userId, friendIds) {
  if (!list || !userId) return false;
  if (list.recipientId === userId) return false;
  return canView(list, userId, friendIds);
}

function openListError(list, userId, friendIds) {
  if (!list) return "This list wasn't found.";
  if (!canView(list, userId, friendIds)) return "This list wasn't found.";
  if (list.recipientId === userId) return "You can't claim a gift on your own list.";
  if (list.revealedAt) return "This list is revealed.";
  return null;
}

function creditLockError(list, userId, friendIds) {
  if (!list || !canView(list, userId, friendIds)) return "This list wasn't found.";
  if (list.recipientId === userId) return "You can't change this on your own list.";
  const locked = seasonLockError(list);
  if (locked) return locked;
  if (list.thanksOpenedAt) return "The thank-you list is already open.";
  return null;
}

function creditCancelError(reasons, message) {
  let types = (reasons || []).map((row) => (row && row.type ? row.type : "None"));
  const text = "" + (message || "");
  const open = text.lastIndexOf("[");
  const close = text.lastIndexOf("]");
  if (!types.length && open !== -1 && close > open) {
    types = text
      .substring(open + 1, close)
      .split(",")
      .map((part) => part.trim());
  }
  if (types[0] === "ConditionalCheckFailed") return "The thank-you list is already open.";
  if (types[1] === "ConditionalCheckFailed") return "That gift isn't yours to change.";
  return "Couldn't save that. Try again.";
}

function validateDisplayName(name) {
  const value = clean(name);
  if (!value) return { error: "Name is required." };
  if (value.length > LIMITS.displayName) return { error: "Name is too long." };
  return { error: null, value: value };
}

function validateAvatarId(id) {
  const value = clean(id);
  if (!AVATARS[value]) return { error: "Choose a picture." };
  return { error: null, value: value };
}

function defaultAvatarId(seed) {
  const value = clean(seed).toLowerCase();
  const hex = "0123456789abcdef";
  const n = value.split("").reduce((sum, ch) => {
    const digit = hex.indexOf(ch);
    return sum + (digit >= 0 ? digit : 1);
  }, 0);
  const count = AVATAR_IDS.length;
  return AVATAR_IDS[n % count];
}

function validateListName(name) {
  const value = clean(name);
  if (!value) return { error: "A list needs a name." };
  if (value.length > LIMITS.name) return { error: "Name is too long." };
  return { error: null, value: value };
}

const GIFT_URL_ASCII = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~";
const GIFT_HOST_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789.-";

function giftUrlCut(text, chars) {
  return chars.split("").reduce((cut, ch) => {
    const at = text.indexOf(ch);
    if (at === -1) return cut;
    return cut === -1 || at < cut ? at : cut;
  }, -1);
}

// Tiny strict scheme and host check. Amazon canonicalization lives in the product Lambda.
function giftUrlOk(raw) {
  if (raw === undefined || raw === null) return false;
  const text = ("" + raw).trim();
  if (!text || text.indexOf("\\") !== -1 || text.split("").some((ch) => GIFT_URL_ASCII.indexOf(ch) === -1)) return false;
  const lower = text.toLowerCase();
  const scheme = lower.indexOf("https://") === 0 ? 8 : lower.indexOf("http://") === 0 ? 7 : 0;
  if (!scheme) return false;
  const rest = text.substring(scheme);
  if (!rest || "/?#".indexOf(rest.charAt(0)) !== -1) return false;
  const cut = giftUrlCut(rest, "/?#");
  const authority = cut === -1 ? rest : rest.substring(0, cut);
  if (!authority || authority.indexOf("@") !== -1) return false;
  const colon = authority.indexOf(":");
  const host = (colon === -1 ? authority : authority.substring(0, colon)).toLowerCase();
  const port = colon === -1 ? "" : authority.substring(colon + 1);
  if (!host || host.charAt(0) === "." || host.charAt(host.length - 1) === "." || host.indexOf("..") !== -1) return false;
  if (!host.split("").every((ch) => GIFT_HOST_CHARS.indexOf(ch) !== -1)) return false;
  if (port && port !== "80" && port !== "443") return false;
  return true;
}

function storedHost(url) {
  const text = ("" + (url || "")).trim().toLowerCase();
  const scheme = text.indexOf("https://") === 0 ? 8 : text.indexOf("http://") === 0 ? 7 : 0;
  if (!scheme) return "";
  const rest = text.substring(scheme);
  const cut = giftUrlCut(rest, "/?#");
  let host = cut === -1 ? rest : rest.substring(0, cut);
  const at = host.lastIndexOf("@");
  if (at !== -1) host = host.substring(at + 1);
  const colon = host.indexOf(":");
  if (colon !== -1) host = host.substring(0, colon);
  return host;
}

const AMAZON_RETAIL_DOMAINS = "amazon.com amazon.ca amazon.com.mx amazon.com.br amazon.co.uk amazon.de amazon.fr amazon.it amazon.es amazon.nl amazon.se amazon.pl amazon.com.be amazon.com.tr amazon.ae amazon.sa amazon.eg amazon.in amazon.co.jp amazon.sg amazon.com.au amazon.cn amazon.ie amazon.co.za".split(" ");
const AMAZON_SHORT_DOMAINS = "amzn.to amzn.com amzn.eu amzn.asia a.co".split(" ");
const AMAZON_IMAGE_DOMAINS = "media-amazon.com ssl-images-amazon.com images-amazon.com amazon-adsystem.com".split(" ");

function hostMatchesDomain(host, domain) {
  return host === domain || host.substring(host.length - domain.length - 1) === "." + domain;
}

// One Amazon host check for stored gift URLs. Clickthrough and read-time cleaning both use it.
function isAmazonStoredHost(host) {
  if (!host) return false;
  const name = ("" + host).toLowerCase();
  return AMAZON_RETAIL_DOMAINS.concat(AMAZON_SHORT_DOMAINS).some((domain) => hostMatchesDomain(name, domain));
}

function isAmazonStoredUrl(url) {
  return isAmazonStoredHost(storedHost(url));
}

function storedAsin(url) {
  const text = "" + (url || "");
  const lower = text.toLowerCase();
  return "/dp/ /gp/product/ /gp/aw/d/".split(" ").reduce((found, marker) => {
    if (found) return found;
    const at = lower.indexOf(marker);
    if (at === -1) return "";
    let rest = text.substring(at + marker.length);
    const cut = giftUrlCut(rest, "/?#");
    if (cut !== -1) rest = rest.substring(0, cut);
    if (rest.length !== 10) return "";
    const upper = rest.toUpperCase();
    return upper.split("").every((ch) => "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(ch) !== -1) ? upper : "";
  }, "");
}

// Read-time cleaner. No network. One predicate: giftUrlOk decides whether a stored
// URL can be served. Amazon product URLs become https://host/dp/ASIN. Other Amazon
// URLs lose the query string and fragment. Short links and anything giftUrlOk
// rejects serve null; the gift itself still shows.
function cleanStoredUrl(url) {
  if (!url) return url || null;
  if (!giftUrlOk(url)) return null;
  const text = ("" + url).trim();
  const lower = text.toLowerCase();
  const n = lower.indexOf("https://") === 0 ? 8 : 7;
  const rest = text.substring(n);
  const cutAt = giftUrlCut(rest, "/?#");
  const href = lower.substring(0, n) + (cutAt === -1 ? rest : rest.substring(0, cutAt)).toLowerCase() + (cutAt === -1 ? "" : rest.substring(cutAt));
  const host = storedHost(href);
  if (AMAZON_SHORT_DOMAINS.some((domain) => hostMatchesDomain(host, domain))) return null;
  if (!isAmazonStoredUrl(href)) return href;
  const asin = storedAsin(href);
  if (asin) return "https://" + host + "/dp/" + asin;
  const cut = giftUrlCut(href, "?#");
  return cut === -1 ? href : href.substring(0, cut);
}

function amazonCdnImage(url) {
  const host = storedHost(url);
  if (!host) return false;
  return AMAZON_IMAGE_DOMAINS.concat(AMAZON_RETAIL_DOMAINS).some((domain) => hostMatchesDomain(host, domain));
}

function giftSaveInput(input, resolvedUrl) {
  return Object.assign({}, input || {}, { url: resolvedUrl || (input && input.url) });
}

function validateGiftInput(input, options) {
  const kind = input.kind;
  const title = clean(input.title);
  const url = clean(input.url);
  const keepUrl = !!(options && options.keepUrl);
  const notes = clean(input.notes);
  const quantity =
    input.quantity === undefined || input.quantity === null ? 1 : input.quantity;
  if (title.length > LIMITS.title) return { error: "Title is too long." };
  if (url.length > LIMITS.url) return { error: "Link is too long." };
  if (notes.length > LIMITS.notes) return { error: "Notes are too long." };
  if (typeof quantity !== "number" || quantity < 1) {
    return { error: "Quantity must be at least 1." };
  }
  if (quantity > LIMITS.quantityMax) return { error: "Quantity is too high." };
  if (input.price !== undefined && input.price !== null) {
    if (typeof input.price !== "number" || input.price < 0 || input.price > LIMITS.priceMax) {
      return { error: "Price is invalid." };
    }
  }
  const hasBand = input.priceBand !== undefined && input.priceBand !== null && input.priceBand !== "";
  if (hasBand && !BANDS[input.priceBand]) return { error: "Budget tier is invalid." };
  const typedImageUrl = clean(input.imageUrl);
  if (typedImageUrl.length > LIMITS.imageUrl) return { error: "Image link is too long." };
  let goalCents = null;
  if (input.goalCents !== undefined && input.goalCents !== null && input.goalCents !== "") {
    if (kind !== "CUSTOM") return { error: "Only a custom gift can collect money." };
    if (typeof input.goalCents !== "number" || input.goalCents < 1 || input.goalCents > LIMITS.priceMax) {
      return { error: "Goal amount is invalid." };
    }
    goalCents = input.goalCents;
  }
  if (url && !keepUrl && !giftUrlOk(url)) return { error: "Link is invalid." };
  if (kind === "PRODUCT") {
    if (!url) return { error: "A product needs a link." };
  } else if (kind === "CUSTOM" || kind === "EXPERIENCE" || kind === "MEMBERSHIP") {
    if (!title) return { error: "A title is required." };
  } else {
    return { error: "Unknown gift type." };
  }
  if (kind === "EXPERIENCE") {
    const phrases = { ANYTIME: 1, THIS_SEASON: 1, NEXT_SEASON: 1, PICK_LATER: 1 };
    if (!phrases[input.timingPhrase]) return { error: "Choose when this experience happens." };
  }
  if (kind === "MEMBERSHIP") {
    const phrases = { ANNUAL: 1, SEASON_PACKAGE: 1, DIGITAL: 1 };
    if (!phrases[input.membershipPhrase]) {
      return { error: "Choose a membership type." };
    }
  }
  const amazon = !!(options && options.amazon);
  const typedImage = clipImage(input.image);
  const hasPrice = input.price !== undefined && input.price !== null;
  const priceSource =
    hasPrice && (input.priceSource === "OWNER" || input.priceSource === "PAGE")
      ? input.priceSource
      : null;
  const keepPrice = !amazon || (AMAZON_OWNER_PRICE_ALLOWED && priceSource === "OWNER");
  const dropImage = (link) => amazon || amazonCdnImage(link);
  return {
    error: null,
    value: {
      kind: kind,
      title: title,
      url: url,
      notes: notes,
      quantity: quantity,
      price: hasPrice && keepPrice ? input.price : null,
      priceSource: hasPrice && keepPrice ? priceSource : null,
      priceBand: hasBand ? input.priceBand : null,
      imageUrl: dropImage(typedImageUrl) ? "" : typedImageUrl,
      goalCents: goalCents,
      timingPhrase: kind === "EXPERIENCE" ? input.timingPhrase : null,
      membershipPhrase: kind === "MEMBERSHIP" ? input.membershipPhrase : null,
      color: clipChoice(input.color),
      size: clipChoice(input.size),
      variants: cleanVariants(input.variants),
      image: dropImage(typedImage) ? null : typedImage,
    },
  };
}

function listYear(list) {
  if (list && typeof list.year === "number" && list.year > 1900) return list.year;
  return DEFAULT_YEAR;
}

function activeYearOf(profile) {
  if (profile && typeof profile.seasonYear === "number" && profile.seasonYear > 1900) {
    return profile.seasonYear;
  }
  return DEFAULT_YEAR;
}

function seasonLockError(list) {
  if (list && list.readOnly) return "This season is read-only.";
  return null;
}

function shoppingListKey(year) {
  return "LIST#" + year;
}

function planKey(year, personId, id) {
  return "PLAN#" + year + "#" + personId + "#" + id;
}

function againKey(year, claimId) {
  return "AGAIN#" + year + "#" + claimId;
}

function givenKey(year, personId, claimId) {
  return "GIVEN#" + year + "#" + personId + "#" + claimId;
}

function rowYear(sk) {
  if (!sk) return DEFAULT_YEAR;
  if (sk === "LIST") return DEFAULT_YEAR;
  const parts = sk.split("#");
  if (parts[0] === "LIST" && parts.length >= 2) {
    const year = leadingInt(parts[1]);
    return year > 1900 ? year : DEFAULT_YEAR;
  }
  if (parts[0] === "PLAN") {
    if (parts.length >= 4) {
      const year = leadingInt(parts[1]);
      return year > 1900 ? year : DEFAULT_YEAR;
    }
    return DEFAULT_YEAR;
  }
  if (parts[0] === "AGAIN") {
    if (parts.length >= 3) {
      const year = leadingInt(parts[1]);
      return year > 1900 ? year : DEFAULT_YEAR;
    }
    return DEFAULT_YEAR;
  }
  if (parts[0] === "GIVEN") {
    const year = leadingInt(parts[1]);
    return year > 1900 ? year : DEFAULT_YEAR;
  }
  return DEFAULT_YEAR;
}

function shoppingActiveYear(rows, profile) {
  if (profile && typeof profile.seasonYear === "number") return profile.seasonYear;
  let year = DEFAULT_YEAR;
  (rows || []).forEach((row) => {
    if (!row.sk || row.sk.indexOf("LIST") !== 0) return;
    const found = rowYear(row.sk);
    if (found > year) year = found;
  });
  return year;
}

function clipImage(value) {
  const text = clean(value);
  if (!text || text.length > 2048) return null;
  if (text.toLowerCase().indexOf("https://") !== 0) return null;
  return text;
}

function clipChoice(value) {
  const text = clean(value);
  if (!text) return null;
  return text.substring(0, 80);
}

function cleanVariants(input) {
  if (!input || !input.length) return [];
  return input.reduce((acc, row) => {
    if (!row || acc.length >= 24) return acc;
    const color = clipChoice(row.color);
    const size = clipChoice(row.size);
    if (!color && !size) return acc;
    return acc.concat([{ color: color, size: size }]);
  }, []);
}

function validateFromLabel(label) {
  const value = clean(label);
  if (value.length > LIMITS.fromLabel) return { error: "That name is too long." };
  return { error: null, value: value };
}

function validateShopperNote(note) {
  const value = clean(note);
  if (value.length > LIMITS.shopperNote) return { error: "That note is too long." };
  return { error: null, value: value };
}

function encodeQuery(value) {
  const raw = "" + value;
  const allowed = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~";
  return raw.split("").filter((ch) => allowed.indexOf(ch) !== -1).join("");
}

function appendAssociate(url, tag, subtag) {
  const cleaned = cleanStoredUrl(url);
  if (!cleaned) return null;
  if (!tag || !isAmazonStoredUrl(cleaned) || !storedAsin(cleaned)) return cleaned;
  const join = cleaned.indexOf("?") === -1 ? "?" : "&";
  let next = cleaned + join + "tag=" + encodeQuery(tag);
  if (subtag) next = next + "&ascsubtag=" + encodeQuery(subtag);
  return next;
}

function retailerMedia(row, ownerPriceAllowed) {
  const source = row || {};
  const amazon = isAmazonStoredUrl(source.url);
  const hasPrice = source.price !== undefined && source.price !== null && source.price !== "";
  const allowed = ownerPriceAllowed === undefined ? AMAZON_OWNER_PRICE_ALLOWED : ownerPriceAllowed;
  const ownerPriced = allowed && source.priceSource === "OWNER";
  const price = hasPrice && (!amazon || ownerPriced) ? source.price : null;
  const imageUrl = source.imageUrl || null;
  const image = source.image || null;
  const explicitBand = BANDS[source.priceBand] ? source.priceBand : null;
  return {
    imageUrl: amazon || amazonCdnImage(imageUrl) ? null : imageUrl,
    image: amazon || amazonCdnImage(image) ? null : image,
    price: price,
    priceSource: price === null ? null : source.priceSource || null,
    priceBand: explicitBand || (price === null ? null : bandOf(price)),
  };
}

function displayPrice(row, ownerPriceAllowed) {
  return retailerMedia(row, ownerPriceAllowed).price;
}

function giftBand(row) {
  return retailerMedia(row).priceBand;
}

function giftFields(gift) {
  const media = retailerMedia(gift);
  return {
    id: gift.id,
    listId: gift.listId || null,
    kind: gift.kind,
    title: gift.title || null,
    url: cleanStoredUrl(gift.url),
    imageUrl: media.imageUrl,
    price: media.price,
    priceSource: media.priceSource,
    priceBand: media.priceBand,
    goalCents:
      gift.goalCents === undefined || gift.goalCents === null || gift.goalCents === ""
        ? null
        : gift.goalCents,
    notes: gift.notes || null,
    quantity: gift.quantity,
    timingPhrase: gift.timingPhrase || null,
    membershipPhrase: gift.membershipPhrase || null,
    color: gift.color || null,
    size: gift.size || null,
    variants: gift.variants && gift.variants.length ? gift.variants : [],
    image: media.image,
    createdAt: gift.createdAt || null,
  };
}

function paidContributions(gift, contributions) {
  return (contributions || []).filter(
    (row) => row.giftId === gift.id && row.status === "PAID",
  );
}

function contributionTotals(gift, contributions, withNames, shopperId) {
  const rows = paidContributions(gift, contributions);
  const contributedCents = rows.reduce(
    (sum, row) => sum + (typeof row.amountCents === "number" ? row.amountCents : 0),
    0,
  );
  const netCents = rows.reduce((sum, row) => {
    const amount = typeof row.amountCents === "number" ? row.amountCents : 0;
    const fee = typeof row.feeCents === "number" ? row.feeCents : 0;
    return sum + (amount - fee);
  }, 0);
  const view = { contributedCents: contributedCents, netCents: netCents };
  if (withNames) {
    view.contributors = rows.map((row) => ({
      id: row.id || row.sk,
      displayName: row.shopperName || "Someone",
      amountCents: typeof row.amountCents === "number" ? row.amountCents : 0,
      mine: !!(shopperId && row.shopperId === shopperId),
    }));
  }
  return view;
}

function claimMailUserIds(list, friendIds, actorId) {
  if (!list) return [];
  const recipient = list.recipientId;
  const managers = managerIdsOf(list).filter((id) => id !== recipient && id !== actorId);
  const friends =
    list.visibility === "PRIVATE"
      ? []
      : (friendIds || []).filter((id) => id !== recipient && id !== actorId);
  const seen = {};
  const out = [];
  managers.concat(friends).forEach((id) => {
    if (!id || id === recipient || seen[id]) return;
    seen[id] = true;
    out.push(id);
  });
  return out;
}

function sortBySlot(rows) {
  return rows.reduce((acc, row) => {
    const head = acc.filter((item) => item.slot <= row.slot);
    const tail = acc.filter((item) => item.slot > row.slot);
    return head.concat([row]).concat(tail);
  }, []);
}

function sortOpenFirst(rows) {
  return rows.reduce((acc, row) => {
    const rank = row.openCount > 0 ? 0 : 1;
    const head = acc.filter((item) => (item.openCount > 0 ? 0 : 1) <= rank);
    const tail = acc.filter((item) => (item.openCount > 0 ? 0 : 1) > rank);
    return head.concat([row]).concat(tail);
  }, []);
}

function claimsForGift(claims, giftId) {
  const rows = (claims || []).filter((row) => row.giftId === giftId);
  return sortBySlot(rows);
}

function profileRecord(profiles, userId) {
  if (!profiles || !userId || profiles[userId] == null || profiles[userId] === "") return null;
  const row = profiles[userId];
  if (typeof row === "string") return { displayName: row, avatarId: null };
  if (!row.displayName) return null;
  return { displayName: row.displayName, avatarId: row.avatarId || null };
}

function nameFromProfiles(profiles, userId, fallback) {
  const row = profileRecord(profiles, userId);
  if (row) return row.displayName;
  return fallback || null;
}

function avatarFromProfiles(profiles, userId) {
  const row = profileRecord(profiles, userId);
  if (row && row.avatarId) return row.avatarId;
  return null;
}

function ownerGiftView(gift, claims, showSlots, extra) {
  const view = giftFields(gift);
  if (extra && extra.listId) view.listId = extra.listId;
  if (!showSlots) return view;
  const rows = claimsForGift(claims, gift.id);
  view.slots = rows.map((row) => ({
    index: row.slot,
    status: row.status === "PURCHASED" || row.status === "RESERVED" ? row.status : "OPEN",
  }));
  if (extra && extra.contributions) {
    const progress = contributionTotals(gift, extra.contributions, false, null);
    view.contributedCents = progress.contributedCents;
    view.netCents = progress.netCents;
  }
  return view;
}

function shopperGiftView(gift, claims, shopperId, tag, onlyMine, profiles, contributions) {
  const rows = claimsForGift(claims, gift.id);
  const tallied = rows.reduce(
    (acc, row) => {
      const mine = row.shopperId === shopperId && row.status !== "OPEN";
      const skip = onlyMine && row.status !== "OPEN" && !mine;
      const resolvedName =
        row.status === "OPEN" ? null : nameFromProfiles(profiles, row.shopperId, row.shopperName);
      const slot = {
        index: row.slot,
        status: row.status,
        shopperName: resolvedName,
        avatarId: row.status === "OPEN" ? null : avatarFromProfiles(profiles, row.shopperId),
        shopperNote: row.status === "OPEN" ? null : row.shopperNote || null,
        claimId: row.claimId || null,
        mine: mine,
        credit: mine ? row.credit !== false : null,
        fromLabel: mine ? row.fromLabel || null : null,
      };
      return {
        openCount: acc.openCount + (row.status === "OPEN" ? 1 : 0),
        held: mine ? row : acc.held,
        slots: skip ? acc.slots : acc.slots.concat([slot]),
      };
    },
    { openCount: 0, held: null, slots: [] },
  );
  if (onlyMine && tallied.openCount === 0 && !tallied.held) return null;
  const view = giftFields(gift);
  view.url = appendAssociate(gift.url, tag, tallied.held ? tallied.held.claimId : null);
  view.slots = tallied.slots;
  view.openCount = tallied.openCount;
  const progress = contributionTotals(gift, contributions, true, shopperId);
  view.contributedCents = progress.contributedCents;
  view.netCents = progress.netCents;
  view.contributors = progress.contributors;
  return view;
}

function guestGiftView(gift, claims, tag, contributions) {
  const rows = claimsForGift(claims, gift.id);
  const counts = rows.reduce(
    (acc, row) => ({
      openCount: acc.openCount + (row.status === "OPEN" ? 1 : 0),
      reservedCount: acc.reservedCount + (row.status === "RESERVED" ? 1 : 0),
      purchasedCount: acc.purchasedCount + (row.status === "PURCHASED" ? 1 : 0),
    }),
    { openCount: 0, reservedCount: 0, purchasedCount: 0 },
  );
  const view = giftFields(gift);
  view.url = appendAssociate(gift.url, tag, null);
  view.openCount = counts.openCount;
  view.reservedCount = counts.reservedCount;
  view.purchasedCount = counts.purchasedCount;
  const progress = contributionTotals(gift, contributions, false);
  view.contributedCents = progress.contributedCents;
  return view;
}

function bandOf(price) {
  if (price === undefined || price === null) return null;
  if (price < 2500) return "UNDER_25";
  if (price <= 7500) return "MID";
  return "OVER_75";
}

function isThin(gifts, band) {
  const count = (gifts || []).filter((row) => giftBand(row) === band).length;
  return count < 3;
}

function visiblePokes(pokes, gifts, profiles) {
  return (pokes || [])
    .filter((row) => isThin(gifts, row.band))
    .map((row) => ({
      id: row.id || row.sk || pokeKey(row.senderId, row.band),
      senderName: nameFromProfiles(profiles, row.senderId, row.senderName) || "A friend",
      avatarId: avatarFromProfiles(profiles, row.senderId),
      band: row.band,
      createdAt: row.createdAt || null,
    }));
}

function canPoke(list, gifts, userId, friendIds, band) {
  if (!list || !userId || !BANDS[band]) return false;
  if (list.visibility === "PRIVATE" || list.revealedAt) return false;
  if (list.recipientId === userId || canManage(list, userId)) return false;
  const isFriend = managerIdsOf(list).some((id) => contains(friendIds, id));
  if (!isFriend) return false;
  return isThin(gifts, band);
}

function pickPoke(pokes, senderId, band) {
  const found = (pokes || []).find((row) => row.senderId === senderId && row.band === band);
  if (found) return { action: "existing", poke: found };
  return { action: "create", sk: pokeKey(senderId, band) };
}

function listSummary(list, profiles) {
  const recipientName = list.isChild
    ? list.recipientName
    : nameFromProfiles(profiles, list.recipientId, list.recipientName);
  return {
    id: list.id,
    name: list.name,
    visibility: list.visibility,
    revealedAt: list.revealedAt || null,
    shareToken: list.shareToken,
    recipientId: list.recipientId,
    recipientName: recipientName,
    isChild: !!list.isChild,
    year: listYear(list),
    readOnly: !!list.readOnly,
    thanksOpenedAt: list.thanksOpenedAt || null,
  };
}

function personKindOf(person) {
  if (!person) return "";
  return person.personKind || person.kind || "";
}

function listComesBefore(a, b) {
  const aOld = a.readOnly ? 1 : 0;
  const bOld = b.readOnly ? 1 : 0;
  if (aOld !== bOld) return aOld < bOld;
  if (listYear(a) !== listYear(b)) return listYear(a) > listYear(b);
  const aMade = a.createdAt || "";
  const bMade = b.createdAt || "";
  if (aMade !== bMade) return aMade < bMade;
  return a.id < b.id;
}

function orderShoppingLists(lists) {
  const ranked = lists.map((list) => ({
    list: list,
    rank: lists.filter((other) => listComesBefore(other, list)).length,
  }));
  return lists.map((unused, position) => ranked.filter((row) => row.rank === position)[0].list);
}

function shoppingListsFor(items, person, userId, friendIds) {
  const kind = personKindOf(person);
  if (!userId || (kind !== "FRIEND" && kind !== "CHILD")) return [];
  const eligible = (items || []).filter((list) => {
    if (kind === "CHILD") return canManage(list, userId);
    return canShop(list, userId, friendIds);
  });
  return orderShoppingLists(eligible);
}

function shoppingPersonEdges(kind, refId) {
  if (kind === "FRIEND") return ["FRIEND#" + refId];
  if (kind === "CHILD") return ["CHILD#" + refId, "COMANAGER#" + refId];
  return [];
}

function shoppingPersonAllowed(kind, refId, rows) {
  if (kind !== "FRIEND" && kind !== "CHILD") return true;
  if (!refId) return false;
  const edges = shoppingPersonEdges(kind, refId);
  return (rows || []).some((row) => contains(edges, row.sk));
}

function pickShoppingList(lists, listId) {
  if (listId) return lists.filter((list) => list.id === listId)[0] || null;
  return lists[0] || null;
}

function shoppingPersonLists(lists) {
  return (lists || []).map((list) => ({
    id: list.id,
    name: list.name,
    revealed: !!list.revealedAt,
    readOnly: !!list.readOnly,
  }));
}

function shapeShoppingPerson(personId, listId, gifts, claims, userId, tag, pokes, profiles, contributions, lists) {
  const out = (gifts || [])
    .map((row) => shopperGiftView(row, claims, userId, tag, true, profiles, contributions))
    .filter((gift) => gift)
    .map((gift) => {
      if (!gift.listId && listId) gift.listId = listId;
      return gift;
    });
  const openCount = out.reduce((sum, gift) => sum + gift.openCount, 0);
  const myPokes = visiblePokes(
    (pokes || []).filter((row) => row.senderId === userId),
    gifts,
    profiles,
  );
  return {
    personId: personId,
    listId: listId || null,
    lists: shoppingPersonLists(lists),
    gifts: out,
    openCount: openCount,
    myPokes: myPokes,
  };
}

function shapeMyList(list, gifts, claims, userId, tag, pokes, profiles, contributions) {
  if (!list) return null;
  const showSlots = ownerSeesClaims(list, userId);
  const asShopper = canManage(list, userId) && list.recipientId !== userId;
  const rows = gifts || [];
  const outGifts = asShopper
    ? rows
        .map((row) => {
          const gift = shopperGiftView(row, claims, userId, tag, false, profiles, contributions);
          if (!gift) return null;
          const managed = giftFields(row);
          managed.listId = list.id;
          managed.shopperSlots = gift.slots;
          managed.openCount = gift.openCount;
          managed.contributedCents = gift.contributedCents;
          managed.netCents = gift.netCents;
          managed.contributors = gift.contributors;
          return managed;
        })
        .filter((gift) => gift)
    : rows.map((row) =>
        ownerGiftView(row, claims, showSlots, {
          contributions: showSlots ? contributions : null,
          listId: list.id,
        }),
      );
  const summary = listSummary(list, profiles);
  summary.gifts = outGifts;
  summary.managing = asShopper;
  summary.pokes = visiblePokes(pokes, rows, profiles);
  summary.managers = managerIdsOf(list).map((managerId) => ({
    userId: managerId,
    displayName: nameFromProfiles(profiles, managerId, managerId === list.ownerId ? list.recipientName : "Co-manager") || "Adult",
    avatarId: avatarFromProfiles(profiles, managerId),
  }));
  return summary;
}

function guestShareState(list) {
  if (!list) return "missing";
  return list.visibility === "PUBLIC" ? "open" : "signIn";
}

function shapeGuestList(list, gifts, claims, tag, profiles, contributions) {
  if (!list || list.visibility !== "PUBLIC") return null;
  const recipientName = list.isChild
    ? list.recipientName
    : nameFromProfiles(profiles, list.recipientId, list.recipientName);
  return {
    name: list.name,
    recipientName: recipientName,
    recipientAvatarId: list.isChild ? null : avatarFromProfiles(profiles, list.recipientId),
    gifts: (gifts || []).map((row) => guestGiftView(row, claims, tag, contributions)),
    commissionDisclosure: true,
  };
}

function shapeShopperList(list, gifts, claims, userId, friendIds, tag, pokes, profiles, contributions) {
  if (!list || !canShop(list, userId, friendIds)) return null;
  const out = (gifts || [])
    .map((row) => shopperGiftView(row, claims, userId, tag, false, profiles, contributions))
    .filter((gift) => gift);
  const openCount = out.reduce((sum, gift) => sum + gift.openCount, 0);
  const recipientName = list.isChild
    ? list.recipientName
    : nameFromProfiles(profiles, list.recipientId, list.recipientName);
  const myPokes = visiblePokes(
    (pokes || []).filter((row) => row.senderId === userId),
    gifts,
    profiles,
  );
  return {
    id: list.id,
    name: list.name,
    recipientName: recipientName,
    recipientAvatarId: list.isChild ? null : avatarFromProfiles(profiles, list.recipientId),
    visibility: list.visibility,
    revealed: !!list.revealedAt,
    creditLocked: !!list.thanksOpenedAt,
    gifts: sortOpenFirst(out),
    openCount: openCount,
    commissionDisclosure: true,
    myPokes: myPokes,
    canPoke: managerIdsOf(list).some((id) => contains(friendIds, id)) && !canManage(list, userId),
  };
}

function thanksEligible(list, giverId, friendIds) {
  if (!giverId) return false;
  return contains(friendIds, giverId) || canManage(list, giverId);
}

function thanksGiverIds(list, claims, contributions, friendIds) {
  const bought = (claims || [])
    .filter((row) => row.status === "PURCHASED" && row.credit !== false)
    .map((row) => row.shopperId);
  const paid = (contributions || [])
    .filter((row) => row.status === "PAID")
    .map((row) => row.shopperId);
  return bought.concat(paid).reduce((acc, id) => {
    if (!thanksEligible(list, id, friendIds) || contains(acc, id)) return acc;
    return acc.concat([id]);
  }, []);
}

function thanksContributionEvents(gift, contributions) {
  return paidContributions(gift, contributions).reduce((acc, row) => {
    if (!row.shopperId) return acc;
    const amount = typeof row.amountCents === "number" ? row.amountCents : 0;
    if (!acc.some((item) => item.giverId === row.shopperId)) {
      return acc.concat([
        { gift: gift, giverId: row.shopperId, slot: null, label: "", amountCents: amount },
      ]);
    }
    return acc.map((item) =>
      item.giverId === row.shopperId
        ? { gift: gift, giverId: item.giverId, slot: null, label: "", amountCents: item.amountCents + amount }
        : item,
    );
  }, []);
}

function thanksEvents(gifts, claims, contributions) {
  return (gifts || []).reduce((acc, gift) => {
    const bought = claimsForGift(claims, gift.id)
      .filter((row) => row.status === "PURCHASED" && row.credit !== false && row.shopperId)
      .map((row) => ({
        gift: gift,
        giverId: row.shopperId,
        slot: row.slot,
        label: clean(row.fromLabel),
        amountCents: null,
      }));
    return acc.concat(bought).concat(thanksContributionEvents(gift, contributions));
  }, []);
}

function thanksRows(events) {
  return events.reduce((acc, item) => {
    const bought = item.slot ? 1 : 0;
    const found = acc.find((row) => row.giftId === item.gift.id);
    if (!found) {
      return acc.concat([
        {
          id: slotKey(item.gift.id, item.slot || 0),
          giftId: item.gift.id,
          title: item.gift.title || "A gift",
          count: 1,
          amountCents: item.amountCents,
        },
      ]);
    }
    return acc.map((row) => {
      if (row.giftId !== item.gift.id) return row;
      const amount =
        item.amountCents === null
          ? row.amountCents
          : (row.amountCents === null ? 0 : row.amountCents) + item.amountCents;
      return {
        id: row.id,
        giftId: row.giftId,
        title: row.title,
        count: row.count + bought,
        amountCents: amount,
      };
    });
  }, []);
}

function thanksGiverGroups(list, events, profiles, friendIds) {
  const giverIds = events.reduce(
    (acc, item) => (contains(acc, item.giverId) ? acc : acc.concat([item.giverId])),
    [],
  );
  const thanked = list.thankedGroups || [];
  return giverIds.map((giverId, index) => {
    const mine = events.filter((item) => item.giverId === giverId);
    const id = "giver-" + (index + 1);
    const visible = thanksEligible(list, giverId, friendIds) && !!profileRecord(profiles, giverId);
    const named = mine.find((item) => item.label);
    return {
      id: id,
      kind: visible ? "GIVER" : "FRIEND",
      label: visible ? (named ? named.label : nameFromProfiles(profiles, giverId, "A friend")) : "A friend",
      avatarId: visible ? avatarFromProfiles(profiles, giverId) : null,
      thanked: contains(thanked, id),
      rows: thanksRows(mine),
    };
  });
}

// AppSync rejects a function argument, so callers pass a claim status. Purchased rows are the
// surprise group and only include gifts whose buyer turned credit off.
function thanksSlotRows(gifts, claims, status) {
  return (gifts || []).reduce((acc, gift) => {
    const rows = claimsForGift(claims, gift.id)
      .filter((row) => {
        if (row.status !== status) return false;
        if (status === "PURCHASED") return row.credit === false;
        return true;
      })
      .map((row) => ({
        id: slotKey(gift.id, row.slot),
        giftId: gift.id,
        title: gift.title || "A gift",
        count: 1,
        amountCents: null,
      }));
    return acc.concat(rows);
  }, []);
}

function shapeThankYouList(list, gifts, claims, contributions, profiles, friendIds, userId) {
  if (!list || !list.thanksOpenedAt || !canManage(list, userId)) return null;
  const events = thanksEvents(gifts, claims, contributions);
  const surprise = thanksSlotRows(gifts, claims, "PURCHASED");
  const unconfirmed = thanksSlotRows(gifts, claims, "RESERVED");
  const groups = thanksGiverGroups(list, events, profiles, friendIds)
    .concat(
      surprise.length
        ? [
            {
              id: "surprise",
              kind: "SURPRISE",
              label: "From someone who wanted to stay a surprise",
              avatarId: null,
              thanked: null,
              rows: surprise,
            },
          ]
        : [],
    )
    .concat(
      unconfirmed.length
        ? [
            {
              id: "unconfirmed",
              kind: "UNCONFIRMED",
              label: "Reserved, never marked bought",
              avatarId: null,
              thanked: null,
              rows: unconfirmed,
            },
          ]
        : [],
    );
  return { listId: list.id, openedAt: list.thanksOpenedAt, groups: groups };
}

function pickReserve(claims, shopperId) {
  const rows = claims || [];
  const mine = rows.find((row) => row.shopperId === shopperId && row.status !== "OPEN");
  if (mine) return { action: "return", slot: mine.slot, claimId: mine.claimId };
  const open = rows.find((row) => row.status === "OPEN");
  if (open) return { action: "reserve", slot: open.slot, claimId: open.claimId };
  return { action: "taken" };
}

function claimSlots(giftId, quantity, claimIds) {
  return SLOTS.filter((slot) => slot <= quantity).map((slot) => ({
    giftId: giftId,
    slot: slot,
    sk: slotKey(giftId, slot),
    status: "OPEN",
    claimId: claimIds[slot - 1],
  }));
}

function claimQuantityChange(existing, quantity, giftId, newClaimIds) {
  const rows = sortBySlot((existing || []).slice());
  if (quantity === rows.length) return { error: null, put: [], remove: [] };
  if (quantity > rows.length) {
    const lastSlot = rows.length ? rows[rows.length - 1].slot : 0;
    const needed = quantity - rows.length;
    const put = SLOTS.filter((slot) => slot <= needed).map((offset) => {
      const slot = lastSlot + offset;
      return {
        giftId: giftId,
        slot: slot,
        sk: slotKey(giftId, slot),
        status: "OPEN",
        claimId: newClaimIds[offset - 1],
      };
    });
    return { error: null, put: put, remove: [] };
  }
  const toDrop = rows.length - quantity;
  const openFromEnd = rows
    .filter((row) => row.status === "OPEN")
    .reduce((acc, row) => [row].concat(acc), []);
  const remove = openFromEnd.slice(0, toDrop);
  return { error: null, put: [], remove: remove };
}

function deleteWindows(rows, maxBatches) {
  const batches = chunk(rows || [], 25);
  return batches.slice(0, maxBatches || 3);
}

function ideaContext(gifts, band, extra) {
  const items = (gifts || []).map((row) => ({
    title: row.title || "",
    notes: row.notes || "",
    price: displayPrice(row),
  }));
  return {
    gifts: items,
    band: band,
    displayName: extra && extra.displayName ? extra.displayName : null,
    standingNote: extra && extra.standingNote ? extra.standingNote : null,
  };
}

function ratingDelta(previousStars, nextStars) {
  if (previousStars === undefined || previousStars === null) {
    return { countDelta: 1, sumDelta: nextStars };
  }
  return { countDelta: 0, sumDelta: nextStars - previousStars };
}

function ratingLine(count, sum) {
  if (!count || count < LIMITS.ratingCohort) return null;
  const rounded = roundedInt(sum, count);
  return "People who received this rated it " + rounded + " stars.";
}

function normalizeTitle(title) {
  return clean(title).toLowerCase();
}

function personOf(row, profiles) {
  return {
    userId: row.otherId,
    displayName: nameFromProfiles(profiles, row.otherId, row.name || "Someone") || "Someone",
    avatarId: avatarFromProfiles(profiles, row.otherId),
  };
}

function shapeFriends(rows, profiles) {
  const list = rows || [];
  const asPerson = (row) => personOf(row, profiles);
  return {
    friends: list.filter((row) => row.sk.indexOf("FRIEND#") === 0).map(asPerson),
    incoming: list.filter((row) => row.sk.indexOf("FRIEND_IN#") === 0).map(asPerson),
    outgoing: list.filter((row) => row.sk.indexOf("FRIEND_OUT#") === 0).map(asPerson),
  };
}

function friendIdsOf(rows) {
  return (rows || [])
    .filter((row) => row.sk.indexOf("FRIEND#") === 0)
    .map((row) => row.otherId);
}

function againIdOf(row) {
  if (row.claimId) return row.claimId;
  const parts = (row.sk || "").split("#");
  if (parts[0] !== "AGAIN") return row.sk;
  if (parts.length >= 3) return parts.slice(2).join("#");
  return parts[1] || row.sk;
}

function sortAgainFirst(rows) {
  const marked = (rows || []).filter((row) => row.againNextYear);
  const rest = (rows || []).filter((row) => !row.againNextYear);
  return marked.concat(rest);
}

function seasonHistory(rows, year) {
  const byId = {};
  (rows || []).forEach((row) => {
    if (rowYear(row.sk) !== year) return;
    if (row.sk.indexOf("GIVEN#") === 0 || (row.sk.indexOf("AGAIN#") === 0 && row.on)) {
      const id = row.sk.indexOf("AGAIN#") === 0 ? againIdOf(row) : row.claimId || row.sk;
      const key = (row.personId || "") + "#" + id;
      const previous = byId[key];
      byId[key] = {
        id: id,
        personId: row.personId,
        title: row.title || (previous && previous.title) || "A gift",
        price: typeof row.price === "number" ? row.price : previous ? previous.price : null,
        againNextYear: !!(row.on || row.againNextYear || (previous && previous.againNextYear)),
      };
    }
    if (row.sk.indexOf("PLAN#") === 0 && row.purchased) {
      const key = (row.personId || "") + "#" + row.giftId;
      byId[key] = {
        id: row.giftId,
        personId: row.personId,
        title: row.title || "A gift",
        price: typeof displayPrice(row) === "number" ? displayPrice(row) : null,
        againNextYear: !!row.againNextYear,
      };
    }
  });
  return sortAgainFirst(Object.keys(byId).map((key) => byId[key]));
}

function rowListId(row) {
  if (row.listId) return row.listId;
  if (!row.sk || row.sk === "LIST") return "primary";
  if (row.sk.indexOf("LIST#") === 0) {
    const rest = row.sk.substring(5);
    const year = leadingInt(rest);
    if (year > 1900 && "" + year === rest) return "primary";
    return rest;
  }
  return "primary";
}

function shapeShoppingSummaries(rows) {
  const named = [];
  const seen = {};
  (rows || []).forEach((row) => {
    if (row.sk !== "LIST" && !(typeof row.sk === "string" && row.sk.indexOf("LIST#") === 0)) return;
    const id = rowListId(row);
    if (seen[id]) return;
    seen[id] = true;
    named.push({
      id: id,
      name: row.name || (id === "primary" ? "Christmas 2026" : "Shopping list"),
    });
  });
  if (!named.length) return [{ id: "primary", name: "Christmas 2026" }];
  return named;
}

function shapeShopping(rows, claimedGifts, selector) {
  const byList = typeof selector === "string";
  const id = byList ? selector || "primary" : "primary";
  const active = typeof selector === "number" ? selector : shoppingActiveYear(rows);
  const useYear = !byList || id === "primary";
  const listName = "Christmas " + active;
  const scoped = (rows || []).filter((row) => rowListId(row) === (byList ? id : "primary"));
  const base = scoped.reduce(
    (acc, row) => {
      const isList = row.sk === "LIST" || (row.sk && row.sk.indexOf("LIST#") === 0);
      if (isList && (!useYear || rowYear(row.sk) === active)) {
        return {
          name: row.name || acc.name,
          people: acc.people,
          plannedGifts: acc.plannedGifts,
          againClaimIds: acc.againClaimIds,
          totalCents: acc.totalCents,
        };
      }
      if (row.sk.indexOf("PERSON#") === 0) {
        return {
          name: acc.name,
          people: acc.people.concat([
            {
              id: row.personId,
              name: row.name,
              kind: row.personKind,
              refId: row.refId || null,
              standingNote: row.standingNote || null,
            },
          ]),
          plannedGifts: acc.plannedGifts,
          againClaimIds: acc.againClaimIds,
          totalCents: acc.totalCents,
        };
      }
      if (row.sk.indexOf("PLAN#") === 0 && (!useYear || rowYear(row.sk) === active)) {
        const price = typeof displayPrice(row) === "number" ? displayPrice(row) : 0;
        const media = retailerMedia(row);
        return {
          name: acc.name,
          people: acc.people,
          plannedGifts: acc.plannedGifts.concat([
            {
              id: row.giftId,
              personId: row.personId,
              kind: row.kind,
              title: row.title || null,
              url: cleanStoredUrl(row.url),
              imageUrl: media.imageUrl,
              price: media.price,
              priceSource: media.priceSource,
              notes: row.notes || null,
              timingPhrase: row.timingPhrase || null,
              membershipPhrase: row.membershipPhrase || null,
              color: row.color || null,
              size: row.size || null,
              variants: row.variants && row.variants.length ? row.variants : [],
              image: media.image,
              purchased: !!row.purchased,
              againNextYear: !!row.againNextYear,
            },
          ]),
          againClaimIds: acc.againClaimIds,
          totalCents: acc.totalCents + price,
        };
      }
      if (row.sk.indexOf("AGAIN#") === 0 && row.on && (!useYear || rowYear(row.sk) === active)) {
        return {
          name: acc.name,
          people: acc.people,
          plannedGifts: acc.plannedGifts,
          againClaimIds: acc.againClaimIds.concat([againIdOf(row)]),
          totalCents: acc.totalCents,
        };
      }
      return acc;
    },
    {
      name: listName,
      people: [],
      plannedGifts: [],
      againClaimIds: [],
      totalCents: 0,
    },
  );
  base.id = id;
  const extra = (claimedGifts || []).reduce(
    (sum, item) => sum + (typeof displayPrice(item) === "number" ? displayPrice(item) : 0),
    0,
  );
  base.totalCents = base.totalCents + extra;
  base.year = active;
  if (!useYear) {
    base.history = [];
    base.lastYearTotalCents = 0;
    return base;
  }
  const previous = active - 1;
  base.history = seasonHistory(rows, previous);
  const planTotal = (rows || []).reduce((sum, row) => {
    if (row.sk.indexOf("PLAN#") !== 0 || rowYear(row.sk) !== previous) return sum;
    return sum + (typeof displayPrice(row) === "number" ? displayPrice(row) : 0);
  }, 0);
  const givenTotal = (rows || []).reduce((sum, row) => {
    if (row.sk.indexOf("GIVEN#") !== 0 || rowYear(row.sk) !== previous) return sum;
    return sum + (typeof row.price === "number" ? row.price : 0);
  }, 0);
  base.lastYearTotalCents = planTotal + givenTotal;
  return base;
}

function shapeReceived(gifts, claims, inbox, ratings, revealed) {
  if (revealed === false) return [];
  const ratingRows = ratings || [];
  const starsById = {};
  ratingRows
    .filter((row) => row.sk.indexOf("RATE#") === 0)
    .forEach((row) => {
      starsById[row.sk.substring(5)] = row.stars;
    });
  const lines = {};
  ratingRows
    .filter((row) => row.recipientId === "AGG")
    .forEach((row) => {
      lines[row.sk] = ratingLine(row.ratingCount, row.ratingSum);
    });
  const titles = {};
  (gifts || []).forEach((row) => {
    titles[row.id] = row.title || "A gift";
  });
  const seen = {};
  const fromClaims = (claims || [])
    .filter((claim) => {
      if (claim.status !== "PURCHASED" || seen[claim.giftId]) return false;
      seen[claim.giftId] = true;
      return true;
    })
    .map((claim) => {
      const title = titles[claim.giftId] || "A gift";
      return {
        id: claim.giftId,
        title: title,
        source: "WISHLIST",
        stars: starsById[claim.giftId] === undefined ? null : starsById[claim.giftId],
        ratingLine: lines[normalizeTitle(title)] || null,
      };
    });
  const fromInbox = (inbox || [])
    .filter((row) => row.sk.indexOf("INBOX#") === 0)
    .map((row) => {
      const id = row.sk.substring(6);
      return {
        id: id,
        title: row.title || "A gift",
        source: "SUGGESTION",
        stars: starsById[id] === undefined ? null : starsById[id],
        ratingLine: lines[normalizeTitle(row.title || "")] || null,
      };
    });
  return fromClaims.concat(fromInbox);
}

function chunk(items, size) {
  const list = items || [];
  return list.reduce((acc, item, index) => {
    if (index % size === 0) return acc.concat([[item]]);
    const head = acc.slice(0, acc.length - 1);
    const last = acc[acc.length - 1].concat([item]);
    return head.concat([last]);
  }, []);
}

function displayNameFrom(name, email) {
  const named = clean(name);
  if (named) return named.substring(0, LIMITS.displayName);
  const mail = clean(email);
  const at = mail.indexOf("@");
  const local = at === -1 ? mail : mail.substring(0, at);
  return local || "Someone";
}

function profileView(profile, id, email, givenName) {
  const row = profile || {};
  const mail = row.email || normalizeEmail(email || "");
  return {
    id: id,
    displayName: row.displayName || displayNameFrom(givenName, mail),
    email: mail,
    avatarId: row.avatarId || null,
  };
}

function shapeResultResponse(ctx) {
  if (ctx.stash.result !== undefined) return ctx.stash.result;
  return null;
}

function shapeMyListResponse(ctx) {
  const stash = ctx.stash;
  if (!stash.list || stash.notFound) return null;
  return shapeMyList(
    stash.list,
    stash.gifts || [],
    stash.claims || [],
    stash.userId,
    stash.associateTag,
    stash.pokes || [],
    stash.profiles || {},
    stash.contributions || [],
  );
}

function shapeGuestListResponse(ctx) {
  const stash = ctx.stash;
  if (stash.guestMissing) util.error("This list wasn't found.");
  if (!stash.list || stash.notFound) return null;
  return shapeGuestList(
    stash.list,
    stash.gifts || [],
    stash.claims || [],
    stash.associateTag,
    stash.profiles || {},
    stash.contributions || [],
  );
}

function shapeShopperListResponse(ctx) {
  const stash = ctx.stash;
  if (!stash.list || stash.notFound) return null;
  return shapeShopperList(
    stash.list,
    stash.gifts || [],
    stash.claims || [],
    stash.userId,
    stash.friendIds || [],
    stash.associateTag,
    stash.pokes || [],
    stash.profiles || {},
    stash.contributions || [],
  );
}

function shapeFriendsResponse(ctx) {
  return shapeFriends(ctx.stash.rows || [], ctx.stash.profiles || {});
}

function shapeShoppingResponse(ctx) {
  const selector = ctx.args && (ctx.args.id || ctx.args.shoppingListId);
  return shapeShopping(ctx.stash.rows || [], [], selector || ctx.stash.activeYear);
}

function shapeShoppingListsResponse(ctx) {
  return shapeShoppingSummaries(ctx.stash.rows || []);
}

function shapePreviewResponse(ctx) {
  return ctx.stash.preview || { title: null, price: null, imageUrl: null, variantNote: null };
}

function shapeCheckoutResponse(ctx) {
  return ctx.stash.checkout || null;
}

function shapeShoppingPersonResponse(ctx) {
  const stash = ctx.stash;
  return shapeShoppingPerson(
    stash.personId,
    stash.listId,
    stash.gifts || [],
    stash.claims || [],
    stash.userId,
    stash.associateTag,
    stash.pokes || [],
    stash.profiles || {},
    stash.contributions || [],
    stash.personLists || [],
  );
}

function shapeIdeasResponse(ctx) {
  return ctx.stash.ideaResult || { ideas: [], message: "Ideas are unavailable right now." };
}

function shapeReceivedResponse(ctx) {
  return ctx.stash.received || [];
}

function shapeMeResponse(ctx) {
  const stash = ctx.stash;
  if (stash.result) return stash.result;
  if (!stash.profile) return null;
  return profileView(stash.profile, stash.userId, stash.email, stash.givenName);
}

function shapeUpdateGiftResponse(ctx) {
  const stash = ctx.stash;
  if (stash.result !== undefined) return stash.result;
  if (!stash.currentGift) return null;
  return ownerGiftView(stash.currentGift, [], false);
}

function normalizeEmail(email) {
  return clean(email).toLowerCase();
}

export {
  LIMITS,
  clean,
  slotKey,
  pokeKey,
  contains,
  managerIdsOf,
  canManage,
  ownerSeesClaims,
  canView,
  canShop,
  openListError,
  creditLockError,
  creditCancelError,
  validateFromLabel,
  AVATARS,
  validateAvatarId,
  defaultAvatarId,
  validateDisplayName,
  validateListName,
  giftSaveInput,
  giftUrlOk,
  storedHost,
  isAmazonStoredHost,
  cleanStoredUrl,
  AMAZON_RETAIL_DOMAINS,
  AMAZON_SHORT_DOMAINS,
  AMAZON_IMAGE_DOMAINS,
  validateGiftInput,
  validateShopperNote,
  listYear,
  activeYearOf,
  seasonLockError,
  shoppingListKey,
  planKey,
  againKey,
  givenKey,
  rowYear,
  shoppingActiveYear,
  claimMailUserIds,
  contributionTotals,
  appendAssociate,
  AMAZON_OWNER_PRICE_ALLOWED,
  retailerMedia,
  displayPrice,
  giftBand,
  ownerGiftView,
  shopperGiftView,
  guestGiftView,
  visiblePokes,
  canPoke,
  pickPoke,
  listSummary,
  shapeMyList,
  personKindOf,
  orderShoppingLists,
  shoppingListsFor,
  shoppingPersonEdges,
  shoppingPersonAllowed,
  pickShoppingList,
  shoppingPersonLists,
  shapeShoppingPerson,
  guestShareState,
  shapeGuestList,
  shapeShopperList,
  thanksGiverIds,
  shapeThankYouList,
  pickReserve,
  claimSlots,
  claimQuantityChange,
  deleteWindows,
  bandOf,
  isThin,
  ideaContext,
  ratingDelta,
  ratingLine,
  normalizeTitle,
  shapeFriends,
  friendIdsOf,
  shapeShopping,
  seasonHistory,
  shapeShoppingSummaries,
  shapeReceived,
  chunk,
  displayNameFrom,
  normalizeEmail,
  profileView,
  shapeResultResponse,
  shapeMyListResponse,
  shapeGuestListResponse,
  shapeShopperListResponse,
  shapeFriendsResponse,
  shapeShoppingResponse,
  shapeShoppingListsResponse,
  shapePreviewResponse,
  shapeCheckoutResponse,
  shapeShoppingPersonResponse,
  shapeIdeasResponse,
  shapeReceivedResponse,
  shapeMeResponse,
  shapeUpdateGiftResponse,
};
