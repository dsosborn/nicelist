import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "@/ui/Input";

const meta = {
  title: "Forms/Input",
  component: Input,
  tags: ["autodocs"],
  args: { "aria-label": "Title", placeholder: "Title" },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { defaultValue: "Navy cable sweater" },
};
