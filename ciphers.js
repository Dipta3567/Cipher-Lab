/*
 * Team Arceus cipher lab: the two ciphers from the 2023 C program.
 *
 * Pure code with no DOM access, so the same file runs in the browser
 * (as window.Ciphers) and in Node (require("./ciphers.js")).
 *
 * Both ciphers are classroom ciphers. They are fun to study and easy to
 * break, so never use them to protect anything real.
 *
 *   Caesar  shifts every English letter by the same key, wrapping Z back to A.
 *           Case is kept and everything else (digits, spaces, emoji) is left alone.
 *
 *   Arceus  the team's own cipher: the 1st, 3rd, 5th... character moves 4 places
 *           forward and the 2nd, 4th, 6th... moves 9 places forward. It works on
 *           the 95 printable ASCII characters (space to ~) and wraps around, so the
 *           result can always be shown, copied and pasted back. Anything else
 *           (new lines, tabs, accented letters, emoji) is left as it is but still
 *           counts as a position.
 *
 * The *Original functions repeat the 2023 C code exactly (bugs included) so the
 * page and the tests can show where the old program went wrong.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Ciphers = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const KEY_MIN = -999;
  const KEY_MAX = 999;
  const MAX_LENGTH = 20000;

  /** Any whole number works as a key; this turns it into the shift 0 to 25 it really is. */
  function normalizeKey(key) {
    return ((Math.trunc(key) % 26) + 26) % 26;
  }

  function validateKey(value) {
    const text = String(value).trim();
    if (text === "") return { ok: false, error: "Enter a key, a whole number such as 3." };
    const n = Number(text);
    if (!Number.isInteger(n)) return { ok: false, error: "The key must be a whole number, such as 3 or -5." };
    if (n < KEY_MIN || n > KEY_MAX) return { ok: false, error: `Keep the key between ${KEY_MIN} and ${KEY_MAX}.` };
    return { ok: true, value: n, shift: normalizeKey(n) };
  }

  function shiftLetters(text, shift) {
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c >= 65 && c <= 90) out += String.fromCharCode(((c - 65 + shift) % 26) + 65);
      else if (c >= 97 && c <= 122) out += String.fromCharCode(((c - 97 + shift) % 26) + 97);
      else out += text[i];
    }
    return out;
  }

  function caesarEncrypt(text, key) {
    return shiftLetters(String(text), normalizeKey(key));
  }

  function caesarDecrypt(text, key) {
    return shiftLetters(String(text), (26 - normalizeKey(key)) % 26);
  }

  // How often each letter appears in ordinary English text, in percent.
  const ENGLISH = [
    8.17, 1.49, 2.78, 4.25, 12.7, 2.23, 2.02, 6.09, 6.97, 0.15, 0.77, 4.03, 2.41,
    6.75, 7.51, 1.93, 0.1, 5.99, 6.33, 9.06, 2.76, 0.98, 2.36, 0.15, 1.97, 0.07,
  ];
  const COMMON_WORDS = new Set(
    ("the be to of and a in that have i it for not on with he as you do at this but his by from they we " +
      "say her she or an will my one all would there their what so up out if about who get which go me when " +
      "make can like time no just him know take people into year your good some could them see other than then " +
      "now look only come its over think also back after use two how our work first well way even new want " +
      "because any these give day most us is are was were has had hello world secret message meet attack " +
      "dawn team password key code yes").split(" ")
  );

  /**
   * How much a text looks like English. Higher is more English-like.
   * Mixes a letter-frequency test (chi-squared) with a bonus for common words,
   * which helps short messages where letter counts say little.
   */
  function englishScore(text) {
    const counts = new Array(26).fill(0);
    let letters = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i) | 32;
      if (c >= 97 && c <= 122) { counts[c - 97]++; letters++; }
    }
    if (letters === 0) return 0;
    let chi = 0;
    for (let i = 0; i < 26; i++) {
      const expected = (ENGLISH[i] / 100) * letters;
      chi += ((counts[i] - expected) ** 2) / expected;
    }
    const words = text.toLowerCase().match(/[a-z]+/g) || [];
    let wordHits = 0;
    for (const w of words) if (COMMON_WORDS.has(w)) wordHits += w.length;
    const frequencyPart = 1 / (1 + chi / letters); // 0 to 1
    const wordPart = wordHits / letters; // 0 to 1
    return Math.round((frequencyPart * 0.55 + wordPart * 0.45) * 1000) / 1000;
  }

  /**
   * Try every key from 1 to 25 (key 26 would give the message back unchanged).
   * Returns one row per key in key order; best is the key of the most English-looking row.
   */
  function bruteForce(text) {
    const rows = [];
    for (let key = 1; key <= 25; key++) {
      const plain = caesarDecrypt(text, key);
      rows.push({ key, text: plain, score: englishScore(plain) });
    }
    let best = rows[0];
    for (const r of rows) if (r.score > best.score) best = r;
    const hasLetters = /[A-Za-z]/.test(text);
    return { rows, best: hasLetters ? best.key : null };
  }

  // ----- Arceus cipher -------------------------------------------------------

  const PRINT_FIRST = 32; // space
  const PRINT_LAST = 126; // ~
  const PRINT_COUNT = PRINT_LAST - PRINT_FIRST + 1; // 95

  /** The shift used at a position, counting from 0 like the C code: even +4, odd +9. */
  function arceusShift(position) {
    return position % 2 === 0 ? 4 : 9;
  }

  function isPrintable(code) {
    return code >= PRINT_FIRST && code <= PRINT_LAST;
  }

  function arceusSteps(text, direction) {
    const chars = Array.from(String(text));
    const sign = direction === "decrypt" ? -1 : 1;
    return chars.map((ch, position) => {
      const code = ch.codePointAt(0);
      const shift = arceusShift(position);
      if (!isPrintable(code)) {
        return { position, from: ch, fromCode: code, shift, to: ch, toCode: code, skipped: true, wrapped: false, oldBroken: false };
      }
      const raw = code + sign * shift;
      const toCode = ((raw - PRINT_FIRST) % PRINT_COUNT + PRINT_COUNT) % PRINT_COUNT + PRINT_FIRST;
      return {
        position, from: ch, fromCode: code, shift,
        to: String.fromCharCode(toCode), toCode,
        skipped: false,
        wrapped: raw !== toCode,
        // The 2023 program did no wrapping, so raw is what it produced. Outside
        // 32 to 126 that was a control code or a non-ASCII byte that could not be
        // copied back in reliably.
        oldBroken: !isPrintable(raw),
        oldCode: raw,
      };
    });
  }

  function arceusEncrypt(text) {
    return arceusSteps(text, "encrypt").map((s) => s.to).join("");
  }

  function arceusDecrypt(text) {
    return arceusSteps(text, "decrypt").map((s) => s.to).join("");
  }

  // ----- The 2023 C code, unchanged, for comparison -----------------------------
  // C's % keeps the sign of the left side, and char is a signed 8-bit number on
  // the compilers the team used. These helpers copy that behaviour on byte values.

  function cMod(a, b) { return a - b * Math.trunc(a / b); }
  function toSignedChar(n) { n &= 0xff; return n > 127 ? n - 256 : n; }
  function isAlphaC(c) { return (c >= 65 && c <= 90) || (c >= 97 && c <= 122); }
  function isUpperC(c) { return c >= 65 && c <= 90; }

  /** ceasar_Encrypt from the C file. Input and output are arrays of byte values 0 to 255. */
  function caesarEncryptOriginal(bytes, k) {
    return bytes.map((b) => {
      let t = toSignedChar(b);
      if (isAlphaC(t)) t = isUpperC(t) ? cMod(t - 65 + k, 26) + 65 : cMod(t - 97 + k, 26) + 97;
      return toSignedChar(t) & 0xff;
    });
  }

  /** ceasar_Decrypt "Use Key" from the C file. */
  function caesarDecryptOriginal(bytes, k) {
    return bytes.map((b) => {
      let e = toSignedChar(b);
      if (isAlphaC(e)) e = isUpperC(e) ? cMod(e - k - 65 + 26, 26) + 65 : cMod(e - k - 97 + 26, 26) + 97;
      return toSignedChar(e) & 0xff;
    });
  }

  /** Arceus_Encrypt from the C file. */
  function arceusEncryptOriginal(bytes) {
    return bytes.map((b, i) => toSignedChar(toSignedChar(b) + (i % 2 === 0 ? 4 : 9)) & 0xff);
  }

  /** Arceus_Decrypt from the C file. */
  function arceusDecryptOriginal(bytes) {
    return bytes.map((b, i) => toSignedChar(toSignedChar(b) - (i % 2 === 0 ? 4 : 9)) & 0xff);
  }

  return {
    ALPHABET, KEY_MIN, KEY_MAX, MAX_LENGTH,
    normalizeKey, validateKey, caesarEncrypt, caesarDecrypt, englishScore, bruteForce,
    arceusShift, arceusSteps, arceusEncrypt, arceusDecrypt, isPrintable,
    caesarEncryptOriginal, caesarDecryptOriginal, arceusEncryptOriginal, arceusDecryptOriginal,
  };
});
