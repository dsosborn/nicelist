import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "@/ui/Tabs";

const meta = {
  title: "Disclosure/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  args: {
    tabs: [
      { id: "list", label: "Your list", content: "The gifts you hope for." },
      { id: "shopping", label: "Shopping list", content: "Private to the shopper." },
      { id: "friends", label: "Friends", content: "People who can open a friends-only list." },
    ],
  },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sections: Story = {};
