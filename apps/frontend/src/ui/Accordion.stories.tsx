import type { Meta, StoryObj } from "@storybook/react-vite";
import { Accordion } from "@/ui/Accordion";

const meta = {
  title: "Disclosure/Accordion",
  component: Accordion,
  tags: ["autodocs"],
  args: {
    items: [
      { id: "add", title: "Add anything", content: "A link from any shop, or a wish with no shop at all." },
      { id: "link", title: "Send one link", content: "The family group text can open it. Or keep it to friends." },
      { id: "taken", title: "They mark it taken", content: "Who got what stays hidden until you reveal it." },
    ],
  },
} satisfies Meta<typeof Accordion>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HowItWorks: Story = {};
