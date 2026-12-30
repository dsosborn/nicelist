import { util } from "@aws-appsync/utils";

export function request(ctx) {
  const parsed = validateAvatarId(ctx.args.avatarId);
  if (parsed.error) util.error(parsed.error);
  if (!ctx.stash.profile) util.error("Sign in before choosing a picture.");
  ctx.stash.nextAvatar = parsed.value;
  return {
    operation: "UpdateItem",
    key: util.dynamodb.toMapValues({ userId: ctx.stash.userId }),
    update: {
      expression: "SET avatarId = :avatarId",
      expressionValues: util.dynamodb.toMapValues({ ":avatarId": parsed.value }),
    },
    condition: {
      expression: "attribute_exists(userId)",
    },
  };
}

export function response(ctx) {
  if (ctx.error) util.error(ctx.error.message, ctx.error.type);
  const profile = ctx.stash.profile || {};
  return finish(
    ctx,
    profileView(
      {
        id: ctx.stash.userId,
        displayName: profile.displayName,
        email: profile.email,
        avatarId: ctx.stash.nextAvatar,
      },
      ctx.stash.userId,
      ctx.stash.email,
      ctx.stash.givenName,
    ),
  );
}
