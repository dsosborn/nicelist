import { util, runtime } from "@aws-appsync/utils";

export function request(ctx) {
  const avatarId = defaultAvatarId(ctx.stash.userId);
  if (ctx.stash.profile && ctx.stash.profile.avatarId) {
    runtime.earlyReturn(finish(ctx, profileView(ctx.stash.profile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName)));
  }
  if (ctx.stash.profile) {
    ctx.stash.nextAvatar = avatarId;
    ctx.stash.backfillAvatar = true;
    return {
      operation: "UpdateItem",
      key: util.dynamodb.toMapValues({ userId: ctx.stash.userId }),
      update: {
        expression: "SET avatarId = :avatarId",
        expressionValues: util.dynamodb.toMapValues({ ":avatarId": avatarId }),
      },
      condition: {
        expression: "attribute_exists(userId)",
      },
    };
  }
  const email = normalizeEmail(ctx.stash.email);
  const displayName = displayNameFrom(ctx.stash.givenName, email);
  ctx.stash.createdProfile = {
    id: ctx.stash.userId,
    displayName: displayName,
    email: email,
    avatarId: avatarId,
  };
  return {
    operation: "PutItem",
    key: util.dynamodb.toMapValues({ userId: ctx.stash.userId }),
    attributeValues: util.dynamodb.toMapValues({
      displayName: displayName,
      email: email,
      emailLower: email,
      createdAt: util.time.nowISO8601(),
      avatarId: avatarId,
    }),
    condition: {
      expression: "attribute_not_exists(userId)",
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  if (ctx.stash.backfillAvatar && ctx.stash.profile) {
    ctx.stash.profile.avatarId = ctx.stash.nextAvatar;
    return finish(ctx, profileView(ctx.stash.profile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName));
  }
  if (ctx.stash.profile) {
    return finish(ctx, profileView(ctx.stash.profile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName));
  }
  ctx.stash.profile = ctx.stash.createdProfile;
  return finish(ctx, profileView(ctx.stash.createdProfile, ctx.stash.userId, ctx.stash.email, ctx.stash.givenName));
}
