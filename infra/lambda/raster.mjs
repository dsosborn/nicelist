export const MAX_IMAGE_BYTES = 4_000_000;

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF87 = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89 = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const FTYP = [0x66, 0x74, 0x79, 0x70];

function hasBytes(bytes, signature, offset = 0) {
  if (!bytes || bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function brand(bytes, offset) {
  if (!bytes || bytes.length < offset + 4) return "";
  return String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
}

function isAvif(bytes) {
  if (!hasBytes(bytes, FTYP, 4)) return false;
  const major = brand(bytes, 8);
  if (major === "avif" || major === "avis") return true;
  const size = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
  const end = Math.min(bytes.length, size >= 16 && size <= 64 ? size : 32);
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    const name = brand(bytes, offset);
    if (name === "avif" || name === "avis") return true;
  }
  return false;
}

const RASTERS = [
  { contentType: "image/jpeg", extension: "jpg", match: (bytes) => hasBytes(bytes, JPEG) },
  { contentType: "image/png", extension: "png", match: (bytes) => hasBytes(bytes, PNG) },
  {
    contentType: "image/gif",
    extension: "gif",
    match: (bytes) => hasBytes(bytes, GIF87) || hasBytes(bytes, GIF89),
  },
  {
    contentType: "image/webp",
    extension: "webp",
    match: (bytes) => hasBytes(bytes, RIFF) && hasBytes(bytes, WEBP, 8),
  },
  { contentType: "image/avif", extension: "avif", match: isAvif },
];

const EXTENSIONS = RASTERS.map((item) => item.extension);
const IMAGE_ID = new RegExp(`^[A-Za-z0-9-]+(?:\\.(?:${EXTENSIONS.join("|")}))?$`);

function mediaType(header) {
  return String(header || "").split(";")[0].trim().toLowerCase();
}

const HEADER_ALIAS = { "image/jpg": "image/jpeg", "image/pjpeg": "image/jpeg" };

export function rasterImage(contentType, bytes) {
  if (!bytes || bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;
  const header = mediaType(contentType);
  if (header === "application/octet-stream") {
    const sniffed = RASTERS.find((item) => item.match(bytes));
    return sniffed ? { contentType: sniffed.contentType, extension: sniffed.extension } : null;
  }
  const match = RASTERS.find((item) => item.contentType === (HEADER_ALIAS[header] || header));
  if (!match || !match.match(bytes)) return null;
  return { contentType: match.contentType, extension: match.extension };
}

export function isGiftImageId(id) {
  return IMAGE_ID.test(id);
}
