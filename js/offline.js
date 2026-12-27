/* Getting real photographs into the game: save web photos for offline use, add many files at once, export a photo pack. */
(function (PSL) {
  "use strict";
  const M = PSL.media, O = PSL.offline = {}, CREDITS = "psl-credits-v1";
  const norm = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const everyone = () => PSL.PLAYERS.concat(PSL.extraPlayers());

  O.credit = key => (PSL.storage.read(CREDITS) || {})[key] || (PSL.PHOTOPACK[key] && PSL.PHOTOPACK[key].credit) || null;
  const setCredit = (key, value) => { const all = PSL.storage.read(CREDITS) || {}; value ? all[key] = value : delete all[key]; PSL.storage.write(CREDITS, all); };
  O.forgetCredit = key => setCredit(key, null);

  const shrink = blob => new Promise((done, fail) => {
    const url = URL.createObjectURL(blob), i = new Image();
    i.onload = () => {
      const k = Math.min(1, 400 / Math.max(i.width, i.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k));
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      done(c.toDataURL("image/jpeg", 0.84));
    };
    i.onerror = () => { URL.revokeObjectURL(url); fail(new Error("not a picture")); };
    i.src = url;
  });

  /* Downloads every freely licensed photo the game can find and keeps a copy in this browser. */
  O.saveAll = async progress => {
    M.online = true;
    const jobs = PSL.TEAMS.map(t => ["owner", t]).concat(everyone().map(p => ["player", p]));
    let done = 0, saved = 0;
    for (const [kind, item] of jobs) {
      const r = kind === "player" ? await M.loadPhoto(item) : await M.load(kind, item);
      if (r && r.url && /^https?:/.test(r.url) && r.from === "Wikipedia") {
        try {
          const res = await fetch(r.url); if (!res.ok) throw new Error(res.status);
          if (await PSL.uploads.set(kind + ":" + item.id, await shrink(await res.blob()))) {
            setCredit(kind + ":" + item.id, { page: r.page, licence: r.licence, credit: r.credit }); saved++;
          }
        } catch (e) { /* this one stays online only */ }
      }
      progress(++done, jobs.length, saved);
    }
    return saved;
  };

  /* File names such as "Javed Afridi.jpg", "pz.png" or "babar-azam.jpg" are matched to the right person. */
  O.match = filename => {
    const n = norm(filename.replace(/\.[a-z0-9]+$/i, ""));
    const t = PSL.TEAMS.find(x => n === x.id || n === norm(x.owner.name) || n === norm(x.name) || n === norm(x.id + " owner"));
    if (t) return { kind: "owner", item: t };
    const p = everyone().find(x => n === norm(x.id) || n === norm(x.name));
    return p ? { kind: "player", item: p } : null;
  };
  O.addMany = async files => {
    const added = [], unknown = [];
    for (const f of files) {
      const m = O.match(f.name);
      if (!m) { unknown.push(f.name); continue; }
      try { await M.addImage(m.kind, m.item, f); setCredit(m.kind + ":" + m.item.id, null); added.push(m.item.name + (m.kind === "owner" ? " (owner: " + m.item.owner.name + ")" : "")); }
      catch (e) { unknown.push(f.name); }
    }
    return { added, unknown };
  };

  /* Writes assets/photopack.js, so the photos travel with the project (GitHub Pages, other devices, offline). */
  O.pack = async () => {
    await PSL.uploads.ready;
    const out = {};
    const keys = PSL.TEAMS.map(t => "owner:" + t.id).concat(PSL.TEAMS.map(t => "logo:" + t.id), everyone().map(p => "player:" + p.id));
    for (const key of keys) {
      const url = PSL.uploads.get(key) || (PSL.PHOTOPACK[key] && PSL.PHOTOPACK[key].url);
      if (url) out[key] = { url, credit: O.credit(key) };
    }
    return out;
  };
  O.exportPack = async () => {
    const pack = await O.pack();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["(globalThis.PSL = globalThis.PSL || {}).PHOTOPACK = " + JSON.stringify(pack) + ";\n"], { type: "text/javascript" }));
    a.download = "photopack.js"; document.body.appendChild(a); a.click(); a.remove();
    return Object.keys(pack).length;
  };
})(globalThis.PSL = globalThis.PSL || {});
