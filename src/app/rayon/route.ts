import { currentRole } from "@/lib/session";
import { canOpen } from "@/lib/roles";

export const dynamic = "force-dynamic";

// Mode téléphone en rayon : scanner un code (ou chercher un produit), voir sa fiche, lancer une affiche ou la photo de contrôle du rayon.
export async function GET() {
  const role = await currentRole();
  const html = PAGE.replace("__CAN_CAT__", canOpen(role, "/gammes") ? "true" : "false");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

const PAGE = `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>En rayon – Pharma Trade</title>
<link rel="icon" href="/icon.png">
<style>
:root{--g8:#0f4d30;--g7:#11613a;--g6:#157a46;--g1:#d8f2e1;--ink:#1f2937;--mut:#6b7280;--line:#e5e7eb;--bg:#f2f4f3}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,sans-serif}
header{background:linear-gradient(90deg,var(--g8),var(--g7));color:#fff;display:flex;align-items:center;gap:10px;padding:8px 12px;position:sticky;top:0;z-index:5}
header img{height:34px;background:#fff;border-radius:8px;padding:2px 7px}header a.bk{color:#fff;text-decoration:none;margin-left:auto;font-size:14px;opacity:.9}
main{max-width:560px;margin:0 auto;padding:12px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:14px;margin-bottom:12px}
.srch{display:flex;gap:8px}.srch input{flex:1;font:inherit;padding:12px;border:1px solid #d1d5db;border-radius:12px;min-width:0}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;border-radius:12px;background:var(--g6);color:#fff;font:inherit;font-weight:600;padding:12px 14px;cursor:pointer;text-decoration:none;min-height:48px}
.btn.gh{background:#fff;color:var(--g7);border:1px solid var(--g6)}.btn.big{width:100%;font-size:17px}
.cam{position:relative;border-radius:14px;overflow:hidden;background:#000;margin-top:10px;display:none}.cam.on{display:block}.cam video{width:100%;display:block;max-height:46vh;object-fit:cover}
.cam .tgt{position:absolute;inset:30% 12%;border:3px solid #7cf0a7;border-radius:12px;box-shadow:0 0 0 999px #0005}
.cam .x{position:absolute;top:8px;right:8px;background:#0008;color:#fff;border:0;border-radius:999px;width:36px;height:36px;font-size:20px}
.hint{color:var(--mut);font-size:13.5px;margin:8px 2px 0}
.list button{display:block;width:100%;text-align:left;background:#fff;border:0;border-top:1px solid var(--line);padding:12px 4px;font:inherit;cursor:pointer}.list button:first-child{border-top:0}
.list small{display:block;color:var(--mut)}
h1{font-size:20px;margin:0 0 2px}.sub{color:var(--mut);font-size:14px}
.tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.tags span{background:var(--g1);color:var(--g8);border-radius:999px;padding:3px 10px;font-size:13px;font-weight:600}
.kp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}.kp div{background:#f8faf9;border-radius:10px;padding:8px}.kp b{display:block;font-size:18px;color:var(--g8)}.kp span{font-size:12px;color:var(--mut)}
.warn{background:#fef3c7;color:#92400e;border-radius:10px;padding:8px 10px;font-size:14px;margin-top:10px}
.bars{display:flex;align-items:flex-end;gap:4px;height:70px;margin-top:10px}.bars i{flex:1;background:var(--g6);border-radius:4px 4px 0 0;min-height:2px}
.bl{display:flex;gap:4px;font-size:10.5px;color:var(--mut)}.bl span{flex:1;text-align:center}
.op{border-top:1px solid var(--line);padding:8px 0;font-size:14.5px}.op:first-child{border-top:0}.op s{color:var(--mut)}
.acts{display:grid;gap:8px}
.empty{color:var(--mut);text-align:center;padding:18px}
</style></head><body>
<header><img src="/logo.png" alt="PharmaTrade" width="150" height="34"><a class="bk" href="/plan-promo">Plan promo ›</a></header>
<main>
 <div class="card">
  <form class="srch" id="f"><input id="q" placeholder="Code EAN / CIP ou nom du produit" autocomplete="off" enterkeyhint="search" aria-label="Code ou nom du produit"><button class="btn" type="submit" aria-label="Chercher">🔍</button></form>
  <button class="btn big" id="scan" type="button" style="margin-top:10px">📷 Scanner un code</button>
  <div class="cam" id="cam"><video id="v" playsinline muted></video><div class="tgt"></div><button class="x" id="stop" type="button" aria-label="Arrêter">×</button></div>
  <p class="hint" id="hint">Vise le code-barres ou le DataMatrix de la boîte.</p>
 </div>
 <div id="out"></div>
 <div class="card acts">
  <a class="btn gh" href="/planogramme?chk=1">📸 Photo de contrôle d'un rayon</a>
 </div>
</main>
<script>
{
const CAN_CAT=__CAN_CAT__;
const $=i=>document.getElementById(i);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const eur=(n,d=0)=>new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:d,minimumFractionDigits:d}).format(n||0);
const ML=["J","F","M","A","M","J","J","A","S","O","N","D"],MF=["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const RAY={"voies respiratoires":"resp","petits prix":"pp"};
async function find(q){q=q.trim();if(!q)return;$("out").innerHTML='<div class="card empty">Recherche…</div>';
 try{const r=await fetch("/api/produit?q="+encodeURIComponent(q));const d=await r.json();
  if(d.product)return fiche(d);
  if(!d.items||!d.items.length){$("out").innerHTML='<div class="card empty">Aucun produit trouvé pour « '+esc(q)+' ».'+(CAN_CAT?'<br><a href="/gammes">Ouvrir le catalogue</a>':'')+'</div>';return}
  $("out").innerHTML='<div class="card list">'+d.items.map(p=>'<button data-c="'+esc(p.ean||p.reference||p.name)+'"><b>'+esc(p.name)+'</b><small>'+esc([p.brand,p.ean,eur(p.pv,2)].filter(Boolean).join(" · "))+'</small></button>').join("")+'</div>';
 }catch(e){$("out").innerHTML='<div class="card empty">Recherche impossible : vérifie la connexion.</div>'}}
function fiche(d){const p=d.product,M=d.months;const ht=p.pv/(1+p.vat/100);const tm=ht?(ht-p.pa)/ht:0;const q12=M.reduce((t,x)=>t+x.q,0);const rot=q12/12;const stock=p.stock;const covm=rot?stock/rot:null;
 const mx=Math.max(1,...M.map(x=>x.q));
 const alerts=[];if(rot&&covm<.5)alerts.push("Rupture probable : "+stock+" en stock pour "+rot.toFixed(1).replace(".",",")+" ventes par mois.");if(covm!==null&&covm>4)alerts.push("Surstock : "+covm.toFixed(1).replace(".",",")+" mois de stock.");if(!q12)alerts.push("Aucune vente sur 12 mois.");
 const rk=RAY[(p.rayon||"").toLowerCase()];
 const aff={t:p.name,b:p.brand||"",mk:"rem",refs:[{c:p.ean||p.reference||"",n:p.name,op:p.pv,np:p.pv}],s:"",per:"",fmt:"A5"};
 const affUrl="/affiches#op="+btoa(unescape(encodeURIComponent(JSON.stringify(aff))));
 $("out").innerHTML='<div class="card"><h1>'+esc(p.name)+'</h1><div class="sub">'+esc([p.brand,p.ean||p.reference].filter(Boolean).join(" · "))+'</div>'
  +'<div class="tags">'+[p.rayon&&"Rayon "+p.rayon,p.family,p.universe].filter(Boolean).map(t=>'<span>'+esc(t)+'</span>').join("")+'</div>'
  +'<div class="kp"><div><b>'+eur(p.pv,2)+'</b><span>Prix TTC</span></div><div><b>'+Math.round(tm*100)+' %</b><span>Taux de marque</span></div><div><b>'+stock+'</b><span>En stock</span></div>'
  +'<div><b>'+q12+'</b><span>Ventes 12 mois</span></div><div><b>'+rot.toFixed(1).replace(".",",")+'</b><span>Ventes / mois</span></div><div><b>'+(covm===null?"–":covm.toFixed(1).replace(".",","))+'</b><span>Mois de stock</span></div></div>'
  +alerts.map(a=>'<div class="warn">'+esc(a)+'</div>').join("")
  +'<div class="bars" aria-label="Ventes des 12 derniers mois">'+M.map(x=>'<i style="height:'+Math.round(x.q/mx*100)+'%" title="'+MF[x.m]+' : '+x.q+'"></i>').join("")+'</div><div class="bl">'+M.map(x=>'<span>'+ML[x.m]+'</span>').join("")+'</div></div>'
  +'<div class="card"><b>Promotions</b>'+(d.ops.length?d.ops.map(o=>'<div class="op">'+esc(o.t)+' · '+esc(o.s)+'<br><small>'+MF[o.m]+' '+o.y+(o.np&&o.op&&o.np<o.op?' · <s>'+eur(o.op,2)+'</s> '+eur(o.np,2):'')+'</small></div>').join(""):'<div class="op" style="color:var(--mut)">Aucune promotion en cours ou prévue.</div>')+'</div>'
  +'<div class="card acts"><a class="btn" href="'+affUrl+'">🖨 Faire une affiche prix</a>'+(rk?'<a class="btn gh" href="/planogramme#'+rk+'">▦ Voir le planogramme du rayon</a><a class="btn gh" href="/planogramme?chk=1#'+rk+'">📸 Contrôler ce rayon en photo</a>':'')+'<a class="btn gh" href="/plan-promo">＋ Mettre en promotion</a></div>';
 window.scrollTo({top:$("out").offsetTop-70,behavior:"smooth"})}
$("f").addEventListener("submit",e=>{e.preventDefault();$("q").blur();find($("q").value)});
$("out").addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(b){$("q").value=b.dataset.c;find(b.dataset.c)}});
// scan : BarcodeDetector (Android/Chrome) ; sinon saisie du code
let stream=null,timer=null;
async function stop(){clearInterval(timer);timer=null;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$("cam").classList.remove("on")}
$("stop").addEventListener("click",stop);
$("scan").addEventListener("click",async()=>{
 if(!("BarcodeDetector" in window)){$("hint").textContent="Ce téléphone ne sait pas lire les codes depuis le navigateur : tape le code sous le code-barres, ou cherche par nom.";$("q").focus();return}
 try{const det=new BarcodeDetector({formats:["ean_13","ean_8","code_128","data_matrix","upc_a"]});
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});const v=$("v");v.srcObject=stream;await v.play();$("cam").classList.add("on");$("hint").textContent="Vise le code-barres ou le DataMatrix de la boîte.";
  timer=setInterval(async()=>{try{const r=await det.detect(v);if(r&&r.length){const c=r[0].rawValue;if(navigator.vibrate)navigator.vibrate(60);await stop();$("q").value=c;find(c)}}catch(e){}},350)
 }catch(e){$("hint").textContent="Caméra indisponible (autorisation refusée ?). Tape le code ou cherche par nom.";stop()}});
addEventListener("pagehide",stop);
const q0=new URLSearchParams(location.search).get("q");if(q0){$("q").value=q0;find(q0)}
}
</script></body></html>`;
