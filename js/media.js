/* Photos, logos, sound effects and the spoken auctioneer. */
(function (PSL) {
  "use strict";
  const M = PSL.media = {};

  const silhouette = M.silhouette = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><rect width="200" height="240" fill="#111c33"/><circle cx="100" cy="88" r="46" fill="#33415f"/><path d="M22 240c4-62 36-94 78-94s74 32 78 94z" fill="#33415f"/><text x="100" y="228" text-anchor="middle" font-family="Arial" font-size="13" fill="#c9d1e3">NO PHOTO</text></svg>');

  const probed = {};
  const probe = M.probe = url => probed[url] || (probed[url] = new Promise(done => { const i = new Image(); i.onload = () => done(url); i.onerror = () => { if (/^http/.test(url)) delete probed[url]; done(null); }; /* a missing local file is asked for once */ i.src = url; }));

  /* Wikipedia's public API. No image address is written into this game: every one comes back from it. */
  const api = M.api = (host, params) => fetch(`https://${host}/w/api.php?${new URLSearchParams(Object.assign({ format: "json", origin: "*", action: "query" }, params))}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const first = j => Object.values((j.query && j.query.pages) || {})[0];
  const strip = html => String(html || "").replace(/<[^>]*>/g, "").trim();

  /* ---------- franchise logos and owner photos ----------
     Order: your folder, then an image you added inside the game, then Wikipedia, then a plain text badge. */
  M.online = true;
  M.status = {};                                   // key -> {url, from, licence, page}
  const pending = {}, FOUND = "psl-brand-cache-v1";

  const badge = (text, sub, c1) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="14" fill="${c1}"/><text x="50" y="55" text-anchor="middle" font-family="Arial" font-weight="700" font-size="30" fill="#fff">${text}</text><text x="50" y="82" text-anchor="middle" font-family="Arial" font-size="11" fill="#fff" opacity=".75">${sub}</text></svg>`);

  async function wikiLogo(team) {
    const page = first(await api("en.wikipedia.org", { titles: team.logoPage, redirects: 1, prop: "pageimages|images", piprop: "name", pilicense: "any", imlimit: 100 }));
    if (!page) return null;
    const key = new RegExp(team.logoMatch, "i"), lead = page.pageimage ? "File:" + page.pageimage.replace(/_/g, " ") : null;
    const names = [lead].concat((page.images || []).map(i => i.title)).filter(Boolean);
    const name = names.find(n => key.test(n) && !/kit|jersey|season|squad|stadium|map|flag/i.test(n) && (/logo|crest|emblem/i.test(n) || (n === lead && /\.(svg|png)$/i.test(n))));
    return name ? fileInfo("en.wikipedia.org", name) : null;
  }
  async function wikiOwner(team) {
    const o = team.owner;
    if (!o.wiki) return null;
    const page = first(await api("en.wikipedia.org", { titles: o.wiki, redirects: 1, prop: "pageimages|description", piprop: "name", pilicense: "free" }));
    if (!page || !page.pageimage || !new RegExp(o.match, "i").test(page.description || "")) return null;
    return fileInfo("commons.wikimedia.org", "File:" + page.pageimage);
  }
  async function fileInfo(host, title) {
    const file = first(await api(host, { titles: title, prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: 330 }));
    const info = file && file.imageinfo && file.imageinfo[0];
    if (!info) return null;
    const meta = info.extmetadata || {};
    return { url: info.thumburl || info.url, page: info.descriptionurl, licence: strip(meta.LicenseShortName && meta.LicenseShortName.value), credit: strip(meta.Artist && meta.Artist.value) };
  }

  async function find(kind, team) {
    const key = kind + ":" + team.id, folder = kind === "logo" ? "logos" : "owners";
    await PSL.uploads.ready;
    if (PSL.uploads.get(key)) return Object.assign({ url: PSL.uploads.get(key), from: "Added by you" }, PSL.offline.credit(key));
    if (PSL.PHOTOPACK[key]) return Object.assign({ url: PSL.PHOTOPACK[key].url, from: "Photo pack" }, PSL.PHOTOPACK[key].credit);
    for (const ext of ["png", "jpg", "svg", "webp"]) {
      const url = await probe(`assets/${folder}/${team.id}.${ext}`);
      if (url) return { url, from: "Your folder" };
    }
    if (!M.online) return null;
    const found = PSL.storage.read(FOUND) || {};
    let hit = found[key];
    if (!hit) {
      try { hit = await (kind === "logo" ? wikiLogo(team) : wikiOwner(team)); } catch (e) { return null; }
    }
    if (!hit || !(await probe(hit.url))) return null;          // only counts once the picture has really loaded
    const all = PSL.storage.read(FOUND) || {}; all[key] = hit; PSL.storage.write(FOUND, all);
    return Object.assign({ from: "Wikipedia" }, hit);
  }

  M.load = (kind, team) => {
    const key = kind + ":" + team.id;
    return pending[key] || (pending[key] = find(kind, team).then(r => {
      if (r) M.status[key] = r; else { M.status[key] = null; setTimeout(() => delete pending[key], 60000); }   // try again in a minute, not on every bid
      return r;
    }));
  };

  function show(kind, img, team) {
    const key = kind + ":" + team.id, have = M.status[key];
    img.dataset.key = key;
    const name = kind === "logo" ? team.name : team.owner.name;
    const apply = r => {
      if (img.dataset.key !== key) return;
      img.classList.toggle("missing", !r);
      img.src = r ? r.url : kind === "logo" ? badge(team.short, "NO LOGO", team.c1) : badge(team.owner.name.split(" ").map(w => w[0]).join(""), "NO PHOTO", "#33415f");
      img.alt = r ? name : name + (kind === "logo" ? " (logo not loaded)" : " (no photo)");
      img.title = r && r.licence ? `${name}. ${r.licence}, via ${r.from}` : img.alt;
    };
    apply(have);
    if (!have) M.load(kind, team).then(apply);
  }
  M.logo = (img, team) => show("logo", img, team);
  M.owner = (img, team) => show("owner", img, team);

  /* Add a picture from your own phone or computer. kind: logo, owner or player. It stays in this browser. */
  M.addImage = (kind, item, file) => new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onerror = fail;
    reader.onload = () => {
      const i = new Image();
      i.onerror = fail;
      i.onload = async () => {
        const k = Math.min(1, 500 / Math.max(i.width, i.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
        c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
        const data = kind === "logo" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.84);
        if (!(await PSL.uploads.set(kind + ":" + item.id, data))) return fail(new Error("storage"));
        forget(kind, item.id); done();
      };
      i.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  const forget = (kind, id) => { if (kind === "player") return M.forgetPhoto(id); delete pending[kind + ":" + id]; delete M.status[kind + ":" + id]; };
  M.removeImage = async (kind, item) => { await PSL.uploads.remove(kind + ":" + item.id); PSL.offline.forgetCredit(kind + ":" + item.id); forget(kind, item.id); };

  /* Sound is generated in the browser, so no audio files are needed. iPhone requires a tap first. */
  let ctx = null;
  M.enabled = { sound: true, voice: true };
  M.unlock = () => {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) { ctx = null; }
    if (PSL.voice) PSL.voice.unlock();
  };
  function tone(freq, length, type = "sine", volume = 0.15, at = 0) {
    if (!ctx || !M.enabled.sound) return;
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + length);
  }
  M.sfx = {
    bid: () => tone(660, 0.12, "triangle"),
    mine: () => { tone(660, 0.1, "triangle"); tone(990, 0.14, "triangle", 0.15, 0.08); },
    tick: () => tone(1200, 0.05, "square", 0.06),
    sold: () => { tone(150, 0.18, "square", 0.3); tone(150, 0.22, "square", 0.3, 0.2); [523, 659, 784].forEach((f, i) => tone(f, 0.4, "triangle", 0.12, 0.45 + i * 0.1)); },
    unsold: () => { tone(220, 0.3, "sawtooth", 0.1); tone(160, 0.5, "sawtooth", 0.1, 0.25); }
  };
})(globalThis.PSL = globalThis.PSL || {});
