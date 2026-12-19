/*
 * Team Arceus cipher lab: page logic.
 * Uses window.Ciphers (ciphers.js) and window.Team (team.js). No libraries, no build step.
 * All text from the user or from an imported file is put on the page with textContent, never as HTML.
 */
(function () {
  "use strict";
  const C = window.Ciphers;
  const T = window.Team;
  const $ = (id) => document.getElementById(id);

  // ----- Storage (this browser only) ------------------------------------------
  const KEYS = { pins: "arceusLab.pins", lock: "arceusLab.lock", team: "arceusLab.team", sound: "arceusLab.sound", who: "arceusLab.who" };
  const MAX_MEMBERS = 500;

  function load(store, key, fallback) {
    try {
      const raw = store.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(store, key, value) {
    try { store.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked: the page still works for this visit */ }
  }
  const local = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const session = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();
  const memoryStore = { data: {}, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } };
  const L = local || memoryStore;
  const S = session || memoryStore;

  // ----- Small helpers ------------------------------------------------------------
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (k === "text") node.textContent = v;
      else if (k === "className") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    if (children) for (const c of children) if (c != null) node.append(c);
    return node;
  }

  let toastTimer = 0;
  function toast(text) {
    const t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  async function copyText(text) {
    if (!text) { toast("Nothing to copy yet"); return; }
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied");
    } catch (e) {
      const ta = el("textarea", { readonly: "", style: "position:fixed;opacity:0" });
      ta.value = text;
      document.body.append(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (e2) { ok = false; }
      ta.remove();
      toast(ok ? "Copied" : "Copy didn't work here. Select the text and copy it by hand.");
    }
  }

  function setMsg(node, text, tone) {
    if (!text) { node.hidden = true; node.textContent = ""; return; }
    node.textContent = text;
    node.className = "msg" + (tone ? " " + tone : "");
    node.hidden = false;
  }

  function plural(n, word) { return `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`; }

  // ----- Sound (short tones in place of the old Windows Beep calls) ----------------
  let soundOn = load(L, KEYS.sound, true) !== false;
  let audio = null;
  function tone(freq, start, length) {
    if (!soundOn) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      const t0 = audio.currentTime + start;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.05, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
      osc.connect(gain).connect(audio.destination);
      osc.start(t0);
      osc.stop(t0 + length + 0.02);
    } catch (e) { /* no audio available */ }
  }
  const sounds = {
    granted() { tone(1300, 0, 0.18); tone(1950, 0.16, 0.3); },
    wrong() { tone(330, 0, 0.16); tone(330, 0.22, 0.16); tone(330, 0.44, 0.16); },
  };
  function renderSound() {
    $("soundBtn").setAttribute("aria-pressed", String(soundOn));
    $("soundBtn").textContent = soundOn ? "🔊 Sound on" : "🔇 Sound off";
  }
  $("soundBtn").addEventListener("click", () => { soundOn = !soundOn; save(L, KEYS.sound, soundOn); renderSound(); });
  renderSound();

  // ----- Sign in ------------------------------------------------------------------
  let who = load(S, KEYS.who, null);
  if (who && !T.MEMBERS.includes(who)) who = null;
  let lockTimer = 0;

  function pinRecords() {
    const records = load(L, KEYS.pins, {});
    return records && typeof records === "object" && !Array.isArray(records) ? records : {};
  }

  function renderMembersPick() {
    const box = $("memberPick");
    box.textContent = "";
    T.MEMBERS.forEach((name, i) => {
      box.append(el("label", null, [
        el("input", { type: "radio", name: "member", value: name, ...(i === 0 ? { checked: "" } : {}) }),
        el("span", null, [el("span", { className: "avatar", text: name[0] }), name]),
      ]));
    });
  }

  function selectedMember() {
    const r = document.querySelector('input[name="member"]:checked');
    return r ? r.value : "";
  }

  function showLockCountdown() {
    clearInterval(lockTimer);
    const tick = () => {
      const saved = load(L, KEYS.lock, null);
      const state = T.normalizeLockState(saved, Date.now());
      if (saved && (saved.lockedUntil !== state.lockedUntil || saved.tries !== state.tries)) save(L, KEYS.lock, state);
      const left = Math.ceil(((state.lockedUntil || 0) - Date.now()) / 1000);
      const locked = left > 0;
      $("pinInput").disabled = locked;
      $("unlockBtn").disabled = locked;
      if (locked) {
        setMsg($("lockMsg"), `3 wrong PINs. Try again in ${left} second${left === 1 ? "" : "s"}.`, "bad");
      } else {
        clearInterval(lockTimer);
        if (state.lockedUntil) {
          save(L, KEYS.lock, { tries: 0, lockedUntil: 0 });
          setMsg($("lockMsg"), "You can try again now.", "");
          $("pinInput").focus();
        }
      }
    };
    tick();
    lockTimer = setInterval(tick, 500);
  }

  $("pinInput").addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
  });

  $("lockForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const member = selectedMember();
    const pin = $("pinInput").value;
    const out = T.attempt(load(L, KEYS.lock, {}), member, pin, pinRecords()[member], Date.now());
    save(L, KEYS.lock, out.state);
    const card = $("lockScreen");
    if (out.result === "ok") {
      sounds.granted();
      card.classList.add("granted");
      setMsg($("lockMsg"), "Access granted", "ok");
      setTimeout(() => signIn(member), 380);
      return;
    }
    if (out.result === "invalid") { setMsg($("lockMsg"), out.error, "bad"); $("pinInput").focus(); return; }
    sounds.wrong();
    card.classList.remove("shake");
    void card.offsetWidth;
    card.classList.add("shake");
    $("pinInput").value = "";
    if (out.result === "wrong") {
      setMsg($("lockMsg"), `Wrong PIN. ${out.triesLeft} ${out.triesLeft === 1 ? "try" : "tries"} left before a ${T.LOCK_SECONDS}-second wait.`, "bad");
      $("pinInput").focus();
    } else {
      showLockCountdown();
    }
  });

  function signIn(member) {
    who = member;
    save(S, KEYS.who, who);
    $("lockScreen").classList.remove("granted");
    $("lockScreen").hidden = true;
    $("appScreen").hidden = false;
    $("whoBox").hidden = false;
    $("whoName").textContent = who;
    $("pinFor").textContent = who;
    $("pinInput").value = "";
    setMsg($("lockMsg"), "");
    renderAll();
    const current = document.querySelector('.tab[aria-selected="true"]');
    if (current) current.focus();
  }

  function lock() {
    who = null;
    try { S.removeItem(KEYS.who); } catch (e) { /* ignore */ }
    $("appScreen").hidden = true;
    $("whoBox").hidden = true;
    $("lockScreen").hidden = false;
    // Leave no secret text on screen once locked.
    $("cInput").value = "";
    $("aInput").value = "";
    $("pinForm").reset();
    setMsg($("pinMsg"), "");
    renderAll();
    showLockCountdown();
    $("pinInput").focus();
  }
  $("lockBtn").addEventListener("click", lock);

  // ----- Tabs -----------------------------------------------------------------------
  const tabs = Array.from(document.querySelectorAll(".tab"));
  function selectTab(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); selectTab(next, true); }
    });
  });

  // ----- Caesar --------------------------------------------------------------------
  const SAMPLE = "Meet me at the library after class tomorrow";
  const cMode = () => document.querySelector('input[name="cMode"]:checked').value;
  let lastBest = null;

  function setCMode(mode) {
    document.querySelector(`input[name="cMode"][value="${mode}"]`).checked = true;
  }

  function renderAlpha(shift, usedPlain) {
    const box = $("cAlpha");
    box.textContent = "";
    for (let i = 0; i < 26; i++) {
      const p = C.ALPHABET[i];
      const c = C.ALPHABET[(i + shift) % 26];
      box.append(el("div", { className: "cell" + (usedPlain.has(p) ? " used" : "") }, [
        el("span", { className: "p", text: p }), el("span", { className: "arrow", text: "▼" }), el("span", { className: "c", text: c }),
      ]));
    }
  }

  function renderCaesar() {
    const mode = cMode();
    const input = $("cInput").value;
    $("cCount").textContent = plural(input.length, "character");
    $("cKeyField").hidden = mode === "brute";
    $("cBruteCard").hidden = mode !== "brute";
    $("cInputLabel").textContent = mode === "encrypt" ? "Message" : "Secret message";

    let shift = 0;
    let output = "";
    let plainText = "";
    if (mode === "brute") {
      const result = C.bruteForce(input);
      lastBest = result.best;
      const body = $("cBruteBody");
      body.textContent = "";
      if (input.trim() && result.best !== null) {
        const top = Math.max(...result.rows.map((r) => r.score), 0.001);
        for (const row of result.rows) {
          const meter = el("span", { className: "meter", role: "img", "aria-label": `${Math.round((row.score / top) * 100)} out of 100` }, [el("i", { style: `width:${Math.round((row.score / top) * 100)}%` })]);
          const useBtn = el("button", { type: "button", className: "btn small", text: "Use this key", onclick: () => { setCMode("decrypt"); $("cKey").value = String(row.key); renderCaesar(); $("cKey").focus(); } });
          body.append(el("tr", { className: row.key === result.best ? "best" : "" }, [
            el("td", { className: "key", text: String(row.key) }),
            el("td", { className: "text", title: row.text, text: row.text }),
            el("td", null, [meter]),
            el("td", null, [useBtn]),
          ]));
        }
        output = C.caesarDecrypt(input, result.best);
        plainText = output;
        $("cOutTitle").textContent = `Best guess: key ${result.best}`;
        $("cOutNote").textContent = "Check it reads right. If not, pick another row below.";
        $("cWheelNote").textContent = `Key ${result.best}: each letter in the top row became the one under it.`;
        shift = result.best;
      } else {
        $("cOutTitle").textContent = "Best guess";
        $("cOutNote").textContent = input.trim() ? "There are no letters to shift in this message." : "";
        $("cWheelNote").textContent = "";
        output = input.trim() ? input : "";
        plainText = "";
      }
      setKeyError("");
    } else {
      const v = C.validateKey($("cKey").value);
      setKeyError(v.ok ? "" : v.error);
      if (v.ok) {
        shift = v.shift;
        output = mode === "encrypt" ? C.caesarEncrypt(input, v.value) : C.caesarDecrypt(input, v.value);
        plainText = mode === "encrypt" ? input : output;
        const same = v.value !== v.shift ? ` (works the same as key ${v.shift})` : "";
        $("cOutTitle").textContent = mode === "encrypt" ? "Encrypted message" : "Decrypted message";
        $("cOutNote").textContent = `Key ${v.value}${same}`;
        $("cWheelNote").textContent = mode === "encrypt"
          ? `Encrypting with key ${v.value}: each letter in the top row becomes the one under it.`
          : `Decrypting with key ${v.value}: each letter in the bottom row goes back to the one above it.`;
      } else {
        output = "";
        $("cOutNote").textContent = "";
      }
    }
    $("cOutput").textContent = output;
    const used = new Set((plainText.toUpperCase().match(/[A-Z]/g) || []));
    renderAlpha(shift, used);
    $("cAlphaText").textContent = used.size
      ? `Highlighted: the ${plural(used.size, "letter")} in your message. Digits, spaces and punctuation stay as they are; capitals stay capitals.`
      : "Digits, spaces and punctuation stay as they are; capitals stay capitals.";
  }

  function setKeyError(text) {
    $("cKeyError").textContent = text;
    $("cKeyError").hidden = !text;
    $("cKey").setAttribute("aria-invalid", text ? "true" : "false");
  }

  function nudgeKey(delta) {
    const v = C.validateKey($("cKey").value);
    const base = v.ok ? v.value : 0;
    $("cKey").value = String(Math.max(C.KEY_MIN, Math.min(C.KEY_MAX, base + delta)));
    renderCaesar();
  }

  document.querySelectorAll('input[name="cMode"]').forEach((r) => r.addEventListener("change", renderCaesar));
  $("cInput").addEventListener("input", renderCaesar);
  $("cKey").addEventListener("input", renderCaesar);
  $("cKeyDown").addEventListener("click", () => nudgeKey(-1));
  $("cKeyUp").addEventListener("click", () => nudgeKey(1));
  $("cClear").addEventListener("click", () => { $("cInput").value = ""; renderCaesar(); $("cInput").focus(); });
  $("cSample").addEventListener("click", () => {
    const mode = cMode();
    if (mode === "encrypt") { $("cInput").value = SAMPLE; $("cKey").value = "3"; }
    else if (mode === "decrypt") { $("cInput").value = C.caesarEncrypt(SAMPLE, 7); $("cKey").value = "7"; }
    else $("cInput").value = C.caesarEncrypt(SAMPLE, 11);
    renderCaesar();
  });
  $("cCopy").addEventListener("click", () => copyText($("cOutput").textContent));
  $("cSwap").addEventListener("click", () => {
    const out = $("cOutput").textContent;
    if (!out) { toast("Nothing to move yet"); return; }
    const mode = cMode();
    if (mode === "encrypt") setCMode("decrypt");
    else if (mode === "decrypt") setCMode("encrypt");
    else { setCMode("encrypt"); if (lastBest) $("cKey").value = String(lastBest); }
    $("cInput").value = out;
    renderCaesar();
    flash("cOutput");
  });

  function flash(id) {
    const node = $(id);
    node.classList.remove("flash");
    void node.offsetWidth;
    node.classList.add("flash");
  }

  // ----- Arceus --------------------------------------------------------------------
  const A_SAMPLE = "Team Arceus meets at 5 pm, room 302!";
  const STEP_ROWS = 80;
  const aMode = () => document.querySelector('input[name="aMode"]:checked').value;

  function codeLabel(code) {
    if (code === 32) return "32 (space)";
    if (code < 32 || code === 127) return `${code} (control)`;
    if (code > 127) return `${code} (not ASCII)`;
    return String(code);
  }
  function showChar(ch) {
    if (ch === " ") return "␠";
    if (ch === "\n") return "↵";
    if (ch === "\t") return "⇥";
    return ch;
  }

  function renderArceus() {
    const mode = aMode();
    const input = $("aInput").value;
    const steps = C.arceusSteps(input, mode);
    const output = steps.map((s) => s.to).join("");
    $("aInputLabel").textContent = mode === "encrypt" ? "Message" : "Secret message";
    $("aOutTitle").textContent = mode === "encrypt" ? "Encrypted message" : "Decrypted message";
    $("aCount").textContent = plural(steps.length, "character");
    $("aOutput").textContent = output;

    const broken = steps.filter((s) => s.oldBroken).length;
    const note = $("aOutNote");
    note.textContent = broken
      ? `The 2023 version would have broken ${plural(broken, "character")} here.`
      : "";
    note.style.color = broken ? "var(--warn)" : "";

    const body = $("aStepBody");
    body.textContent = "";
    for (const s of steps.slice(0, STEP_ROWS)) {
      const sign = mode === "decrypt" ? "−" : "+";
      const notes = [];
      if (s.skipped) notes.push(document.createTextNode("Left as it is: not a printable ASCII character."));
      else {
        if (s.wrapped) notes.push(el("span", { className: "tag wrap", text: "wrapped" }), document.createTextNode(mode === "decrypt" ? "Went below space, so it came round from ~. " : "Went past ~, so it came round from space. "));
        if (s.oldBroken) notes.push(el("span", { className: "tag old", text: "2023 bug" }), document.createTextNode(`The old program gave code ${codeLabel(s.oldCode)}, which can't be copied back in.`));
      }
      body.append(el("tr", { className: (s.position % 2 === 0 ? "even" : "odd") + (s.skipped ? " skip" : "") }, [
        el("td", { text: String(s.position + 1) }),
        el("td", null, [el("span", { className: "ch", text: showChar(s.from) })]),
        el("td", { text: codeLabel(s.fromCode) }),
        el("td", { className: "move", text: s.skipped ? "none" : `${sign}${s.shift}` }),
        el("td", { text: codeLabel(s.toCode) }),
        el("td", null, [el("span", { className: "ch to", text: showChar(s.to) })]),
        el("td", { className: "note" }, notes),
      ]));
    }
    $("aStepNote").textContent = !steps.length
      ? "Type a message to see each character move."
      : steps.length > STEP_ROWS
        ? `Showing the first ${STEP_ROWS} of ${plural(steps.length, "character")}. Positions count from 1 here, so odd positions get +4.`
        : "Positions count from 1 here, so odd positions get +4 and even positions get +9.";
  }

  document.querySelectorAll('input[name="aMode"]').forEach((r) => r.addEventListener("change", renderArceus));
  $("aInput").addEventListener("input", renderArceus);
  $("aClear").addEventListener("click", () => { $("aInput").value = ""; renderArceus(); $("aInput").focus(); });
  $("aSample").addEventListener("click", () => {
    $("aInput").value = aMode() === "encrypt" ? A_SAMPLE : C.arceusEncrypt(A_SAMPLE);
    renderArceus();
  });
  $("aCopy").addEventListener("click", () => copyText($("aOutput").textContent));
  $("aSwap").addEventListener("click", () => {
    const out = $("aOutput").textContent;
    if (!out) { toast("Nothing to move yet"); return; }
    document.querySelector(`input[name="aMode"][value="${aMode() === "encrypt" ? "decrypt" : "encrypt"}"]`).checked = true;
    $("aInput").value = out;
    renderArceus();
    flash("aOutput");
  });

  // ----- Team data (the old Add User Data / Read User Data) ----------------------
  let team = T.loadMembers(load(L, KEYS.team, []));
  let editing = -1;
  const FIELDS = [["name", "mName"], ["id", "mId"], ["section", "mSection"], ["mobile", "mMobile"]];

  function saveTeam() { save(L, KEYS.team, team); }

  function renderTeam() {
    const list = $("teamList");
    list.textContent = "";
    $("teamCount").textContent = team.length ? plural(team.length, "member") : "No members yet";
    $("teamExport").disabled = !team.length;
    $("teamClear").disabled = !team.length;
    if (!team.length) {
      list.append(el("li", { className: "empty", text: "No members yet. Add one with the form, add the demo members, or import a userdata.txt file." }));
      return;
    }
    team.forEach((m, i) => {
      list.append(el("li", null, [
        el("span", { className: "m-name", text: m.name }),
        el("span", { className: "m-meta" }, [
          el("span", { text: `ID ${m.id}` }), el("span", { text: `Section ${m.section}` }), el("span", { text: `Mobile ${m.mobile}` }),
        ]),
        el("span", { className: "m-actions" }, [
          el("button", { type: "button", className: "btn small", text: "Edit", "aria-label": `Edit ${m.name}`, onclick: () => startEdit(i) }),
          el("button", { type: "button", className: "btn small danger", text: "Remove", "aria-label": `Remove ${m.name}`, onclick: () => removeMember(i) }),
        ]),
      ]));
    });
  }

  function showFieldErrors(errors) {
    for (const [field, id] of FIELDS) {
      const msg = errors[field] || "";
      $(id + "Err").textContent = msg;
      $(id + "Err").hidden = !msg;
      $(id).setAttribute("aria-invalid", msg ? "true" : "false");
    }
  }

  function resetForm() {
    editing = -1;
    $("memberForm").reset();
    showFieldErrors({});
    $("memberFormTitle").textContent = "Add a team member";
    $("memberSave").textContent = "Add member";
    $("memberCancel").hidden = true;
  }

  function startEdit(i) {
    editing = i;
    for (const [field, id] of FIELDS) $(id).value = team[i][field];
    showFieldErrors({});
    $("memberFormTitle").textContent = `Edit member ${i + 1}`;
    $("memberSave").textContent = "Save changes";
    $("memberCancel").hidden = false;
    $("mName").focus();
  }

  function removeMember(i) {
    const name = team[i].name;
    if (!window.confirm(`Remove ${name} from the team list?`)) return;
    team.splice(i, 1);
    if (editing === i) resetForm(); else if (editing > i) editing--;
    saveTeam();
    renderTeam();
    toast(`Removed ${name}`);
  }

  $("memberForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = {};
    for (const [field, id] of FIELDS) input[field] = $(id).value;
    const v = T.validateMember(input);
    if (!v.ok) {
      showFieldErrors(v.errors);
      const first = FIELDS.find(([f]) => v.errors[f]);
      $(first[1]).focus();
      return;
    }
    if (editing >= 0) {
      team[editing] = v.value;
      toast(`Saved ${v.value.name}`);
    } else {
      if (team.length >= MAX_MEMBERS) { setMsg($("teamMsg"), `The list holds up to ${MAX_MEMBERS} members.`, "bad"); return; }
      team.push(v.value);
      toast(`Added ${v.value.name}`);
    }
    saveTeam();
    resetForm();
    renderTeam();
    $("mName").focus();
  });
  $("memberCancel").addEventListener("click", resetForm);

  $("teamDemo").addEventListener("click", () => {
    const ids = new Set(team.map((m) => m.id));
    const add = T.DEMO_MEMBERS.filter((m) => !ids.has(m.id)).slice(0, MAX_MEMBERS - team.length);
    team.push(...add.map((m) => ({ ...m })));
    saveTeam();
    renderTeam();
    setMsg($("teamMsg"), add.length ? `Added ${plural(add.length, "made-up demo member")}.` : "The demo members are already in the list.", "ok");
  });

  $("teamImport").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 1024 * 1024) { setMsg($("teamMsg"), "That file is over 1 MB, which is too big for a team list.", "bad"); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const { members, skipped } = T.parseUserdataText(String(reader.result));
      const room = MAX_MEMBERS - team.length;
      const add = members.slice(0, room);
      team.push(...add);
      saveTeam();
      renderTeam();
      let text = add.length ? `Added ${plural(add.length, "member")} from ${file.name}.` : `No complete members found in ${file.name}.`;
      if (skipped) text += ` Skipped ${skipped} ${skipped === 1 ? "entry" : "entries"} with missing or invalid fields.`;
      if (members.length > add.length) text += ` ${members.length - add.length} didn't fit (limit ${MAX_MEMBERS}).`;
      setMsg($("teamMsg"), text, add.length ? "ok" : "warn");
    };
    reader.onerror = () => setMsg($("teamMsg"), "That file couldn't be read.", "bad");
    reader.readAsText(file);
  });

  $("teamExport").addEventListener("click", () => {
    if (!team.length) return;
    const blob = new Blob([T.toUserdataText(team)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: "userdata.txt" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $("teamClear").addEventListener("click", () => {
    if (!team.length || !window.confirm(`Remove all ${plural(team.length, "member")} from this browser?`)) return;
    team = [];
    saveTeam();
    resetForm();
    renderTeam();
    setMsg($("teamMsg"), "The team list is empty.", "");
  });

  // ----- Settings --------------------------------------------------------------------
  function randomHex(bytes) {
    const a = new Uint8Array(bytes);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  for (const id of ["pinOld", "pinNew", "pinNew2"]) {
    $(id).addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); });
  }

  $("pinForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!who) return;
    const records = pinRecords();
    const oldPin = $("pinOld").value;
    const newPin = $("pinNew").value;
    if (!T.checkPin(who, oldPin, records[who])) { setMsg($("pinMsg"), "The current PIN isn't right.", "bad"); $("pinOld").focus(); return; }
    const v = T.validatePin(newPin);
    if (!v.ok) { setMsg($("pinMsg"), v.error, "bad"); $("pinNew").focus(); return; }
    if (newPin !== $("pinNew2").value) { setMsg($("pinMsg"), "The two new PINs don't match.", "bad"); $("pinNew2").focus(); return; }
    if (newPin === oldPin) { setMsg($("pinMsg"), "Choose a PIN different from the current one.", "bad"); $("pinNew").focus(); return; }
    records[who] = T.makePinRecord(who, newPin, randomHex(16));
    save(L, KEYS.pins, records);
    $("pinForm").reset();
    setMsg($("pinMsg"), `Saved. ${who}'s PIN on this browser is now the new one.`, "ok");
  });

  $("wipeBtn").addEventListener("click", () => {
    if (!window.confirm("Clear the team list, every PIN and the sound setting from this browser?")) return;
    for (const k of Object.values(KEYS)) { try { L.removeItem(k); S.removeItem(k); } catch (e) { /* ignore */ } }
    team = [];
    soundOn = true;
    renderSound();
    resetForm();
    setMsg($("pinMsg"), "");
    setMsg($("teamMsg"), "");
    lock();
    setMsg($("lockMsg"), "Everything was cleared. Every PIN is 0000 again.", "ok");
  });

  // ----- Start ---------------------------------------------------------------------
  function renderAll() {
    renderCaesar();
    renderArceus();
    renderTeam();
  }

  renderMembersPick();
  if (who) signIn(who);
  else { renderAll(); showLockCountdown(); }
})();
