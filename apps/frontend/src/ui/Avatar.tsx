import { VisuallyHidden } from "@/ui/VisuallyHidden";
import { AvatarMark, isAvatarId } from "@/ui/avatars";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Avatar({
  name,
  avatarId,
  labelled = true,
}: {
  name: string;
  avatarId?: string | null;
  labelled?: boolean;
}) {
  const mark = isAvatarId(avatarId) ? avatarId : null;
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      {...stylex.props(ui.avatar)}
      data-avatar={mark ?? undefined}
      aria-hidden={labelled ? undefined : true}
    >
      {mark ? <AvatarMark id={mark} /> : <span aria-hidden="true">{initials || "?"}</span>}
      {labelled ? <VisuallyHidden>{name}</VisuallyHidden> : null}
    </span>
  );
}
