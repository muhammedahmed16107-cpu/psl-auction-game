/* Player photographs. Order: your upload, your folder, Wikimedia Commons (free licences only), silhouette. */
(function (PSL) {
  "use strict";
  const M = PSL.media, CACHE = "psl-photo-cache-v2";

  /* Other spellings, as Wikipedia may title the article. Matching is on the whole name only. */
  const ALIASES = {
    "agha-salman": ["Salman Ali Agha"], "jimmy-neesham": ["James Neesham"], "mujeeb-ur-rahman": ["Mujeeb Zadran"],
    "irfan-khan-niazi": ["Irfan Khan"], "mohammad-wasim-jr": ["Mohammad Wasim"], "rilee-rossouw": ["Rilee Russouw"],
    "haseeb-ullah": ["Haseebullah"], "omair-yousuf": ["Omair Bin Yousuf"], "ahmed-daniyal": ["Ahmed Daniyal"],
    "phil-salt": ["Philip Salt"], "abrar-ahmed": ["Abrar Ahmed"], "shamyl-hussain": ["Shamyl Hussain"]
  };
  const norm = s => String(s).replace(/\s*\(.*?\)\s*$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/muhammad/g, "mohammad").replace(/[^a-z0-9]+/g, " ").trim();

  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function call(host, params) {                     // one retry, because Wikipedia limits bursts
    for (let tries = 0; ; tries++) {
      try {
        const j = await M.api(host, params);
        if (j.error) throw new Error(j.error.code);
        return j;
      } catch (e) { if (tries) throw e; await wait(1500); }
    }
  }
  const pages = j => Object.values((j.query && j.query.pages) || {});

  function accept(player, page) {
    const about = (page.description || "") + " " + page.title;
    if (!/cricket/i.test(about)) return false;
    const born = /born (?:\D{0,12})?((?:19|20)\d\d)/i.exec(about);
    if (born && Math.abs(Number(born[1]) - player.born) > 2) return false;        // a namesake
    if (born && Number(born[1]) >= 2009) return false;                             // never under-18s
    const names = [player.name].concat(ALIASES[player.id] || [], player.aka || []).map(norm);
    return player.wiki ? true : names.includes(norm(page.title));
  }

  async function lookup(player) {
    const props = { prop: "pageimages|description", piprop: "name", pilicense: "free", redirects: 1 };
    const names = player.wiki ? [player.wiki] : [player.name, player.name + " (cricketer)"].concat(ALIASES[player.id] || [], player.aka || []);
    const first = await call("en.wikipedia.org", Object.assign({ titles: names.join("|") }, props));
    let hits = pages(first).filter(p => accept(player, p));
    if (!hits.length && !player.wiki) {
      const found = await call("en.wikipedia.org", Object.assign({ generator: "search", gsrsearch: `"${player.name}" cricketer`, gsrlimit: 6 }, props));
      hits = pages(found).filter(p => accept(player, p));
    }
    if (!hits.length) return { why: "no matching cricketer article" };
    if (hits.length > 1) return { why: "more than one cricketer with this name (set \"wiki\" in players.js)" };
    if (!hits[0].pageimage) return { why: "article has no free-licensed photo" };
    const file = pages(await call("commons.wikimedia.org", { titles: "File:" + hits[0].pageimage, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: 500 }))[0];
    const info = file && file.imageinfo && file.imageinfo[0];
    if (!info) return { why: "photo file details unavailable" };
    const meta = info.extmetadata || {}, strip = h => String(h || "").replace(/<[^>]*>/g, "").trim();
    return { url: info.thumburl || info.url, page: info.descriptionurl, title: hits[0].title,
      credit: strip(meta.Artist && meta.Artist.value) || "Wikimedia Commons", licence: strip(meta.LicenseShortName && meta.LicenseShortName.value) };
  }

  /* At most three lookups at a time. */
  let active = 0; const queue = [];
  const limit = job => new Promise((ok, bad) => { queue.push({ job, ok, bad }); pump(); });
  function pump() {
    while (active < 3 && queue.length) { const q = queue.shift(); active++; q.job().then(q.ok, q.bad).finally(() => { active--; pump(); }); }
  }

  const pending = {}, logged = {};
  M.photoStatus = {};                                  // id -> {url, from, ...} or {url:null, why}
  M.networkBlocked = false;

  async function find(player) {
    await PSL.uploads.ready;
    const own = PSL.uploads.get("player:" + player.id);
    if (own) return Object.assign({ url: own, from: "Added by you" }, PSL.offline.credit("player:" + player.id));
    const packed = PSL.PHOTOPACK["player:" + player.id];
    if (packed) return Object.assign({ url: packed.url, from: "Photo pack" }, packed.credit);
    for (const ext of ["jpg", "png"]) {
      const local = await M.probe(`assets/players/${player.id}.${ext}`);
      if (local) return { url: local, from: "Your folder" };
    }
    if (!M.online) return { url: null, why: "online photos are switched off" };
    const cache = PSL.storage.read(CACHE) || {};
    let hit = cache[player.id];
    if (!hit) {
      try { hit = await limit(() => lookup(player)); }
      catch (e) { M.networkBlocked = M.networkBlocked || e.name === "TypeError"; return { url: null, why: "could not reach Wikipedia (offline, blocked or busy)", retry: true }; }
    }
    if (!hit.url) return { url: null, why: hit.why };
    if (!(await M.probe(hit.url))) return { url: null, why: "image address did not load", retry: true };
    const all = PSL.storage.read(CACHE) || {}; all[player.id] = hit; PSL.storage.write(CACHE, all);   // only successes are remembered
    return Object.assign({ from: "Wikipedia" }, hit);
  }

  M.loadPhoto = player => pending[player.id] || (pending[player.id] = find(player).then(r => {
    M.photoStatus[player.id] = r;
    if (!r.url) {
      if (r.retry) delete pending[player.id];
      if (!logged[player.id]) { logged[player.id] = true; console.warn(`[photo missing] ${player.name}: ${r.why}`); }
    }
    return r;
  }));
  M.preload = player => { if (player) M.loadPhoto(player); };
  M.forgetPhoto = id => { delete pending[id]; delete M.photoStatus[id]; };

  M.portrait = async (img, creditEl, player, online) => {
    M.online = online;
    img.dataset.player = player.id; img.src = M.silhouette; img.alt = "No photograph of " + player.name;
    if (creditEl) creditEl.textContent = "Loading photo…";
    const r = await M.loadPhoto(player);
    if (img.dataset.player !== player.id) return;
    if (!r.url) { if (creditEl) creditEl.textContent = M.networkBlocked ? "Internet pictures blocked here. Open the game in Safari or Chrome." : "Silhouette: " + r.why; return; }
    img.src = r.url; img.alt = player.name;
    if (!creditEl) return;
    if (!r.page) { creditEl.textContent = r.from; return; }
    creditEl.textContent = "";
    const a = document.createElement("a");
    a.href = r.page; a.target = "_blank"; a.rel = "noopener";
    a.textContent = `Photo: ${String(r.credit).slice(0, 40)} ${r.licence} (Commons)`;
    creditEl.appendChild(a);
  };
})(globalThis.PSL = globalThis.PSL || {});
