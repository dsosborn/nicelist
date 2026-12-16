import type { Meta, StoryObj } from "@storybook/react-vite";
import { AlertDialog } from "@/ui/AlertDialog";
import { Button } from "@/ui/Button";

const meta = {
  title: "Overlay/AlertDialog",
  component: AlertDialog,
  tags: ["autodocs"],
  args: {
    title: "Delete this gift?",
    description: "This also removes its reservation.",
    confirmLabel: "Delete gift",
    keepLabel: "Keep it",
    onConfirm: () => {},
    children: <Button variant="quiet">Delete gift</Button>,
  },
} satisfies Meta<typeof AlertDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DeleteGift: Story = {};
