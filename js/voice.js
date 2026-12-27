/* The auctioneer. One sentence at a time, never overlapping, with the words always shown on screen. */
(function (PSL) {
  "use strict";
  const M = PSL.media, V = PSL.voice = {};
  const synth = () => window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  V.supported = () => !!synth();

  const NATION = { PAK: "Pakistani", AUS: "Australian", ENG: "English", WI: "West Indian", SA: "South African", NZ: "New Zealand", SL: "Sri Lankan", AFG: "Afghan", BAN: "Bangladeshi", ZIM: "Zimbabwean", USA: "American", IRE: "Irish" };
  V.amount = lakh => lakh >= 100 ? Number((lakh / 100).toFixed(2)) + " crore" : lakh + " lakh";
  V.lines = {
    player: (p, base, newRound) => `${newRound ? "That ends the main round. We now begin the accelerated round. " : ""}Ladies and gentlemen, our next player is ${p.name}, ${NATION[p.country] || p.country} ${p.role === "Wicketkeeper" ? "wicketkeeper" : p.role.toLowerCase()}, starting at ${V.amount(base)}.`,
    bid: (team, price) => `${team} at ${V.amount(price)}.`,
    jump: (team, price) => `A jump bid! ${team} at ${V.amount(price)}.`,
    closing: () => "That concludes the auction. Thank you, ladies and gentlemen.",
    test: () => "Ladies and gentlemen, welcome to the PSL auction room. Going once. Going twice. Sold!",
    once: () => "Going once.",
    twice: () => "Going twice.",
    sold: (p, team, price) => `SOLD! ${p.name}, to ${team}, for ${V.amount(price)}!`,
    unsold: p => `${p.name} is unsold.`
  };

  /* Pick a clear English voice if the device lists one, skipping the joke voices some phones include. */
  const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|eddy|flo\b|fred|grandma|grandpa|jester|junior|kathy|organ|ralph|reed|rocko|sandy|shelley|superstar|trinoids|whisper|wobble|zarvox|good news/i;
  V.pick = voices => {
    const score = v => (/en[-_]GB/i.test(v.lang) ? 3 : 0) + (/natural|enhanced|premium/i.test(v.name) ? 3 : 0) + (v.localService ? 2 : 0) + (/daniel|arthur|oliver|george|ryan|\bmale\b/i.test(v.name) ? 1 : 0);
    return (voices || []).filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)).sort((a, b) => score(b) - score(a))[0] || null;
  };
  const voices = () => { try { return synth().getVoices ? synth().getVoices() : []; } catch (e) { return []; } };
  if (synth()) voices();                                     // some browsers load the list only after the first request

  let current = null, queue = [], timer = 0, seen = new Set();
  V.busy = () => !!current || queue.length > 0;
  V.onText = () => {};

  function next() {
    if (current || !queue.length) return;
    const item = current = queue.shift();
    V.onText(item.text);
    const hidden = typeof document !== "undefined" && document.hidden;
    const spoken = synth() && M.enabled.voice && !hidden;
    let finished = false;
    item.finish = () => {
      if (finished) return; finished = true;
      clearTimeout(timer);
      if (current === item) { current = null; item.done && item.done(); next(); }
    };
    if (!spoken) { timer = setTimeout(item.finish, item.kind === "sold" || item.kind === "unsold" ? 1800 : 350); return; }
    const u = item.u = new SpeechSynthesisUtterance(item.text.replace(/\bSOLD\b/g, "Sold"));   // capitals can be spelled out; kept on the item so it is not garbage collected
    const voice = V.pick(voices());
    if (voice) u.voice = voice;
    let started = false;
    u.onstart = () => { started = true; };
    const giveUp = () => { try { synth().cancel(); } catch (e) { /* not available */ } item.finish(); };
    u.lang = "en-GB"; u.rate = item.kind === "player" ? 1.05 : 1.15;
    u.onend = u.onerror = item.finish;
    /* A short gap after cancel(), otherwise Chrome and Safari can swallow the sentence. */
    timer = setTimeout(() => {
      try { synth().resume(); synth().speak(u); } catch (e) { return item.finish(); }
      /* A voice that never starts, or never reports the end, must not freeze the auction clock. */
      timer = setTimeout(() => {
        if (!started && !synth().speaking) return giveUp();
        timer = setTimeout(giveUp, item.text.length * 95);
      }, 3000);
    }, 80);
  }

  function stop() {
    queue = []; clearTimeout(timer);
    /* Cancel only real speech, so the silent word that unlocks iPhone audio is not thrown away. */
    const talking = !!current || !!(synth() && synth().speaking);
    if (current) { current.finish = () => {}; if (current.u) current.u.onend = current.u.onerror = null; current = null; }
    if (synth() && talking) synth().cancel();
  }

  /* kind: player, bid, once, twice, sold, unsold. `key` makes each event speak exactly once. */
  V.say = (kind, text, key, done) => {
    if (key) { if (seen.has(key)) return false; seen.add(key); }
    if (kind === "player" || kind === "sold" || kind === "unsold") stop();                  // older talk is now out of date
    else if (kind === "bid") {
      queue = [];                                                                         // only the newest bid waits
      if (current && (current.kind === "once" || current.kind === "twice" || current.kind === "bid")) stop();
    }
    queue.push({ kind, text, done }); next();
    return true;
  };
  V.hush = () => { stop(); V.onText(""); };
  V.reset = () => { stop(); seen = new Set(); };
  /* Mute or unmute in the middle of a sentence: finish the event silently. */
  V.refresh = () => { if (!M.enabled.voice && current) { const c = current; if (synth()) synth().cancel(); clearTimeout(timer); timer = setTimeout(c.finish, 300); } };

  /* iPhone only allows speech after a tap, so speak a silent word from the Start button. */
  V.unlock = () => {
    if (!synth()) return;
    try { const u = new SpeechSynthesisUtterance("ready"); u.volume = 0; synth().speak(u); } catch (e) { /* not available */ }
  };
})(globalThis.PSL = globalThis.PSL || {});
