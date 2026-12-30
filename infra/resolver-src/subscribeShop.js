import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (!canShop(ctx.stash.list, ctx.stash.userId, ctx.stash.friendIds || [])) {
    util.error("This list wasn't found.");
  }
  runtime.earlyReturn({ ok: true }); // early-return-passthrough: stash already holds the pipeline state
}

export function response() {
  return { ok: true };
}
