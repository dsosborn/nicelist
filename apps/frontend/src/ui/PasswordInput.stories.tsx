import type { Meta, StoryObj } from "@storybook/react-vite";
import { PasswordInput } from "@/ui/PasswordInput";

const meta = {
  title: "Forms/PasswordInput",
  component: PasswordInput,
  tags: ["autodocs"],
  args: { "aria-label": "Password", reveal: true },
} satisfies Meta<typeof PasswordInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithReveal: Story = {};

export const Hidden: Story = {
  args: { reveal: false },
};
