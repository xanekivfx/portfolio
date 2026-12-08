const path = require("path");

const IMAGE = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif" };
const VIDEO = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
const CODE = "js mjs cjs ts tsx jsx py java c h cpp hpp cs go rs rb php html css scss sql sh json yml yaml xml md txt csv ipynb kt swift r".split(" ");
const BINARY = { zip: "application/zip", pdf: "application/pdf" };

const startsWith = (buf, bytes, offset = 0) => bytes.every((b, i) => buf[offset + i] === b);

// Quick signature check so a renamed file cannot pose as an image or video.
function matchesSignature(ext, buf) {
  if (buf.length < 12) return false;
  switch (ext) {
    case "jpg":
    case "jpeg": return startsWith(buf, [0xff, 0xd8, 0xff]);
    case "png": return startsWith(buf, [0x89, 0x50, 0x4e, 0x47]);
    case "gif": return startsWith(buf, [0x47, 0x49, 0x46, 0x38]);
    case "webp": return startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8);
    case "avif":
    case "mp4":
    case "m4v":
    case "mov": return startsWith(buf, [0x66, 0x74, 0x79, 0x70], 4);
    case "webm": return startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3]);
    case "zip": return startsWith(buf, [0x50, 0x4b]);
    case "pdf": return startsWith(buf, [0x25, 0x50, 0x44, 0x46]);
    default: return true;
  }
}

function cleanName(name) {
  const base = path.basename(String(name || "file"), "").replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_").trim();
  return (base || "file").slice(0, 120);
}

// Returns { kind, mime, ext, filename } or null if the type is not allowed.
function classify(originalName, buffer) {
  const filename = cleanName(originalName);
  const ext = path.extname(filename).slice(1).toLowerCase();
  let kind, mime;
  if (IMAGE[ext]) { kind = "IMAGE"; mime = IMAGE[ext]; }
  else if (VIDEO[ext]) { kind = "VIDEO"; mime = VIDEO[ext]; }
  else if (CODE.includes(ext)) { kind = "FILE"; mime = "text/plain; charset=utf-8"; }
  else if (BINARY[ext]) { kind = "FILE"; mime = BINARY[ext]; }
  else return null;
  if (!matchesSignature(ext, buffer)) return { error: `"${filename}" does not look like a real .${ext} file.` };
  return { kind, mime, ext, filename };
}

const ALLOWED_HELP = "Images (jpg, png, webp, gif, avif), videos (mp4, mov, webm), code/text files, zip and pdf.";

module.exports = { classify, ALLOWED_HELP, IMAGE_EXTS: Object.keys(IMAGE) };
