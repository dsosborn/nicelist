import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { validateAvatarId } from "../../../../infra/domain/rules.mjs";
import { Avatar } from "@/ui/Avatar";
import { AVATARS } from "@/ui/avatars";

describe("avatar", () => {
  it("draws the chosen illustration", () => {
    const { container } = render(<Avatar name="Ada Lovelace" avatarId="gift" />);
    expect(container.querySelector("[data-avatar='gift']")).toBeTruthy();
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
  });

  it("falls back to initials when the illustration is missing", () => {
    const { container } = render(<Avatar name="Ada Lovelace" />);
    expect(container.querySelector("[data-avatar]")).toBeNull();
    expect(screen.getByText("AL")).toBeTruthy();
    const unknown = render(<Avatar name="Ada Lovelace" avatarId="selfie" />);
    expect(unknown.container.querySelector("[data-avatar]")).toBeNull();
  });

  it("uses the same illustration ids the API allows", () => {
    for (const item of AVATARS) {
      expect(validateAvatarId(item.id).value).toBe(item.id);
    }
    expect(validateAvatarId("selfie").error).toBe("Choose a picture.");
  });
});
