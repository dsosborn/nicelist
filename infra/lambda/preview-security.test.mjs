import assert from "node:assert/strict";
import dns from "node:dns";
import net from "node:net";
import test from "node:test";
import zlib from "node:zlib";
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
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::ffff:a9fe:a9fe",
    "::ffff:8.8.8.8",
    "::ffff:808:808",
    "0:0:0:0:0:ffff:7f00:1",
    "[::1]",
    "64:ff9b::a9fe:a9fe",
    "64:ff9b::169.254.169.254",
    "64:ff9b::8.8.8.8",
    "64:ff9b:1::",
    "64:ff9b:1::a9fe:a9fe",
    "2002::",
    "2002:a9fe:a9fe::",
    "2002:808:808::",
    "2001::",
    "2001:0::1",
    "2001:0:4136:e378:8000:63bf:3fff:fdd2",
    "fec0::1",
    "feff::1",
    "[fec0::1]",
    "fd00:ec2::254",
    "[fd00:ec2::254]",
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
    "https://[ff02::1]/",
    "https://[64:ff9b::a9fe:a9fe]/",
    "https://[64:ff9b::169.254.169.254]/",
    "https://[64:ff9b:1::a9fe:a9fe]/",
    "https://[2002:a9fe:a9fe::]/",
    "https://[2001:0::1]/",
    "https://[fec0::1]/",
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
    "64:ff9b::a9fe:a9fe",
    "2002:a9fe:a9fe::",
    "2001:0::1",
    "fec0::1",
    "fd00:ec2::254",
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

const REBIND = "169.254.169.254";

function httpRaw(status, headers, body = Buffer.alloc(0)) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const lines = [`HTTP/1.1 ${status}`, ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`)];
  lines.push(`Content-Length: ${payload.length}`, "Connection: close", "", "");
  return Buffer.concat([Buffer.from(`${lines.join("\r\n")}`), payload]);
}

// Replaces the TCP connect Node would perform. The lookup invoked here is the
// one the socket will dial: the system resolver answers with a link-local address,
// so a client that resolves again at connect time connects to REBIND.
async function withRebindingConnect(run) {
  const systemLookups = [];
  const dials = [];
  const requests = [];
  const sockets = [];
  const originalLookup = dns.lookup;
  const originalConnect = net.Socket.prototype.connect;
  dns.lookup = (hostname, options, callback) => {
    const cb = typeof options === "function" ? options : callback;
    const opts = typeof options === "function" ? {} : options || {};
    systemLookups.push(String(hostname));
    if (opts.all) cb(null, [{ address: REBIND, family: 4 }]);
    else cb(null, REBIND, 4);
  };
  let responseFor = null;
  net.Socket.prototype.connect = function connect(args) {
    const options = Array.isArray(args) ? args[0] : args;
    const socket = this;
    const lookup = typeof options.lookup === "function" ? options.lookup : dns.lookup;
    lookup(options.host, { all: true, verbatim: true }, (err, addresses) => {
      const list = Array.isArray(addresses) ? addresses : [];
      dials.push({
        host: options.host,
        servername: options.servername,
        port: options.port,
        addresses: list.map((item) => item.address),
        families: list.map((item) => item.family),
      });
      socket.on("error", () => {});
      if (err || options.port === 443) {
        const error = new Error("connect stopped");
        error.code = "ECONNREFUSED";
        process.nextTick(() => socket.destroy(error));
        return;
      }
      const chunks = [];
      socket.write = (chunk, encoding, done) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        const text = Buffer.concat(chunks).toString("latin1");
        if (!text.includes("\r\n\r\n") || socket._answered) {
          if (done) done();
          return true;
        }
        socket._answered = true;
        requests.push(text.split("\r\n"));
        sockets.push(socket);
        // A null return leaves the socket open so the test can push the reply.
        const raw = responseFor ? responseFor(requests.length, text, socket) : httpRaw("400 Bad Request", {});
        if (raw) {
          process.nextTick(() => {
            socket.push(raw);
            socket.push(null);
          });
        }
        if (done) done();
        return true;
      };
      process.nextTick(() => {
        socket.emit("connect");
        socket.emit("ready");
      });
    });
    return socket;
  };
  try {
    return await run({
      dials,
      systemLookups,
      requests,
      sockets,
      respond(fn) {
        responseFor = fn;
      },
    });
  } finally {
    dns.lookup = originalLookup;
    net.Socket.prototype.connect = originalConnect;
  }
}

test("dials only the addresses validated for that hop when connect-time DNS rebinds", async () => {
  const calls = new Map();
  const lookupImpl = async (hostname) => {
    const host = String(hostname || "")
      .replace(/^\[|\]$/g, "")
      .replace(/\.+$/, "")
      .toLowerCase();
    const seen = (calls.get(host) || 0) + 1;
    calls.set(host, seen);
    if (seen > 1) return [{ address: REBIND, family: 4 }];
    if (host === "shop.example") {
      return [
        { address: "93.184.216.34", family: 4 },
        { address: "203.0.113.8", family: 4 },
      ];
    }
    if (host === "cdn.example") return [{ address: "203.0.113.10", family: 4 }];
    return [{ address: REBIND, family: 4 }];
  };
  const probed = await withRebindingConnect(async ({ dials, systemLookups, requests, respond }) => {
    respond((index) =>
      index === 1
        ? httpRaw("302 Found", { Location: "http://cdn.example/a.jpg" })
        : httpRaw("200 OK", { "Content-Type": "text/plain" }, "ok"),
    );
    const opened = await sendPublic("http://shop.example/start", {
      schemes: ["http:", "https:"],
      webPorts: true,
      lookupImpl,
      timeoutMs: 1000,
    });
    const body = await readLimited(opened.response, 10);
    return { dials, systemLookups, requests, body: body.toString(), url: opened.url.href };
  });
  assert.deepEqual(
    probed.dials.map((dial) => dial.addresses),
    [
      ["93.184.216.34", "203.0.113.8"],
      ["203.0.113.10"],
    ],
  );
  assert.deepEqual(probed.systemLookups, []);
  assert.equal(probed.dials[0].host, "shop.example");
  assert.equal(probed.dials[1].host, "cdn.example");
  assert.ok(probed.requests[0].some((line) => line.toLowerCase() === "host: shop.example"));
  assert.ok(probed.requests[1].some((line) => line.toLowerCase() === "host: cdn.example"));
  assert.equal(probed.body, "ok");
  assert.equal(probed.url, "http://cdn.example/a.jpg");
});

test("keeps the original hostname for TLS SNI while dialing the validated address", async () => {
  const probed = await withRebindingConnect(async ({ dials, systemLookups }) => {
    await sendPublic("https://shop.example/a", {
      lookupImpl: async () => [{ address: "2001:4860:4860::8888", family: 6 }],
      timeoutMs: 1000,
    });
    return { dials, systemLookups };
  });
  assert.equal(probed.dials.length, 1);
  assert.deepEqual(probed.dials[0].addresses, ["2001:4860:4860::8888"]);
  assert.deepEqual(probed.dials[0].families, [6]);
  assert.equal(probed.dials[0].servername, "shop.example");
  assert.equal(probed.dials[0].host, "shop.example");
  assert.equal(probed.dials[0].port, 443);
  assert.deepEqual(probed.systemLookups, []);
});

test("decodes a gzip body from the pinned connection", async () => {
  const payload = zlib.gzipSync(Buffer.from("hello"));
  const opened = await withRebindingConnect(async ({ respond }) => {
    respond(() => httpRaw("200 OK", { "Content-Type": "text/html", "Content-Encoding": "gzip" }, payload));
    return sendPublic("http://shop.example/page", {
      schemes: ["http:"],
      lookupImpl: async () => [{ address: "93.184.216.34", family: 4 }],
      timeoutMs: 1000,
    });
  });
  const bytes = await readLimited(opened.response, 20);
  assert.equal(bytes.toString(), "hello");
  assert.equal(opened.response.headers.get("content-encoding"), null);
});

test("the connect abort timer stops once response headers have arrived", async () => {
  let signal;
  const fetchImpl = async (_url, options) => {
    signal = options.signal;
    return ok("body");
  };
  const opened = await sendPublic("https://shop.example/a", {
    fetchImpl,
    lookupImpl: publicLookup,
    timeoutMs: 30,
  });
  assert.equal(signal.aborted, false);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(signal.aborted, false);
  assert.equal((await readLimited(opened.response, 10)).toString(), "body");
});

function openPinned(raw, extra = {}) {
  return sendPublic(raw, {
    schemes: ["http:"],
    webPorts: true,
    lookupImpl: publicLookup,
    timeoutMs: 1000,
    ...extra,
  });
}

function keepAliveHead(status, extra = []) {
  return Buffer.from([`HTTP/1.1 ${status}`, "Connection: keep-alive", ...extra, "", ""].join("\r\n"));
}

function flushedGzip(bytes) {
  return new Promise((resolve, reject) => {
    const gzip = zlib.createGzip();
    const parts = [];
    gzip.on("data", (chunk) => parts.push(chunk));
    gzip.on("error", reject);
    gzip.write(bytes);
    gzip.flush(zlib.constants.Z_SYNC_FLUSH, () => resolve(Buffer.concat(parts)));
  });
}

test("204, 205, and 304 responses do not throw and release the socket", async () => {
  const result = await withRebindingConnect(async ({ respond, sockets }) => {
    const plan = [];
    respond((_count, _text, socket) => {
      const next = plan.shift();
      return next(socket);
    });
    const manual = (status, extra = []) => (socket) => {
      process.nextTick(() => socket.push(keepAliveHead(status, extra)));
      return null;
    };
    plan.push(manual("204 No Content"));
    const noContent = await openPinned("http://shop.example/empty");
    plan.push(manual("205 Reset Content"));
    const reset = await openPinned("http://shop.example/reset");
    plan.push(manual("304 Not Modified", ["Location: http://cdn.example/landed"]));
    plan.push(() => httpRaw("200 OK", { "Content-Type": "text/plain" }, "landed"));
    const followed = await openPinned("http://shop.example/cached");
    plan.push((socket) => {
      process.nextTick(() => {
        socket.push(
          Buffer.from("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n"),
        );
      });
      return null;
    });
    const started = Date.now();
    const upgrade = await openPinned("http://shop.example/switch", { timeoutMs: 1000 });
    return {
      noContent,
      reset,
      followed,
      upgrade,
      upgradeMs: Date.now() - started,
      sockets: sockets.map((socket) => socket.destroyed),
    };
  });
  assert.equal(result.noContent.response.status, 204);
  assert.equal(result.noContent.response.body, null);
  assert.equal((await readLimited(result.noContent.response, 10)).length, 0);
  assert.equal(result.reset.response.status, 205);
  assert.equal(result.reset.response.body, null);
  assert.equal((await readLimited(result.reset.response, 10)).length, 0);
  assert.equal(result.followed.url.href, "http://cdn.example/landed");
  assert.equal((await readLimited(result.followed.response, 20)).toString(), "landed");
  assert.equal(result.upgrade, null);
  assert.ok(result.upgradeMs < 500, `upgrade waited ${result.upgradeMs}ms`);
  assert.deepEqual(result.sockets.slice(0, 3), [true, true, true]);
  assert.equal(result.sockets.at(-1), true);
});

test("canceling a compressed body destroys the upstream socket", async () => {
  const partial = await flushedGzip(Buffer.alloc(64_000, 7));
  let socket;
  const opened = await withRebindingConnect(async ({ respond }) => {
    respond((_count, _text, sock) => {
      socket = sock;
      process.nextTick(() => {
        const header = Buffer.from(
          "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Encoding: gzip\r\nTransfer-Encoding: chunked\r\nConnection: keep-alive\r\n\r\n",
        );
        const size = partial.length.toString(16);
        sock.push(Buffer.concat([header, Buffer.from(`${size}\r\n`), partial, Buffer.from("\r\n")]));
      });
      return null;
    });
    return openPinned("http://shop.example/bomb");
  });
  assert.equal(socket.destroyed, false);
  const bytes = await readLimited(opened.response, 1000);
  assert.equal(bytes.length, 1001);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(socket.destroyed, true);
});

test("an upstream socket error fails the decoded body", async () => {
  const partial = await flushedGzip(Buffer.alloc(64_000, 7));
  let socket;
  const opened = await withRebindingConnect(async ({ respond }) => {
    respond((_count, _text, sock) => {
      socket = sock;
      process.nextTick(() => {
        const header = Buffer.from(
          "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Encoding: gzip\r\nTransfer-Encoding: chunked\r\nConnection: keep-alive\r\n\r\n",
        );
        const size = partial.length.toString(16);
        sock.push(Buffer.concat([header, Buffer.from(`${size}\r\n`), partial, Buffer.from("\r\n")]));
      });
      return null;
    });
    return openPinned("http://shop.example/bomb");
  });
  const started = Date.now();
  const pending = readLimited(opened.response, 1_000_000);
  socket.destroy(Object.assign(new Error("reset"), { code: "ECONNRESET" }));
  assert.equal(await pending, null);
  assert.ok(Date.now() - started < 500, "decoded body kept reading after the socket died");
  assert.equal(socket.destroyed, true);
});

test("a slow-drip body is aborted when the body deadline elapses", { timeout: 3000 }, async () => {
  let socket;
  let drip;
  let pushed = 0;
  const opened = await withRebindingConnect(async ({ respond }) => {
    respond((_count, _text, sock) => {
      socket = sock;
      process.nextTick(() => {
        sock.push(
          Buffer.from(
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\nConnection: keep-alive\r\n\r\n",
          ),
        );
        drip = setInterval(() => {
          if (sock.destroyed) {
            clearInterval(drip);
            return;
          }
          pushed += 1;
          sock.push(Buffer.from("1\r\nx\r\n"));
        }, 40);
        sock.on("close", () => clearInterval(drip));
      });
      return null;
    });
    return openPinned("http://shop.example/drip", { timeoutMs: 300 });
  });
  const started = Date.now();
  try {
    const bytes = await readLimited(opened.response, 1_000_000);
    assert.equal(bytes, null);
    assert.equal(socket.destroyed, true);
    assert.ok(pushed >= 1, `origin pushed ${pushed} chunks before the deadline`);
    assert.ok(Date.now() - started < 1000, `body read lasted ${Date.now() - started}ms`);
  } finally {
    clearInterval(drip);
  }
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
  assert.deepEqual(rasterImage("image/jpg; charset=binary", JPEG), { contentType: "image/jpeg", extension: "jpg" });
  assert.equal(rasterImage("image/jpg", PNG), null);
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
