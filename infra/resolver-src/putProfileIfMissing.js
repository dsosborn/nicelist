import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  if (ctx.stash.profile) {
    runtime.earlyReturn(finish(ctx, profileView(ctx.stash.profile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName)));
  }
  const email = normalizeEmail(ctx.stash.email);
  const displayName = displayNameFrom(ctx.stash.givenName, email);
  ctx.stash.createdProfile = {
    id: ctx.stash.userId,
    displayName: displayName,
    email: email,
    avatarId: null,
  };
  return {
    operation: "PutItem",
    key: util.dynamodb.toMapValues({ userId: ctx.stash.userId }),
    attributeValues: util.dynamodb.toMapValues({
      displayName: displayName,
      email: email,
      emailLower: email,
      createdAt: util.time.nowISO8601(),
    }),
    condition: {
      expression: "attribute_not_exists(userId)",
    },
  };
}

export function response(ctx) {
  if (ctx.stash.profile) {
    return finish(ctx, profileView(ctx.stash.profile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName));
  }
  ctx.stash.profile = ctx.stash.createdProfile;
  return finish(ctx, profileView(ctx.stash.createdProfile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName));
}
