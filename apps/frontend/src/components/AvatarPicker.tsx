"use client";

import { useId } from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Avatar } from "@/ui/Avatar";
import { AVATARS, type AvatarId } from "@/ui/avatars";
import { ui } from "@/ui/styles";

const labelStyle = stylex.create({
  label: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    cursor: "pointer",
    flex: 1,
    minHeight: "44px",
  },
});

export function AvatarPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: AvatarId | "";
  onChange: (value: AvatarId) => void;
}) {
  const baseId = useId();
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(next) => onChange(next as AvatarId)}
      aria-label={label}
      {...stylex.props(ui.avatarGrid)}
    >
      {AVATARS.map((item) => {
        const selected = item.id === value;
        const itemId = `${baseId}-${item.id}`;
        return (
          <div
            key={item.id}
            {...stylex.props(ui.radioOption, selected && ui.radioOptionSelected)}
          >
            <RadioGroupPrimitive.Item
              id={itemId}
              value={item.id}
              aria-label={item.label}
              onFocus={() => {
                if (item.id !== value) onChange(item.id);
              }}
              {...stylex.props(ui.radioDot)}
            >
              <RadioGroupPrimitive.Indicator {...stylex.props(ui.radioIndicator)} />
            </RadioGroupPrimitive.Item>
            <label htmlFor={itemId} {...stylex.props(labelStyle.label)}>
              <Avatar name={item.label} avatarId={item.id} labelled={false} />
              <span>
                {item.label}
                {selected ? " (Selected)" : ""}
              </span>
            </label>
          </div>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
