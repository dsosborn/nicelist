import type { Meta, StoryObj } from "@storybook/react-vite";
import { Link } from "@/ui/Link";

const meta = {
  title: "Typography/Link",
  component: Link,
  tags: ["autodocs"],
  args: { href: "/list", children: "Your list", variant: "nav" },
} satisfies Meta<typeof Link>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Nav: Story = {};

export const Brand: Story = {
  args: { href: "/", children: "Nicelist", variant: "brand" },
};

export const External: Story = {
  args: {
    href: "https://nicelist.co",
    children: "nicelist.co",
    external: true,
  },
};
