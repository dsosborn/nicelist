"use client";

import { DropdownMenu } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@/ui/Button";
import { ui } from "@/ui/styles";

export function Menu({
  label,
  items,
}: {
  label: string;
  items: { id: string; label: string; onSelect: () => void }[];
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="quiet">{label}</Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content {...stylex.props(ui.menu)}>
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.id}
              {...stylex.props(ui.menuItem)}
              onSelect={item.onSelect}
            >
              {item.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
