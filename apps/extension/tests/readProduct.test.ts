import { describe, expect, it } from "vitest";
import { readProductFromDocument } from "../src/content/readProduct";

describe("readProductFromDocument", () => {
  it("keeps the exact URL (ignoring canonical) and reads the JSON-LD price and image", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head>
          <link rel="canonical" href="https://shop.example/p/PARENT" />
          <script type="application/ld+json">
            {"@type":"Product","name":" Merino Crew Sweater ","image":"https://cdn.example/sweater.jpg","offers":{"price":"68.50"}}
          </script>
        </head>
      </html>`,
      "text/html",
    );
    const exactUrl = "https://shop.example/p/VARIANT?th=1&psc=1&size=M#details";
    const result = readProductFromDocument(doc, exactUrl);
    expect(result.title).toBe("Merino Crew Sweater");
    expect(result.url).toBe(exactUrl);
    expect(result.priceCents).toBe(6850);
    expect(result.imageUrl).toBe("https://cdn.example/sweater.jpg");
  });

  it("reads nothing but the address from an Amazon page", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head>
          <title>Amazon.com: Electric Kettle</title>
          <meta property="og:title" content="Electric Kettle" />
          <meta property="og:image" content="https://m.media-amazon.com/images/I/kettle.jpg" />
          <script type="application/ld+json">
            {"@type":"Product","name":"Electric Kettle","image":"https://m.media-amazon.com/images/I/kettle.jpg","offers":{"price":"35.00"}}
          </script>
        </head>
        <body>
          <h1 id="productTitle">Electric Kettle</h1>
          <div id="corePrice_feature_div"><span class="a-offscreen">$35.00</span></div>
          <div id="variation_color_name"><span class="selection">Steel</span></div>
          <select name="size"><option value="1" selected>Large</option></select>
        </body>
      </html>`,
      "text/html",
    );
    const url = "https://www.amazon.com/dp/B0TEST?th=1";
    const empty = { title: "", url, priceCents: null, variantNote: "", imageUrl: null };
    expect(readProductFromDocument(doc, url)).toEqual(empty);
    const short = "https://amzn.to/abc";
    expect(readProductFromDocument(doc, short)).toEqual({ ...empty, url: short });
  });

  it("refuses an Amazon CDN image on a page that is not Amazon", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head>
          <meta property="og:title" content="Oak Kettle" />
          <meta property="og:image" content="https://m.media-amazon.com/images/I/kettle.jpg" />
          <meta property="product:price:amount" content="40.00" />
        </head>
      </html>`,
      "text/html",
    );
    const result = readProductFromDocument(doc, "https://oakshop.example/kettle");
    expect(result.imageUrl).toBeNull();
    expect(result.priceCents).toBe(4000);
  });

  it("reads a local shop's select and checked radio variants", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head>
          <meta property="og:title" content="Oak Street Flannel" />
          <meta property="product:price:amount" content="54.00" />
        </head>
        <body>
          <label for="size-select">Size</label>
          <select id="size-select" name="size">
            <option value="">Choose a size</option>
            <option value="10" selected>10</option>
          </select>
          <fieldset>
            <legend>Color</legend>
            <input type="radio" name="color" value="Pine" checked />
          </fieldset>
        </body>
      </html>`,
      "text/html",
    );
    const url = "https://oakshop.example/items/flannel?variant=99";
    const result = readProductFromDocument(doc, url);
    expect(result.title).toBe("Oak Street Flannel");
    expect(result.url).toBe(url);
    expect(result.priceCents).toBe(5400);
    expect(result.variantNote).toBe("Size: 10, Color: Pine");
  });

  it("leaves the note blank when no variant is selected or only a placeholder option is active", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head><title>Simple Mug</title></head>
        <body>
          <h1>Simple Mug</h1>
          <span itemprop="price">$18.00</span>
          <label for="size-select">Size</label>
          <select id="size-select" name="size">
            <option value="" selected>Select a size</option>
            <option value="S">Small</option>
          </select>
        </body>
      </html>`,
      "text/html",
    );
    const url = "https://ceramics.example/mug";
    const result = readProductFromDocument(doc, url);
    expect(result.title).toBe("Simple Mug");
    expect(result.url).toBe(url);
    expect(result.priceCents).toBe(1800);
    expect(result.variantNote).toBe("");
  });
});
