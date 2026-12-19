// Run with: node tests/ciphers.test.js   (no install needed, Node 18 or newer)
const assert = require("node:assert/strict");
const path = require("node:path");
const crypto = require("node:crypto");
const C = require(path.join(__dirname, "..", "ciphers.js"));
const T = require(path.join(__dirname, "..", "team.js"));
const FIX = require(path.join(__dirname, "original-c-outputs.json"));

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("  ok   " + name); }
  catch (e) { console.error("  FAIL " + name + "\n       " + e.message); process.exitCode = 1; }
}

// A small repeatable random generator so the tests give the same result every run.
let seed = 12345;
function rand(n) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; }
function randomPrintable(len) { let s = ""; for (let i = 0; i < len; i++) s += String.fromCharCode(32 + rand(95)); return s; }
function randomMixed(len) {
  const pool = ["a", "Z", " ", "~", "\n", "\t", "é", "ঢ", "🙂", "{", "v", "x", "y", "z", "0", "!"];
  let s = ""; for (let i = 0; i < len; i++) s += rand(3) ? String.fromCharCode(32 + rand(95)) : pool[rand(pool.length)];
  return s;
}
const bytes = (s) => Array.from(Buffer.from(s, "latin1"));
const str = (b) => Buffer.from(b).toString("latin1");

console.log("Caesar cipher");

test("encrypts and decrypts back for keys -100 to 100 on 300 random messages", () => {
  for (let i = 0; i < 300; i++) {
    const msg = randomMixed(1 + rand(60));
    const key = rand(201) - 100;
    assert.equal(C.caesarDecrypt(C.caesarEncrypt(msg, key), key), msg, `key ${key}`);
  }
});

test("matches known answers (Hello World with key 3, ROT13, wrap from Z to A)", () => {
  assert.equal(C.caesarEncrypt("Hello World", 3), "Khoor Zruog");
  assert.equal(C.caesarEncrypt("Hello, World!", 13), "Uryyb, Jbeyq!");
  assert.equal(C.caesarEncrypt("xyz XYZ", 3), "abc ABC");
  assert.equal(C.caesarDecrypt("abc ABC", 3), "xyz XYZ");
});

test("only English letters move; digits, symbols, accents and emoji stay", () => {
  assert.equal(C.caesarEncrypt("2023: café 🙂 ঢাকা", 5), "2023: hfké 🙂 ঢাকা");
});

test("gives the same output as the 2023 C program for keys 0 to 26 (where the old code was right)", () => {
  let n = 0;
  for (const c of FIX.cases) {
    if (!c.fn.startsWith("caesar") || c.key < 0 || c.key > 26) continue;
    const mine = c.fn === "caesarEncrypt" ? C.caesarEncrypt(str(c.in), c.key) : C.caesarDecrypt(str(c.in), c.key);
    assert.equal(mine, str(c.out), `${c.fn} key ${c.key} on ${JSON.stringify(str(c.in))}`);
    n++;
  }
  assert.ok(n > 600, `checked ${n}`);
});

test("the copy of the old code reproduces the C program byte for byte, bugs included", () => {
  for (const c of FIX.cases) {
    const fn = C[c.fn + "Original"];
    const mine = c.fn.startsWith("caesar") ? fn(c.in, c.key) : fn(c.in);
    assert.deepEqual(mine, c.out, `${c.fn} key ${c.key}`);
  }
});

test("fixes the old decrypt for keys over 26 and the old encrypt for negative keys", () => {
  // Old program: decrypting with key 30 gave symbols, not letters.
  const oldDec = str(C.caesarDecryptOriginal(bytes("Abcd"), 30));
  assert.notEqual(oldDec, "Wxyz");
  assert.equal(C.caesarDecrypt("Abcd", 30), "Wxyz");
  // Old program: key -3 turned "abc" into "^_`".
  assert.equal(str(C.caesarEncryptOriginal(bytes("abc"), -3)), "^_`");
  assert.equal(C.caesarEncrypt("abc", -3), "xyz");
});

test("key checks: whole numbers from -999 to 999, normalised to 0 to 25", () => {
  assert.deepEqual(C.validateKey("29"), { ok: true, value: 29, shift: 3 });
  assert.deepEqual(C.validateKey("-1"), { ok: true, value: -1, shift: 25 });
  assert.equal(C.validateKey("").ok, false);
  assert.equal(C.validateKey("2.5").ok, false);
  assert.equal(C.validateKey("abc").ok, false);
  assert.equal(C.validateKey("1000").ok, false);
});

test("brute force lists keys 1 to 25 and its best guess is right for English sentences", () => {
  const sentences = [
    "Meet me at the library after class tomorrow",
    "The quick brown fox jumps over the lazy dog",
    "We will present our project to the teacher on Monday morning",
    "Please bring your laptop and the printed report to the lab",
  ];
  for (const s of sentences) {
    for (let key = 1; key <= 25; key++) {
      const r = C.bruteForce(C.caesarEncrypt(s, key));
      assert.deepEqual(r.rows.map((x) => x.key), Array.from({ length: 25 }, (_, i) => i + 1));
      assert.equal(r.best, key, `${s} with key ${key}`);
      assert.equal(r.rows[key - 1].text, s);
    }
  }
});

test("brute force gives no best guess when there are no letters", () => {
  assert.equal(C.bruteForce("123 456 !!").best, null);
  assert.equal(C.bruteForce("").best, null);
});

console.log("Arceus cipher");

test("encrypts and decrypts back on 300 random messages, including new lines, accents and emoji", () => {
  for (let i = 0; i < 300; i++) {
    const msg = randomMixed(1 + rand(80));
    assert.equal(C.arceusDecrypt(C.arceusEncrypt(msg)), msg, JSON.stringify(msg));
  }
});

test("uses +4 on the 1st, 3rd, 5th... character and +9 on the 2nd, 4th, 6th...", () => {
  assert.equal(C.arceusEncrypt("AAAA"), "EJEJ");
  assert.equal(C.arceusEncrypt("Hello"), "Lnpus");
  assert.equal(C.arceusDecrypt("Lnpus"), "Hello");
});

test("gives the same output as the 2023 C program whenever the old output was printable", () => {
  let same = 0, differs = 0;
  for (const c of FIX.cases) {
    if (!c.fn.startsWith("arceus")) continue;
    const printable = c.out.every((b) => b >= 32 && b <= 126);
    const mine = c.fn === "arceusEncrypt" ? C.arceusEncrypt(str(c.in)) : C.arceusDecrypt(str(c.in));
    if (printable) { assert.equal(mine, str(c.out)); same++; }
    else { assert.notEqual(mine, str(c.out)); differs++; }
  }
  assert.ok(same > 5 && differs > 5, `same ${same}, differs ${differs}`);
});

test("old messages made by the 2023 program still decrypt when they were printable", () => {
  for (let i = 0; i < 300; i++) {
    const msg = randomPrintable(1 + rand(40));
    const old = C.arceusEncryptOriginal(bytes(msg));
    if (old.every((b) => b >= 32 && b <= 126)) assert.equal(C.arceusDecrypt(str(old)), msg);
  }
});

test("printable input always gives printable output (the old 'z' and 'v' bug is gone)", () => {
  for (let i = 0; i < 300; i++) {
    const out = C.arceusEncrypt(randomPrintable(1 + rand(60)));
    for (const ch of out) assert.ok(C.isPrintable(ch.charCodeAt(0)), `code ${ch.charCodeAt(0)}`);
  }
  // In the old program 'z' at an even position became byte 131 and 'v' became 127 (DEL).
  assert.deepEqual(C.arceusEncryptOriginal(bytes("vv")).map((b) => b), [122, 127]);
  assert.deepEqual(C.arceusEncryptOriginal(bytes("zz")), [126, 131]);
  assert.equal(C.arceusEncrypt("zz"), "~$");
  assert.equal(C.arceusDecrypt("~$"), "zz");
});

test("the step list marks wrapped characters and where the old program broke", () => {
  const steps = C.arceusSteps("az", "encrypt");
  assert.equal(steps[0].shift, 4);
  assert.equal(steps[1].shift, 9);
  assert.equal(steps[1].wrapped, true);
  assert.equal(steps[1].oldBroken, true);
  assert.equal(steps[1].oldCode, 131);
  assert.equal(steps[0].oldBroken, false);
  const skip = C.arceusSteps("a\nb", "encrypt");
  assert.equal(skip[1].skipped, true);
  assert.equal(skip[2].shift, 4, "the new line still counts as a position");
});

console.log("Team sign-in and records");

test("SHA-256 matches Node's own for empty, short, block-edge and Unicode text", () => {
  for (const s of ["", "abc", "x".repeat(55), "x".repeat(56), "y".repeat(64), "ঢাকা 🙂".repeat(20)]) {
    assert.equal(T.sha256Hex(s), crypto.createHash("sha256").update(s).digest("hex"));
  }
});

test("demo PIN 0000 works until a member sets their own; hashes never hold the PIN", () => {
  assert.equal(T.checkPin("Dipta", "0000", undefined), true);
  assert.equal(T.checkPin("Dipta", "1234", undefined), false);
  const rec = T.makePinRecord("Dipta", "4821", "a1b2c3");
  assert.ok(!JSON.stringify(rec).includes("4821"));
  assert.equal(T.checkPin("Dipta", "4821", rec), true);
  assert.equal(T.checkPin("Dipta", "0000", rec), false);
  assert.equal(T.checkPin("Imam", "4821", rec), false, "a record is tied to its member");
  assert.equal(T.checkPin("Nobody", "0000", undefined), false);
});

test("PINs must be exactly 4 digits (the old program took any number, so 123 matched 0123)", () => {
  for (const bad of ["123", "12345", "12a4", "", " 1234"]) assert.equal(T.validatePin(bad).ok, false, bad);
  assert.equal(T.checkPin("Dipta", "000", undefined), false);
});

test("3 wrong PINs lock the form for 30 seconds, then it opens again", () => {
  let s = {};
  let r = T.attempt(s, "Imam", "1111", undefined, 1000); assert.equal(r.result, "wrong"); assert.equal(r.triesLeft, 2); s = r.state;
  r = T.attempt(s, "Imam", "2222", undefined, 2000); assert.equal(r.triesLeft, 1); s = r.state;
  r = T.attempt(s, "Imam", "3333", undefined, 3000); assert.equal(r.result, "locked"); s = r.state;
  r = T.attempt(s, "Imam", "0000", undefined, 20000); assert.equal(r.result, "locked", "even the right PIN waits");
  r = T.attempt(s, "Imam", "0000", undefined, 33001); assert.equal(r.result, "ok");
  assert.deepEqual(r.state, { tries: 0, lockedUntil: 0 });
  r = T.attempt({}, "Imam", "12", undefined, 0); assert.equal(r.result, "invalid", "a malformed PIN doesn't use up a try");
  assert.equal(r.state.tries, 0);
});

test("member checks: all four fields, sensible lengths, phone digits kept as text", () => {
  const ok = T.validateMember({ name: "  Test   Person ", id: "C000009", section: "5AM", mobile: "01700-000009" });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.name, "Test Person");
  assert.equal(ok.value.mobile, "01700-000009", "leading zero is kept");
  const bad = T.validateMember({ name: "", id: "x".repeat(31), section: "", mobile: "call me" });
  assert.deepEqual(Object.keys(bad.errors).sort(), ["id", "mobile", "name", "section"]);
  assert.equal(T.validateMember({ name: "A", id: "1", section: "1", mobile: "123" }).ok, false, "too few digits");
});

test("userdata.txt: writes and reads back, and reads the 2023 layout with blank lines and Windows line ends", () => {
  const members = T.DEMO_MEMBERS;
  assert.deepEqual(T.parseUserdataText(T.toUserdataText(members)).members, members);
  const old = "Member 1:\r\n\r\nName: Test One\r\n\r\nID: C111111\r\n\r\nSection: 3AM\r\n\r\nMobile Number: 01711111111\r\n\r\n\r\n" +
    "Member 2:\n\nName: Test Two\n\nID: C222222\n\nSection: 3BM\n\nMobile Number: 01822222222\n\n";
  const r = T.parseUserdataText(old);
  assert.equal(r.skipped, 0);
  assert.deepEqual(r.members, [
    { name: "Test One", id: "C111111", section: "3AM", mobile: "01711111111" },
    { name: "Test Two", id: "C222222", section: "3BM", mobile: "01822222222" },
  ]);
  const partial = T.parseUserdataText("Member 1:\nName: Only A Name\n\nMember 2:\nName: B\nID: 2\nSection: 1\nMobile Number: 01900000000\n");
  assert.equal(partial.members.length, 1);
  assert.equal(partial.skipped, 1);
});

test("a saved lock never lasts longer than 30 seconds from now (clock moved back or damaged value)", () => {
  const now = 1_000_000;
  const farFuture = { tries: 3, lockedUntil: now + 3600 * 1000 };
  assert.deepEqual(T.normalizeLockState(farFuture, now), { tries: 3, lockedUntil: now + 30000 });
  let r = T.attempt(farFuture, "Imam", "0000", undefined, now);
  assert.equal(r.result, "locked");
  assert.equal(r.waitSeconds, 30, "not an hour");
  r = T.attempt(r.state, "Imam", "0000", undefined, now + 30001);
  assert.equal(r.result, "ok");
  // Damaged values are treated as no lock instead of breaking the count.
  assert.deepEqual(T.normalizeLockState({ tries: "abc", lockedUntil: "soon" }, now), { tries: 0, lockedUntil: 0 });
  assert.deepEqual(T.normalizeLockState(null, now), { tries: 0, lockedUntil: 0 });
  r = T.attempt({ tries: "2" }, "Imam", "1111", undefined, now);
  assert.equal(r.result, "locked", "a stored count of '2' plus one wrong PIN is 3");
});

test("a damaged saved team list loads as valid members only instead of crashing the page", () => {
  assert.doesNotThrow(() => T.validateMember(null));
  assert.equal(T.validateMember(null).ok, false);
  assert.deepEqual(T.loadMembers({ not: "a list" }), []);
  assert.deepEqual(T.loadMembers("text"), []);
  assert.deepEqual(T.loadMembers(null), []);
  const good = { name: " Test  One ", id: "C1", section: "1", mobile: "0171111111", extra: "dropped" };
  assert.deepEqual(T.loadMembers([null, 5, "x", good, { name: "No ID" }]), [
    { name: "Test One", id: "C1", section: "1", mobile: "0171111111" },
  ]);
});

console.log(`\n${passed} passed${process.exitCode ? ", some failed" : ""}`);
