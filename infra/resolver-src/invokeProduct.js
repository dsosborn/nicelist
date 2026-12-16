export function request(ctx) {
  return {
    operation: "Invoke",
    payload: { url: ctx.args.url },
  };
}

export function response(ctx) {
  const empty = { title: null, price: null, color: null, size: null, variants: [], image: null };
  if (ctx.error || !ctx.result) {
    ctx.stash.result = empty;
    return ctx.stash.result;
  }
  const variants = ctx.result.variants || [];
  ctx.stash.result = {
    title: ctx.result.title || null,
    price: typeof ctx.result.price === "number" ? ctx.result.price : null,
    color: ctx.result.color || null,
    size: ctx.result.size || null,
    variants: variants,
    image: ctx.result.image || null,
  };
  return ctx.stash.result;
}
