"use client";

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { RadioGroup } from "@/ui/RadioGroup";

const options = {
  PUBLIC: "Anyone with the link can shop this",
  FRIENDS: "Only friends can open this",
  PRIVATE: "Only you can open this",
};

const meta = {
  title: "Forms/RadioGroup",
  component: RadioGroup,
  tags: ["autodocs"],
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sentences: Story = {
  args: {
    label: "Who can see this list",
    value: "PUBLIC",
    options,
    onChange: () => {},
    markSelected: true,
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <RadioGroup {...args} value={value} onChange={setValue} />;
  },
};
