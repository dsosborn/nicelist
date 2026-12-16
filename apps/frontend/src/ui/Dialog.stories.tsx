"use client";

import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "@/ui/Button";
import { Dialog, DialogDismiss } from "@/ui/Dialog";
import { Row } from "@/ui/Row";

const meta = {
  title: "Overlay/Dialog",
  component: Dialog,
  tags: ["autodocs"],
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DidYouBuyIt: Story = {
  args: {
    title: "Did you buy it?",
    description: "The navy sweater stays reserved until you answer.",
  },
  render: function Render(args) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Open dialog</Button>
        {open ? (
          <Dialog {...args} open onOpenChange={setOpen}>
            <Row>
              <Button onClick={() => setOpen(false)}>Yes</Button>
              <DialogDismiss>
                <Button variant="quiet">Not yet</Button>
              </DialogDismiss>
            </Row>
          </Dialog>
        ) : null}
      </>
    );
  },
};
