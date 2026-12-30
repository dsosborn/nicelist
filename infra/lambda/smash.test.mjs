import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
import { emptyPreview, parseProductHtml, variantFromUrl } from "./product-page.mjs";
import { isPreviewBot, previewForList, renderPreviewHtml, tokenFromQuery } from "./preview-html.mjs";
import { claimMail, digestAudience, friendMail, stillOpenMail } from "./mail.mjs";
import { handler as payments } from "./payments.mjs";

const s3Stub = `
export class PutObjectCommand { constructor(input) { this.input = input; } }
export class S3Client { async send(command) { globalThis.__s3Sends.push(command); return {}; } }
`;
register(
  "data:text/javascript," +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === "@aws-sdk/client-s3") {
    return { url: "data:text/javascript," + encodeURIComponent(${JSON.stringify(s3Stub)}), shortCircuit: true };
  }
  return next(specifier, context);
}
`),
);
globalThis.__s3Sends = [];
const { previewEvent } = await import("./preview.mjs");

test("product parser keeps the requested page and reads json-ld without a canonical link", () => {
  const html = `<html><head>
    <link rel="canonical" href="https://shop.example/parent" />
    <meta property="og:image" content="/images/sweater.jpg" />
    <script type="application/ld+json">{"@type":"Product","name":"Navy sweater","offers":{"price":"42.00"}}</script>
  </head></html>`;
  const url = "https://shop.example/item?size=M&color=navy";
  const parsed = parseProductHtml(html, url);
  assert.equal(parsed.title, "Navy sweater");
  assert.equal(parsed.price, 4200);
  assert.equal(parsed.imageUrl, "https://shop.example/images/sweater.jpg");
  assert.equal(parsed.variantNote, variantFromUrl(url));
  assert.equal(parsed.variantNote.includes("size: M"), true);
  assert.equal(JSON.stringify(parsed).includes("parent"), false);
  assert.deepEqual(emptyPreview(), { title: null, price: null, imageUrl: null, variantNote: null, url: null });
});

test("public link previews name the list and two gifts, and other tokens stay generic", () => {
  const html = previewForList(
    { name: "Ada's list", visibility: "PUBLIC" },
    [{ title: "Sweater", imageUrl: "https://nicelist.co/gifts/a" }, { title: "Train" }],
  );
  assert.equal(html.includes("Ada&#39;s list") || html.includes("Ada's list"), true);
  assert.equal(html.includes("Sweater"), true);
  assert.equal(html.includes("Train"), true);
  assert.equal(html.includes("og:image"), true);
  const hidden = previewForList({ name: "Secret", visibility: "FRIENDS" }, [{ title: "Secret gift" }]);
  assert.equal(hidden.includes("Secret gift"), false);
  assert.equal(hidden.includes("Nicelist"), true);
  assert.equal(previewForList(null, [{ title: "Nope" }]).includes("Nope"), false);
  assert.equal(isPreviewBot("facebookexternalhit/1.1"), true);
  assert.equal(isPreviewBot("Mozilla/5.0"), false);
  assert.equal(tokenFromQuery("id=1&t=tok%20en"), "tok en");
  assert.equal(renderPreviewHtml({ title: "Nicelist" }).includes("<script"), false);
});

test("mail names the gift and never the buyer", () => {
  const claim = claimMail("Ada's list", "Navy sweater", true, "https://nicelist.co");
  assert.equal(claim.text.includes("Navy sweater"), true);
  assert.equal(claim.text.includes("purchased"), true);
  assert.equal(claim.text.toLowerCase().includes("sam"), false);
  const friend = friendMail("Sam", "https://nicelist.co");
  assert.equal(friend.text.includes("/friends"), true);
  const open = stillOpenMail("Ada's list", 3, "https://nicelist.co", "tok");
  assert.equal(open.text.includes("3 gifts are still open"), true);
  assert.equal(open.text.includes("tok"), true);
});

test("the daily reminder skips QA profiles and the list recipient", () => {
  const audience = digestAudience(
    [
      { userId: "parent", email: "parent@example.com", qa: true },
      { userId: "relative", email: "relative@example.com" },
      { userId: "child", email: "child@example.com" },
    ],
    "child",
  );
  assert.deepEqual(audience.map((person) => person.userId), ["relative"]);
});

test("payments fail closed when Stripe is not configured", async () => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_SECRET_PARAM;
  const result = await payments({ action: "checkout", amountCents: 500 });
  assert.equal(result.error, "Payments are not configured.");
});

const productHtml = `<html><head>
  <meta property="og:image" content="https://m.media-amazon.com/images/I/kettle.jpg" />
  <script type="application/ld+json">{"@type":"Product","name":"Kettle","offers":{"price":"35.00"},"image":"https://m.media-amazon.com/images/I/kettle.jpg"}</script>
</head></html>`;

const oakHtml = `<html><head>
  <meta property="og:image" content="https://cdn.example.com/mug.jpg" />
  <script type="application/ld+json">{"@type":"Product","name":"Oak mug","offers":{"price":"18.00"}}</script>
</head></html>`;

async function withStubbedFetch(responder, run) {
  const calls = [];
  const preview = (event) =>
    previewEvent(event, {
      fetchImpl: async (url) => {
        calls.push(String(url));
        return responder(String(url));
      },
      lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
    });
  process.env.IMAGE_BUCKET = "bucket";
  process.env.IMAGE_BASE_URL = "https://nicelist.co";
  globalThis.__s3Sends.length = 0;
  try {
    await run(calls, preview);
  } finally {
    delete process.env.IMAGE_BUCKET;
    delete process.env.IMAGE_BASE_URL;
  }
}

const htmlResponse = (body) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html" } });
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const imageResponse = () => new Response(JPEG, { status: 200, headers: { "content-type": "image/jpeg" } });

test("the preview Lambda keeps only the title for an Amazon link and never writes to S3", async () => {
  await withStubbedFetch(
    () => htmlResponse(productHtml),
    async (calls, preview) => {
      const result = await preview({ action: "preview", url: "https://www.amazon.com/dp/B0KETTLE12" });
      assert.equal(result.title, "Kettle");
      assert.equal(result.price, null);
      assert.equal(result.imageUrl, null);
      assert.equal(result.priceAsOf, null);
      assert.equal(result.imageExpiresAt, null);
      assert.deepEqual(calls, ["https://www.amazon.com/dp/B0KETTLE12"]);
      assert.equal(result.url, "https://www.amazon.com/dp/B0KETTLE12");
      assert.equal(globalThis.__s3Sends.length, 0);
    },
  );
});

test("the preview Lambda resolves an Amazon short link to the canonical product URL", async () => {
  await withStubbedFetch(
    (url) =>
      url.startsWith("https://amzn.to/")
        ? new Response(null, {
            status: 301,
            headers: { location: "https://www.amazon.com/dp/B0KETTLE12?tag=foo-20&ascsubtag=bar" },
          })
        : htmlResponse(productHtml),
    async (calls, preview) => {
      const result = await preview({ action: "preview", url: "https://amzn.to/3abcXYZ" });
      assert.equal(result.title, "Kettle");
      assert.equal(result.url, "https://www.amazon.com/dp/B0KETTLE12");
      assert.equal(result.price, null);
      assert.equal(result.imageUrl, null);
      assert.equal(calls.length, 2);
    },
  );
});

test("the preview Lambda still copies a non-Amazon image but refuses an Amazon CDN image", async () => {
  await withStubbedFetch(
    (url) => (url.endsWith("/mug") ? htmlResponse(oakHtml) : imageResponse()),
    async (_calls, preview) => {
      const result = await preview({ action: "preview", url: "https://shop.example.com/mug" });
      assert.equal(result.price, 1800);
      assert.equal(result.imageUrl.indexOf("https://nicelist.co/gifts/"), 0);
      assert.equal(result.imageUrl.slice(-4), ".jpg");
      assert.equal(globalThis.__s3Sends.length, 1);
      assert.equal(globalThis.__s3Sends[0].input.ContentType, "image/jpeg");
      assert.equal(globalThis.__s3Sends[0].input.Key.slice(-4), ".jpg");
    },
  );
  await withStubbedFetch(
    () => htmlResponse(productHtml),
    async (_calls, preview) => {
      const result = await preview({ action: "preview", url: "https://shop.example.com/kettle" });
      assert.equal(result.title, "Kettle");
      assert.equal(result.imageUrl, null);
      assert.equal(globalThis.__s3Sends.length, 0);
    },
  );
});

test("the preview Lambda copy action skips Amazon images and Amazon pages", async () => {
  await withStubbedFetch(
    () => imageResponse(),
    async (calls, preview) => {
      assert.deepEqual(
        await preview({ action: "copy", url: "https://m.media-amazon.com/images/I/kettle.jpg" }),
        { imageUrl: null },
      );
      assert.deepEqual(
        await preview({ action: "copy", url: "https://cdn.example.com/x.jpg", pageUrl: "https://amzn.to/abc" }),
        { imageUrl: null },
      );
      assert.equal(calls.length, 0);
      assert.equal(globalThis.__s3Sends.length, 0);
      const copied = await preview({ action: "copy", url: "https://cdn.example.com/x.jpg", pageUrl: "https://shop.example.com/x" });
      assert.equal(copied.imageUrl.indexOf("https://nicelist.co/gifts/"), 0);
      assert.equal(copied.imageUrl.slice(-4), ".jpg");
      assert.equal(globalThis.__s3Sends[0].input.ContentType, "image/jpeg");
    },
  );
});

test("the preview Lambda does not store an SVG or follow an image redirect to the metadata address", async () => {
  const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>";
  await withStubbedFetch(
    () => new Response(svg, { status: 200, headers: { "content-type": "image/svg+xml" } }),
    async (calls, preview) => {
      assert.deepEqual(
        await preview({ action: "copy", url: "https://cdn.example.com/x.svg", pageUrl: "https://shop.example.com/x" }),
        { imageUrl: null },
      );
      assert.equal(calls.length, 1);
      assert.equal(globalThis.__s3Sends.length, 0);
    },
  );
  await withStubbedFetch(
    () => new Response(svg, { status: 200, headers: { "content-type": "image/jpeg" } }),
    async (_calls, preview) => {
      assert.deepEqual(
        await preview({ action: "copy", url: "https://cdn.example.com/x.jpg", pageUrl: "https://shop.example.com/x" }),
        { imageUrl: null },
      );
      assert.equal(globalThis.__s3Sends.length, 0);
    },
  );
  await withStubbedFetch(
    () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } }),
    async (calls, preview) => {
      assert.deepEqual(
        await preview({ action: "copy", url: "https://cdn.example.com/x.jpg", pageUrl: "https://shop.example.com/x" }),
        { imageUrl: null },
      );
      assert.equal(calls.length, 1);
      assert.equal(globalThis.__s3Sends.length, 0);
      assert.deepEqual(await preview({ url: "http://169.254.169.254/latest/meta-data/" }), emptyPreview());
      assert.equal(calls.length, 1);
    },
  );
});

test("the product preview parser drops Amazon price and image", () => {
  const parsed = parseProductHtml(productHtml, "https://www.amazon.com/dp/B0KETTLE?th=1");
  assert.equal(parsed.title, "Kettle");
  assert.equal(parsed.price, null);
  assert.equal(parsed.imageUrl, null);
  const elsewhere = parseProductHtml(productHtml, "https://shop.example.com/kettle");
  assert.equal(elsewhere.price, 3500);
  assert.equal(elsewhere.imageUrl, null);
});

test("link previews skip Amazon gifts for og:image but still list their titles", () => {
  const html = previewForList({ name: "Ada's list", visibility: "PUBLIC" }, [
    { title: "Kettle", url: "https://www.amazon.com/dp/B0KETTLE", imageUrl: "https://nicelist.co/gifts/old" },
    { title: "Oak mug", url: "https://shop.example.com/mug", imageUrl: "https://m.media-amazon.com/images/I/x.jpg" },
    { title: "Train", url: "https://shop.example.com/train", imageUrl: "https://nicelist.co/gifts/train" },
  ]);
  assert.equal(html.includes("Kettle"), true);
  assert.equal(html.includes("gifts/old"), false);
  assert.equal(html.includes("media-amazon"), false);
  assert.equal(html.includes("https://nicelist.co/gifts/train"), true);
  const onlyAmazon = previewForList({ name: "Ada's list", visibility: "PUBLIC" }, [
    { title: "Kettle", url: "https://amzn.to/abc", imageUrl: "https://nicelist.co/gifts/old" },
  ]);
  assert.equal(onlyAmazon.includes("og:image"), false);
  assert.equal(onlyAmazon.includes("Kettle"), true);
});
