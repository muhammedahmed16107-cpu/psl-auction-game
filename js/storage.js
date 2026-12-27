/* Save and resume in the browser. Private browsing may block storage, so every call is guarded. */
(function (PSL) {
  "use strict";
  const SAVE = "psl-auction-save-v1", PREF = "psl-auction-prefs-v1";
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  /* A Checkpoint 5 save carries on where it was, with its original 50 crore purses. */
  const upgrade = s => {
    if (s.version === 1) { s.stage = "auction"; s.xi = []; for (const t of s.teams) t.budget = s.cfg.purse; }
    return s;
  };
  PSL.storage = {
    save: state => write(SAVE, state),
    load: () => { const s = read(SAVE); return s && (s.version === 1 || s.version === 2) ? PSL.auction.index(upgrade(s)) : null; },
    clear: () => { try { localStorage.removeItem(SAVE); } catch (e) { /* storage unavailable */ } },
    prefs: () => { const d = { sound: true, voice: true, photos: true, pace: "standard", v: 3 }, p = read(PREF) || {}; if (p.v !== 3) delete p.voice; return Object.assign(d, p, { v: 3 }); },
    savePrefs: p => write(PREF, p),
    read, write
  };
})(globalThis.PSL = globalThis.PSL || {});
