import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/ui/Button";
import { Drawer } from "@/ui/Drawer";

const meta = {
  title: "Overlay/Drawer",
  component: Drawer,
  tags: ["autodocs"],
  args: {
    title: "More details",
    description: "Notes, price, and quantity.",
    trigger: <Button variant="quiet">More details</Button>,
    children: "On a phone this layer fills the screen and scrolls inside.",
  },
} satisfies Meta<typeof Drawer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MoreDetails: Story = {};
