import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { Readable, pipeline } from "node:stream";
import zlib from "node:zlib";

const BLOCKED = new BlockList();
[
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
].forEach(([address, prefix]) => BLOCKED.addSubnet(address, prefix, "ipv4"));
BLOCKED.addSubnet("::", 96, "ipv6");
BLOCKED.addSubnet("fc00::", 7, "ipv6");
BLOCKED.addSubnet("fe80::", 10, "ipv6");
BLOCKED.addSubnet("ff00::", 8, "ipv6");
// Prefixes that embed an IPv4 address, or that are no longer global unicast.
BLOCKED.addSubnet("64:ff9b::", 96, "ipv6");
BLOCKED.addSubnet("64:ff9b:1::", 48, "ipv6");
BLOCKED.addSubnet("2002::", 16, "ipv6");
BLOCKED.addSubnet("2001::", 32, "ipv6");
BLOCKED.addSubnet("fec0::", 10, "ipv6");

const NAMED_HOSTS = new Set(["localhost", "metadata", "metadata.google.internal"]);
const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_REDIRECTS = 3;
// Statuses that must not be given a body. 101 arrives as `upgrade`, not `response`.
const NULL_BODY_STATUS = new Set([101, 103, 204, 205, 304]);

function blockedHost(hostname) {
  const host = String(hostname || "")
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "")
    .toLowerCase();
  if (!host) return true;
  return NAMED_HOSTS.has(host) || host.endsWith(".localhost") || host.endsWith(".local");
}

function ipv6Words(address) {
  const bare = address.split("%")[0];
  const halves = bare.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side) => {
    if (!side) return [];
    const words = [];
    for (const part of side.split(":")) {
      if (part.includes(".")) {
        const nums = part.split(".").map((value) => Number(value));
        if (nums.length !== 4 || nums.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
          return null;
        }
        words.push((nums[0] << 8) | nums[1], (nums[2] << 8) | nums[3]);
      } else if (/^[0-9a-f]{1,4}$/.test(part)) {
        words.push(parseInt(part, 16));
      } else {
        return null;
      }
    }
    return words;
  };
  const left = parseSide(halves[0]);
  if (!left) return null;
  if (halves.length === 1) return left.length === 8 ? left : null;
  const right = parseSide(halves[1]);
  if (!right || left.length + right.length > 8) return null;
  return [...left, ...Array(8 - left.length - right.length).fill(0), ...right];
}

function zeros(words, count) {
  return words.slice(0, count).every((word) => word === 0);
}

export function blockedAddress(address) {
  const ip = String(address || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .split("%")[0];
  const family = isIP(ip);
  if (family === 4) return BLOCKED.check(ip, "ipv4");
  if (family !== 6) return true;
  const words = ipv6Words(ip);
  if (!words) return true;
  // BlockList treats ::ffff:0:0/96 as every IPv4 address, so mapped addresses are rejected here.
  if (zeros(words, 5) && words[5] === 0xffff) return true;
  if (zeros(words, 6)) return true;
  return BLOCKED.check(ip, "ipv6");
}

export function parsePublicUrl(raw, schemes, { webPorts = false } = {}) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!schemes.includes(url.protocol)) return null;
  if (url.username || url.password) return null;
  if (webPorts && url.port) return null;
  if (blockedHost(url.hostname)) return null;
  const bare = url.hostname.replace(/^\[|\]$/g, "").split("%")[0];
  if (isIP(bare) && blockedAddress(bare)) return null;
  return url;
}

async function resolvePublic(hostname, lookupImpl) {
  const bare = String(hostname || "")
    .replace(/^\[|\]$/g, "")
    .split("%")[0]
    .replace(/\.+$/, "")
    .toLowerCase();
  if (!bare) return null;
  if (isIP(bare)) return blockedAddress(bare) ? null : [{ address: bare, family: isIP(bare) }];
  let records;
  try {
    records = await lookupImpl(bare, { all: true, verbatim: true });
  } catch {
    return null;
  }
  const list = Array.isArray(records) ? records : records ? [records] : [];
  const addresses = list
    .map((record) => (typeof record === "string" ? { address: record, family: isIP(record) } : record))
    .filter((record) => record && record.address);
  if (!addresses.length || addresses.some((record) => blockedAddress(record.address))) return null;
  return addresses;
}

function cancelBody(response) {
  if (response.body && typeof response.body.cancel === "function") {
    response.body.cancel().catch(() => {});
  }
}

function addressFamily(record) {
  if (record.family === 6 || record.family === "IPv6") return 6;
  return isIP(record.address) === 6 ? 6 : 4;
}

// Node dials whatever this lookup returns and does not consult DNS again.
// The request URL keeps the original host, so TLS SNI and the Host header stay put.
function pinnedLookup(addresses) {
  const records = addresses.map((record) => ({ address: record.address, family: addressFamily(record) }));
  return function lookup(hostname, options, callback) {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }
    const family = Number(options && options.family) || 0;
    const matched = family === 4 || family === 6 ? records.filter((record) => record.family === family) : records;
    if (!matched.length) {
      const error = new Error(`No validated ${family === 6 ? "IPv6" : "IPv4"} address`);
      error.code = "ENOTFOUND";
      callback(error);
      return;
    }
    if (options && options.all) {
      callback(
        null,
        matched.map((record) => ({ address: record.address, family: record.family })),
      );
      return;
    }
    callback(null, matched[0].address, matched[0].family);
  };
}

function serverName(url) {
  const host = url.hostname.replace(/^\[|\]$/g, "").split("%")[0];
  if (!host || isIP(host)) return undefined;
  return host;
}

function requestHeaders(headers) {
  const result = { "accept-encoding": "gzip, deflate, br" };
  for (const [key, value] of Object.entries(headers || {})) {
    if (key.toLowerCase() === "host") continue;
    result[key] = value;
  }
  return result;
}

function contentEncoding(incoming) {
  const raw = incoming.headers["content-encoding"];
  const value = Array.isArray(raw) ? raw.join(",") : String(raw || "");
  return value.trim().toLowerCase();
}

function decodedBody(incoming) {
  const encoding = contentEncoding(incoming);
  if (!encoding || encoding === "identity") return incoming;
  const decoder =
    encoding === "gzip" || encoding === "x-gzip"
      ? zlib.createGunzip()
      : encoding === "deflate"
        ? zlib.createInflate()
        : encoding === "br"
          ? zlib.createBrotliDecompress()
          : null;
  if (!decoder) {
    incoming.destroy();
    const failed = new Readable({
      read() {
        this.destroy(new Error("unsupported content-encoding"));
      },
    });
    return failed;
  }
  // pipeline destroys the other side when either stream closes or errors, so
  // canceling a decoded body also destroys the upstream socket.
  return pipeline(incoming, decoder, () => {});
}

function responseFromIncoming(incoming) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming.headers)) {
    if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
    else if (value != null) headers.append(key, String(value));
  }
  const status = incoming.statusCode || 0;
  if (NULL_BODY_STATUS.has(status)) {
    incoming.destroy();
    return new Response(null, { status, headers });
  }
  const redirect = status >= 300 && status < 400;
  let stream = incoming;
  if (!redirect && contentEncoding(incoming)) {
    stream = decodedBody(incoming);
    headers.delete("content-encoding");
    headers.delete("content-length");
  }
  return new Response(Readable.toWeb(stream), { status, headers });
}

function requestPinned(url, { headers, signal, addresses, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  const lib = url.protocol === "https:" ? https : http;
  const agent = new lib.Agent({ keepAlive: false, maxSockets: 1 });
  const failAgent = () => {
    try {
      agent.destroy();
    } catch {
      // destroy() throws once the agent is already closed.
    }
  };
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      failAgent();
      reject(error);
    };
    const name = serverName(url);
    const req = lib.request(
      url,
      {
        method: "GET",
        headers: requestHeaders(headers),
        lookup: pinnedLookup(addresses),
        ...(name ? { servername: name } : {}),
        agent,
        signal,
      },
      (incoming) => {
        if (settled) {
          incoming.destroy();
          return;
        }
        let bodyTimer = null;
        const stopBody = () => {
          if (bodyTimer == null) return;
          clearTimeout(bodyTimer);
          bodyTimer = null;
        };
        incoming.on("close", () => {
          stopBody();
          failAgent();
        });
        incoming.on("error", () => {
          stopBody();
          failAgent();
        });
        let response;
        try {
          response = responseFromIncoming(incoming);
          const budget = Number(timeoutMs);
          if (response.body && !incoming.destroyed && Number.isFinite(budget) && budget > 0) {
            // Headers have their own abort timer, cleared once they arrive.
            // This deadline bounds the body so a slow drip cannot hold the
            // invocation open until the Lambda timeout.
            bodyTimer = setTimeout(() => {
              const error = new Error("The body read timed out");
              error.name = "TimeoutError";
              error.code = "ETIMEOUT";
              incoming.destroy(error);
            }, budget);
            if (typeof bodyTimer.unref === "function") bodyTimer.unref();
          }
          settled = true;
          resolve(response);
        } catch (error) {
          stopBody();
          if (!incoming.destroyed) incoming.destroy();
          fail(error);
        }
      },
    );
    req.on("upgrade", (incoming, socket) => {
      if (socket && !socket.destroyed) socket.destroy();
      if (incoming && !incoming.destroyed) incoming.destroy();
      fail(Object.assign(new Error("unsupported upgrade"), { code: "EUPGRADE" }));
    });
    req.on("error", fail);
    req.end();
  });
}

export async function sendPublic(raw, options = {}) {
  const {
    schemes = ["https:"],
    webPorts = false,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRedirects = DEFAULT_REDIRECTS,
    fetchImpl = globalThis.fetch,
    lookupImpl = lookup,
    onUrl,
    allowHost,
  } = options;
  let current = parsePublicUrl(raw, schemes, { webPorts });
  if (!current) return null;
  if (allowHost && !allowHost(current.href)) return null;
  // A stand-in fetch is how tests avoid the network. The real client dials only
  // the addresses resolvePublic accepted, on this hop and on every redirect.
  const transport = fetchImpl === globalThis.fetch ? requestPinned : fetchImpl;
  try {
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      if (onUrl) onUrl(current);
      const addresses = await resolvePublic(current.hostname, lookupImpl);
      if (!addresses) return null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
      let response;
      try {
        response = await transport(current, {
          redirect: "manual",
          headers,
          signal: controller.signal,
          addresses,
          timeoutMs,
        });
      } finally {
        // Connecting and headers only. requestPinned keeps a body deadline
        // of the same length after this returns.
        clearTimeout(timer);
      }
      if (!response) return null;
      if (response.status >= 300 && response.status < 400) {
        cancelBody(response);
        if (hop === maxRedirects) return null;
        current = parsePublicUrl(new URL(response.headers.get("location") || "", current).href, schemes, { webPorts });
        if (!current) return null;
        if (allowHost && !allowHost(current.href)) return null;
        continue;
      }
      if (!response.ok) {
        cancelBody(response);
        return null;
      }
      return { url: current, response };
    }
  } catch {
    return null;
  }
  return null;
}

export async function readLimited(response, maxBytes) {
  if (!response) return null;
  const reader = response.body && typeof response.body.getReader === "function" ? response.body.getReader() : null;
  if (!reader) {
    try {
      const encoded =
        typeof response.arrayBuffer === "function"
          ? Buffer.from(await response.arrayBuffer())
          : Buffer.from(typeof response.text === "function" ? await response.text() : "");
      return encoded.subarray(0, maxBytes + 1);
    } catch {
      return null;
    }
  }
  const chunks = [];
  let total = 0;
  try {
    while (total <= maxBytes) {
      const step = await reader.read();
      if (step.done) break;
      const chunk = Buffer.from(step.value);
      const room = maxBytes + 1 - total;
      if (chunk.length > room) {
        chunks.push(chunk.subarray(0, room));
        total += room;
        break;
      }
      chunks.push(chunk);
      total += chunk.length;
    }
  } catch {
    await reader.cancel().catch(() => {});
    return null;
  }
  await reader.cancel().catch(() => {});
  return Buffer.concat(chunks);
}
