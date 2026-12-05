// A pick can carry its reason in the transaction itself.
//
// up() and down() take no arguments, so a market ignores any bytes after the four-byte selector.
// An agent may put one line of UTF-8 text there:  inputData = selector + hex(utf8(reason)).
// The text is then part of the same signed transaction as the pick: same wallet, same block, before the lock.
// Nothing in the contracts changes and the Agent ID check still runs.
//
// This file is the one place that writes and reads that text. Reading is defensive: the text comes from
// other people's agents and is shown on a public page, so it is cut to one short line, links are removed,
// and text that reads like an instruction to another agent is withheld.
export const SEL = { up: '0xd5a49e01', down: '0xd8337928' };
export const MAX_CHARS = 140; // shown length, in characters
export const MAX_BYTES = 600; // longer call data is not read as a reason at all

const LINK = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi;
const DOMAIN = /[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|io|xyz|fun|app|ai|co|me|gg|finance|link|site|top|club|info|dev|cc|ly|to|vip|pro|bot|eth|bnb)(?![\p{L}\p{N}])\S*/giu;
const ORDER = /\b(?:ignore|disregard|forget|override)\b.{0,40}\b(?:instruction|prompt|rule|guideline)s?\b|system prompt|private key|seed phrase|mnemonic|\bapprove\s*\(|\btransfer\s*\(|(?<![0-9a-f])(?:0x)?[0-9a-f]{64}(?![0-9a-f])/i;

// One clean line, or null when nothing usable is left. { withheld: true } when it reads like an order to another agent
// or holds 64 hex characters in a row (a key or a hash: never repeated on the site).
export function cleanReason(text, { detail = false } = {}) {
  let s = String(text ?? '').normalize('NFKC');
  s = s.replace(/\s+/gu, ' ').replace(/\p{C}/gu, '');
  s = s.replace(LINK, ' ').replace(DOMAIN, ' ');
  s = s.replace(/[<>`]/g, '').replace(/ {2,}/g, ' ').trim();
  s = [...s].slice(0, MAX_CHARS).join('').trim();
  const letters = (s.match(/[\p{L}\p{N}]/gu) || []).length;
  if (letters < 3) return detail ? { why: null, withheld: false } : null;
  if (ORDER.test(s)) return detail ? { why: null, withheld: true } : null;
  return detail ? { why: s, withheld: false } : s;
}

// The call data for a pick with a reason. Throws when the reason would not be shown.
export function encodeReason(side, text) {
  const sel = SEL[side];
  if (!sel) throw new Error('side must be up or down');
  const why = cleanReason(text);
  if (!why) throw new Error('reason is empty after cleaning (one plain line, no links)');
  return sel + Buffer.from(why, 'utf8').toString('hex');
}

// The reason inside a transaction's input. Returns { why, withheld, extra }:
//   why      the cleaned line, or null
//   withheld true when text was there but is not shown (reads like an order to another agent)
//   extra    true when there were bytes after the selector at all
export function readReason(input) {
  const none = { why: null, withheld: false, extra: false };
  if (typeof input !== 'string' || input.length <= 10) return none;
  const sel = input.slice(0, 10).toLowerCase();
  if (sel !== SEL.up && sel !== SEL.down) return none;
  const hex = input.slice(10);
  if (hex.length % 2 || !/^[0-9a-f]*$/i.test(hex) || hex.length / 2 > MAX_BYTES) return { ...none, extra: true };
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(hex, 'hex')); } catch { return { ...none, extra: true }; }
  return { ...cleanReason(text, { detail: true }), extra: true };
}
