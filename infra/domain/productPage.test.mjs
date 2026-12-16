import assert from "node:assert/strict";
import test from "node:test";
import { fetchProduct, publicUrl } from "../lambda/product/index.mjs";
import { parseProductHtml } from "../lambda/product/productPage.mjs";

const html = `
  <script type="application/ld+json">
    {
      "@graph": [
        {
          "@type": "Product",
          "name": "Navy cable sweater",
          "color": "Navy",
          "image": { "@type": "ImageObject", "url": "https://cdn.example/sweater.jpg" },
          "offers": { "@type": "Offer", "price": "48.00", "priceCurrency": "USD" },
          "hasVariant": [
            { "@type": "Product", "size": "S", "color": "Navy", "offers": { "price": "48.00" } },
            { "@type": "Product", "size": "M", "color": "Navy", "offers": { "price": "45.00" } }
          ]
        }
      ]
    }
  </script>
`;

test("parses product schema and the selected size from the link", () => {
  const page = parseProductHtml(html, "https://shop.example/sweater?size=M");
  assert.equal(page.title, "Navy cable sweater");
  assert.equal(page.price, 4500);
  assert.equal(page.color, "Navy");
  assert.equal(page.size, "M");
  assert.equal(page.variants.length, 3);
  assert.equal(page.image, "https://cdn.example/sweater.jpg");
});

test("keeps size and color from the link when the page has no schema", () => {
  const page = parseProductHtml(
    '<html><meta property="og:image" content="https://cdn.example/og.jpg"></html>',
    "https://shop.example/item?color=red&size=L",
  );
  assert.equal(page.title, null);
  assert.equal(page.color, "red");
  assert.equal(page.size, "L");
  assert.equal(page.image, "https://cdn.example/og.jpg");
});

test("reads a product group and repairs an insecure preview image", () => {
  const page = parseProductHtml(
    `<html>
      <meta property="og:image" content="http://cdn.example/crew.jpg">
      <script type="application/ld+json">
        {
          "@type": "ProductGroup",
          "name": " The Original Crew",
          "hasVariant": [{
            "@type": "Product",
            "color": "Charcoal",
            "size": "Large",
            "image": "https://cdn.example//cdn.example/crew.jpg",
            "offers": { "price": "159.00", "url": "https://shop.example/crew?variant=99" }
          }]
        }
      </script>
    </html>`,
    "https://shop.example/crew?variant=99",
  );
  assert.equal(page.title, "The Original Crew");
  assert.equal(page.image, "https://cdn.example/crew.jpg");
  assert.equal(page.color, "Charcoal");
  assert.equal(page.size, "Large");
  assert.equal(page.price, 15900);
});

test("refuses links that are not public https pages", () => {
  assert.equal(publicUrl("http://shop.example/item"), null);
  assert.equal(publicUrl("https://localhost/item"), null);
  assert.equal(publicUrl("https://169.254.169.254/latest"), null);
  assert.equal(publicUrl("https://10.0.0.5/item"), null);
  assert.ok(publicUrl("https://shop.example/item"));
});

test("does not follow a redirect onto a private address", async () => {
  const page = await fetchProduct(
    "https://shop.example/item",
    async () => ({
      status: 302,
      ok: false,
      headers: { get: () => "https://127.0.0.1/secret" },
    }),
    async () => [{ address: "93.184.216.34" }],
  );
  assert.equal(page.title, null);
});
