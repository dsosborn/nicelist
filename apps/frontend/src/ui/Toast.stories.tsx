"use client";

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/ui/Button";
import { Stack } from "@/ui/Stack";
import { Toast } from "@/ui/Toast";

const meta = {
  title: "Feedback/Toast",
  component: Toast,
  tags: ["autodocs"],
} satisfies Meta<typeof Toast>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Saved: Story = {
  args: {
    open: false,
    title: "Name saved",
    description: "Other people will see this name.",
    onOpenChange: () => {},
  },
  render: function Render(args) {
    const [open, setOpen] = useState(false);
    return (
      <Stack>
        <Button onClick={() => setOpen(true)}>Show message</Button>
        <Toast {...args} open={open} onOpenChange={setOpen} />
      </Stack>
    );
  },
};
