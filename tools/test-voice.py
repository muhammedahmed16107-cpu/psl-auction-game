#!/usr/bin/env python3
"""Plays the one-file game in headless Chrome with a stand-in speech engine and checks the auctioneer.
Run after tools/build.py:  python3 tools/test-voice.py      (needs Chrome or Chromium)"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
PRE = r"""<script>
window.T={err:[],ev:[],cancels:0,overlap:0,mode:"normal",active:null};
addEventListener('error',e=>T.err.push(e.message));
window.confirm=()=>true; localStorage.clear();
window.SpeechSynthesisUtterance=function(t){this.text=t};
Object.defineProperty(window,'speechSynthesis',{value:{
  speaking:false,
  getVoices:()=>[{name:'Zarvox',lang:'en-US',localService:true},{name:'Daniel',lang:'en-GB',localService:true}],
  speak(u){ if(u.volume===0){T.ev.push({t:Date.now(),x:'(unlock)'});return}
    if(T.active)T.overlap++; T.ev.push({t:Date.now(),x:u.text,voice:u.voice&&u.voice.name});
    if(T.mode==="silent")return;
    T.active=u; this.speaking=true; u.onstart&&u.onstart();
    u._t=setTimeout(()=>{T.active=null;this.speaking=false;u.onend&&u.onend()},Math.min(6000,300+u.text.length*55))},
  cancel(){T.cancels++; if(T.active){clearTimeout(T.active._t);T.active=null} this.speaking=false},
  resume(){}}});
</script>"""

POST = r"""<script>(async()=>{
const w=ms=>new Promise(r=>setTimeout(r,ms)), q=s=>document.querySelector(s), out={};
const ok=(name,v,info)=>out[name]={ok:!!v,info};
const since=i=>T.ev.slice(i).map(e=>e.x);
const until=async(f,max=120000)=>{for(let t=0;t<max;t+=100){if(f())return true;await w(100)}return false};
const sold=x=>/^Sold!|is unsold\.$/.test(x);
const lot=()=>q('.pinfo h2')&&q('.pinfo h2').textContent;
const between=()=>!q('#overlay').hidden;
const start=async pace=>{q('[data-act=setup]').click();q('[name=photos]').checked=false;q('[name=pace]').value=pace;q('#setup').requestSubmit();for(const a of ['toRetain','skipRetain','confirmSign','startAuction']){await w(100);q('[data-act='+a+']').click()}await w(500)};
try{
  q('[data-act=setup]').click(); let c=T.cancels; q('[data-act=testVoice]').click(); await w(8000);
  ok('voice test button speaks', since(0).some(x=>/welcome to the PSL/.test(x)));
  ok('unlock word is not cancelled', T.cancels===c && since(0)[0]==='(unlock)', T.cancels-c);
  ok('English voice chosen, joke voice skipped', T.ev.some(e=>e.voice==='Daniel') && !T.ev.some(e=>e.voice==='Zarvox'));
  q('[data-act=home]').click();

  let i=T.ev.length; await start('standard');
  await until(()=>T.ev.slice(i).filter(e=>sold(e.x)).length>=6, 3000000);
  const said=since(i); let bad=[], calls=0;
  said.forEach((x,k)=>{ if(/^Sold!/.test(x)){ const a=said.slice(0,k), tw=a.lastIndexOf('Going twice.'), on=a.lastIndexOf('Going once.'), bid=a.map(y=>/ at .*(crore|lakh)\.$/.test(y)).lastIndexOf(true); calls++; if(!(bid<on&&on<tw)) bad.push(a.slice(-4).concat(x)) }});
  ok('six lots run with voice on', said.filter(sold).length>=6, said.filter(sold).length);
  ok('once then twice before every sale', calls>0&&!bad.length, {sales:calls,bad});
  ok('never two sentences at once', T.overlap===0, T.overlap);

  await until(()=>!between()&&T.active); c=T.cancels; q('#pauseBtn').click(); i=T.ev.length; const secs=q('#secs').textContent, n=lot(); await w(30000);
  ok('pause stops the voice', T.cancels>c && !T.active);
  ok('silent and frozen while paused', T.ev.length===i && lot()===n, {secs,now:q('#secs').textContent});
  q('#pauseBtn').click(); await until(()=>since(i).some(sold), 1500000);
  ok('calls resume after pause', since(i).some(sold));

  await until(()=>!between()&&q('#jumpBtn')&&!q('#jumpBtn').disabled); i=T.ev.length; q('#jumpBtn').click(); await until(()=>since(i).some(x=>/^A jump bid!/.test(x)),30000);
  ok('jump bid is announced', since(i).some(x=>/^A jump bid!/.test(x)), since(i));

  await until(()=>!between()); q('[data-act=voice]').click(); await w(500); i=T.ev.length; const m=lot(); const moved=await until(()=>!between()&&lot()!==m, 90000);
  ok('voice off: nothing spoken, auction continues', moved&&T.ev.length===i);
  q('[data-act=voice]').click(); await w(200); await until(()=>!between());
  T.mode="silent"; const s=lot(); ok('a voice that never starts cannot freeze the clock', await until(()=>lot()!==s, 240000)); T.mode="normal";

  await until(()=>!between()); i=T.ev.length; q('#passBtn').click(); await w(8000);
  ok('pass announces the result', since(i).some(sold));
  await until(()=>!between()); q('#limit').value='30'; q('[data-act=proxy]').click(); const mine=()=>/\(you\)/.test(q('#leader').textContent);
  ok('auto-bid still works', await until(mine, 120000), q('#leader').textContent);
  q('[data-act=squads]').click(); ok('squads screen opens', q('#dialog').open); q('#dialogClose').click();
  q('[data-act=pool]').click(); ok('players screen opens', q('#poolRows').children.length>=180); q('#dialogClose').click();

  await until(()=>!between()); q('[data-act=quit]').click(); c=T.ev.length; await w(8000);
  ok('exit silences the auctioneer', T.ev.length===c);
  /* Jump to the end of the main round with one player unsold, using the game's own save. */
  const K='psl-auction-save-v1', sv=JSON.parse(localStorage.getItem(K)); sv.unsold=[sv.order[sv.lotIndex+1]]; sv.lotIndex=sv.order.length-1;
  localStorage.setItem(K,JSON.stringify(sv)); i=T.ev.length; q('[data-act=resume]').click(); await w(1000); q('#pauseBtn').click();
  await until(()=>q('.grid8.wide'), 1500000); await w(8000);
  ok('accelerated round is announced once', since(i).filter(x=>/accelerated round/.test(x)).length===1);
  ok('auction close is announced', since(i).some(x=>/concludes the auction/.test(x)) && q('.grid8.wide'));

  q('[data-act=quit]').click(); await start('fast'); i=T.ev.length;
  await until(()=>T.ev.slice(i).filter(e=>sold(e.x)).length>=4, 1500000);
  const ev=T.ev.slice(i), gaps=[]; ev.forEach((e,k)=>{ if(e.x==='Going once.'&&k){const p=ev[k-1]; gaps.push(e.t-p.t-Math.min(6000,300+p.x.length*55))}});
  ok('fast clock: a breath before "going once"', gaps.length&&Math.min(...gaps)>=1000, Math.min(...gaps));
  q('[data-act=finish]').click(); await w(1000); ok('auto-finish reaches results', q('.grid8.wide'));
  ok('no page errors', !T.err.length, T.err);
}catch(e){ok('test run completed', false, String(e&&e.stack||e))}
const d=document.createElement('pre'); d.id='OUT'; d.textContent=btoa(unescape(encodeURIComponent(JSON.stringify(out)))); document.body.appendChild(d);
})()</script>"""

chrome = next((c for c in map(shutil.which, ["google-chrome", "chromium", "chromium-browser", "chrome"]) if c), None)
if not chrome: sys.exit("Chrome or Chromium not found")
game = (ROOT / "psl-auction-game.html").read_text(encoding="utf-8").replace("<head>", "<head>" + PRE, 1)
end = game.rindex("</body>")
with tempfile.TemporaryDirectory() as tmp:
    page = pathlib.Path(tmp) / "t.html"
    page.write_text(game[:end] + POST + game[end:], encoding="utf-8")
    dom = subprocess.run([chrome, "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-background-networking", f"--user-data-dir={tmp}/profile",
                          "--virtual-time-budget=30000000", "--dump-dom", page.as_uri()], capture_output=True, text=True, timeout=900).stdout
m = re.search(r'<pre id="OUT">([^<]*)</pre>', dom)
if not m: sys.exit("The test did not finish")
import base64
results = json.loads(base64.b64decode(m.group(1)).decode())
for name, r in results.items():
    print("PASS" if r["ok"] else "FAIL", name, "" if r["ok"] else r.get("info"))
failed = sum(not r["ok"] for r in results.values())
print(f"{len(results) - failed}/{len(results)} passed")
sys.exit(1 if failed else 0)
