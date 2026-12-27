/* The screens before and after the live auction. */
(function (PSL) {
  "use strict";
  const R = PSL.rules, A = PSL.auction, H = PSL.phases, U = PSL.ui, M = PSL.media;
  const { html, logo, owner, frame, esc, team, title, country } = U.h;
  const thumb = p => `<img class="thumb" data-thumb="${p.id}" alt="${esc(p.name)} (no photo)">`;
  const HOW = { retained: "Retained", signed: "Direct signing", auction: "Auction", completion: "Squad completion" };
  const local = p => R.overseas(p) ? "Overseas" : "Domestic";
  const STEPS = ["Franchise", "Owner", "Retentions", "Direct signing", "Overview", "Auction", "Final squads", "Playing XI", "Comparison"];
  const steps = n => `<ol class="steps">${STEPS.map((s, i) => `<li class="${i === n ? "on" : i < n ? "done" : ""}">${s}</li>`).join("")}</ol>`;
  const purseBar = (state, t, extra = "") => `<div class="moneybar">
    <div><span>Budget</span><b>${R.short(t.budget)}</b></div><div><span>Committed</span><b>${R.short(R.spent(t))}</b></div>
    <div><span>Remaining</span><b class="${t.purse < 0 ? "bad" : ""}">${R.short(t.purse)}</b></div><div><span>Players kept</span><b>${t.squad.length}/${state.cfg.maxKept}</b></div>${extra}</div>`;
  const head = (state, kicker, heading) => `<header class="phasehead" style="--c1:${team(state.myTeam).c1};--c2:${team(state.myTeam).c2}">${frame(state.myTeam, "small")}<div>${logo(state.myTeam, "big")}<p class="kicker">${kicker}</p><h2>${heading}</h2><p class="small">${esc(team(state.myTeam).owner.name)}, ${esc(title(state.myTeam))}</p></div></header>`;

  U.intro = state => {
    const t = team(state.myTeam), o = t.owner;
    html(U.$("#app"), `${steps(1)}<section class="intro" style="--c1:${t.c1};--c2:${t.c2}">
      ${frame(t.id, "hero")}
      <div>${logo(t.id, "big")}<p class="kicker">Your franchise</p><h1>${t.name}</h1>
        <h3>${esc(o.name)}</h3><p>${esc(title(t.id))}</p>${o.note ? `<p class="small">${esc(o.note)}.</p>` : ""}
        <p class="small"><a href="${o.source}" target="_blank" rel="noopener">Ownership source</a>, checked 26 December 2026. No photo yet? Use <b>Photos</b> on the home screen.</p>
        <p>${state.official ? "<b>Official PSL 12 mode:</b> announced signings and retentions are already filled in." : "<b>Custom simulation:</b> everyone is open. You choose your own direct signing."}</p>
        <p>Purse ${R.money(state.cfg.purse)}, or ${R.money(state.cfg.enhanced)} with a direct signing. Minimum spend ${R.money(state.cfg.minSpend)}.</p>
        <div class="row"><button data-act="home">Home</button><button class="gold" data-act="toRetain">Manage retentions</button></div></div></section>`);
  };

  U.retain = state => {
    const t = A.team(state, state.myTeam), kept = new Map(t.squad.map(x => [x.id, x]));
    const cands = H.candidates(state, t.id);
    /* Announced signings who were not in last season's squad appear first. */
    const newcomers = t.squad.filter(x => x.how === "signed" && !cands.some(c => c.id === x.id)).map(x => ({ id: x.id, p: state.byId[x.id], previous: 0, price: x.price, blocked: "" }));
    const spend = t.squad.filter(x => x.how === "retained").reduce((n, x) => n + x.price, 0), why = H.problem(state, t);
    const card = c => {
      const e = kept.get(c.id), p = c.p;
      return `<li class="pcard ${e ? "kept" : ""} ${c.blocked ? "blocked" : ""}" data-player-id="${c.id}">${thumb(p)}
        <div class="pc"><b>${esc(p.name)}</b><small>${country(p.country)} · ${p.role} · ${local(p)}</small><small>${state.blind ? "" : R.category(p) + " · "}${p.bowl !== "None" && p.bowl !== "Not recorded" ? p.bowl : p.bat !== "Not recorded" ? p.bat + " bat" : p.role}</small>
        <small>Previous price: <b>${c.previous ? R.short(c.previous) : "Not in last squad"}</b> · ${e && e.how === "signed" ? "Signing" : "Retention"} price: <b>${R.short(e ? e.price : c.price)}</b></small>
        ${e && e.announced ? '<small class="good">Announced for PSL 12</small>' : ""}${c.blocked ? `<small class="bad">${c.blocked}</small>` : ""}</div>
        <button data-act="keep" data-id="${c.id}" ${c.blocked ? "disabled" : ""} class="${e ? "" : "gold"}">${e ? (e.how === "signed" ? "Release signing" : "Release") : "Retain"}</button></li>`;
    };
    html(U.$("#app"), `${steps(2)}${head(state, "Retention phase", "Choose who stays")}
      <div class="sticky">${purseBar(state, t, `<div><span>Retention spend</span><b>${R.short(spend)}</b></div>`)}<p class="reason">${why}</p>
      <div class="row"><button class="gold" data-act="confirmRetain" ${why ? "disabled" : ""}>Confirm retentions</button><button data-act="skipRetain">Skip retentions</button></div></div>
      <p class="small">Up to ${state.cfg.maxKept} players, counting direct signings. Using all ${state.cfg.maxKept} means releasing a top-price player. Retention price is last season's salary: the PCB has not published PSL 12 retention prices. Deadline: ${PSL.PSL12.retentionDeadline}.</p>
      <ul class="cards">${newcomers.concat(cands).map(card).join("")}</ul>`);
  };

  U.sign = (state, pick) => {
    const t = A.team(state, state.myTeam), mine = t.squad.filter(x => x.how === "signed");
    const open = mine.length < state.cfg.directLimit && t.squad.length < state.cfg.maxKept;
    const list = open ? H.eligible(state) : [];
    const chosen = pick && list.find(p => p.id === pick), price = chosen && H.signingPrice(chosen);
    const after = chosen ? Math.max(t.budget, state.cfg.enhanced) - R.spent(t) - price.price : 0;
    const why = H.problem(state, t);
    html(U.$("#app"), `${steps(3)}${head(state, "Direct signing phase", "Marquee signing")}
      <div class="sticky">${purseBar(state, t)}
      ${chosen ? `<div class="confirm">${thumb(chosen)}<span><b>Sign ${esc(chosen.name)} for ${R.short(price.price)}?</b><small>${price.estimate ? "Game estimate: fee not published." : "Published fee."} Purse afterwards: ${R.short(after)}</small></span><button class="gold" data-act="doSign" data-id="${chosen.id}">Confirm signing</button><button data-act="cancelSign">Cancel</button></div>` : ""}
      <p class="reason">${why}</p>
      <div class="row"><button data-act="backRetain">Back to retentions</button><button data-act="skipSign">Skip direct signing</button><button class="gold" data-act="confirmSign" ${why ? "disabled" : ""}>Continue</button></div></div>
      ${mine.length ? `<h3>Your direct signing${mine.length > 1 ? "s" : ""}</h3><ul class="cards">${mine.map(x => { const p = state.byId[x.id]; return `<li class="pcard kept">${thumb(p)}<div class="pc"><b>${esc(p.name)}</b><small>${country(p.country)} · ${p.role}</small><small>${R.short(x.price)}${x.announced ? " · announced for PSL 12" : ""}</small></div><button data-act="unsign" data-id="${x.id}">${x.announced ? "Release" : "Cancel signing"}</button></li>`; }).join("")}</ul>` : ""}
      ${open ? `<h3>Eligible marquee players (${list.length})</h3><p class="small">Announced PSL 12 signings, plus overseas players rated 80+ who were in no PSL 11 squad. PSL 10 appearances are not checked. ${state.stars ? "Unconfirmed stars are switched on." : ""}</p>
      <ul class="cards">${list.map(p => { const s = H.signingPrice(p); return `<li class="pcard" data-player-id="${p.id}">${thumb(p)}<div class="pc"><b>${esc(p.name)}</b><small>${country(p.country)} · ${p.role}</small>${state.blind ? "" : `<small>Batting ${p.batting} · Bowling ${p.bowling || "–"} · ${R.category(p)}</small>`}<small>${R.short(s.price)} ${s.estimate ? "(estimate)" : "(published)"}</small>${p.status === "unconfirmed" ? '<small class="bad">Availability not confirmed</small>' : ""}</div><button class="gold" data-act="pickSign" data-id="${p.id}">Select</button></li>`; }).join("")}</ul>`
      : `<p>${mine.length >= state.cfg.directLimit ? "You have used your direct signing." : "All " + state.cfg.maxKept + " places are filled by retentions."}</p>`}`);
  };

  const names = (state, t, how) => t.squad.filter(x => x.how === how).map(x => `<li>${esc(state.byId[x.id].name)} <small>${R.short(x.price)}</small></li>`).join("") || "<li><small>None</small></li>";
  U.overview = state => {
    const mine = A.team(state, state.myTeam);
    html(U.$("#app"), `${steps(4)}${head(state, "Before the auction", "Squads and budgets")}
      <div class="grid8">${state.teams.map(t => `<div class="card teamover ${t.id === state.myTeam ? "me" : ""}" style="--c1:${team(t.id).c1};--c2:${team(t.id).c2}">
        <div class="ownerhead">${frame(t.id, "small")}<div>${logo(t.id)} <b>${team(t.id).short}${t.human ? (state.mode === "multi" ? " (human)" : " (you)") : ""}</b><small>${esc(team(t.id).owner.name)}</small></div></div>
        <p>Budget ${R.short(t.budget)} · Spent ${R.short(R.spent(t))} · <b>Left ${R.short(t.purse)}</b></p>
        <h4>Retained</h4><ul>${names(state, t, "retained")}</ul><h4>Direct signing</h4><ul>${names(state, t, "signed")}</ul></div>`).join("")}</div>
      <p class="small">Auction day: ${PSL.PSL12.auctionDate}. ${state.mode === "multi" ? "" : `You keep ${mine.squad.length} players and need at least ${Math.max(0, state.cfg.squadMin - mine.squad.length)} more.`}</p>
      <div class="row"><button data-act="home">Home</button><button class="gold" data-act="startAuction">Start the auction</button></div>`);
  };

  U.squadGroups = (state, t) => Object.keys(HOW).map(how => {
    const list = t.squad.filter(x => (x.how || (x.signed ? "signed" : "auction")) === how).sort((a, b) => b.price - a.price);
    return list.length ? `<h4>${HOW[how]} (${list.length})</h4><div class="scroll"><table><tbody>${list.map(x => { const p = state.byId[x.id]; return `<tr><td>${thumb(p)} ${esc(p.name)}${R.overseas(p) ? " ✈" : ""}</td><td>${p.role}</td><td>${R.quality(p) | 0}</td><td>${R.short(x.price)}</td></tr>`; }).join("")}</tbody></table></div>` : "";
  }).join("");

  U.finalSquads = state => html(U.$("#app"), `${steps(6)}<p class="kicker">Auction complete</p><h1>Final squads</h1>
    <div class="row"><button class="gold" data-act="toXI">Select your playing XI</button></div>
    <div class="grid8 wide">${state.teams.slice().sort((a, b) => b.human - a.human).map(t => `<div class="card teamover ${t.human ? "me" : ""}" style="--c1:${team(t.id).c1};--c2:${team(t.id).c2}">
      <div class="ownerhead">${frame(t.id, "small")}<div>${logo(t.id)} <b>${team(t.id).name}</b><small>${esc(team(t.id).owner.name)}</small><small>${t.squad.length} players · ${R.short(t.purse)} left</small></div></div>${U.squadGroups(state, t)}</div>`).join("")}</div>`);

  U.xi = state => {
    const t = A.team(state, state.myTeam), squad = R.squad(state, t), xi = state.xi.map(id => state.byId[id]), probs = R.xiProblems(squad, xi);
    html(U.$("#app"), `${steps(7)}${head(state, "Playing XI", "Pick your eleven")}
      <div class="sticky"><div class="moneybar"><div><span>Chosen</span><b>${xi.length}/11</b></div><div><span>Overseas</span><b>${xi.filter(R.overseas).length}/4</b></div><div><span>Keepers</span><b>${xi.filter(p => p.role === "Wicketkeeper").length}</b></div><div><span>Bowling options</span><b>${xi.filter(p => p.bowling >= 60).length}</b></div></div>
      <p class="reason">${probs.join(" · ")}</p><div class="row"><button data-act="backSquads">Back</button><button data-act="autoXI">Auto-pick</button><button data-act="clearXI">Clear</button><button class="gold" data-act="confirmXI" ${probs.length ? "disabled" : ""}>Confirm XI</button></div></div>
      <ul class="cards">${squad.slice().sort((a, b) => R.quality(b) - R.quality(a)).map(p => { const on = state.xi.includes(p.id); return `<li class="pcard ${on ? "kept" : ""}" data-player-id="${p.id}">${thumb(p)}<div class="pc"><b>${esc(p.name)}</b><small>${p.role} · ${local(p)}</small>${state.blind ? "" : `<small>Batting ${p.batting} · Bowling ${p.bowling || "–"}</small>`}</div><button data-act="xiToggle" data-id="${p.id}" class="${on ? "" : "gold"}">${on ? "Remove" : "Add"}</button></li>`; }).join("")}</ul>`);
  };

  U.results = (state, shown) => {
    const table = A.standings(state), mine = table.findIndex(x => x.teamId === state.myTeam) + 1;
    const sel = shown || state.myTeam, r = table.find(x => x.teamId === sel), cfg = state.cfg, T = id => A.team(state, id);
    const buys = state.history.filter(h => h.price && h.round !== "completion").sort((a, b) => b.price - a.price).slice(0, 5);
    const min = t => !cfg.minSpend ? "–" : R.spent(t) >= cfg.minSpend ? '<span class="good">Met</span>' : `<span class="bad">Short ${R.short(cfg.minSpend - R.spent(t))}</span>`;
    html(U.$("#app"), `${steps(8)}
    <div class="results">
      <p class="kicker">Final comparison · ${state.difficulty} difficulty</p>
      <h1>${state.mode === "multi" ? team(table[0].teamId).name + " built the strongest squad" : mine === 1 ? "You built the strongest squad" : "You finished " + mine + (["st", "nd", "rd"][mine - 1] || "th") + " of 8"}</h1>
      <div class="card scroll"><table class="standings"><thead><tr><th>#</th><th>Franchise</th><th>Overall</th><th>Batting</th><th>Bowling</th><th>Depth</th><th>Balance</th></tr></thead>
        <tbody>${table.map((x, i) => `<tr class="${(state.mode === "multi" ? T(x.teamId).human : x.teamId === state.myTeam) ? "me" : ""}" data-act="compare" data-id="${x.teamId}"><td>${i + 1}</td><td>${owner(x.teamId)} ${logo(x.teamId)} ${team(x.teamId).short}</td><td><b>${x.overall.toFixed(1)}</b></td><td>${x.batting.toFixed(0)}</td><td>${x.bowling.toFixed(0)}</td><td>${x.depth.toFixed(0)}</td><td>${x.balance.toFixed(0)}</td></tr>`).join("")}</tbody></table></div>
      <h3>Budget summary</h3>
      <div class="card scroll"><table><thead><tr><th>Franchise</th><th>Budget</th><th>Retained</th><th>Direct</th><th>Auction</th><th>Spent</th><th>Left</th><th>Minimum spend</th><th>Players</th></tr></thead><tbody>${state.teams.map(t => { const sum = h => R.short(t.squad.filter(x => h.includes(x.how || "auction")).reduce((n, x) => n + x.price, 0)); return `<tr class="${t.human ? "me" : ""}"><td>${team(t.id).short}</td><td>${R.short(t.budget || cfg.purse)}</td><td>${sum(["retained"])}</td><td>${sum(["signed"])}</td><td>${sum(["auction", "completion"])}</td><td>${R.short(R.spent(t))}</td><td>${R.short(t.purse)}</td><td>${min(t)}</td><td>${t.squad.length}</td></tr>`; }).join("")}</tbody></table></div>
      <p class="small">Tap a franchise in the first table to inspect it. Overall = 39% batting, 39% bowling, 14% bench depth, 8% balance.</p>
      <div class="two">
        <div class="card"><div class="ownerhead">${frame(sel, "small")}<h3>${logo(sel)} ${team(sel).name}: ${(state.mode === "multi" ? T(sel).human : sel === state.myTeam) ? "chosen XI" : "best XI"}<small class="ownerline">${esc(team(sel).owner.name)}, ${esc(title(sel))}</small></h3></div><ol>${r.xi.map(p => `<li>${esc(p.name)} <small>${p.role}</small></li>`).join("")}</ol></div>
        <div class="card"><h3>Full squad</h3>${U.squadGroups(state, T(sel))}</div>
      </div>
      <div class="card"><h3>Biggest auction buys</h3><ol>${buys.map(h => `<li>${esc(state.byId[h.playerId].name)} → ${logo(h.teamId)} ${team(h.teamId).short}, ${R.money(h.price)}</li>`).join("")}</ol></div>
      <div class="row"><button data-act="toXI">Change XI</button><button data-act="backSquads">All squads</button><button class="gold" data-act="restart">Restart auction</button><button data-act="home">Home</button></div>
    </div>`);
  };
})(globalThis.PSL = globalThis.PSL || {});
