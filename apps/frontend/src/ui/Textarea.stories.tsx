import type { Meta, StoryObj } from "@storybook/react-vite";
import { Textarea } from "@/ui/Textarea";

const meta = {
  title: "Forms/Textarea",
  component: Textarea,
  tags: ["autodocs"],
  args: { "aria-label": "Notes", placeholder: "Notes, such as size or which shop" },
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
