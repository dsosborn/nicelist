import assert from "node:assert/strict";
import test from "node:test";
import { blockedAddress, parsePublicUrl, readLimited, sendPublic } from "./product/net.mjs";
import { MAX_IMAGE_BYTES, isGiftImageId, rasterImage } from "./raster.mjs";

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];
const publicLookup = async () => PUBLIC;

function open(raw, fetchImpl, lookupImpl = publicLookup) {
  return sendPublic(raw, {
    schemes: ["http:", "https:"],
    webPorts: true,
    fetchImpl,
    lookupImpl,
  });
}

function tracked(handler) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    return handler(String(url));
  };
  return { calls, fetchImpl };
}

const ok = (body, type = "text/html") =>
  new Response(body, { status: 200, headers: type ? { "content-type": type } : {} });
const redirect = (location) => new Response(null, { status: 302, headers: { location } });

test("blocked addresses cover loopback, private, link-local, multicast, reserved, and mapped ranges", () => {
  const blocked = [
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.1",
    "192.168.1.20",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.1.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "::7f00:1",
    "0:0:0:0:0:0:7f00:1",
    "fe80::1",
    "fe80::1%eth0",
    "fe90::1",
    "febf::1",
    "fc00::1",
    "fd00::1",
    "fd00:ec2::254",
    "fec0::1",
    "64:ff9b::a9fe:a9fe",
    "64:ff9b::808:808",
    "64:ff9b:1::1",
    "2002:a9fe:a9fe::",
    "2001::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::ffff:a9fe:a9fe",
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "0:0:0:0:0:ffff:7f00:1",
    "[::1]",
  ];
  blocked.forEach((ip) => assert.equal(blockedAddress(ip), true, ip));
  ["8.8.8.8", "93.184.216.34", "172.32.0.1", "100.128.0.1", "2001:4860:4860::8888"].forEach((ip) => {
    assert.equal(blockedAddress(ip), false, ip);
  });
});

test("only http and https on the default ports are fetchable", async () => {
  const refused = [
    "file:///etc/passwd",
    "data:image/svg+xml,<svg></svg>",
    "gopher://shop.example/",
    "javascript:alert(1)",
    "ftp://shop.example/a",
    "https://user:pass@shop.example/a",
    "http://shop.example:8080/a",
    "https://shop.example:8443/a",
    "http://127.0.0.1/",
    "http://127.1/",
    "http://0x7f000001/",
    "http://2130706433/",
    "http://0177.0.0.1/",
    "https://10.0.0.5/item",
    "https://172.16.5.5/",
    "https://192.168.0.5/",
    "https://169.254.169.254/latest/meta-data/",
    "https://0.0.0.0/",
    "https://[::1]/",
    "https://[::]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::ffff:169.254.169.254]/",
    "https://[::ffff:8.8.8.8]/",
    "https://[::127.0.0.1]/",
    "https://[fc00::1]/",
    "https://[fd00::1]/",
    "https://[fe80::1]/",
    "https://[fe90::1]/",
    "https://[fec0::1]/",
    "https://[ff02::1]/",
    "https://[64:ff9b::a9fe:a9fe]/",
    "https://[64:ff9b:1::1]/",
    "https://[2002:a9fe:a9fe::]/",
    "https://[2001::1]/",
    "https://[fd00:ec2::254]/",
    "https://224.0.0.1/",
    "https://localhost/item",
    "https://printer.local/item",
    "https://metadata.google.internal/",
    "not a url",
  ];
  for (const raw of refused) {
    const { calls, fetchImpl } = tracked(() => ok("no"));
    assert.equal(await open(raw, fetchImpl), null, raw);
    assert.equal(calls.length, 0, raw);
  }
  const { calls, fetchImpl } = tracked(() => ok("yes"));
  const opened = await open("http://shop.example/a", fetchImpl);
  assert.equal(opened.url.href, "http://shop.example/a");
  assert.equal(calls.length, 1);
  assert.ok(parsePublicUrl("https://shop.example:443/a", ["https:"], { webPorts: true }));
  assert.ok(parsePublicUrl("https://8.8.8.8/a", ["https:"], { webPorts: true }));
  assert.equal(parsePublicUrl("http://shop.example/a", ["https:"]), null);
});

test("a literal address is checked before DNS, so a resolver cannot launder it", async () => {
  let lookups = 0;
  const lookupImpl = async () => {
    lookups += 1;
    return PUBLIC;
  };
  const { calls, fetchImpl } = tracked(() => ok("secret"));
  assert.equal(await open("http://169.254.169.254/latest/meta-data/", fetchImpl, lookupImpl), null);
  assert.equal(lookups, 0);
  assert.equal(calls.length, 0);
  lookups = 0;
  const allowed = await open("https://8.8.8.8/a", fetchImpl, async () => {
    lookups += 1;
    return [{ address: "127.0.0.1", family: 4 }];
  });
  assert.equal(allowed.url.hostname, "8.8.8.8");
  assert.equal(lookups, 0);
});

test("does not fetch a name that resolves to a blocked address", async () => {
  const blocked = [
    "169.254.169.254",
    "10.1.2.3",
    "192.168.1.9",
    "127.0.0.1",
    "::1",
    "::ffff:169.254.169.254",
    "::ffff:7f00:1",
    "fe80::1",
  ];
  for (const address of blocked) {
    const { calls, fetchImpl } = tracked(() => ok("secret"));
    const opened = await open("https://cdn.example/a.jpg", fetchImpl, async () => [{ address, family: address.includes(":") ? 6 : 4 }]);
    assert.equal(opened, null, address);
    assert.equal(calls.length, 0, address);
  }
  const { calls, fetchImpl } = tracked(() => ok("secret"));
  const mixed = await open("https://cdn.example/a.jpg", fetchImpl, async () => [
    { address: "93.184.216.34", family: 4 },
    { address: "10.0.0.5", family: 4 },
  ]);
  assert.equal(mixed, null);
  assert.equal(calls.length, 0);
  const missing = await open("https://cdn.example/a.jpg", fetchImpl, async () => []);
  assert.equal(missing, null);
  const failed = await open("https://cdn.example/a.jpg", fetchImpl, async () => {
    throw new Error("ENOTFOUND");
  });
  assert.equal(failed, null);
  assert.equal(calls.length, 0);
});

test("each connection is pinned to the address that hop already checked", async () => {
  const connected = [];
  let hops = 0;
  const opened = await sendPublic("https://shop.example/start", {
    schemes: ["https:"],
    webPorts: true,
    lookupImpl: async (host) => [{ address: host === "cdn.example" ? "1.1.1.1" : "93.184.216.34", family: 4 }],
    requestImpl(url, { lookup }) {
      return new Promise((resolve, reject) => {
        lookup(url.hostname, { all: true }, (err, addresses) => {
          if (err || addresses.some((item) => blockedAddress(item.address))) {
            reject(err || new Error("private"));
            return;
          }
          connected.push(...addresses.map((item) => item.address));
          hops += 1;
          resolve(hops === 1 ? redirect("https://cdn.example/a.jpg") : ok("yes"));
        });
      });
    },
  });
  assert.deepEqual(connected, ["93.184.216.34", "1.1.1.1"]);
  assert.equal(opened.url.hostname, "cdn.example");
});

test("re-checks every redirect and stops after three", async () => {
  const blockedTargets = [
    "http://169.254.169.254/latest/meta-data/",
    "http://10.0.0.5/",
    "https://127.0.0.1/secret",
    "https://[::1]/secret",
    "https://[::ffff:169.254.169.254]/",
    "file:///etc/passwd",
    "gopher://shop.example/",
    "https://user:pass@shop.example/a",
    "https://shop.example:8443/a",
    "http://metadata.google.internal/",
    "//169.254.169.254/latest/meta-data/",
    "http://2130706433/",
  ];
  for (const location of blockedTargets) {
    const { calls, fetchImpl } = tracked(() => redirect(location));
    assert.equal(await open("https://shop.example/start", fetchImpl), null, location);
    assert.equal(calls.length, 1, location);
  }
  let lookups = 0;
  const { calls, fetchImpl } = tracked(() => redirect("https://cdn.example/a.jpg"));
  const laundered = await open("https://shop.example/start", fetchImpl, async () => {
    lookups += 1;
    return [{ address: lookups === 1 ? "93.184.216.34" : "169.254.169.254", family: 4 }];
  });
  assert.equal(laundered, null);
  assert.equal(calls.length, 1);

  const hops = [];
  const followed = await open(
    "https://shop.example/start",
    async (url) => {
      hops.push(String(url));
      if (hops.length === 1) return redirect("https://cdn.example/landed");
      return ok("page");
    },
  );
  assert.deepEqual(hops, ["https://shop.example/start", "https://cdn.example/landed"]);
  assert.equal(followed.url.href, "https://cdn.example/landed");

  const seen = [];
  const capped = await open("https://shop.example/start", async () => {
    seen.push(seen.length);
    return redirect(`https://shop.example/r${seen.length}`);
  });
  assert.equal(capped, null);
  assert.equal(seen.length, 4);
});

test("readLimited keeps one extra byte and then stops", async () => {
  const bytes = await readLimited(new Response(Buffer.alloc(50_000, 7)), 1000);
  assert.equal(bytes.length, 1001);
  const small = await readLimited(new Response(Buffer.from("abc")), 1000);
  assert.equal(small.toString(), "abc");
});

function bytesOf(fill, length = 16) {
  const bytes = Buffer.alloc(length);
  fill(bytes);
  return bytes;
}

const JPEG = bytesOf((bytes) => {
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
});
const PNG = bytesOf((bytes) => {
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].forEach((value, index) => {
    bytes[index] = value;
  });
});
const GIF = Buffer.from("GIF89a");
const WEBP = bytesOf((bytes) => {
  bytes.write("RIFF", 0);
  bytes.write("WEBP", 8);
}, 12);
const AVIF = bytesOf((bytes) => {
  bytes.writeUInt32BE(32, 0);
  bytes.write("ftyp", 4);
  bytes.write("avif", 8);
}, 32);
const SVG = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>");

test("raster images are accepted only when the header and the magic bytes agree", () => {
  assert.deepEqual(rasterImage("image/jpeg", JPEG), { contentType: "image/jpeg", extension: "jpg" });
  assert.deepEqual(rasterImage("image/jpeg; charset=binary", JPEG), { contentType: "image/jpeg", extension: "jpg" });
  assert.deepEqual(rasterImage("image/jpg", JPEG), { contentType: "image/jpeg", extension: "jpg" });
  assert.deepEqual(rasterImage("application/octet-stream", JPEG), { contentType: "image/jpeg", extension: "jpg" });
  assert.deepEqual(rasterImage("Image/PNG", PNG), { contentType: "image/png", extension: "png" });
  assert.deepEqual(rasterImage("image/gif", GIF), { contentType: "image/gif", extension: "gif" });
  assert.deepEqual(rasterImage("image/gif", Buffer.from("GIF87a")), { contentType: "image/gif", extension: "gif" });
  assert.deepEqual(rasterImage("image/webp", WEBP), { contentType: "image/webp", extension: "webp" });
  assert.deepEqual(rasterImage("image/avif", AVIF), { contentType: "image/avif", extension: "avif" });
  const sequence = Buffer.alloc(32);
  sequence.writeUInt32BE(32, 0);
  sequence.write("ftyp", 4);
  sequence.write("avis", 8);
  assert.equal(rasterImage("image/avif", sequence).extension, "avif");
  const compatible = Buffer.alloc(32);
  compatible.writeUInt32BE(32, 0);
  compatible.write("ftyp", 4);
  compatible.write("mif1", 8);
  compatible.write("avif", 16);
  assert.equal(rasterImage("image/avif", compatible).extension, "avif");
});

test("svg, html, pdf, and mismatched bytes are not stored as images", () => {
  const rejected = [
    ["image/svg+xml", SVG],
    ["image/svg+xml", PNG],
    ["application/octet-stream", SVG],
    ["image/jpg", PNG],
    ["image/jpeg", SVG],
    ["image/png", Buffer.concat([Buffer.from("\uFEFF"), SVG])],
    ["image/jpeg", Buffer.from("<?xml version=\"1.0\"?><svg></svg>")],
    ["text/html", Buffer.from("<!doctype html><script>alert(1)</script>")],
    ["application/pdf", Buffer.from("%PDF-1.7")],
    ["text/xml", Buffer.from("<?xml version=\"1.0\"?><svg></svg>")],
    ["image/png", JPEG],
    ["image/jpeg", PNG],
    ["image/webp", bytesOf((bytes) => {
      bytes.write("RIFF", 0);
      bytes.write("WAVE", 8);
    }, 12)],
    ["image/avif", bytesOf((bytes) => {
      bytes.writeUInt32BE(24, 0);
      bytes.write("ftyp", 4);
      bytes.write("heic", 8);
    }, 24)],
    ["image/gif", Buffer.from("GIF99a")],
    ["image/jpeg", Buffer.from([0xff, 0xd8])],
    ["image/jpeg", Buffer.alloc(0)],
    ["", JPEG],
    [null, JPEG],
  ];
  rejected.forEach(([type, bytes]) => assert.equal(rasterImage(type, bytes), null, String(type)));
  const huge = Buffer.alloc(MAX_IMAGE_BYTES + 1);
  huge[0] = 0xff;
  huge[1] = 0xd8;
  huge[2] = 0xff;
  assert.equal(rasterImage("image/jpeg", huge), null);
  const exact = Buffer.alloc(MAX_IMAGE_BYTES);
  exact[0] = 0xff;
  exact[1] = 0xd8;
  exact[2] = 0xff;
  assert.equal(rasterImage("image/jpeg", exact).extension, "jpg");
});

test("stored gift ids keep the raster extension and nothing else", () => {
  assert.equal(isGiftImageId("abc-123"), true);
  assert.equal(isGiftImageId("550e8400-e29b-41d4-a716-446655440000.jpg"), true);
  assert.equal(isGiftImageId("abc.png"), true);
  assert.equal(isGiftImageId("abc.svg"), false);
  assert.equal(isGiftImageId("abc.jpg.png"), false);
  assert.equal(isGiftImageId("../secret"), false);
  assert.equal(isGiftImageId(""), false);
});
