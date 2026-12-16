import type { Meta, StoryObj } from "@storybook/react-vite";
import { List, ListItem } from "@/ui/List";

const meta = {
  title: "Data Display/List",
  component: List,
  tags: ["autodocs"],
} satisfies Meta<typeof List>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Gifts: Story = {
  render: () => (
    <List>
      <ListItem>Navy cable sweater</ListItem>
      <ListItem>Season tickets</ListItem>
      <ListItem>A day at the local shop</ListItem>
    </List>
  ),
};
