import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const claims = ctx.identity && ctx.identity.claims ? ctx.identity.claims : {};
  ctx.stash.userId = ctx.identity ? ctx.identity.sub : null;
  ctx.stash.email = claims.email || "";
  ctx.stash.givenName = claims.name || "";
  ctx.stash.associateTag = "${associate_tag}";
  const field = ctx.info.fieldName;
  const shapes = {
    myList: "myList",
    revealList: "myList",
    guestList: "guest",
    shopList: "shop",
    friends: "friends",
    sendFriendRequest: "friends",
    acceptFriendRequest: "friends",
    declineFriendRequest: "friends",
    cancelFriendRequest: "friends",
    removeFriend: "friends",
    shoppingList: "shopping",
    myShoppingLists: "shoppingLists",
    renameShoppingList: "shopping",
    shoppingPerson: "shoppingPerson",
    askForIdeas: "ideas",
    askForShoppingIdeas: "ideas",
    receivedGifts: "received",
    previewProduct: "preview",
    startContribution: "checkout",
    startPayoutOnboarding: "checkout",
    startNextSeason: "shopping",
  };
  ctx.stash.shape = shapes[field] || "";
  if (ctx.args && ctx.args.giftId) ctx.stash.giftId = ctx.args.giftId;
  if (ctx.args && ctx.args.id && (field === "updateGift" || field === "deleteGift" || field === "rateGift")) {
    ctx.stash.giftId = ctx.args.id;
  }
  return {};
}

export function response(ctx) {
  return SHAPE(ctx);
}
