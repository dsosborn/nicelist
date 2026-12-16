import type { Meta, StoryObj } from "@storybook/react-vite";
import { SkipNav } from "@/ui/SkipNav";

const meta = {
  title: "Navigation/SkipNav",
  component: SkipNav,
  tags: ["autodocs"],
  args: { href: "#main" },
} satisfies Meta<typeof SkipNav>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <>
      <SkipNav {...args} />
      <p>Tab to this story. The skip link appears when it receives focus.</p>
      <main id="main">Main content</main>
    </>
  ),
};
