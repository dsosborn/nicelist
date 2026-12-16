import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/ui/Button";
import { Tooltip } from "@/ui/Tooltip";

const meta = {
  title: "Overlay/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  args: {
    label: "Copy the share link",
    children: <Button variant="quiet">Copy link</Button>,
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CopyLink: Story = {};
