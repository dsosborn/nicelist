import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { GiftBuyButton, GiftDetails, GiftLink } from "@/components/BuyDialog";
import { GiftImage } from "@/components/GiftImage";

vi.mock("@/lib/api", () => ({
  readProduct: vi.fn(),
}));

import { readProduct } from "@/lib/api";

const product = {
  title: "Ludlow shirt",
  price: 14800,
  color: null,
  size: null,
  variants: [],
  image: "https://www.jcrew.com/img.jpg",
};

describe("gift preview", () => {
  beforeEach(() => {
    vi.mocked(readProduct).mockReset();
  });

  it("shows a stored product image and does not fetch again", () => {
    const { container } = render(
      <GiftDetails
        gift={{
          title: "Ludlow shirt",
          url: "https://www.jcrew.com/p/shirt",
          image: "https://www.jcrew.com/img.jpg",
        }}
      />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://www.jcrew.com/img.jpg",
    );
    expect(screen.getByText("Ludlow shirt")).toBeTruthy();
    expect(readProduct).not.toHaveBeenCalled();
  });

  it("loads the preview from the product page when the gift has only a link", async () => {
    vi.mocked(readProduct).mockResolvedValue(product);
    const { container } = render(
      <GiftDetails gift={{ title: null, url: "https://www.jcrew.com/p/shirt", image: null }} />,
    );
    expect(await screen.findByText("Ludlow shirt")).toBeTruthy();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "https://www.jcrew.com/img.jpg",
    );
  });

  it("shows a placeholder instead of a stored image on an Amazon gift", () => {
    const { container } = render(
      <GiftDetails
        gift={{
          title: "Electric kettle",
          url: "https://www.amazon.com/dp/B0KETTLE",
          image: "https://m.media-amazon.com/images/I/kettle.jpg",
          imageUrl: "https://nicelist.co/gifts/old-kettle",
        }}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("gift-placeholder")).toBeTruthy();
    expect(screen.getByText("Electric kettle")).toBeTruthy();
  });

  it("lets an owner photo replace the Amazon placeholder but never an Amazon-hosted image", () => {
    const url = "https://www.amazon.com/dp/B0KETTLE";
    const { container, rerender } = render(
      <GiftImage url={url} photoUrl="https://nicelist.co/photos/kettle.jpg" title="Electric kettle" />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://nicelist.co/photos/kettle.jpg");
    rerender(<GiftImage url={url} photoUrl="https://m.media-amazon.com/images/I/kettle.jpg" />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("gift-placeholder")).toBeTruthy();
  });

  it("does not fetch the product page for a titled Amazon gift", () => {
    render(<GiftDetails gift={{ title: "Electric kettle", url: "https://amzn.to/abc" }} />);
    expect(readProduct).not.toHaveBeenCalled();
  });

  it("reads the title of an untitled Amazon gift and never shows an image", async () => {
    vi.mocked(readProduct).mockResolvedValue({
      ...product,
      title: "Electric kettle",
      image: "https://m.media-amazon.com/images/I/kettle.jpg",
    });
    const { container } = render(
      <GiftDetails gift={{ title: null, url: "https://www.amazon.com/dp/B0KETTLE" }} />,
    );
    expect(await screen.findByText("Electric kettle")).toBeTruthy();
    expect(readProduct).toHaveBeenCalledTimes(1);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByTestId("gift-placeholder")).toBeTruthy();
  });

  it("shows no visit link when the gift url is null", () => {
    const { container } = render(
      <GiftDetails gift={{ title: "Old kettle", url: null, image: null }} />,
    );
    expect(screen.getByText("Old kettle")).toBeTruthy();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("renders no visit or buy control with an empty href", () => {
    const { container: visit } = render(<GiftLink url={null} />);
    expect(visit.querySelector("a")).toBeNull();
    const { container: buy } = render(<GiftBuyButton url={null} />);
    expect(buy.querySelector("a")).toBeNull();
    expect(buy.textContent).toBe("");
  });

  it("ignores an Amazon CDN image on a gift from another shop", () => {
    vi.mocked(readProduct).mockResolvedValue({ ...product, image: null });
    const { container } = render(
      <GiftDetails
        gift={{
          title: "Oak mug",
          url: "https://shop.example.com/mug",
          image: "https://m.media-amazon.com/images/I/mug.jpg",
        }}
      />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("gift-placeholder")).toBeNull();
  });
});
