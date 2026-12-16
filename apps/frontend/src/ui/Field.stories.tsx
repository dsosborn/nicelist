import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field } from "@/ui/Field";
import { Input } from "@/ui/Input";

const meta = {
  title: "Forms/Field",
  component: Field,
  tags: ["autodocs"],
  args: {
    label: "Note for other shoppers",
    hint: "Optional",
    error: "",
    children: <Input placeholder="getting the blue one" />,
  },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHint: Story = {};

export const WithError: Story = {
  args: { error: "A title is required.", hint: "" },
};
