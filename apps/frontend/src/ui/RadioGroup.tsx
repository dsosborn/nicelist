"use client";

import { useId } from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

const labelStyle = stylex.create({
  label: { cursor: "pointer" },
});

export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  markSelected = false,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
  markSelected?: boolean;
}) {
  const baseId = useId();
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(next) => onChange(next as T)}
      aria-label={label}
      {...stylex.props(ui.stack)}
    >
      {(Object.keys(options) as T[]).map((item) => {
        const selected = item === value;
        const itemId = `${baseId}-${item}`;
        return (
          <div
            key={item}
            {...stylex.props(ui.radioOption, selected && ui.radioOptionSelected)}
          >
            <RadioGroupPrimitive.Item
              id={itemId}
              value={item}
              aria-label={options[item]}
              onFocus={() => {
                if (item !== value) onChange(item);
              }}
              {...stylex.props(ui.radioDot)}
            >
              <RadioGroupPrimitive.Indicator {...stylex.props(ui.radioIndicator)} />
            </RadioGroupPrimitive.Item>
            <label htmlFor={itemId} {...stylex.props(labelStyle.label)}>
              {options[item]}
              {selected && markSelected ? " (Selected)" : ""}
            </label>
          </div>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
