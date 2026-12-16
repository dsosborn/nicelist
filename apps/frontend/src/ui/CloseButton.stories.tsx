import type { Meta, StoryObj } from "@storybook/react-vite";
import { CloseButton } from "@/ui/CloseButton";

const meta = {
  title: "Buttons/CloseButton",
  component: CloseButton,
  tags: ["autodocs"],
  args: { "aria-label": "Close" },
} satisfies Meta<typeof CloseButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
