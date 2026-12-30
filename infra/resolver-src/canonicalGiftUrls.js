import { util } from "@aws-appsync/utils";

function pushUrl(urls, url) {
  if (!url || urls.indexOf(url) !== -1) return;
  urls.push(url);
}

export function request(ctx) {
  const urls = [];
  (ctx.stash.gifts || []).forEach((gift) => pushUrl(urls, gift.url));
  (ctx.stash.rows || []).forEach((row) => {
    if (row.sk && row.sk.indexOf("PLAN#") === 0) pushUrl(urls, row.url);
  });
  if (ctx.stash.currentGift) pushUrl(urls, ctx.stash.currentGift.url);
  if (ctx.stash.gift) pushUrl(urls, ctx.stash.gift.url);
  return {
    operation: "Invoke",
    payload: { action: "canonicalUrls", urls: urls },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const items = (ctx.result && ctx.result.items) || [];
  const byUrl = {};
  items.forEach((item) => {
    if (item && item.from) byUrl[item.from] = item;
  });
  const apply = (row) => {
    if (!row || !row.url || !byUrl[row.url]) return row;
    row.url = byUrl[row.url].url || row.url;
    row.amazon = !!byUrl[row.url].amazon;
    return row;
  };
  ctx.stash.gifts = (ctx.stash.gifts || []).map(apply);
  ctx.stash.rows = (ctx.stash.rows || []).map(apply);
  if (ctx.stash.currentGift) apply(ctx.stash.currentGift);
  if (ctx.stash.gift) apply(ctx.stash.gift);
  if (ctx.stash.result && ctx.stash.result.url) apply(ctx.stash.result);
  return ctx.result;
}
