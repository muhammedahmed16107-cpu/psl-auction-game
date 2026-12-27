/* Everything that draws the screen. It reads the state and never changes it. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, A = PSL.auction, M = PSL.media;
  const U = PSL.ui = {};
  const $ = U.$ = s => document.querySelector(s);
  const esc = U.esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const team = id => PSL.TEAMS.find(t => t.id === id);
  const COUNTRY = { UAE: "UAE", NEP: "Nepal", PAK: "Pakistan", AUS: "Australia", ENG: "England", WI: "West Indies", SA: "South Africa", NZ: "New Zealand", SL: "Sri Lanka", AFG: "Afghanistan", BAN: "Bangladesh", ZIM: "Zimbabwe", USA: "United States", IRE: "Ireland" };

  const logos = root => {
    root.querySelectorAll("img[data-logo]").forEach(i => M.logo(i, team(i.dataset.logo)));
    root.querySelectorAll("img[data-owner]").forEach(i => M.owner(i, team(i.dataset.owner)));
  };
  const owner = (id, cls = "") => `<img class="owner ${cls}" data-owner="${id}" alt="">`;
  const title = id => { const o = team(id).owner; return o.role + (o.company ? ", " + o.company : ""); };
  const logo = (id, cls = "") => `<img class="logo ${cls}" data-logo="${id}" alt="">`;
  /* A framed executive portrait. The photograph itself is never altered; only its frame reacts. */
  const frame = (id, size = "") => `<figure class="exec ${size}" style="--c1:${team(id).c1};--c2:${team(id).c2}">${owner(id, "full")}<figcaption>${esc(team(id).owner.name)}</figcaption></figure>`;
  /* Player thumbnails load only when they scroll into view. */
  let watcher = null;
  const loadThumb = img => M.loadPhoto(byId(img.dataset.thumb)).then(r => { if (r.url) { img.src = r.url; img.alt = byId(img.dataset.thumb).name; } });
  let catalogue = null;
  const byId = id => (catalogue = catalogue || Object.fromEntries(PSL.PLAYERS.concat(PSL.extraPlayers()).map(p => [p.id, p])))[id];
  const thumbs = root => root.querySelectorAll("img[data-thumb]").forEach(img => {
    img.src = M.silhouette;
    if (!("IntersectionObserver" in window)) return loadThumb(img);
    watcher = watcher || new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { watcher.unobserve(e.target); loadThumb(e.target); } }), { rootMargin: "200px" });
    watcher.observe(img);
  });
  const html = (el, markup) => { el.innerHTML = markup; logos(el); thumbs(el); };
  U.h = { html, logo, owner, frame, esc, team, title, country: c => COUNTRY[c] || c };

  /* Public reaction of a franchise on this lot. Nothing here reveals a secret limit. */
  U.mood = (state, id, thinking) => {
    const lot = state.lot, n = lot && lot.tally ? lot.tally[id] || 0 : 0;
    if (lot && lot.leader === id) return "Confident";
    if (n >= 3) return "Competitive";
    if (thinking === id) return "Thinking";
    return n ? "Interested" : "Watching";
  };

  let toastTimer;
  U.toast = text => { const t = $("#toast"); t.textContent = text; t.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600); };

  U.home = hasSave => html($("#app"), `
    <section class="hero">
      <p class="kicker">PSL 12 · Eight franchises · ${PSL.PLAYERS.length} players · PKR 45 to 50.5 crore</p>
      <h1>Build a champion<br><span>one paddle at a time</span></h1>
      <p>Seven computer franchises with secret price limits and their own temperaments. Retain, sign, then outbid them for the strongest squad.</p>
      <div class="row">${hasSave ? '<button class="gold" data-act="resume">Resume auction</button>' : ""}<button class="${hasSave ? "" : "gold"}" data-act="setup">Single Player</button><button data-act="setupMulti">Local Multiplayer (2–8)</button><button data-act="brands">Photos and logos</button></div>
      <div class="strip">${PSL.TEAMS.map(t => logo(t.id)).join("")}</div>
      <p class="small">Unofficial fan-made game. Not affiliated with the PCB, the PSL or any franchise. Player ratings are this game's own estimates.</p>
    </section>`);

  U.setup = (sel, prefs) => {
    const opt = (list, v) => list.map(([val, label]) => `<option value="${val}" ${String(val) === String(v) ? "selected" : ""}>${label}</option>`).join("");
    const check = (name, label, on) => `<label class="check"><input type="checkbox" name="${name}" ${on ? "checked" : ""}> ${label}</label>`;
    html($("#app"), `
    <form id="setup" class="setup">
      <h2>Choose your franchise</h2>
      <div class="teams">${PSL.TEAMS.map(t => `
        <label class="teamcard" style="--c1:${t.c1};--c2:${t.c2}">
          <input type="radio" name="team" value="${t.id}" ${sel.team === t.id ? "checked" : ""}>
          <span>${frame(t.id)}${logo(t.id, "big")}<b>${t.name}</b><small>${title(t.id)}</small><em>AI: ${t.persona}</em><small>${t.blurb}</small></span>
        </label>`).join("")}</div>
      <h2>Game mode</h2>
      <div class="modes">
        <label class="mode"><input type="radio" name="mode" value="official" checked><span><b>Official PSL 12</b><small>Announced signings and retentions are filled in.</small></span></label>
        <label class="mode"><input type="radio" name="mode" value="custom"><span><b>Custom simulation</b><small>Choose your own direct signing. Computer teams choose theirs.</small></span></label>
      </div>
      <h2>Auction settings</h2>
      <div class="fields">
        <label>AI difficulty<select name="difficulty">${opt([["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["expert", "Expert"]], sel.difficulty)}</select></label>
        <label>Bidding clock<select name="pace">${opt([["relaxed", "Relaxed (15s)"], ["standard", "Broadcast (10s)"], ["fast", "Fast (6s)"]], prefs.pace)}</select></label>
        <label>Minimum squad<select name="squadMin">${opt([[15, 15], [16, 16]], 16)}</select></label>
        <label>Maximum squad<select name="squadMax">${opt([[18, 18], [20, 20]], 20)}</select></label>
        <label>Overseas limit<select name="overseasMax">${opt([[6, 6], [7, 7], [8, 8]], 7)}</select></label>
      </div>
      <div class="checks">${check("sound", "Sound effects", prefs.sound)}${check("voice", "Auctioneer voice", prefs.voice)}${check("photos", "Online photos and logos (Wikipedia)", prefs.photos)}${check("stars", "Include Archer, Russell, Maxwell and Williamson (PSL 12 availability NOT confirmed)", false)}${check("blind", "Blind scouting: hide ratings and guide prices", false)}</div>
      <div class="row"><button type="button" data-act="testVoice">Hear the auctioneer</button></div>
      <p class="small">Rival limits are always secret. Every squad needs at least ${R.ROLE_MIN.Batter} batters, ${R.ROLE_MIN.Wicketkeeper} wicketkeeper, ${R.ROLE_MIN["All-rounder"]} all-rounders and ${R.ROLE_MIN.Bowler} bowlers. Hard and Expert also hide guide prices.</p>
      <p class="small">AI styles are invented for this game. The real owners do not take part and do not bid this way.</p>
      <div class="row"><button type="button" data-act="home">Back</button><button class="gold" type="submit">Enter the auction room</button></div>
    </form>`);
  };

  /* The auction room is built once per lot; update() then refreshes the live parts. */
  U.room = (state, prefs) => {
    const lot = state.lot, p = state.byId[lot.playerId], hideR = state.blind, hideG = state.blind || state.difficulty === "hard" || state.difficulty === "expert";
    const stat = (label, v) => `<div class="stat"><span>${label}</span><i><u style="width:${hideR ? 0 : v}%"></u></i><b>${hideR ? "?" : v || "–"}</b></div>`;
    html($("#app"), `
    <div class="room">
      <section class="card playercard">
        <div class="portrait"><img id="face" alt=""><span class="cat ${R.category(p)}">${state.blind ? "Blind lot" : R.category(p)}</span><small id="credit"></small><label class="filebtn">Upload photo<input type="file" accept="image/*" data-kind="player" data-id="${p.id}"></label></div>
        <div class="pinfo">
          <p class="kicker">Lot ${state.lotIndex + 1} of ${state.order.length}${state.phase === "accelerated" ? " · Accelerated round" : ""}</p>
          <h2>${esc(p.name)}</h2>
          <p class="role">${p.role} · ${COUNTRY[p.country] || esc(p.country)}${R.overseas(p) ? " · Overseas" : ""}</p>
          <dl>
            <div><dt>Age</dt><dd>${R.age(p)}</dd></div><div><dt>Bats</dt><dd>${p.bat}</dd></div>
            <div><dt>Bowls</dt><dd>${p.bowl}</dd></div><div><dt>Base</dt><dd>${R.short(lot.base)}</dd></div>
            <div><dt>PSL 2026</dt><dd>${p.recentFranchise ? team(p.recentFranchise).short : "Not listed"}</dd></div>
            <div><dt>PSL 12 status</dt><dd>${({"announced-signing":"Announced signing","reported-signing":"Reported signing","reported-retention":"Reported retention"})[p.status]||"Provisional"}</dd></div>
            <div><dt>Guide value</dt><dd>${hideG ? "Hidden" : R.short(R.marketValue(p, state.scale))}</dd></div>
          </dl>
          ${stat("Batting", p.batting)}${stat("Bowling", p.bowling)}
        </div>
      </section>
      <section class="card stage">
        <div class="auctioneer" id="auctioneer"><svg viewBox="0 0 120 90" aria-hidden="true"><path d="M30 90V52h60v38z" fill="#5a3a12" stroke="#d9ae45" stroke-width="2"/><path d="M24 44h72v10H24z" fill="#8a5a22"/><text x="60" y="77" text-anchor="middle" font-size="15" font-weight="800" fill="#ffe39a">PSL 12</text><g class="hammer"><path d="M58 30l26-14 4 7-26 14z" fill="#c99448"/><rect x="78" y="6" width="16" height="24" rx="4" transform="rotate(-28 86 18)" fill="#e0b36a"/></g><circle cx="42" cy="28" r="9" fill="#d9ae45"/><path d="M28 44c1-11 8-14 14-14s13 3 14 14z" fill="#22345f"/></svg><span>Auctioneer</span></div>
        <div class="clock" id="clock"><b id="secs"></b></div>
        <p class="kicker" id="bidlabel"></p>
        <div class="amount" id="amount"></div>
        <div class="leader" id="leader"></div>
        <p class="reason" id="reason"></p>
        <div class="buttons">
          <button class="gold paddle" data-act="bid" id="bidBtn"></button>
          <button data-act="jump" id="jumpBtn"></button>
          <button data-act="pass" id="passBtn">Pass this player</button>
          <button data-act="pause" id="pauseBtn">Pause</button>
        </div>
        <div class="proxy">
          <label for="limit">Auto-bid up to (crore)</label>
          <input id="limit" type="number" inputmode="decimal" min="0" step="0.05" placeholder="e.g. 3.5">
          <button data-act="proxy" id="proxyBtn">Set</button>
          <small id="proxyNote">Private: rivals never see it.</small>
        </div>
      </section>
      <section class="card purse" id="mine"></section>
      <section class="card tablebox"><h3>Franchise desks</h3><ul id="purses">${state.teams.map(t => `<li data-team="${t.id}" style="--c1:${team(t.id).c1};--c2:${team(t.id).c2}"><div class="faces">${logo(t.id)}</div>${frame(t.id, "desk")}<span>${team(t.id).short}${t.human ? (state.mode === "multi" ? " (human)" : " (you)") : ""}</span><i class="mood"></i><b></b><em></em><mark>BIDDING</mark></li>`).join("")}</ul></section>
      <section class="card lotbox"><h3>Bidding on this player</h3><ol id="lotlog"></ol></section>
      <section class="card feedbox"><h3>Auction feed</h3><ol id="feed"></ol></section>
    </div>`);
    M.portrait($("#face"), $("#credit"), p, prefs.photos);
  };

  U.update = (state, live) => {
    const lot = state.lot; if (!lot) return;
    const p = state.byId[lot.playerId], me = A.team(state, state.myTeam), next = A.nextPrice(state), why = R.whyNot(state, me, p, next), lead = lot.leader;
    $("#bidlabel").textContent = lead ? "Current bid" : "Opening price";
    const amount = $("#amount"), text = R.short(lot.bid);
    if (amount.textContent !== text) { amount.textContent = text; amount.classList.remove("pop"); void amount.offsetWidth; amount.classList.add("pop"); }
    const key = lead || "none";
    if ($("#leader").dataset.key !== key) { $("#leader").dataset.key = key; html($("#leader"), lead ? `${logo(lead)}${owner(lead)}<span>${team(lead).name}${lead === state.myTeam ? " (you)" : ""}<small>${team(lead).owner.name}, ${title(lead)}</small></span>` : "<span>Waiting for the first paddle</span>"); }
    const jump = next + R.increment(next) * 3;
    const leading = lead === state.myTeam;
    $("#bidBtn").textContent = leading ? "You lead" : "Bid " + R.short(next);
    $("#bidBtn").disabled = leading || !!why;
    $("#jumpBtn").textContent = "Jump to " + R.short(jump);
    $("#jumpBtn").disabled = leading || !!R.whyNot(state, me, p, jump);
    $("#reason").textContent = leading ? "" : why;
    $("#pauseBtn").textContent = live.paused ? "Resume clock" : "Pause";
    $("#proxyBtn").textContent = live.limit ? "Cancel" : "Set";
    $("#proxyNote").textContent = live.limit ? "Auto-bidding up to " + R.money(live.limit) + ". Rivals cannot see this." : "Private: rivals never see it.";

    const c = R.counts(state, me), cfg = state.cfg;
    html($("#mine"), `<h3>${logo(me.id)} ${team(me.id).name}</h3>
      <div class="big">${R.short(me.purse)}</div><p class="small">remaining of ${R.short(me.budget || cfg.purse)}${cfg.minSpend && R.spent(me) < cfg.minSpend ? " · " + R.short(cfg.minSpend - R.spent(me)) + " to reach minimum spend" : ""}</p>
      <p>${c.total}/${cfg.squadMax} players (min ${cfg.squadMin}) · ${c.overseas}/${cfg.overseasMax} overseas · ${Math.max(0, cfg.squadMax - c.total)} slots left</p>
      <ul class="roles">${Object.keys(R.ROLE_MIN).map(r => `<li class="${c[r] >= R.ROLE_MIN[r] ? "ok" : ""}">${r}<b>${c[r]}/${R.ROLE_MIN[r]}</b></li>`).join("")}</ul>`);
    for (const t of state.teams) {
      const seat = document.querySelector(`#purses li[data-team="${t.id}"]`);
      seat.querySelector("b").textContent = R.short(t.purse);
      seat.querySelector("em").textContent = t.squad.length + " players";
      const mood = U.mood(state, t.id, live.ai && live.ai.teamId);
      seat.querySelector(".mood").textContent = mood; seat.dataset.mood = mood.toLowerCase();
      const on = t.id === lead, stamp = on ? lot.playerId + ":" + lot.bid : "";
      if (seat.dataset.stamp !== stamp) { seat.classList.remove("leading"); if (on) { void seat.offsetWidth; seat.classList.add("leading"); } seat.dataset.stamp = stamp; }
    }
    html($("#lotlog"), (lot.log || []).slice(0, 12).map(b => `<li style="--c2:${team(b.teamId).c2}">${logo(b.teamId)} ${team(b.teamId).short}<b>${R.short(b.price)}</b></li>`).join("") || "<li>No bids yet</li>");
    html($("#feed"), state.feed.slice(0, 25).map(f => {
      const n = esc(state.byId[f.playerId].name), t = f.teamId ? team(f.teamId).short : "";
      return f.type === "bid" ? `<li>${logo(f.teamId)} ${t} bid ${R.short(f.price)} for ${n}</li>` : f.type === "sold" ? `<li class="sold">${logo(f.teamId)} SOLD ${n} → ${t}, ${R.short(f.price)}</li>` : `<li class="unsold">UNSOLD ${n}</li>`;
    }).join(""));
  };

  U.clock = (left, total) => {
    const c = $("#clock"); if (!c) return;
    c.style.setProperty("--p", Math.max(0, left / total) * 100);
    $("#secs").textContent = Math.ceil(Math.max(0, left) / 1000);
    c.classList.toggle("final", left <= 3200);
  };

  U.hammer = (state, result) => {
    const o = $("#overlay"), p = state.byId[result.playerId], t = result.teamId && team(result.teamId);
    const react = (id, mood) => `<span class="react" data-mood="${mood}">${frame(id, "small")}<i>${mood}</i></span>`;
    html(o, t ? `<div class="verdict sold"><div class="gavel"><i></i><u></u></div><div class="block"></div><h2>SOLD</h2><p>${esc(p.name)}</p><div class="faces">${logo(t.id, "big")}${react(t.id, "happy")}</div><p>${t.name}</p><small>${t.owner.name}, ${title(t.id)}</small><br><strong>${R.money(result.price)}</strong>${result.losers && result.losers.length ? `<div class="faces losers">${result.losers.map(id => react(id, "disappointed")).join("")}</div>` : ""}</div>`
      : `<div class="verdict unsold"><h2>UNSOLD</h2><p>${esc(p.name)}</p><small>${result.round === "main" ? "Returns in the accelerated round" : "Goes back to the pool"}</small></div>`);
    o.hidden = false;
  };
  U.hideOverlay = () => { $("#overlay").hidden = true; };

  U.squads = (state, id) => `<h2>Squads</h2><div class="tabs">${state.teams.map(t => `<button data-act="squad" data-id="${t.id}" class="${t.id === id ? "on" : ""}">${logo(t.id)} ${team(t.id).short}</button>`).join("")}</div>
    <div class="ownerhead">${frame(id, "small")}<div><h3>${logo(id)} ${team(id).name}: ${R.short(A.team(state, id).purse)} left</h3><p class="ownerline">${team(id).owner.name}, ${title(id)}</p></div></div>${U.squadGroups(state, A.team(state, id)) || "<p>No players yet</p>"}<p class="small">✈ overseas player</p>`;

  U.pool = state => {
    const owner = {}; for (const t of state.teams) for (const x of t.squad) owner[x.id] = team(t.id).short;
    const upcoming = new Set(state.order.slice(state.lotIndex));
    const sold = new Set(Object.keys(owner)), unsold = [...new Set(state.history.filter(h => !h.teamId).map(h => h.playerId))].filter(id => !sold.has(id));
    return `<h2>Player pool</h2><h3>Unsold players (${unsold.length})</h3><p class="small">${unsold.map(id => esc(state.byId[id].name)).join(", ") || "None so far"}</p><input id="search" type="search" placeholder="Search name or role"><div class="scroll"><table><thead><tr><th>Player</th><th>Role</th><th>Status</th></tr></thead><tbody id="poolRows">${state.players.filter(p => !p.extra || owner[p.id] || state.order.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name)).map(p => `<tr><td>${esc(p.name)}</td><td>${p.role}</td><td>${owner[p.id] || (upcoming.has(p.id) ? "Still to come" : "Unsold")}</td></tr>`).join("")}</tbody></table></div>`;
  };

  U.showDialog = markup => { const d = $("#dialog"); html($("#dialogBody"), markup); if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute("open", ""); } };

  const photoSummary = () => { const v = Object.values(M.photoStatus); return v.length ? `${v.filter(r => r.url).length} loaded, ${v.filter(r => !r.url).length} missing` : ""; };
  U.brands = () => {
    const row = (t, kind) => `<div class="brandrow">${kind === "logo" ? logo(t.id, "big") : owner(t.id, "mid")}
        <span><b>${kind === "logo" ? "Logo" : esc(t.owner.name)}</b><small id="st-${kind}-${t.id}">Checking…</small></span>
        <label class="filebtn">Add image<input type="file" accept="image/*" data-kind="${kind}" data-id="${t.id}"></label>
        <button data-act="removeImage" data-kind="${kind}" data-id="${t.id}">Remove</button></div>`;
    html($("#app"), `<div class="brands"><h2>Photos and logos</h2>
      <div class="card"><h3>Get real photos into the game</h3>
        <p class="small">1. <b>Save web photos</b>: downloads every freely licensed Wikimedia photo found and keeps it on this device for offline play (needs internet once; many people have none).<br>2. <b>Add many photos</b>: pick files named after the person, such as "Javed Afridi.jpg" or "babar-azam.jpg". Only use pictures you have permission to use, and check each face.<br>3. <b>Export photo pack</b>: downloads photopack.js. Put it in the assets folder so the photos travel with the game, including on GitHub Pages.</p>
        <div class="row"><button class="gold" data-act="saveOffline">Save web photos</button><label class="filebtn">Add many photos<input type="file" id="bulk" accept="image/*" multiple></label><button data-act="exportPack">Export photo pack</button><button data-act="home">Done</button></div>
        <p id="photoStatus" class="small"></p></div>
      <p>This screen shows which pictures really loaded on this device. To fix a missing or wrong one, tap <b>Add image</b> and choose a picture you saved. It stays in this browser.</p>
      <p class="small">Franchise logos are trademarks. Use them for private play, and get permission before publishing the game. Ownership checked 26 Dec 2026.</p>
      ${PSL.TEAMS.map(t => `<div class="card"><h3>${t.name}</h3><p class="small">${title(t.id)}${t.owner.note ? ". " + t.owner.note : ""}. <a href="${t.owner.source}" target="_blank" rel="noopener">Source</a></p>${row(t, "logo")}${row(t, "owner")}</div>`).join("")}
      <h2>Player photos</h2>
      <p class="small">Checking all ${PSL.PLAYERS.length} takes a few minutes and needs internet. Photos that load are remembered.</p>
      <div class="row"><button class="gold" data-act="checkPhotos">Check all player photos</button><button data-act="report">Download report</button><span id="photoProgress">${photoSummary()}</span></div>
      <div class="card">${PSL.PLAYERS.filter(p => M.photoStatus[p.id]).sort((a, b) => !!M.photoStatus[a.id].url - !!M.photoStatus[b.id].url).map(p => { const r = M.photoStatus[p.id]; return `<div class="photorow"><img src="${esc(r.url || M.silhouette)}" alt=""><span><b>${esc(p.name)}</b><small class="${r.url ? "good" : "bad"}">${esc(r.url ? "Loaded: " + r.from : "Missing: " + r.why)}</small></span><label class="filebtn">Add image<input type="file" accept="image/*" data-kind="player" data-id="${p.id}"></label></div>`; }).join("") || '<p class="small">Nothing checked yet.</p>'}</div>
      <div class="row"><button class="gold" data-act="home">Done</button></div></div>`);
    for (const t of PSL.TEAMS) for (const kind of ["logo", "owner"]) M.load(kind, t).then(r => {
      const el = document.getElementById(`st-${kind}-${t.id}`); if (!el) return;
      el.textContent = r ? "Loaded: " + r.from + (r.licence ? " (" + r.licence + ")" : "") : "Not loaded";
      el.className = r ? "good" : "bad";
    });
  };

})(globalThis.PSL = globalThis.PSL || {});
