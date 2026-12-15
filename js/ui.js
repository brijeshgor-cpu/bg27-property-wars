/* BG27 Property Wars: interface and game loop. */
{
  const BG = window.BG, E = BG.E, AI = BG.AI;
  const { GROUPS, ACTIONS, CARDS } = BG;
  const C = (id) => CARDS[id];
  const $ = (sel) => document.querySelector(sel);
  const ME = 0;
  const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("bg27." + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("bg27." + k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem("bg27." + k); } catch (e) {} },
  };

  // Opponents come from AI.STYLES: ten personalities, each with its own name and play style; a game never repeats a style.
  const STY = (p) => (p && p.style && AI.STYLES[p.style]) || null;
  const MAX_AI = 3;
  const COLORS = ["#FF5A5F", "#4FC3F7", "#FFC145", "#3DDC97", "#B18CFF"];
  const LEVEL_NAME = { easy: "Easy", normal: "Normal", shark: "Shark" };

  let S = null, timer = null, seenHand = new Set(), lastTurnShown = -1, turnStart = false, handRect = null;
  let sound = store.get("sound", true);

  // ---------- sound (tiny WebAudio blips) ----------
  let ac = null;
  function beep(kind) {
    if (!sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { play: [520, 0.05], cash: [880, 0.09], pay: [220, 0.12], turn: [660, 0.07], block: [300, 0.1], win: [990, 0.25] }[kind] || [440, 0.05];
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = kind === "pay" ? "triangle" : "sine"; o.frequency.value = notes[0];
      g.gain.setValueAtTime(0.0001, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.08, ac.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + notes[1] + 0.12);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + notes[1] + 0.15);
      if (kind === "win") setTimeout(() => beep("cash"), 160);
    } catch (e) {}
  }

  // ---------- glyphs for action cards ----------
  const GLYPH = {
    objection: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>',
    gazump: '<path d="M4 12h12M12 7l5 5-5 5"/><path d="M20 5v14"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    compulsory: '<path d="M4 20h16M6 20V9l6-4 6 4v11"/><path d="M10 20v-5h4v5"/><path d="M3 4l3 3"/>',
    debt: '<circle cx="12" cy="12" r="8"/><path d="M14.5 9a2.5 2.5 0 0 0-5 0c0 3 0 4-1.5 6h7M9 12.5h4"/>',
    service: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c.8-3 2.6-4.5 5-4.5s4.2 1.5 5 4.5M11 19c.8-3 2.6-4.5 5-4.5s4.2 1.5 5 4.5"/>',
    rentAll: '<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>',
    rentOne: '<path d="M4 11l8-6 8 6v9H4z"/><circle cx="12" cy="14" r="2"/>',
    review: '<path d="M5 7l5 10M10 7L5 17M14 9a2.5 2.5 0 1 1 4.5 1.5L14 17h5"/>',
    loan: '<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12M17 10v6M14 13h6"/>',
    approval: '<circle cx="12" cy="10" r="6"/><path d="M9.5 10l2 2 3.5-3.5M8 15l-2 6 6-2 6 2-2-6"/>',
    penthouse: '<path d="M8 21V9l4-5 4 5v12M5 21h14M11 12h2M11 16h2"/>',
  };

  // ---------- card markup ----------
  function cardHTML(id, o = {}) {
    const c = C(id);
    const tag = o.div ? "div" : "button";
    const cls = ["card", o.sm ? "sm" : "", o.sel ? "sel" : "", o.off ? "off" : "", o.isNew ? "new" : ""];
    const st = (v) => { const all = [v, o.style].filter(Boolean).join(";"); return all ? ` style="${all}"` : ""; };
    const attr = `data-id="${id}"` + (o.attr || "");
    if (c.kind === "money") {
      return `<${tag} class="${cls.join(" ")} money m${c.value}" ${attr}${st()} aria-label="${c.name} money"><div class="big">£${c.value}m</div><div class="cg">Cash</div></${tag}>`;
    }
    if (c.kind === "prop" || c.kind === "wild") {
      let band, gname, rents = "", tint = "", sv = "";
      if (c.kind === "prop") {
        const g = GROUPS[c.group];
        tint = " prop"; sv = `--g:${g.color}`;
        band = `<div class="band"><span>${g.code}</span><span class="val">£${c.value}m</span></div>`;
        gname = g.name;
        rents = `<div class="rents">${g.rents.map((r, i) => `<span>${i + 1}${i + 1 === g.size ? " ✓" : ""}<b>£${r}m</b></span>`).join("")}</div>`;
      } else if (c.any) {
        tint = " anyw";
        band = `<div class="band"><span>ANY</span><span class="val">£0m</span></div>`;
        gname = "Wildcard · any group";
        rents = `<div class="rents"><span>No cash value</span></div>`;
      } else {
        const a = GROUPS[c.groups[0]], b = GROUPS[c.groups[1]];
        tint = " wild"; sv = `--g:${a.color};--g2:${b.color}`;
        band = `<div class="band"><span>${a.code}</span><span class="val">£${c.value}m</span><span>${b.code}</span></div>`;
        gname = "Wildcard";
        rents = `<div class="rents"><span>${a.name}</span><span>${b.name}</span></div>`;
      }
      return `<${tag} class="${cls.join(" ")}${tint}" ${attr}${st(sv)} aria-label="${esc(c.name)}">${band}<div class="cn">${esc(c.name)}</div><div class="cg">${gname}</div>${rents}</${tag}>`;
    }
    const a = ACTIONS[c.act];
    const two = a.rent === "all" ? [GROUPS[a.band[0]], GROUPS[a.band[1]]] : null;
    const aband = two ? `<div class="band"><span>${two[0].code}</span><span class="val">£${c.value}m</span><span>${two[1].code}</span></div>`
      : `<div class="band"><span></span><span class="val">£${c.value}m</span></div>`;
    return `<${tag} class="${cls.join(" ")} action k-${c.act}${a.rent ? " k-rent" : ""}${two ? " k-rent2" : ""}" ${attr}${st(two ? `--g:${two[0].color};--g2:${two[1].color}` : "")} aria-label="${esc(c.name)}">${aband}` +
      `<div class="glyph"><svg viewBox="0 0 24 24">${GLYPH[c.act] || (a.rent === "all" ? GLYPH.rentAll : "")}</svg></div><div class="cn">${esc(c.name)}</div><div class="cs">${esc(a.short)}</div></${tag}>`;
  }

  // ---------- rendering ----------
  const pcol = (pid) => COLORS[pid % COLORS.length];
  const setHTML = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } };
  const isResponding = (pid) => S.winner == null && S.prompt && S.prompt.player === pid && S.turn !== pid;
  const who = (pid) => (pid === ME ? "You" : esc(S.players[pid].name));
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // The stage shows a display log, changed only on the animation timeline, so it never runs ahead of what you've seen.
  // DL = { pid, drew, steps: [{ card, verb, detail, targets, cost, res: [{ c, t }] }], cur, hide }
  let DL = null, PREV = null, LAST = {}, paused = false;
  // Payment receipt: RC collects what you hand over for one debt; rcOpen holds the AI until you've read it.
  let RC = null, rcOpen = false, lastPlayEv = null;
  const shownTurn = () => (S.winner != null ? S.winner : DL ? DL.pid : S.turn);
  const aiPending = () => S && S.winner == null && (S.prompt ? S.prompt.player !== ME : S.turn !== ME);

  function setBars(p) {
    return p.sets.map((set) => {
      const g = GROUPS[set.group], n = Math.min(set.cards.length, g.size);
      return `<span class="sb" style="--g:${g.color}" title="${g.name} ${n}/${g.size}">${Array.from({ length: g.size }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
    }).join("");
  }
  // ---------- danger warnings ----------
  // How close a player is to winning: developments and cash still needed, and sets one card from complete.
  // Red: about to win (no developments left to get and £6m or less, or one development left and already £20m, or one
  // development a card away and £4m or less). Amber: one development or £10m away, or one condition already met.
  function danger(p) {
    const dev = E.devCount(p), cash = E.cashTotal(p), done = E.completeGroups(p);
    const dn = Math.max(0, BG.WIN_SETS - dev), cn = Math.max(0, BG.WIN_CASH - cash);
    const near = p.sets.filter((x) => !E.isComplete(x) && !done.has(x.group) && x.cards.length >= GROUPS[x.group].size - 1).length;
    let lv = "";
    if ((dn === 0 && cn <= 6) || (dn === 1 && cn === 0) || (dn === 1 && near > 0 && cn <= 4)) lv = "r";
    else if ((dn <= 1 && cn <= 10) || dn === 0 || cn === 0) lv = "a";
    const short = dn && cn ? `${dn} dev + £${cn}m` : dn ? `${dn} dev to win` : `£${cn}m to win`;
    const need = [dn ? plural(dn, "development") : "", cn ? `£${cn}m more cash` : ""].filter(Boolean).join(" and ");
    const nearTxt = dn && near ? ` (${near === 1 ? "one set is" : near + " sets are"} a card from complete)` : "";
    return { lv, dn, cn, near, short, long: `${esc(p.name)} needs ${need} to win${nearTxt}.` };
  }
  // What in your hand could slow them down.
  function counters(p, d) {
    const hand = meP().hand.map((id) => C(id)).filter((c) => c.kind === "action" && (c.act === "objection" || E.actionPlayable(S, ME, c.act))), has = (a) => hand.find((c) => c.act === a);
    const out = [];
    if (d.dn < BG.WIN_SETS && has("compulsory")) out.push(`<b>${esc(has("compulsory").name)}</b> takes one of their developments`);
    if (d.near && (has("gazump") || has("swap"))) out.push(`<b>${esc((has("gazump") || has("swap")).name)}</b> takes a card from the set they're about to finish`);
    if (d.cn <= 10 && E.bankTotal(p) > 0) {
      if (has("debt")) out.push(`<b>${esc(has("debt").name)}</b> takes £5m from their bank`);
      const rent = hand.find((c) => ACTIONS[c.act].rent);
      if (rent) out.push(`<b>${esc(rent.name)}</b> makes them pay from their bank`);
    }
    if (has("objection")) out.push(`keep <b>${esc(has("objection").name)}</b> to block their next attack`);
    return out;
  }
  const DG_SEEN = {};
  function dangerAlerts() {
    S.players.slice(1).forEach((p) => {
      const d = danger(p), was = DG_SEEN[p.id];
      if (d.lv === "r" && was !== "r" && S.winner == null) { toast(`Watch out: ${p.name} is close to winning (${d.short.replace(" to win", "")})`, "bad"); pulse(p.id, "hit"); }
      DG_SEEN[p.id] = d.lv;
    });
  }
  function oppHTML(p) {
    const active = S.winner == null && shownTurn() === p.id, resp = isResponding(p.id);
    return `<button class="opp ${active ? "active" : ""} ${resp ? "responding" : ""}" data-seat="${p.id}" data-opp="${p.id}" style="--pc:${pcol(p.id)}">
      <div class="o1"><span class="av">${esc(p.name[0])}</span><b>${esc(p.name)}</b><span class="ol ${resp ? "dec" : ""}">${active ? "Playing" : resp ? "Deciding" : (STY(p) ? STY(p).title.replace(/^The /, "") : LEVEL_NAME[p.level])}</span></div>
      <div class="o2"><span class="oc"><b>£${E.cashTotal(p)}m</b> <i>cash</i></span><span><b>${E.devCount(p)}</b>/3 <i>dev</i></span><span class="oh" title="${plural(p.hand.length, "card")} in hand, not yet played"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="11" height="15" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12"/></svg><b>${p.hand.length}</b><i> in hand</i></span></div>
      <div class="sbars">${setBars(p)}</div>${(() => { const d = danger(p); return d.lv && S.winner == null ? `<div class="dg ${d.lv}" title="${d.long}"><svg viewBox="0 0 24 24"><path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/></svg>${d.short}</div>` : ""; })()}</button>`;
  }
  function goalsHTML() {
    const me = S.players[ME], dev = E.devCount(me), bank = E.bankTotal(me), cash = E.cashTotal(me);
    return `<button class="goal" id="gDev"><div class="gt"><span>Developments</span><b>${dev}<small> / 3</small></b></div><div class="dots">${[0, 1, 2].map((i) => `<i class="${i < dev ? "on" : ""}"></i>`).join("")}</div></button>
      <button class="goal" id="gBank"><div class="gt"><span>Cash${bank > cash ? ` <small>· bank £${bank}m</small>` : ""}</span><b>£${cash}m<small> / £20m</small></b></div><div class="bar"><i style="width:${Math.min(100, (cash / BG.WIN_CASH) * 100)}%"></i></div></button>`;
  }
  // Phones: grow the hand cards (and use two rows when that's bigger) to fill the space between your table and the
  // bottom of the screen. The play panel holds its tallest size so far, so cards don't resize as plays come and go.
  let fitQ = 0, stageMax = 0;
  function fitHand() {
    cancelAnimationFrame(fitQ);
    fitQ = requestAnimationFrame(() => {
      const hand = $("#hand"), hb = $("#handbar"), sets = $("#mySets"), stage = $("#stage");
      if (!hand || !S || $("#game").classList.contains("hidden")) return;
      const cards = [...hand.children].filter((c) => c.classList.contains("card"));
      const phone = innerWidth <= 760;
      if (!phone) { stage.style.minHeight = ""; hand.style.removeProperty("--hz"); hand.classList.remove("rows2", "fit"); return; }
      // The panel keeps its tallest size so far, so nothing below it moves mid-turn.
      stage.style.minHeight = ""; stageMax = Math.max(stageMax, stage.offsetHeight, 200); stage.style.minHeight = stageMax + "px";
      if (!cards.length) return;
      hand.classList.remove("fit", "rows2"); // measure at normal size (no paint happens in between)
      const cw = cards[0].offsetWidth, ch = cards[0].offsetHeight;
      const top = sets.getBoundingClientRect().bottom + scrollY;
      const rest = hb.offsetHeight - hand.offsetHeight; // handbar without the cards
      const H = innerHeight - top - rest - 14, W = hand.clientWidth, gap = 8;
      let best = { z: 1, rows: 1 };
      for (const rows of [1, 2]) {
        const per = Math.ceil(cards.length / rows);
        if (rows === 2 && cards.length < 4) continue;
        const z = Math.min((W - (per - 1) * gap) / (per * cw), (H - (rows - 1) * gap) / (rows * ch), 1.8);
        if (z > best.z + 0.05) best = { z, rows };
      }
      // One scrolling row of bigger cards, as long as about 3½ cards stay in view.
      const zs = Math.min(H / ch, W / (3.5 * cw + 3 * gap), 1.8);
      if (cards.length > 3 && zs > best.z + 0.05) best = { z: zs, rows: 1 };
      const z = Math.floor(best.z * 100) / 100;
      hand.classList.toggle("fit", z > 1);
      hand.classList.toggle("rows2", z > 1 && best.rows === 2);
      if (z > 1) hand.style.setProperty("--hz", z); else hand.style.removeProperty("--hz");
    });
  }
  addEventListener("resize", () => { stageMax = 0; fitHand(); });
  function render() {
    if (!S) return;
    const mine = S.turn === ME, sh = shownTurn();
    let pid = sh, text;
    if (S.winner != null) text = `<b>${S.winner === ME ? "You win" : esc(S.players[S.winner].name) + " wins"}</b>`;
    else if (S.prompt && S.prompt.player === ME) { pid = ME; text = "<b>Your response</b>"; }
    else if (S.prompt && S.prompt.player !== S.turn) { pid = S.prompt.player; text = `<b>${esc(S.players[pid].name)} is deciding</b>`; }
    else if (sh === ME) text = `<b>Your turn</b><small>round ${S.round}</small>`;
    else text = `<b>${esc(S.players[sh].name)}'s turn</b><small>round ${S.round}</small>`;
    setHTML($("#turnInfo"), `<span class="tpill" style="--pc:${pcol(pid)}"><span class="av">${esc(S.players[pid].name[0])}</span>${text}</span>`);

    const opps = $("#opps");
    opps.style.setProperty("--n", S.players.length - 1);
    setHTML(opps, S.players.slice(1).map(oppHTML).join(""));
    setHTML($("#goals"), goalsHTML());
    const me = S.players[ME];
    setHTML($("#mySets"), me.sets.length ? me.sets.map((set) => setTile(set)).join("") : `<div class="empty">No properties yet. Place property cards from your hand.</div>`);

    const used = mine ? S.plays : 0;
    $("#handbar").classList.toggle("myturn", mine && S.winner == null);
    setHTML($("#plays"), mine && S.winner == null ? [0, 1, 2].map((i) => `<i class="${i < used ? "used" : ""}"></i>`).join("") + `<span>&nbsp;${BG.PLAYS - used} ${BG.PLAYS - used === 1 ? "play" : "plays"} left</span>` : `<span>Your hand · ${me.hand.length}</span>`);
    setHTML($("#hint"), hint());
    dangerAlerts();
    fitHand();
    const pb = $("#btnPause"); pb.classList.toggle("on", paused); pb.setAttribute("aria-label", paused ? "Paused: tap to resume" : "Pause");
    $("#btnEnd").disabled = !(mine && !S.prompt && !S.action && S.winner == null);
    $("#btnEnd").classList.toggle("primary", mine && !S.prompt);

    const canAct = E.canAct(S, ME);
    let k = 0;
    setHTML($("#hand"), me.hand.map((id) => {
      const fresh = !seenHand.has(id);
      return cardHTML(id, { off: !mine || (!canAct && S.prompt == null), isNew: fresh, style: fresh ? `--i:${k++}` : "" });
    }).join(""));
    seenHand = new Set(me.hand);
    drawStage();
  }
  function setTile(set, owner = ME, attr = "") {
    const g = GROUPS[set.group], full = E.isComplete(set), n = Math.min(set.cards.length, g.size);
    const ups = [set.approval != null ? "Approval" : "", set.penthouse != null ? "Penthouse" : ""].filter(Boolean).join(" · ");
    return `<button class="set ${full ? "full" : ""}" style="--g:${g.color}" data-sid="${set.sid}" data-owner="${owner}"${attr}>
      <div class="sh"><span>${g.name}</span><span class="rent">£${E.rentOf(set)}m</span></div>
      <div class="prog">${Array.from({ length: g.size }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</div>
      <div class="cards">${set.cards.map((id) => esc(C(id).name)).join(", ")}</div>
      ${ups ? `<div class="ups">${ups}</div>` : ""}</button>`;
  }
  function hint() {
    if (S.winner != null) return "";
    if (S.prompt && S.prompt.player !== ME) return `${esc(S.players[S.prompt.player].name)} is deciding…`;
    if (S.turn !== ME) return paused ? "Paused. Tap Next to see the next play." : "Follow each play in the panel above.";
    if (S.prompt || S.action) return "Resolving…";
    if (S.plays >= BG.PLAYS) return S.players[ME].hand.length > BG.HAND_LIMIT ? "No plays left. You'll discard down to 7." : "No plays left. End your turn.";
    return "Tap a card to bank it, place it or play it.";
  }

  // ---------- the stage ----------
  // Names in the engine's text become "you" and "your" when they mean you.
  function forMe(t, targets) {
    if (!t) return "";
    t = esc(t);
    if (targets && targets.includes(ME)) {
      const n = esc(S.players[ME].name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      t = t.replace(new RegExp(`\\b${n}&#39;s\\b`, "g"), "your").replace(new RegExp(`\\b${n}\\b`, "g"), "you");
    }
    return t;
  }
  function headline(pid, s) {
    const c = C(s.card), n = `<em>${who(pid)}</em>`;
    if (s.verb === "Banked") return c.kind === "money" ? `${n} banked £${c.value}m` : `${n} banked ${esc(c.name)} as £${c.value}m`;
    if (s.verb === "Placed") return `${n} placed ${esc(c.name)}`;
    if (s.verb === "Moved") return `${n} moved ${esc(c.name)}`;
    return `${n} played ${esc(c.name)}`;
  }
  function detailOf(s) {
    const c = C(s.card);
    if (s.verb === "Banked") return c.kind === "money" ? "Cash: counts towards the £20m" : "Banked actions pay debts but aren't cash";
    if (s.verb === "Placed") return esc(s.detail || "");
    let d = forMe(s.detail, s.targets);
    if (s.verb === "Played") d = d.replace(/^Drew 2 cards$/, "Draws 2 more cards").replace(/^\(£(\d+)m each\)$/, "Everyone pays £$1m");
    return d;
  }
  function shortOf(s) {
    const c = C(s.card);
    let t = s.verb === "Banked" ? (c.kind === "money" ? `Banked £${c.value}m` : `Banked ${c.name}`) : `${s.verb} ${c.name}`;
    if (s.verb === "Played" && s.targets.length === 1) t += s.targets[0] === ME ? " on you" : " on " + S.players[s.targets[0]].name;
    if (s.res.some((r) => r.c === "blk")) t += " (blocked)";
    return esc(t);
  }
  function drawStage(fresh) {
    const st = $("#stage");
    if (!S || !st) return;
    if (!DL) DL = { pid: S.turn, drew: null, steps: [], cur: null };
    const pid = DL.pid, p = S.players[pid], me = pid === ME;
    st.style.setProperty("--pc", pcol(pid));
    const used = DL.steps.reduce((t, s) => t + s.cost, 0);
    const ai = aiPending();
    const status = S.winner != null ? "Game over" : DL.drew != null ? `Drew ${DL.drew} · ${Math.min(used, BG.PLAYS)} of ${BG.PLAYS} plays` : `${Math.min(used, BG.PLAYS)} of ${BG.PLAYS} plays`;
    setHTML($("#stHead"), `<span class="av">${esc(p.name[0])}</span><div class="who"><b>${me ? "Your turn" : esc(p.name) + "'s turn"}</b><small>${status}</small></div>
      <div class="pips">${[0, 1, 2].map((i) => `<i class="${i < used ? "on" : ""}"></i>`).join("")}</div>
      ${ai ? `<div class="ctl">${paused ? `<button class="btn sm" data-st="next">Next</button>` : ""}<button class="btn sm ${paused ? "on" : ""}" data-st="pause">${paused ? "Resume" : "Pause"}</button></div>` : ""}`);
    let body;
    const warn = me && S.winner == null ? S.players.slice(1).map((o) => [o, danger(o)]).filter(([, d]) => d.lv).sort((a, b) => (a[1].lv === "r" ? 0 : 1) - (b[1].lv === "r" ? 0 : 1)) : [];
    const warnHTML = warn.length ? `<div class="st-dg">${warn.map(([o, d]) => { const c = d.lv === "r" ? counters(o, d) : []; return `<div class="dgl ${d.lv}"><b>${d.lv === "r" ? "Close to winning" : "Getting close"}</b> ${d.long}${c.length ? ` <span>In your hand: ${c.join(" · ")}.</span>` : ""}</div>`; }).join("")}</div>` : "";
    if (DL.cur == null) {
      const prev = PREV && PREV.steps.length ? `<div class="st-prev">Last turn, <b>${who(PREV.pid)}</b>: ${PREV.steps.map(shortOf).join(" · ")}</div>` : "";
      const dt = DL.drew == null ? (me ? "Make up to 3 plays, then End turn." : "Watch here: each play shows up one at a time.")
        : me ? `You drew ${plural(DL.drew, "card")}. Tap a card to play it: up to ${BG.PLAYS} plays, then End turn.` : `${esc(p.name)} drew ${plural(DL.drew, "card")} and has up to ${BG.PLAYS} plays.`;
      body = `<div class="st-intro st-in"><span class="av big">${esc(p.name[0])}</span><div class="st-text"><div class="hl">${me ? "Your turn" : `<em>${esc(p.name)}</em>'s turn`}</div><div class="dt">${dt}</div>${!me && STY(p) ? `<div class="sty-l"><b>${STY(p).title}</b> ${STY(p).desc}</div>` : ""}${prev}</div></div>` + warnHTML + (me || S.winner != null ? "" : `<div class="st-own"><div class="st-ol">${esc(p.name)}'s properties</div>${p.sets.length ? `<div class="st-sets">${p.sets.map((x) => setTile(x, pid)).join("")}</div>` : `<div class="empty">None yet.</div>`}</div>`);
    } else {
      const s = DL.steps[DL.cur], tm = s.targets.includes(ME) && !me;
      body = `<div class="st-card" id="stCard">${cardHTML(s.card, { div: true })}</div>
        <div class="st-text st-in" data-k="${DL.cur}"><div class="hl">${headline(pid, s)}</div><div class="dt">${detailOf(s)}</div><div class="res" id="stRes"></div>${tm ? `<span class="tag">Aimed at you</span>` : ""}</div>`;
    }
    setHTML($("#stBody"), body);
    const sc = $("#stCard"); if (sc) sc.style.visibility = DL.hide ? "hidden" : "";
    const s = DL.cur != null ? DL.steps[DL.cur] : null;
    setHTML($("#stRes"), s ? s.res.map((r) => `<span class="${r.c}">${r.t}</span>`).join("") : "");
    setHTML($("#stSteps"), DL.steps.map((s, i) => `<li class="${i === DL.cur ? "cur" : ""}"><span>${i + 1}</span><em>${shortOf(s)}</em></li>`).join(""));
    const cur = $("#stSteps .cur"); if (cur && fresh) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
    fitHand();
  }
  function addRes(c, t) {
    if (!DL || !DL.steps.length) return;
    const s = DL.steps[DL.cur != null ? DL.cur : DL.steps.length - 1];
    s.res.push({ c, t });
    drawStage();
  }

  // ---------- toasts ----------
  let toastT = null;
  function toast(msg, kind = "") {
    const t = $("#toast"); t.textContent = msg; t.className = "toast on " + kind;
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast " + kind), 2400);
  }

  // ---------- pacing ----------
  // Normal speed: a turn opens for about 2 s, each play stays for about 3.5 s, and payments add their own time.
  const SPEEDS = { slow: 1.6, normal: 1, fast: 0.5 };
  const SPEED_NAME = { slow: "Slow", normal: "Normal", fast: "Fast" };
  const speedKey = () => store.get("speed", store.get("fast", false) ? "fast" : "normal");
  const spd = () => SPEEDS[speedKey()] || 1;
  const delay = (ms) => ms * spd();
  const PACE = { intro: 2200, play: 2400, end: 1900, respond: 1400, cardIn: 1100, res: 800 };

  // ---------- animation ----------
  const RM = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  let fxT = 0;
  const fxTimers = new Set();
  const fxLeft = () => Math.max(0, fxT - performance.now());
  function later(fn, gap) {
    const now = performance.now(), t = Math.max(now, fxT);
    fxT = t + delay(gap);
    const h = setTimeout(() => { fxTimers.delete(h); try { fn(); } catch (e) { console.error(e); } }, t - now);
    fxTimers.add(h);
  }
  function clearFx() { fxTimers.forEach(clearTimeout); fxTimers.clear(); fxT = 0; const fx = $("#fx"); if (fx) fx.innerHTML = ""; }
  const seatEl = (pid) => (pid === ME ? $("#goals") : document.querySelector(`#opps [data-seat="${pid}"]`));
  const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? r : null; };
  function fly(html, from, to, o = {}) {
    if (RM.matches || !from || !to) return Promise.resolve();
    const el = document.createElement("div");
    el.className = "fly " + (o.cls || "");
    el.innerHTML = html;
    $("#fx").appendChild(el);
    const w = el.offsetWidth, h = el.offsetHeight, dur = delay(o.dur || 650);
    const x0 = from.left + from.width / 2 - w / 2, y0 = from.top + from.height / 2 - h / 2;
    const x1 = to.left + to.width / 2 - w / 2, y1 = to.top + to.height / 2 - h / 2;
    const s1 = o.fit ? to.width / w : o.s1 != null ? o.s1 : 1, s0 = o.s0 != null ? o.s0 : .4 * s1;
    const a = el.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(${s0})`, opacity: 0 },
      { opacity: 1, offset: .15 },
      { transform: `translate(${x1}px, ${y1}px) scale(${s1})`, opacity: o.fade ? 0 : 1 },
    ], { duration: dur, easing: "cubic-bezier(.25, .8, .25, 1)", fill: "both" });
    return a.finished.then(() => el.remove(), () => el.remove());
  }
  function floatText(pid, text, kind) {
    const r = rectOf(seatEl(pid)); if (!r || RM.matches) return;
    const el = document.createElement("div");
    el.className = "float " + kind; el.textContent = text;
    el.style.left = r.left + r.width / 2 + "px"; el.style.top = r.top + 6 + "px";
    $("#fx").appendChild(el);
    el.animate([{ transform: "translate(-50%, 6px)", opacity: 0 }, { transform: "translate(-50%, -8px)", opacity: 1, offset: .25 }, { transform: "translate(-50%, -30px)", opacity: 0 }],
      { duration: delay(1500), easing: "ease-out", fill: "both" }).finished.then(() => el.remove(), () => el.remove());
  }
  function pulse(pid, cls) {
    const el = seatEl(pid); if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 800);
  }
  function confetti() {
    if (RM.matches) return;
    const cols = ["#FF5A5F", "#FF9F43", "#FFC145", "#3DDC97", "#4FC3F7", "#9C8CFF", "#FF8FC4"];
    for (let i = 0; i < 90; i++) {
      const el = document.createElement("div");
      el.className = "confetti"; el.style.left = Math.random() * 100 + "vw"; el.style.background = cols[i % cols.length];
      $("#fx").appendChild(el);
      const dx = (Math.random() - .5) * 200, rot = Math.random() * 720 - 360;
      el.animate([{ transform: "translate(0, 0) rotate(0)" }, { transform: `translate(${dx}px, 110vh) rotate(${rot}deg)` }],
        { duration: 2200 + Math.random() * 1800, delay: Math.random() * 600, easing: "cubic-bezier(.3, .4, .5, 1)", fill: "both" }).finished.then(() => el.remove(), () => el.remove());
    }
  }

  function handleEvents() {
    const hr = handRect;
    for (const e of S.events) {
      if (e.type === "turn") {
        if (e.p === ME && lastTurnShown !== S.turnCount) { lastTurnShown = S.turnCount; }
        turnStart = true;
        const n = e.n || 0;
        later(() => {
          if (DL && DL.steps.length) { PREV = { pid: DL.pid, steps: DL.steps }; LAST[DL.pid] = PREV; }
          DL = { pid: e.p, drew: n, steps: [], cur: null };
          beep("turn");
          render(); drawStage(true);
          const to = rectOf(e.p === ME ? $("#hand") : seatEl(e.p)), from = rectOf($("#stage"));
          for (let i = 0; i < Math.min(n, 5); i++) setTimeout(() => fly(`<div class="card sm"><div class="cardback"></div></div>`, from, to, { s0: .9, s1: .5, dur: 600, fade: true }), delay(250 + i * 160));
        }, PACE.intro * 0.4);
      } else if (e.type === "play") {
        lastPlayEv = e;
        const step = { card: e.card, verb: e.verb, detail: e.detail, targets: e.targets || [], res: [],
          cost: e.verb === "Moved" ? 0 : /\(Rent Review\)$/.test(e.detail || "") ? 2 : 1 };
        const from = e.p === ME && hr ? hr : null;
        later(() => {
          if (!DL || DL.pid !== e.p) DL = { pid: e.p, drew: null, steps: [], cur: null };
          DL.steps.push(step); DL.cur = DL.steps.length - 1; DL.hide = true;
          beep("play");
          render(); drawStage(true);
          const slot = $("#stCard");
          fly(cardHTML(e.card, { div: true }), from || rectOf(seatEl(e.p)), rectOf(slot), { dur: 650, fit: true }).then(() => {
            if (DL) DL.hide = false;
            const sc = $("#stCard"); if (sc) sc.style.visibility = "";
            if (step.targets.includes(ME) && e.p !== ME) pulse(ME, "hit");
          });
        }, PACE.cardIn);
      } else if (e.type === "debt") {
        if (e.from === ME) RC = { to: e.to, owe: e.amt, cards: [], props: [], why: lastPlayEv, cash1: null, bank1: null };
      } else if (e.type === "pay") {
        if (e.from === ME && RC) RC.cards.push(...(e.cards || []));
        const what = e.cards && e.cards.length ? `: ${e.cards.map(cardWord).join(", ")}` : "";
        later(() => {
          if (e.to === ME) { addRes("plus", `${who(e.from)} paid you £${e.amt}m${what}`); beep("cash"); }
          else if (e.from === ME) { addRes("minus", `You paid ${who(e.to)} £${e.amt}m${what}`); beep("pay"); }
          else addRes("", `${who(e.from)} paid ${who(e.to)} £${e.amt}m${what}`);
          fly(`<div class="chip">£${e.amt}m</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .9, dur: 800, fade: true });
          floatText(e.from, `−£${e.amt}m`, "minus"); pulse(e.from, "hit");
          setTimeout(() => { floatText(e.to, `+£${e.amt}m`, "plus"); render(); }, delay(650));
        }, PACE.res);
      } else if (e.type === "prop") {
        if (e.pay && e.from === ME && RC) RC.props.push(e.card);
        const c = C(e.card), g = c.kind === "prop" ? GROUPS[c.group].color : "var(--warn)";
        later(() => {
          addRes(e.from === ME ? "minus" : e.to === ME ? "plus" : "", e.from === ME ? `${who(e.to)} took ${esc(c.name)} from you` : `${who(e.to)} ${e.to === ME ? "get" : "gets"} ${esc(c.name)} from ${who(e.from)}`);
          if (e.from === ME) beep("pay");
          fly(`<div class="chip prop" style="--g:${g}">${esc(c.name)}</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .9, dur: 850, fade: true });
          pulse(e.from, "hit");
          setTimeout(render, delay(700));
        }, PACE.res);
      } else if (e.type === "steal") {
        later(() => {
          addRes(e.from === ME ? "minus" : "", `${who(e.to)} took ${e.from === ME ? "your" : esc(S.players[e.from].name) + "'s"} whole development`);
          if (e.from === ME) beep("pay");
          fly(`<div class="chip prop">Whole development</div>`, rectOf(seatEl(e.from)), rectOf(seatEl(e.to)), { s0: .9, dur: 900, fade: true });
          pulse(e.from, "hit"); setTimeout(render, delay(700));
        }, PACE.res + 200);
      } else if (e.type === "objection") {
        later(() => {
          addRes("blk", `${who(e.p)} played a Planning Objection`);
          beep("block");
          fly(`<div class="chip" style="background:#FF6B6F">Objection!</div>`, rectOf(seatEl(e.p)), rectOf($("#stCard") || $("#stage")), { s0: .9, dur: 700, fade: true });
        }, PACE.res);
      } else if (e.type === "blocked") {
        later(() => addRes("blk", e.p === ME ? "Blocked: it doesn't apply to you" : `Blocked: it doesn't apply to ${who(e.p)}`), PACE.res);
      } else if (e.type === "win") beep("win");
    }
    S.events = [];
    handRect = null;
    // Show the receipt once the debt is settled (not while you're still choosing properties to pay with).
    if (RC && !(S.prompt && S.prompt.kind === "pay" && S.prompt.player === ME)) {
      const r = RC; RC = null; rcOpen = true;
      r.cash1 = E.cashTotal(S.players[ME]); r.bank1 = E.bankTotal(S.players[ME]);
      later(() => showReceipt(r), PACE.res + 400);
    }
  }
  function cardWord(id) {
    const c = C(id);
    return c.kind === "money" ? `£${c.value}m cash` : `${esc(c.name)} (£${c.value}m)`;
  }
  function showReceipt(r) {
    const tot = (ids) => ids.reduce((t, id) => t + C(id).value, 0);
    const cash = r.cards.filter((id) => C(id).kind === "money"), other = r.cards.filter((id) => C(id).kind !== "money");
    const paid = tot(r.cards) + tot(r.props), cash0 = r.cash1 + tot(cash), bank0 = r.bank1 + tot(r.cards);
    const name = esc(S.players[r.to].name);
    let why = "";
    if (r.why && r.why.p === r.to) why = `${name} played <b>${esc(C(r.why.card).name)}</b>${r.why.detail ? `: ${esc(forMe(r.why.detail, r.why.targets || []))}` : ""}.`;
    const extra = paid - r.owe;
    const sum = paid === 0 ? `You owed £${r.owe}m but had nothing to pay with, so the debt is cancelled.`
      : paid < r.owe ? `You owed £${r.owe}m and paid £${paid}m: everything you had. The rest is cancelled.`
      : extra > 0 ? `You owed £${r.owe}m and paid £${paid}m. No change is given, so £${extra}m extra went to ${name}.`
      : `You owed £${r.owe}m and paid exactly £${paid}m.`;
    const tile = (id, tag) => `<div class="rc-c">${cardHTML(id, { div: true, sm: true })}<small>${tag}</small></div>`;
    const tiles = cash.map((id) => tile(id, "Cash")).concat(other.map((id) => tile(id, "Action")), r.props.map((id) => tile(id, "Property")));
    const bar = (v) => `<i style="width:${Math.min(100, (v / BG.WIN_CASH) * 100)}%"></i>`;
    openSheet(`<div class="rc-head"><span class="rc-ic">−£${paid}m</span><div><h2>You paid ${name} £${paid}m</h2>${why ? `<p class="sub">${why}</p>` : ""}</div></div>
      <p class="rc-sum">${sum}</p>
      ${tiles.length ? `<div class="rc-g"><div class="rc-l">What you handed over<b>£${paid}m</b></div><div class="rc-cards">${tiles.join("")}</div>${r.props.length ? `<p class="rc-n">Your bank didn&#39;t cover it, so property made up the rest.</p>` : ""}</div>` : ""}
      <div class="rc-bal"><div class="rc-b"><span>Cash towards £20m</span><b>£${cash0}m <em>→</em> £${r.cash1}m</b><div class="bar">${bar(r.cash1)}</div></div>
      <div class="rc-b"><span>Bank</span><b>£${bank0}m <em>→</em> £${r.bank1}m</b></div></div>
      <div class="acts"><button class="btn primary" data-ok>OK, carry on</button></div>`, (sh) => {
      sh.querySelector("[data-ok]").addEventListener("click", () => { closeSheet(true); rcOpen = false; tick(); });
    }, true);
  }

  // ---------- game loop ----------
  function act(pid, m) {
    if (pid === ME && m.card != null) { const hc = document.querySelector(`#hand [data-id="${m.card}"]`); handRect = rectOf(hc); }
    const r = E.apply(S, pid, m);
    if (!r.ok) {
      handRect = null;
      if (pid === ME) { toast(r.err, "bad"); return false; }
      if (!S.prompt) E.apply(S, pid, { type: "end" });
    }
    handleEvents();
    save();
    tick();
    return r.ok;
  }
  // Each AI step waits for the animations already queued, then leaves time to read the result.
  const wait = (ms) => fxLeft() + delay(ms);
  function aiStep() {
    if (!aiPending()) return;
    if (S.prompt) { const pid = S.prompt.player; act(pid, AI.respond(S, pid)); return; }
    turnStart = false;
    act(S.turn, AI.move(S, S.turn));
  }
  function tick() {
    clearTimeout(timer);
    render();
    if (S.winner != null) { timer = setTimeout(showWin, fxLeft() + delay(1200)); return; }
    if ((paused || rcOpen) && aiPending()) return;
    if (S.prompt) {
      const pid = S.prompt.player;
      if (pid === ME) { timer = setTimeout(showPrompt, fxLeft() + 300); return; }
      timer = setTimeout(() => act(pid, AI.respond(S, pid)), wait(PACE.respond));
      return;
    }
    if (S.turn !== ME) {
      const pid = S.turn, start = turnStart;
      turnStart = false;
      timer = setTimeout(() => {
        const m = AI.move(S, pid);
        const ms = start ? PACE.intro : m.type === "end" ? PACE.end : PACE.play;
        timer = setTimeout(() => act(pid, m), Math.max(0, wait(ms) - 40));
      }, 40);
    } else turnStart = false;
  }
  function setPaused(v) { paused = v; if (!v) tick(); else { clearTimeout(timer); render(); } }
  function showPause() {
    const was = paused;
    setPaused(true);
    const ai = aiPending();
    openSheet(`<div class="pz-head"><span class="pz-ic"><svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg></span><h2>Paused</h2></div>
      <p class="sub">${ai ? "The AI players are waiting. Resume to carry on, or step through one play at a time." : "Take your time. Nothing moves until you resume."}</p>
      <div class="pz-acts"><button class="btn primary" data-p="go">Resume</button>
      ${ai ? `<button class="btn" data-p="step">Next play only</button>` : ""}
      <button class="btn" data-p="rules">How to play</button><button class="btn" data-p="quit">Quit to menu</button></div>`, (sh) => {
      sh.querySelectorAll("[data-p]").forEach((b) => b.addEventListener("click", () => {
        const a = b.dataset.p;
        if (a === "go") { closeSheet(true); setPaused(false); }
        if (a === "step") { closeSheet(true); aiStep(); }
        if (a === "rules") { closeSheet(true); showHelp("basics"); }
        if (a === "quit") { closeSheet(true); clearTimeout(timer); clearFx(); showStart(); }
      }));
    }, true);
    void was;
  }
  function save() { if (S && S.winner == null) store.set("save", S); else store.del("save"); }

  // ---------- sheet ----------
  let sheetLocked = false;
  function openSheet(html, wire, locked = false) {
    sheetLocked = locked;
    const sh = $("#sheet");
    sh.innerHTML = html; sh.classList.remove("hidden", "wide"); $("#scrim").classList.remove("hidden");
    sh.scrollTop = 0;
    if (wire) wire(sh);
    const f = sh.querySelector(".opt:not(:disabled)") || sh.querySelector(".btn.primary:not(:disabled)") || sh.querySelector(".btn"); if (f) f.focus({ preventScroll: true });
  }
  function closeSheet(force) {
    if (sheetLocked && !force) return;
    sheetLocked = false;
    $("#sheet").classList.add("hidden"); $("#scrim").classList.add("hidden"); $("#sheet").innerHTML = "";
  }
  $("#scrim").addEventListener("click", () => closeSheet());
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });

  // Generic chooser: options [{label, small, right, g, v, disabled, on}]
  function pick(title, sub, opts, cb, extra = "") {
    openSheet(`<h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}${extra}<div class="opts">${opts.map((o, i) =>
      `<button class="opt ${o.on ? "on" : ""}" data-i="${i}" ${o.disabled ? "disabled" : ""}>${o.g ? `<span class="sw" style="--g:${o.g}"></span>` : ""}<span>${o.label}${o.small ? `<small>${o.small}</small>` : ""}</span>${o.right ? `<span class="r">${o.right}</span>` : ""}</button>`).join("")}</div>
      <div class="acts"><button class="btn ghost" data-x>Cancel</button></div>`, (sh) => {
      sh.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => cb(opts[+b.dataset.i].v)));
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
    });
  }

  // ---------- human flows ----------
  const meP = () => S.players[ME];
  function play(m) { closeSheet(true); act(ME, m); }

  function cardFlow(id) {
    const c = C(id), can = E.canAct(S, ME);
    const big = `<div class="row">${cardHTML(id, { div: true })}<div>${cardText(c)}</div></div>`;
    if (!can) {
      openSheet(`<h2>${esc(c.name)}</h2>${big}<p class="note">${S.turn === ME ? "No plays left this turn." : "You can play cards on your turn."}</p><div class="acts"><button class="btn" data-x>Close</button></div>`,
        (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
      return;
    }
    const opts = [];
    if (c.kind === "money") opts.push({ label: `Bank £${c.value}m`, small: "Counts towards your £20m", v: () => play({ type: "bank", card: id }) });
    if (c.kind === "prop") {
      const g = GROUPS[c.group];
      opts.push({ label: `Place in ${g.name}`, small: groupStatus(c.group), g: g.color, v: () => play({ type: "place", card: id, group: c.group }) });
    }
    if (c.kind === "wild") c.groups.forEach((gi) => {
      const g = GROUPS[gi];
      opts.push({ label: `Place in ${g.name}`, small: groupStatus(gi), g: g.color, v: () => play({ type: "place", card: id, group: gi }) });
    });
    if (c.kind === "action") {
      if (c.act === "objection") opts.push({ label: "Kept for defence", small: "You'll be asked to use it when someone targets you", disabled: true, v: null });
      else if (c.act === "review") opts.push({ label: "Play it with a rent card", small: "Choose a rent card, and you'll be offered the double", disabled: true, v: null });
      else {
        const ok = E.actionPlayable(S, ME, c.act);
        opts.push({ label: `Play ${esc(c.name)}`, small: ok ? esc(ACTIONS[c.act].short) : whyNot(c.act), disabled: !ok, v: () => actionFlow(id) });
      }
      if (c.value > 0) opts.push({ label: `Bank as £${c.value}m`, small: "Counts as cash", v: () => play({ type: "bank", card: id }) });
    }
    pick(esc(c.name), "", opts, (f) => f && f(), big + `<p class="note" style="margin:-4px 0 12px"><button class="link" data-help>All cards and what they do</button></p>`);
    const hl = $("#sheet [data-help]"); if (hl) hl.addEventListener("click", () => showHelp("cards"));
  }
  function cardText(c) {
    if (c.kind === "money") return `<p class="sub">Bank it to build towards £20m. Banked cards also pay your debts.</p>`;
    if (c.kind === "prop") return `<p class="sub">${GROUPS[c.group].name}: ${GROUPS[c.group].size} cards complete it. Properties can't be banked.</p>`;
    if (c.kind === "wild") return `<p class="sub">${c.any ? "Counts as any group. It has no cash value and can't complete a development on its own." : "Counts as either group. You can move it between them on your turn."}</p>`;
    return `<p class="sub">${esc(ACTIONS[c.act].text)}</p>`;
  }
  function groupStatus(gi) {
    const sets = meP().sets.filter((x) => x.group === gi);
    const g = GROUPS[gi];
    if (!sets.length) return `You have none · ${g.size} to complete`;
    const best = sets.reduce((a, b) => (b.cards.length > a.cards.length && !E.isComplete(b) ? b : a), sets[0]);
    return E.isComplete(best) ? "Complete · starts a second set" : `You have ${best.cards.length}/${g.size}`;
  }
  function whyNot(act) {
    return { gazump: "No one has a property outside a completed development", swap: "You both need a property outside a completed development",
      compulsory: "No one has a completed development", rentOne: "You need a property first", approval: "You need a completed development (not Transport or Utilities)", penthouse: "You need a completed development with Planning Approval and no Penthouse" }[act] || (ACTIONS[act] && ACTIONS[act].rent === "all" ? "You need a property in one of these groups" : "Not playable now");
  }

  function actionFlow(id) {
    const c = C(id), act = c.act;
    const opps = E.opponents(S, ME).map((i) => S.players[i]);
    const oppOpt = (p, v, right) => ({ label: esc(p.name), small: `£${E.cashTotal(p)}m cash · £${E.bankTotal(p)}m bank · ${E.devCount(p)}/3 developments`, g: pcol(p.id), right, v });
    const review = meP().hand.find((x) => C(x).act === "review");
    const withReview = (m, amount) => {
      if (review == null || S.plays + 2 > BG.PLAYS) return play(m);
      pick("Double it?", `You have a Rent Review. Playing it uses one more play.`, [
        { label: `Double: £${amount * 2}m`, small: "Uses your Rent Review and 2 plays", v: () => play({ ...m, review }) },
        { label: `Collect £${amount}m`, small: "Keep the Rent Review", v: () => play(m) },
      ], (f) => f());
    };
    switch (act) {
      case "loan": case "service": return play({ type: "action", card: id });
      case "debt":
        return pick(`${esc(c.name)}: choose a player`, "They pay you £5m.",
          opps.map((p) => oppOpt(p, p.id)), (t) => play({ type: "action", card: id, target: t }));
      case "rentA": case "rentB": case "rentC": case "rentD": case "rentE": {
        const rg = E.rentGroups(S, ME, act);
        return pick("Collect rent for…", "Every other player pays you.", rg.map((r) => ({ label: GROUPS[r.group].name, g: GROUPS[r.group].color, right: `£${r.rent}m each`, v: r })),
          (r) => withReview({ type: "action", card: id, group: r.group }, r.rent));
      }
      case "rentOne": {
        const rg = E.rentGroups(S, ME, act).sort((a, b) => b.rent - a.rent);
        return pick("Collect rent for…", "Then choose who pays.", rg.map((r) => ({ label: GROUPS[r.group].name, g: GROUPS[r.group].color, right: `£${r.rent}m`, v: r })),
          (r) => pick(`Who pays £${r.rent}m?`, "", opps.map((p) => oppOpt(p, p.id)), (t) => withReview({ type: "action", card: id, group: r.group, target: t }, r.rent)));
      }
      case "gazump": {
        const o = [];
        opps.forEach((p) => E.stealable(p).forEach((pid) => { const g = GROUPS[E.setOf(p, pid).group]; o.push({ label: esc(C(pid).name), small: `${esc(p.name)} · ${g.name}`, g: g.color, right: `£${C(pid).value}m`, v: { t: p.id, prop: pid } }); }));
        return pick("Take which property?", "Properties in completed developments are protected.", o, (v) => play({ type: "action", card: id, target: v.t, prop: v.prop }));
      }
      case "swap": {
        const o = [];
        opps.forEach((p) => E.stealable(p).forEach((pid) => { const g = GROUPS[E.setOf(p, pid).group]; o.push({ label: esc(C(pid).name), small: `${esc(p.name)} · ${g.name}`, g: g.color, v: { t: p.id, prop: pid } }); }));
        return pick("Which property do you want?", "", o, (v) => {
          const mine = E.stealable(meP()).map((pid) => { const g = GROUPS[E.setOf(meP(), pid).group]; return { label: esc(C(pid).name), small: g.name, g: g.color, v: pid }; });
          pick("Give which of yours?", `In exchange for ${esc(C(v.prop).name)}.`, mine, (mid) => play({ type: "action", card: id, target: v.t, prop: v.prop, mine: mid }));
        });
      }
      case "compulsory": {
        const o = [];
        opps.forEach((p) => p.sets.filter(E.isComplete).forEach((x) => { const g = GROUPS[x.group]; o.push({ label: `${g.name}`, small: `${esc(p.name)} · ${x.cards.length} cards${x.approval != null ? " + upgrades" : ""}`, g: g.color, right: `£${E.rentOf(x)}m rent`, v: { t: p.id, sid: x.sid } }); }));
        return pick("Take which development?", "", o, (v) => play({ type: "action", card: id, target: v.t, sid: v.sid }));
      }
      case "approval": case "penthouse": {
        const sets = meP().sets.filter((x) => E.buildable(x) && (act === "approval" ? x.approval == null : x.approval != null && x.penthouse == null));
        return pick(`Add ${esc(c.name)} to…`, `Rent rises by £${act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT}m.`,
          sets.map((x) => ({ label: GROUPS[x.group].name, g: GROUPS[x.group].color, right: `£${E.rentOf(x)}m → £${E.rentOf(x) + (act === "approval" ? BG.APPROVAL_RENT : BG.PENTHOUSE_RENT)}m`, v: x.sid })),
          (sid) => play({ type: "action", card: id, sid }));
      }
    }
  }

  function setFlow(sid, owner) {
    const p = S.players[owner], set = p.sets.find((x) => x.sid === sid);
    if (!set) return;
    const g = GROUPS[set.group];
    const myTurn = owner === ME && S.turn === ME && !S.prompt && !S.action && S.winner == null;
    const moves = [];
    if (myTurn) set.cards.forEach((id) => { const c = C(id); if (c.kind === "wild") c.groups.forEach((gi) => { if (gi !== set.group) moves.push({ id, gi }); }); });
    openSheet(`<h2>${g.name}</h2><p class="sub">${esc(p.name)} · ${Math.min(set.cards.length, g.size)}/${g.size} cards · rent £${E.rentOf(set)}m${E.isComplete(set) ? " · complete" : ""}</p>
      <div class="grid">${set.cards.map((id) => cardHTML(id, { div: true, sm: true })).join("")}</div>
      <p class="note">Rent: ${g.rents.map((r, i) => `${i + 1} card${i ? "s" : ""} £${r}m`).join(" · ")}. Planning Approval +£3m, Penthouse +£4m.</p>
      ${moves.length ? `<div class="sect">Move a wildcard (free)</div><div class="opts">${moves.map((m, i) => `<button class="opt" data-mv="${i}"><span class="sw" style="--g:${GROUPS[m.gi].color}"></span><span>${esc(C(m.id).name)} → ${GROUPS[m.gi].name}<small>${groupStatus(m.gi)}</small></span></button>`).join("")}</div>` : ""}
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll("[data-mv]").forEach((b) => b.addEventListener("click", () => { const m = moves[+b.dataset.mv]; play({ type: "moveWild", card: m.id, group: m.gi }); }));
    });
  }

  function oppFlow(pid) {
    const p = S.players[pid];
    openSheet(`<h2>${esc(p.name)}${STY(p) ? ` <span class="sty-t">${STY(p).title}</span>` : ""}</h2>${STY(p) ? `<p class="sty-d">${STY(p).desc}</p>` : ""}<p class="sub">${LEVEL_NAME[p.level]} AI · £${E.cashTotal(p)}m cash (£${E.bankTotal(p)}m bank) · ${E.devCount(p)}/3 developments · ${p.hand.length} cards in hand</p>${(() => { const d = danger(p); return d.lv ? `<div class="dgl ${d.lv}"><b>${d.lv === "r" ? "Close to winning" : "Getting close"}</b> ${d.long}</div>` : ""; })()}
      ${(() => { const L = DL && DL.pid === pid && DL.steps.length ? [DL, "This turn"] : PREV && PREV.pid === pid ? [PREV, "Last turn"] : (LAST[pid] ? [LAST[pid], "Their last turn"] : null); return L ? `<div class="sect">${L[1]}</div><div class="opts">${L[0].steps.map((x) => `<div class="opt" style="cursor:default">${cardHTML(x.card, { div: true, sm: true })}<span>${headline(pid, x)}<small>${detailOf(x)}</small></span></div>`).join("")}</div>` : ""; })()}
      <div class="sect">Developments</div>
      <div class="sets">${p.sets.length ? p.sets.map((x) => setTile(x, pid)).join("") : `<div class="empty">No properties yet.</div>`}</div>
      <div class="sect">Bank</div><div class="grid">${p.bank.length ? p.bank.map((id) => cardHTML(id, { div: true, sm: true })).join("") : `<div class="empty">Empty.</div>`}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll(".set").forEach((b) => b.addEventListener("click", () => setFlow(+b.dataset.sid, pid)));
    });
  }

  function bankFlow() {
    const p = meP();
    openSheet(`<h2>Cash £${E.cashTotal(p)}m · bank £${E.bankTotal(p)}m</h2><p class="sub">Only cash cards count towards the £20m goal. Banked action cards still pay debts, and when amounts tie they're paid out before your cash.</p>
      <div class="grid">${p.bank.length ? p.bank.map((id) => cardHTML(id, { div: true, sm: true })).join("") : `<div class="empty">Nothing banked yet.</div>`}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
  }

  // ---------- prompts for the human ----------
  function showPrompt() {
    const pr = S.prompt;
    if (pr.kind === "object") {
      const A = S.action, actor = S.players[A.actor];
      const title = pr.countering ? "They blocked you. Counter?" : "Block it?";
      const sub = pr.countering ? `${esc(S.players[pr.target].name)} played Planning Objection against your ${esc(C(A.card).name)}.` : `${esc(E.describeAction(S))}.`;
      openSheet(`<h2>${title}</h2><p class="sub">${sub}</p><div class="row">${cardHTML(A.card, { div: true })}<div><p class="sub">${pr.countering ? "Play another Planning Objection to cancel their block, or accept it." : "Play a Planning Objection to cancel it, or let it go ahead. The other player can answer with their own Objection."}</p></div></div>
        <div class="acts"><button class="btn" data-no>${pr.countering ? "Accept the block" : "Let it happen"}</button><button class="btn primary" data-yes>Play Planning Objection</button></div>`, (sh) => {
        sh.querySelector("[data-yes]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "object", yes: true }); });
        sh.querySelector("[data-no]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "object", yes: false }); });
      }, true);
      void actor;
    } else if (pr.kind === "pay") {
      const payable = E.tableCards(meP()).filter((id) => C(id).value > 0);
      const sel = new Set(AI.choosePay(S, ME, pr.remaining));
      const draw = (sh) => {
        const tot = [...sel].reduce((t, id) => t + C(id).value, 0);
        const ok = tot >= pr.remaining || sel.size === payable.length;
        sh.querySelector("[data-tot]").textContent = `Selected £${tot}m of £${pr.remaining}m`;
        sh.querySelector("[data-ok]").disabled = !ok;
        sh.querySelectorAll("[data-pid]").forEach((b) => b.classList.toggle("on", sel.has(+b.dataset.pid)));
      };
      openSheet(`<h2>Pay £${pr.remaining}m in property</h2><p class="sub">${pr.paidCash ? `Your bank (£${pr.paidCash}m) went to ${esc(S.players[pr.to].name)}. ` : "Your bank is empty. "}Choose properties worth at least £${pr.remaining}m. No change is given.</p>
        <div class="opts">${payable.map((id) => { const set = E.setOf(meP(), id), g = GROUPS[set.group]; return `<button class="opt" data-pid="${id}"><span class="sw" style="--g:${g.color}"></span><span>${esc(C(id).name)}<small>${g.name}${E.isComplete(set) ? " · completed development" : ""}</small></span><span class="r">£${C(id).value}m</span></button>`; }).join("")}</div>
        <p class="note" data-tot></p><div class="acts"><button class="btn primary" data-ok>Pay</button></div>`, (sh) => {
        sh.querySelectorAll("[data-pid]").forEach((b) => b.addEventListener("click", () => { const id = +b.dataset.pid; sel.has(id) ? sel.delete(id) : sel.add(id); draw(sh); }));
        sh.querySelector("[data-ok]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "payProps", cards: [...sel] }); });
        draw(sh);
      }, true);
    } else if (pr.kind === "discard") {
      const sel = new Set();
      const draw = (sh) => {
        sh.querySelectorAll(".card").forEach((b) => b.classList.toggle("sel", sel.has(+b.dataset.id)));
        sh.querySelector("[data-ok]").disabled = sel.size !== pr.n;
        sh.querySelector("[data-ok]").textContent = `Discard ${sel.size}/${pr.n}`;
      };
      openSheet(`<h2>Discard ${pr.n}</h2><p class="sub">You can hold 7 cards at the end of your turn.</p><div class="grid">${meP().hand.map((id) => cardHTML(id, { sm: true })).join("")}</div>
        <div class="acts"><button class="btn primary" data-ok>Discard</button></div>`, (sh) => {
        sh.querySelectorAll(".card").forEach((b) => b.addEventListener("click", () => { const id = +b.dataset.id; if (sel.has(id)) sel.delete(id); else if (sel.size < pr.n) sel.add(id); draw(sh); }));
        sh.querySelector("[data-ok]").addEventListener("click", () => { closeSheet(true); act(ME, { type: "discard", cards: [...sel] }); });
        draw(sh);
      }, true);
    }
  }

  // ---------- win ----------
  let winShown = false;
  function showWin() {
    if (winShown || !S || S.winner == null) return;
    winShown = true;
    const w = S.players[S.winner], won = S.winner === ME;
    const st = store.get("stats", { played: 0, won: 0, best: null, streak: 0, bestStreak: 0 });
    if (!S.counted) {
      S.counted = true;
      st.played++; if (won) { st.won++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); if (!st.best || S.round < st.best) st.best = S.round; } else st.streak = 0;
      store.set("stats", st); store.set("games", store.get("games", 0) + 1); store.del("save");
      recordGame(won);
    }
    const me = meP();
    openSheet(`<div class="win"><div class="big ${won ? "" : "lose"}">${won ? "You win" : esc(w.name) + " wins"}</div>
      <p class="sub" style="margin-top:8px">${S.timeout ? "Turn limit reached: decided on progress." : `${esc(w.name)} finished with ${E.devCount(w)} developments and £${E.cashTotal(w)}m in cash in round ${S.round}.`}</p>
      <div class="tiles"><div class="tile"><b>${E.devCount(me)}/3</b><small>Your developments</small></div><div class="tile"><b>£${E.cashTotal(me)}m</b><small>Your cash</small></div><div class="tile"><b>${st.won}/${st.played}</b><small>Games won</small></div></div>
      <div class="acts"><button class="btn" data-menu>Menu</button><button class="btn primary" data-again>Play again</button></div></div>`, (sh) => {
      if (won) confetti();
      sh.querySelector("[data-again]").addEventListener("click", () => { closeSheet(true); startGame(lastOpts, false); });
      sh.querySelector("[data-menu]").addEventListener("click", () => { closeSheet(true); showStart(); });
    }, true);
  }

  // ---------- stats ----------
  // Each finished game is kept in store "history" (newest first, last 300): the page below is built from it.
  function recordGame(won) {
    const me = meP(), w = S.players[S.winner], got = (S.stats.got || {}), gave = (S.stats.gave || {});
    const h = store.get("history", []);
    h.unshift({ d: Date.now(), won, w: w.name, r: S.round, n: S.players.length - 1, lv: S.players[1].level, daily: !!S.daily, to: !!S.timeout,
      cash: E.cashTotal(me), bank: E.bankTotal(me), dev: E.devCount(me), wc: E.cashTotal(w), wd: E.devCount(w), got: got[ME] || 0, gave: gave[ME] || 0 });
    store.set("history", h.slice(0, 300));
  }
  function showStats() {
    const st = store.get("stats", { played: 0, won: 0, best: null, streak: 0, bestStreak: 0 });
    const h = store.get("history", []), wins = h.filter((g) => g.won);
    const avg = (a, f) => (a.length ? a.reduce((t, g) => t + f(g), 0) / a.length : null);
    const f1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toString());
    const pct = (w, p) => (p ? Math.round((w / p) * 100) + "%" : "–");
    const tile = (v, l, c = "") => `<div class="sx-t ${c}"><b>${v}</b><small>${l}</small></div>`;
    const top = `<div class="sx-tiles">${tile(st.played, "Played")}${tile(st.won, "Won", "g")}${tile(pct(st.won, st.played), "Win rate", "b")}
      ${tile(st.streak, "Current streak", "y")}${tile(st.bestStreak, "Best streak", "y")}${tile(st.best ? "R" + st.best : "–", "Fastest win", "p")}</div>`;
    let body;
    if (!h.length) body = `<p class="sx-empty">Finish a game to start your records. Every game from now on is saved here: result, round, cash and money paid and received.</p>`;
    else {
      const most = wins.length ? Math.max(...wins.map((g) => g.cash)) : null;
      const winBlock = `<h3>Your wins</h3><div class="sx-tiles">${tile(f1(avg(wins, (g) => g.r)), "Avg win round")}${tile(wins.length ? "£" + Math.round(avg(wins, (g) => g.cash)) + "m" : "–", "Avg cash at a win", "g")}
        ${tile(most != null ? "£" + most + "m" : "–", "Best cash at a win", "g")}${tile(wins.length ? "£" + wins.reduce((t, g) => t + g.cash, 0) + "m" : "–", "Cash in all wins")}
        ${tile("£" + Math.round(avg(h, (g) => g.got)) + "m", "Received a game", "b")}${tile("£" + Math.round(avg(h, (g) => g.gave)) + "m", "Paid out a game", "r")}</div>`;
      const rounds = {}; wins.forEach((g) => { rounds[g.r] = (rounds[g.r] || 0) + 1; });
      const rs = Object.keys(rounds).map(Number).sort((a, b) => a - b), mx = Math.max(1, ...Object.values(rounds));
      const chart = wins.length ? `<h3>Round you won in</h3><div class="sx-bars">${rs.map((r) => `<div class="sx-bar"><i style="height:${(rounds[r] / mx) * 100}%"></i><b>${rounds[r]}</b><small>R${r}</small></div>`).join("")}</div>` : "";
      const split = (key, label, order) => {
        const g = {}; h.forEach((x) => { const k = key(x); (g[k] = g[k] || []).push(x); });
        return order.filter((k) => g[k]).map((k) => { const a = g[k], w = a.filter((x) => x.won); return `<tr><td>${label(k)}</td><td>${a.length}</td><td>${w.length}</td><td>${pct(w.length, a.length)}</td><td>${f1(avg(w, (x) => x.r))}</td><td>${w.length ? "£" + Math.round(avg(w, (x) => x.cash)) + "m" : "–"}</td></tr>`; }).join("");
      };
      const table = `<h3>By opponents</h3><div class="sx-tw"><table class="sx-tab"><thead><tr><th></th><th>Games</th><th>Won</th><th>Rate</th><th>Round</th><th>Cash</th></tr></thead><tbody>
        ${split((x) => x.lv, (k) => LEVEL_NAME[k] || k, ["easy", "normal", "shark"])}
        ${split((x) => x.n, (k) => plural(+k, "opponent"), ["1", "2", "3"])}
        ${split((x) => (x.daily ? "d" : "n"), (k) => (k === "d" ? "Daily deal" : "Regular game"), ["n", "d"])}</tbody></table></div><p class="rc-n">Round and Cash are averages over your wins.</p>`;
      const fmt = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      const recent = `<h3>Recent games</h3><div class="sx-list">${h.slice(0, 15).map((g) => `<div class="sx-g ${g.won ? "w" : "l"}"><span class="sx-r">${g.won ? "W" : "L"}</span>
        <div><b>${g.won ? `Won in round ${g.r}` : `${esc(g.w)} won in round ${g.r}`}</b><small>${fmt(g.d)} · ${plural(g.n, "opponent")} · ${LEVEL_NAME[g.lv] || g.lv}${g.daily ? " · Daily" : ""}</small></div>
        <div class="sx-m"><b>£${g.cash}m</b><small>${g.dev}/3 dev</small></div></div>`).join("")}</div>`;
      body = winBlock + chart + table + recent + (h.length < st.played ? `<p class="note">Detailed records start from your first game after this update; the totals above include earlier games.</p>` : "");
    }
    openSheet(`<h2>Your stats</h2>${top}${body}<div class="acts"><button class="btn" data-reset>Reset stats</button><button class="btn primary" data-x>Close</button></div>`, (sh) => {
      sh.classList.add("wide");
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      const r = sh.querySelector("[data-reset]");
      r.addEventListener("click", () => {
        if (r.dataset.sure) { store.del("stats"); store.del("history"); showStats(); showStart(); return; }
        r.dataset.sure = "1"; r.textContent = "Tap again to erase"; r.classList.add("danger");
      });
    });
  }

  // ---------- rules & log ----------
  // ---------- help: basics, card glossary, groups ----------
  const CAT = [
    ["Defence", ["objection"]],
    ["Take property", ["gazump", "swap", "compulsory"]],
    ["Collect money", ["rentA", "rentB", "rentC", "rentD", "rentE", "rentOne", "review", "debt", "service"]],
    ["Build", ["approval", "penthouse"]],
    ["Draw cards", ["loan"]],
  ];
  const TIP = {
    objection: "Hold it rather than banking it, and save it for a Compulsory Purchase or a big rent. If they answer with their own Objection, the action goes ahead.",
    gazump: "Take the card that completes one of your sets, or the one that stops a rival finishing theirs.",
    swap: "Give away a stray card you can't use for one that completes a set.",
    compulsory: "The biggest swing in the game: one card moves a whole development, upgrades included. Check who might still hold an Objection.",
    debt: "Aim at whoever has the most cash: debts come out of the bank first.",
    service: "Best when everyone has something in the bank.",
    rentA: "Southside is a quick two-card set; East End is cheap but charges everyone. Add a Rent Review to double it.",
    rentB: "Docklands reaches £5m when complete. Add a Rent Review to double it.",
    rentC: "Riverside and Tech City both reach £6m when complete. Add a Rent Review to double it.",
    rentD: "The big one: West End reaches £7m and Prime £8m. Add a Rent Review to double it.",
    rentE: "Transport reaches £4m with all four stations; Utilities £2m. Add a Rent Review to double it.",
    rentOne: "Works with any of your sets. Choose the player with the most cash.",
    review: "It costs an extra play, so play the rent card with plays to spare. Pair it with rent on a completed or upgraded development.",
    loan: "Play it early in your turn so you have more cards to choose from.",
    approval: "+£3m rent on a completed development (not Transport or Utilities). If the set is broken up, the card goes back to the owner's bank.",
    penthouse: "+£4m rent on a completed development. Stacks with Planning Approval for +£7m.",
  };
  const BLOCKABLE = new Set(["gazump", "swap", "compulsory", "debt", "service", "rentA", "rentB", "rentC", "rentD", "rentE", "rentOne"]);
  const firstCard = (f) => CARDS.find(f).id;
  function glossRow(id, name, badges, what, tip, key) {
    return `<div class="gl" data-k="${esc((key || name + " " + what + " " + (tip || "")).toLowerCase())}">${cardHTML(id, { div: true, sm: true })}
      <div class="gl-t"><b>${esc(name)}</b><div class="gl-b">${badges.map((b) => `<span class="${b[1] || ""}">${esc(b[0])}</span>`).join("")}</div>
      <p>${esc(what)}</p>${tip ? `<p class="tip">${esc(tip)}</p>` : ""}</div></div>`;
  }
  const fig = (src, cap, alt, phoneSrc) => `<figure class="shot">${phoneSrc ? `<picture><source media="(max-width: 760px)" srcset="img/help/${phoneSrc}.webp">` : ""}<img src="img/help/${src}.webp" alt="${esc(alt)}" loading="lazy">${phoneSrc ? "</picture>" : ""}${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;
  const keys = (list) => `<ol class="keys">${list.map((t, i) => `<li><span>${i + 1}</span><div>${t}</div></li>`).join("")}</ol>`;
  function helpCards() {
    const basics = [
      glossRow(firstCard((c) => c.kind === "money" && c.value === 5), "Cash", [["20 cards"], ["£1m–£10m"]], "Bank it. Cash cards are the only cards that count towards your £20m goal. Banked cards pay your debts.", "Bank cash early: debts come out of your bank first, so a bigger bank also protects your properties."),
      glossRow(firstCard((c) => c.kind === "prop" && c.group === 6), "Property", [["28 cards"], ["10 groups"]], "Place it in front of you to build a development. A group's card count completes it. Properties can't be banked; their value is used only when you pay in property.", "Collect the groups you can finish soonest. Two-card groups (Southside, Prime, Utilities) complete fastest."),
      glossRow(firstCard((c) => c.kind === "wild" && !c.any), "Wildcard", [["9 cards"]], "Counts as either of its two groups. You can move it between them on your turn for free.", "Keep it flexible: move it to whichever set it completes."),
      glossRow(firstCard((c) => c.any), "Any group wildcard", [["2 cards"], ["£0m"]], "Counts as any group, but has no cash value and can't complete a development on its own.", "Use it to finish a set you're one card short of."),
    ].join("");
    const CAT_SHOT = {
      "Defence": fig("block", "When someone targets you and you hold a Planning Objection, you're asked whether to block.", "The Block it? prompt"),
      "Take property": fig("gazump", "Gazumped: pick any property that isn't part of a completed development.", "Choosing a property to take"),
      "Collect money": fig("rent", "Rent Day: choose which of your sets to charge rent for. Everyone else pays.", "Choosing a set to charge rent for"),
    };
    const acts = CAT.map(([cat, keys]) => `<div class="sect">${cat}</div>` + (CAT_SHOT[cat] ? `<div class="gfig">${CAT_SHOT[cat]}</div>` : "") + keys.map((k) => {
      const a = ACTIONS[k];
      const badges = [["×" + a.n], ["Bank £" + a.v + "m"]];
      if (BLOCKABLE.has(k)) badges.push(["Can be blocked", "blk"]);
      if (k === "review") badges.push(["Uses a play"]);
      return glossRow(firstCard((c) => c.act === k), a.name, badges, a.text, TIP[k], [a.name, a.short, a.text, TIP[k], cat, ...badges.map((b) => b[0])].join(" "));
    }).join("")).join("");
    return `<div class="gfig">${fig("cards", "", "Five example cards, numbered")}
      ${keys(["The group's colour and code (West End). Collect the whole group to complete a development.", "What the card is worth if you bank it or pay with it.", "Rent for 1, 2 and 3 cards. The ✓ marks the number that completes the set.",
        "A wildcard counts as either of its two groups.", "Cash: bank it. Only cash counts towards the £20m.", "A Rent Day charges everyone, for one of your sets in its two groups.", "Action cards: the icon and colour show what kind of action it is."])}</div>
      <input class="gl-q" id="glq" type="search" placeholder="Search cards" aria-label="Search cards">
      <div id="glList"><div class="sect">Basics</div>${basics}${acts}<p class="empty hidden" id="glNone">No cards match.</p></div>
      <p class="note">Every action card can be banked for its value instead of played. Banked action cards pay debts but don't count towards the £20m.</p>`;
  }
  function helpBasics() {
    return `<p class="sub">Be the first to own <b>3 completed developments</b> in different groups <b>and</b> have <b>£20m in cash cards</b> in your bank at the same time.</p>
      <h3>The screen</h3>
      ${fig("table", "", "The game screen, numbered", "table-phone")}
      ${keys(["Your opponents, in playing order: cash, developments completed (of 3), cards in hand, and a small bar for each set they're building. The one playing turns solid colour. Tap one to see their developments, bank and last turn.",
        "The play panel: whose turn it is and the card just played, in plain words, with what happened (who paid whom, who blocked it). The numbered list underneath is every play this turn.",
        "Your goals: developments completed (of 3) and cash towards £20m. Tap the cash to see your bank.",
        "Your developments. Tap one for its rent, or to move a wildcard.",
        "Your hand. Tap a card to see what you can do with it.",
        "End your turn when you're done. The dots show how many plays you have left."])}
      <h3>Whose turn is it?</h3>
      ${fig("turn", "", "An opponent's turn")}
      ${keys(["The player whose turn it is turns solid colour, and the play panel takes on their colour.", "The header always names whose turn it is.", "Each card they play flies from their chip into the panel and stays there for a few seconds.", "What it did: red is money or property you lost, green is what you gained, yellow is a block. Aimed at you means it targets you.", "Every play this turn, numbered. When a new turn starts, the panel sums up the last one.", "Pause stops the AI. Tap Next to see one play at a time, or Resume. The pause button at the top pauses the game at any time."])}
      <p>Too fast or too slow? Change <b>Game speed</b> in the menu (top left). Normal leaves each AI play on screen for about 3.5 seconds; Slow for about 5.</p>
      <h3>Your turn</h3><ul><li>Draw 2 cards (5 if your hand is empty).</li><li>Make up to 3 plays: bank a card, place a property or play an action.</li><li>Moving a wildcard between its groups is free.</li><li>End your turn with 7 cards or fewer. On the game's opening turn the first player draws 1 card and makes 2 plays.</li></ul>
      <div class="shots2">${fig("play", "Tap a card to see your options.", "Options for a card")}${fig("rent", "Then choose how to play it, here which set to charge rent for.", "Choosing a set to charge rent for")}</div>
      <h3>Paying</h3><ul><li>Debts come out of your bank first; when amounts tie, action cards go before cash.</li><li>If your bank can't cover a debt, you pay the rest in properties of your choice. No change is given.</li><li>Cards in your hand are never taken. If a development is broken up, its upgrades go to the owner's bank.</li></ul>
      ${fig("pay", "When your bank runs out you choose which properties to pay with.", "Paying in property")}
      <h3>Blocking</h3><ul><li>When someone targets you and you hold a Planning Objection, you're asked whether to block. They can answer with their own, and so on.</li></ul>
      ${fig("block", "", "The Block it? prompt")}
      <p class="note">${(() => { const n = (k) => CARDS.filter((c) => c.kind === k).length; return `${BG.DECK_IDS.length} cards: ${n("money")} cash (£${CARDS.filter((c) => c.kind === "money").reduce((t, c) => t + c.value, 0)}m), ${n("prop")} properties, ${n("wild")} wildcards and ${n("action")} actions`; })()}. The Card glossary lists them all.</p>`;
  }
  function helpGroups() {
    return `<p class="sub">Rent shown for 1, 2 and 3 cards. A completed development can also take Planning Approval (+£3m) and a Penthouse (+£4m).</p>` +
      GROUPS.map((g) => `<div class="gg" style="--g:${g.color}"><div class="gg-h"><span class="pill full" style="--g:${g.color}">${g.code}</span><b>${g.name}</b><span class="r">${g.size} cards</span></div>
        <div class="gg-r">${g.rents.map((r, i) => `<span>${i + 1} card${i ? "s" : ""}<b>£${r}m</b></span>`).join("")}</div>
        <p>${g.deck.join(", ")}</p></div>`).join("");
  }
  function showHelp(tab = "basics") {
    const tabs = [["basics", "How to play"], ["cards", "Cards"], ["groups", "Groups"], ["opps", "Opponents"]];
    const body = tab === "cards" ? helpCards() : tab === "groups" ? helpGroups() : tab === "opps" ? helpOpps() : helpBasics();
    openSheet(`<div class="rules help"><h2>Help</h2><div class="seg" style="margin:10px 0 6px">${tabs.map(([k, l]) => `<button type="button" data-tab="${k}" class="${k === tab ? "on" : ""}">${l}</button>`).join("")}</div>${body}</div>
      <div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => {
      sh.classList.add("wide");
      sh.querySelector("[data-x]").addEventListener("click", () => closeSheet());
      sh.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showHelp(b.dataset.tab)));
      const q = sh.querySelector("#glq");
      if (q) q.addEventListener("input", () => {
        const v = q.value.trim().toLowerCase(); let n = 0;
        sh.querySelectorAll(".gl").forEach((r) => { const ok = !v || r.dataset.k.includes(v); r.classList.toggle("hidden", !ok); if (ok) n++; });
        sh.querySelectorAll("#glList .sect, #glList .gfig").forEach((h) => h.classList.toggle("hidden", !!v));
        sh.querySelector("#glNone").classList.toggle("hidden", n > 0);
      });
    });
  }
  const showRules = () => showHelp("basics");
  function helpOpps() {
    return `<p class="sub">Your opponents are picked at random from these ten, and no two in a game share a style. Each plays to their style on top of the difficulty you chose: Easy makes more mistakes, Shark plans two plays ahead.</p>
      <div class="sty-list">${Object.values(AI.STYLES).map((x, i) => `<div class="sty-r"><span class="av" style="background:${["#4FC3F7", "#FFC145", "#3DDC97", "#9C8CFF", "#FF8FC4", "#FF9F43", "#FF5A5F", "#2EC4B6", "#A6D94B", "#C8A27A"][i]};color:#111">${x.name[0]}</span><div><b>${x.name} <span class="sty-t">${x.title}</span></b><small>${x.desc}</small></div></div>`).join("")}</div>`;
  }
  function showLog() {
    let last = -1;
    const items = S.log.slice().reverse().map((l) => { let h = ""; if (l.n !== last) { h = `<div class="tn">Turn ${l.n}</div>`; last = l.n; } return h + `<div>${esc(l.t)}</div>`; }).join("");
    openSheet(`<h2>Game log</h2><div class="log">${items}</div><div class="acts"><button class="btn" data-x>Close</button></div>`, (sh) => sh.querySelector("[data-x]").addEventListener("click", () => closeSheet()));
  }
  function showMenu() {
    const sp = speedKey(), order = ["slow", "normal", "fast"];
    openSheet(`<h2>Menu</h2><p class="sub">Your game is saved as you play. Quit any time and pick Continue game on the main menu to carry on.</p><div class="opts">
      <button class="opt top" data-a="rules"><span>How to play<small>The screen, your turn, paying and blocking, with screenshots</small></span></button>
      <button class="opt top" data-a="cards"><span>Card glossary<small>Every card and what it does</small></span></button>
      <button class="opt" data-a="speed"><span>Game speed<small>How long each AI play stays on screen</small></span><span class="r">${SPEED_NAME[sp]}</span></button>
      <button class="opt" data-a="pause"><span>${paused ? "Resume AI play" : "Pause AI play"}<small>Step through AI turns one play at a time with Next</small></span></button></div>
      <div class="acts"><button class="btn" data-a="resume">Resume</button><button class="btn primary" data-a="quit">Quit to menu</button></div>`, (sh) => {
      sh.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => {
        const a = b.dataset.a;
        if (a === "resume") closeSheet();
        if (a === "speed") { store.set("speed", order[(order.indexOf(sp) + 1) % 3]); showMenu(); }
        if (a === "rules") showHelp("basics");
        if (a === "cards") showHelp("cards");
        if (a === "quit") { closeSheet(true); clearTimeout(timer); clearFx(); showStart(); }
        if (a === "pause") { closeSheet(); setPaused(!paused); }
      }));
    });
  }

  // ---------- start screen ----------
  let lastOpts = null;
  function segVal(id) { return $(id + " .on").dataset.v; }
  document.querySelectorAll(".seg").forEach((seg) => seg.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    store.set("setup", { opps: segVal("#fOpps"), level: segVal("#fLevel"), name: $("#fName").value });
  }));
  function showStart() {
    $("#game").classList.add("hidden"); $("#start").classList.remove("hidden");
    const saved = store.get("save", null);
    $("#btnContinue").classList.toggle("hidden", !(saved && saved.v === 4 && saved.winner == null));
    const st = store.get("stats", null);
    $("#statsLine").textContent = st && st.played ? `${st.won} wins from ${st.played} games${st.best ? ` · fastest win: round ${st.best}` : ""}${st.bestStreak > 1 ? ` · best streak ${st.bestStreak}` : ""}` : "";
  }
  function startGame(opts, daily) {
    lastOpts = opts;
    const n = Math.max(1, Math.min(MAX_AI, +opts.opps || 3));
    const seed = daily ? E.seedFrom("bg27-" + todayStr()) : (Math.random() * 2 ** 32) >>> 0;
    let r = seed || 1; const rand = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
    const players = [{ name: opts.name || "You", ai: false }].concat(AI.pickStyles(n, rand).map((k) => ({ name: AI.STYLES[k].name, ai: true, level: opts.level, style: k })));
    const first = seed % (n + 1);
    S = E.newGame({ seed, players, first });
    S.daily = !!daily;
    S.log.unshift({ t: `${daily ? "Daily deal" : "New game"}: ${players[first].name} goes first.`, p: -1, n: 0 });
    winShown = false; seenHand = new Set(); lastTurnShown = -1; DL = null; PREV = null; LAST = {}; paused = false; Object.keys(DG_SEEN).forEach((k) => delete DG_SEEN[k]); RC = null; rcOpen = false; lastPlayEv = null;
    clearTimeout(timer); clearFx();
    enterGame();
  }
  function todayStr() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function enterGame() {
    $("#start").classList.add("hidden"); $("#game").classList.remove("hidden");
    handleEvents();
    save();
    tick();
  }
  function readSetup() { return { opps: segVal("#fOpps"), level: segVal("#fLevel"), name: $("#fName").value.trim().slice(0, 14) || "You" }; }
  $("#setupForm").addEventListener("submit", (e) => { e.preventDefault(); store.set("setup", readSetup()); startGame(readSetup(), false); });
  $("#btnDaily").addEventListener("click", () => startGame(readSetup(), true));
  $("#btnContinue").addEventListener("click", () => {
    const saved = store.get("save", null);
    if (!saved || saved.v !== 4) return;
    S = saved; S.events = []; winShown = false; seenHand = new Set(); lastTurnShown = S.turnCount; DL = null; PREV = null; LAST = {}; paused = false; Object.keys(DG_SEEN).forEach((k) => delete DG_SEEN[k]); RC = null; rcOpen = false; lastPlayEv = null;
    clearTimeout(timer); clearFx();
    lastOpts = { opps: S.players.length - 1, level: S.players[1].level, name: S.players[0].name };
    enterGame();
  });
  $("#btnRules0").addEventListener("click", showRules);
  $("#btnCards0").addEventListener("click", () => showHelp("cards"));
  $("#btnStats0").addEventListener("click", showStats);

  // ---------- game screen wiring (delegated) ----------
  $("#hand").addEventListener("click", (e) => { const b = e.target.closest(".card"); if (b) cardFlow(+b.dataset.id); });
  $("#mySets").addEventListener("click", (e) => { const b = e.target.closest(".set"); if (b) setFlow(+b.dataset.sid, ME); });
  $("#opps").addEventListener("click", (e) => { const b = e.target.closest("[data-opp]"); if (b) oppFlow(+b.dataset.opp); });
  $("#goals").addEventListener("click", (e) => { if (e.target.closest("#gBank")) bankFlow(); else if (e.target.closest("#gDev")) showRules(); });
  $("#stage").addEventListener("click", (e) => {
    const st = e.target.closest(".set"); if (st && S) return setFlow(+st.dataset.sid, +st.dataset.owner);
    const b = e.target.closest("[data-st]"); if (!b || !S) return;
    if (b.dataset.st === "pause") setPaused(!paused);
    if (b.dataset.st === "next") aiStep();
  });
  $("#btnEnd").addEventListener("click", () => { if (S && S.turn === ME) act(ME, { type: "end" }); });
  $("#btnRules").addEventListener("click", showRules);
  $("#btnLog").addEventListener("click", showLog);
  $("#btnHome").addEventListener("click", showMenu);
  $("#btnPause").addEventListener("click", () => { if (!S) return; if (paused && !$("#sheet").classList.contains("hidden")) return; paused ? setPaused(false) : showPause(); });
  const soundBtn = $("#btnSound");
  soundBtn.classList.toggle("muted", !sound);
  soundBtn.addEventListener("click", () => { sound = !sound; store.set("sound", sound); soundBtn.classList.toggle("muted", !sound); if (sound) beep("play"); });

  // restore setup choices
  const su = store.get("setup", null);
  if (su) {
    $("#fName").value = su.name || "You";
    document.querySelectorAll("#fOpps button").forEach((b) => b.classList.toggle("on", b.dataset.v === String(Math.min(MAX_AI, +su.opps || 3))));
    document.querySelectorAll("#fLevel button").forEach((b) => b.classList.toggle("on", b.dataset.v === su.level));
  }
  showStart();

  // debug hook for automated checks
  window.BG27 = { get state() { return S; }, set state(v) { S = v; }, act, cardHTML, seenHand: (ids) => { seenHand = new Set(ids); }, startGame, render, cardFlow, actionFlow, showPrompt, showWin, showStats, showHelp, drawStage, setPaused, stageSet: (dl, prev) => { DL = dl; PREV = prev || null; render(); }, stop: () => { clearTimeout(timer); clearFx(); } };
}
