const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const maxPayloadBytes = 254;
const maxAmountCents = 999_999_999_999;
const pixGui = "br.gov.bcb.pix";
const base64UrlPattern = /^[A-Za-z0-9_-]+$/;
const dictEmailPattern = /^[a-z0-9.!#$'*+/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export class PixError extends Error {
  constructor(code) {
    super(code);
    this.name = "PixError";
    this.code = code;
  }
}

function requirePix(condition, code = "format") {
  if (!condition) throw new PixError(code);
}

function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeFragment(hash) {
  if (hash === "" || hash === "#") throw new PixError("missing");
  requirePix(hash.startsWith("#p="), "fragment");
  const encoded = hash.slice(3);
  requirePix(encoded.length <= Math.ceil(maxPayloadBytes * 4 / 3), "fragment");
  requirePix(base64UrlPattern.test(encoded) && encoded.length % 4 !== 1, "fragment");

  try {
    const bytes = Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")),
      (character) => character.charCodeAt(0));
    requirePix(toBase64Url(bytes) === encoded, "fragment");
    return decoder.decode(bytes);
  } catch {
    throw new PixError("fragment");
  }
}

function readTlv(text) {
  const fields = new Map();
  for (let offset = 0; offset < text.length;) {
    const header = text.slice(offset, offset + 4);
    requirePix(/^[0-9]{4}$/.test(header));
    const id = header.slice(0, 2);
    const length = Number(header.slice(2));
    offset += 4;
    requirePix(length > 0 && offset + length <= text.length && !fields.has(id));
    fields.set(id, text.slice(offset, offset + length));
    offset += length;
  }
  return fields;
}

export function crc16(text) {
  let crc = 0xffff;
  for (const byte of encoder.encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = ((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0)) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function validDocument(key, baseLength, weightCycle) {
  if (key === key[0].repeat(key.length)) return false;
  for (let end = baseLength; end < baseLength + 2; end += 1) {
    let sum = 0;
    for (let index = 0; index < end; index += 1) {
      sum += (key.charCodeAt(index) - 48) * (2 + (end - 1 - index) % weightCycle);
    }
    const remainder = sum % 11;
    if (Number(key[end]) !== (remainder < 2 ? 0 : 11 - remainder)) return false;
  }
  return true;
}

function validKey(key) {
  if (!key || key.length > 77) return false;
  if (/^[0-9]{11}$/.test(key)) return validDocument(key, 9, 10);
  if (/^[A-Z0-9]{12}[0-9]{2}$/.test(key)) return validDocument(key, 12, 8);
  return /^\+[1-9][0-9]{1,14}$/.test(key) || dictEmailPattern.test(key)
    || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key);
}

function validText(text, limit) {
  return typeof text === "string" && text.trim().length > 0 && text.length <= limit;
}

function readAmount(value) {
  if (value === undefined) return null;
  requirePix(value.length <= 13 && /^[0-9]+(?:\.[0-9]{0,2})?$/.test(value));
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole + fraction.padEnd(2, "0"));
  requirePix(cents > 0 && cents <= maxAmountCents);
  return cents;
}

// Same single-arrangement, printable ASCII static PIX profile as the NFC Sam core.
export function parsePix(payload) {
  requirePix(typeof payload === "string" && payload.length > 0 &&
    payload.length <= maxPayloadBytes && !/[^ -~]/.test(payload));
  const root = readTlv(payload);
  const ids = [...root.keys()];
  requirePix(ids[0] === "00" && root.get("00") === "01" && ids.at(-1) === "63");
  requirePix(root.get("63").length === 4 && root.get("63") === crc16(payload.slice(0, -4)), "checksum");
  requirePix(!root.has("01") || root.get("01") === "11", "profile");
  requirePix(root.get("53") === "986" && root.get("58") === "BR");
  requirePix(root.has("52") && /^[0-9]{4}$/.test(root.get("52")));
  requirePix(!root.has("61") || /^[0-9]{8}$/.test(root.get("61")));

  const rootFields = new Set(["00", "01", "52", "53", "54", "58", "59", "60", "61", "62", "63"]);
  const accountIds = ids.filter((id) => Number(id) >= 26 && Number(id) <= 51);
  requirePix(accountIds.length === 1, "profile");
  requirePix(ids.every((id) => rootFields.has(id) || id === accountIds[0]), "profile");
  const account = readTlv(root.get(accountIds[0]));
  requirePix(account.get("00")?.toLowerCase() === pixGui, "profile");
  requirePix([...account.keys()].every((id) => ["00", "01", "02"].includes(id)), "profile");
  requirePix(!account.has("02") || validText(account.get("02"), 72));
  const key = account.get("01");
  const recipient = root.get("59");
  const city = root.get("60");
  requirePix(validKey(key) && validText(recipient, 25) && validText(city, 15));

  requirePix(root.has("62"));
  const additional = readTlv(root.get("62"));
  requirePix(additional.size === 1 && additional.has("05"));
  const reference = additional.get("05");
  requirePix(reference === "***" || /^[A-Za-z0-9]{1,25}$/.test(reference));

  return { payload, recipient, key, city, amountCents: readAmount(root.get("54")),
    txid: reference === "***" ? null : reference };
}

export function pixFromFragment(hash) {
  return parsePix(decodeFragment(hash));
}
