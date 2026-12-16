import type { ReactNode } from "react";
import { Stack } from "@/ui/Stack";

export function DataList({
  items,
}: {
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <dl>
      {items.map((item) => (
        <Stack key={item.label} as="div">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </Stack>
      ))}
    </dl>
  );
}
