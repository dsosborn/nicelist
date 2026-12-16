"use client";

import type { ReactNode } from "react";
import { Accordion as AccordionPrimitive } from "radix-ui";
import * as stylex from "@stylexjs/stylex";
import { ui } from "@/ui/styles";

export function Accordion({
  items,
}: {
  items: { id: string; title: string; content: ReactNode }[];
}) {
  return (
    <AccordionPrimitive.Root type="single" collapsible {...stylex.props(ui.stack)}>
      {items.map((item) => (
        <AccordionPrimitive.Item key={item.id} value={item.id}>
          <AccordionPrimitive.Header>
            <AccordionPrimitive.Trigger {...stylex.props(ui.quiet)}>
              {item.title}
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          <AccordionPrimitive.Content>{item.content}</AccordionPrimitive.Content>
        </AccordionPrimitive.Item>
      ))}
    </AccordionPrimitive.Root>
  );
}
