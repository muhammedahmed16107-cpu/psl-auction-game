/* Pictures you add inside the game. Kept in IndexedDB (room for every player), with localStorage as a backup. */
(function (PSL) {
  "use strict";
  const DB = "psl-images", STORE = "img", OLD = "psl-uploads-v1";
  const mem = {};
  let db = null;
  const open = () => new Promise(done => {
    try {
      const q = indexedDB.open(DB, 1);
      q.onupgradeneeded = () => q.result.createObjectStore(STORE);
      q.onsuccess = () => done(q.result);
      q.onerror = q.onblocked = () => done(null);
    } catch (e) { done(null); }
  });
  const write = (key, value) => new Promise(done => {
    const backup = () => { const all = PSL.storage.read(OLD) || {}; value ? all[key] = value : delete all[key]; done(PSL.storage.write(OLD, all)); };
    if (!db) return backup();
    try {
      const t = db.transaction(STORE, "readwrite");
      value ? t.objectStore(STORE).put(value, key) : t.objectStore(STORE).delete(key);
      t.oncomplete = () => done(true); t.onerror = t.onabort = backup;
    } catch (e) { backup(); }
  });
  const ready = (async () => {
    Object.assign(mem, PSL.storage.read(OLD) || {});       // pictures added with the previous version
    db = await open();
    if (!db) return;
    await new Promise(done => {
      const req = db.transaction(STORE).objectStore(STORE).openCursor();
      req.onsuccess = () => { const c = req.result; if (!c) return done(); mem[c.key] = c.value; c.continue(); };
      req.onerror = done;
    });
  })();
  PSL.uploads = {
    ready,
    get: key => mem[key],
    set: async (key, value) => { const ok = await write(key, value); if (ok) mem[key] = value; return ok; },
    remove: async key => { delete mem[key]; const all = PSL.storage.read(OLD) || {}; delete all[key]; PSL.storage.write(OLD, all); if (db) await write(key, null); }
  };
})(globalThis.PSL = globalThis.PSL || {});
