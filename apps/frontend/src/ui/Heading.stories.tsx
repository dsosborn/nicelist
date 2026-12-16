import type { Meta, StoryObj } from "@storybook/react-vite";
import { Heading } from "@/ui/Heading";

const meta = {
  title: "Typography/Heading",
  component: Heading,
  tags: ["autodocs"],
  args: { children: "Give your people what they want.", level: 1 },
} satisfies Meta<typeof Heading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Title: Story = {};

export const Section: Story = {
  args: { level: 2, children: "Rate what you received" },
};
