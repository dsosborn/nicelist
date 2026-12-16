"use client";

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { AvatarPicker } from "@/components/AvatarPicker";
import type { AvatarId } from "@/ui/avatars";

const meta = {
  title: "Forms/AvatarPicker",
  component: AvatarPicker,
} satisfies Meta<typeof AvatarPicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Keyboard: Story = {
  args: {
    label: "Choose a picture",
    value: "gift",
    onChange: () => {},
  },
  render: function Render() {
    const [value, setValue] = useState<AvatarId>("gift");
    return <AvatarPicker label="Choose a picture" value={value} onChange={setValue} />;
  },
};
