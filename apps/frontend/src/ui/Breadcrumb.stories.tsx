import type { Meta, StoryObj } from "@storybook/react-vite";
import { Breadcrumb } from "@/ui/Breadcrumb";

const meta = {
  title: "Navigation/Breadcrumb",
  component: Breadcrumb,
  tags: ["autodocs"],
  args: {
    items: [
      { href: "/", label: "Nicelist" },
      { href: "/list", label: "Your list" },
      { label: "Christmas" },
    ],
  },
} satisfies Meta<typeof Breadcrumb>;

export default meta;
type Story = StoryObj<typeof meta>;

export const List: Story = {};
