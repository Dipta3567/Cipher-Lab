/*
 * Team sign-in and team member records for the Team Arceus cipher lab.
 *
 * Pure code with no DOM access: runs in the browser (window.Team) and in Node.
 *
 * Everything lives in this browser only. PINs are kept as salted SHA-256
 * hashes, never as the PIN itself, which is better than the plain text file the
 * 2023 program used. A 4-digit PIN is still only 10,000 guesses, so this lock
 * keeps out a curious visitor on a shared computer and nothing more.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Team = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** The four members named in the original program. */
  const MEMBERS = ["Dipta", "Imam", "Mehedi", "Muntasir"];
  /** Every member's PIN until they set their own on this computer. */
  const DEMO_PIN = "0000";
  const MAX_TRIES = 3;
  const LOCK_SECONDS = 30;

  // ----- SHA-256 (small pure version, so it also works from a file:// page) ---

  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function utf8Bytes(text) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(text);
    const binary = unescape(encodeURIComponent(text)); // UTF-8 bytes as one character each
    return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  }

  function sha256Hex(text) {
    const msg = utf8Bytes(String(text));
    const bitLength = msg.length * 8;
    const total = Math.ceil((msg.length + 9) / 64) * 64;
    const data = new Uint8Array(total);
    data.set(msg);
    data[msg.length] = 0x80;
    const view = new DataView(data.buffer);
    view.setUint32(total - 8, Math.floor(bitLength / 0x100000000));
    view.setUint32(total - 4, bitLength >>> 0);

    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
  }

  // ----- PINs and the sign-in lock -------------------------------------------

  function validatePin(pin) {
    if (!/^\d{4}$/.test(String(pin))) return { ok: false, error: "The PIN is exactly 4 digits, like 0420." };
    return { ok: true, value: String(pin) };
  }

  function hashPin(member, pin, salt) {
    return sha256Hex(`${salt}|${member}|${pin}`);
  }

  /** Make the record saved for a member who sets their own PIN. randomHex supplies the salt. */
  function makePinRecord(member, pin, randomHex) {
    const salt = randomHex;
    return { salt, hash: hashPin(member, pin, salt) };
  }

  /** record is undefined when the member has not set a PIN yet, so the demo PIN applies. */
  function checkPin(member, pin, record) {
    if (!MEMBERS.includes(member)) return false;
    if (!validatePin(pin).ok) return false;
    if (!record) return pin === DEMO_PIN;
    return hashPin(member, pin, record.salt) === record.hash;
  }

  /**
   * One sign-in attempt. state = { tries, lockedUntil } (times in ms).
   * Returns the new state plus what happened: "ok", "wrong", "locked" or "invalid".
   * The original program quit after 3 wrong PINs; here the form waits 30 seconds.
   */
  /**
   * Clean up a saved lock state. A lock never runs longer than LOCK_SECONDS from
   * now, so a damaged value or a computer clock moved back cannot shut the form
   * for hours (the page has no other way in while it is locked).
   */
  function normalizeLockState(state, now) {
    const tries = Number(state && state.tries);
    const until = Number(state && state.lockedUntil);
    return {
      tries: Number.isFinite(tries) && tries > 0 ? Math.floor(tries) : 0,
      lockedUntil: Number.isFinite(until) && until > 0 ? Math.min(until, now + LOCK_SECONDS * 1000) : 0,
    };
  }

  function attempt(state, member, pin, record, now) {
    const s = normalizeLockState(state, now);
    if (s.lockedUntil > now) return { result: "locked", state: s, waitSeconds: Math.ceil((s.lockedUntil - now) / 1000) };
    if (s.lockedUntil && s.lockedUntil <= now) { s.tries = 0; s.lockedUntil = 0; }
    if (!MEMBERS.includes(member)) return { result: "invalid", state: s, error: "Choose who you are first." };
    const v = validatePin(pin);
    if (!v.ok) return { result: "invalid", state: s, error: v.error };
    if (checkPin(member, pin, record)) return { result: "ok", state: { tries: 0, lockedUntil: 0 } };
    s.tries += 1;
    if (s.tries >= MAX_TRIES) {
      s.lockedUntil = now + LOCK_SECONDS * 1000;
      return { result: "locked", state: s, waitSeconds: LOCK_SECONDS, triesLeft: 0 };
    }
    return { result: "wrong", state: s, triesLeft: MAX_TRIES - s.tries };
  }

  // ----- Team member records (the old userdata.txt) ----------------------------

  const LIMITS = { name: 60, id: 30, section: 12, mobile: 20 };

  function clean(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }

  /** Check one member. Returns { ok, value } or { ok: false, errors: { field: message } }. */
  function validateMember(input) {
    if (!input || typeof input !== "object") input = {};
    const m = { name: clean(input.name), id: clean(input.id), section: clean(input.section), mobile: clean(input.mobile) };
    const errors = {};
    if (!m.name) errors.name = "Enter a name.";
    else if (m.name.length > LIMITS.name) errors.name = `Keep the name under ${LIMITS.name} characters.`;
    if (!m.id) errors.id = "Enter a student ID.";
    else if (m.id.length > LIMITS.id) errors.id = `Keep the ID under ${LIMITS.id} characters.`;
    if (!m.section) errors.section = "Enter a section.";
    else if (m.section.length > LIMITS.section) errors.section = `Keep the section under ${LIMITS.section} characters.`;
    if (!m.mobile) errors.mobile = "Enter a mobile number.";
    else if (!/^\+?[\d\s-]+$/.test(m.mobile)) errors.mobile = "Use digits only, with an optional + at the start.";
    else {
      const digits = m.mobile.replace(/\D/g, "").length;
      if (digits < 6 || digits > 15) errors.mobile = "A mobile number has 6 to 15 digits.";
    }
    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: m };
  }

  /**
   * Read the team list saved in the browser. Keeps only valid members, cleaned
   * up; a damaged or unexpected value gives an empty list instead of an error.
   */
  function loadMembers(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    for (const item of value) {
      const v = validateMember(item);
      if (v.ok) out.push(v.value);
    }
    return out;
  }

  /** Write members in the layout of the original userdata.txt (without its extra blank lines). */
  function toUserdataText(members) {
    return members
      .map((m, i) => `Member ${i + 1}:\nName: ${m.name}\nID: ${m.id}\nSection: ${m.section}\nMobile Number: ${m.mobile}\n`)
      .join("\n");
  }

  /**
   * Read a userdata.txt file, either one written by this page or by the 2023
   * program (which put blank lines between fields). Returns the members that are
   * complete and valid, and how many blocks were skipped.
   */
  function parseUserdataText(text) {
    const lines = String(text).replace(/^﻿/, "").split(/\r?\n/);
    const blocks = [];
    let current = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (/^member\s*\d+\s*:?$/i.test(line)) { current = {}; blocks.push(current); continue; }
      const m = /^(name|id|section|mobile number|mobile|number)\s*:\s*(.*)$/i.exec(line);
      if (!m) continue;
      if (!current) { current = {}; blocks.push(current); }
      const key = m[1].toLowerCase();
      const field = key === "name" ? "name" : key === "id" ? "id" : key === "section" ? "section" : "mobile";
      if (current[field] !== undefined) { current = {}; blocks.push(current); }
      current[field] = m[2];
    }
    const members = [];
    let skipped = 0;
    for (const b of blocks) {
      const v = validateMember(b);
      if (v.ok) members.push(v.value);
      else skipped++;
    }
    return { members, skipped };
  }

  /** Made-up people for trying the page. Not real names or numbers. */
  const DEMO_MEMBERS = [
    { name: "Ayesha Siddika", id: "C000001", section: "5AM", mobile: "01700-000001" },
    { name: "Rafi Chowdhury", id: "C000002", section: "5AM", mobile: "01800-000002" },
    { name: "Nusrat Ferdous", id: "C000003", section: "5BM", mobile: "01900-000003" },
  ];

  return {
    MEMBERS, DEMO_PIN, MAX_TRIES, LOCK_SECONDS, LIMITS, DEMO_MEMBERS,
    sha256Hex, validatePin, hashPin, makePinRecord, checkPin, normalizeLockState, attempt,
    validateMember, loadMembers, toUserdataText, parseUserdataText,
  };
});
