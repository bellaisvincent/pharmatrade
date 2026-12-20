// ===== Résultats d'une opération : suivi d'écoulement (en cours) et bilan (terminée) =====
// o : {y, m, ds, de, ca, mg, refs:[{c, n, q, np, op}]}
// P : résultats calculés par le serveur d'après les ventes importées {ca, mg, q, base, refs:{code:[vendu, stock, vente habituelle/mois, prix d'achat HT]}}
// T : date du jour
function ptPhase(o,T){const oi=o.y*12+o.m,ci=T.getFullYear()*12+T.getMonth(),d=T.getDate();if(oi<ci||(oi===ci&&d>o.de))return"fin";if(oi>ci||d<o.ds)return"avant";return"cours"}
function ptAna(o,P,T){if(!P)return null;const ph=ptPhase(o,T);if(ph==="avant")return null;
 const dur=Math.max(1,o.de-o.ds+1),el=ph==="fin"?dur:Math.max(1,Math.min(dur,T.getDate()-o.ds+1)),tf=el/dur,left=dur-el,dim=new Date(o.y,o.m+1,0).getDate();
 const R=(o.refs||[]).map(r=>{const x=P.refs&&P.refs[String(r.c||"").trim()];if(!x)return null;const [v,st,hab,pa]=x;const q=r.q||0,pace=v/el;
  const rupt=ph==="cours"&&pace>0&&st<pace*left?Math.max(0,Math.floor(st/pace)):null;
  return{c:r.c,n:r.n||r.c,q,v,st,hab,pa,pace,rupt,reco:rupt!=null?Math.max(1,Math.ceil(pace*left-st)):0,e:q?v/q:null}}).filter(Boolean);
 if(!R.length)return null;
 const Q=R.reduce((t,r)=>t+r.q,0),V=R.reduce((t,r)=>t+r.v,0),H=R.reduce((t,r)=>t+r.hab,0)*dur/dim,ST=R.reduce((t,r)=>t+r.st,0);
 const e=Q?V/Q:null,proj=Q?V/tf/Q:null,rCA=o.ca?P.ca/o.ca:null,up=H>=1?V/H:null;
 let verdict=null;
 if(ph==="fin"){const s=rCA!=null?rCA:e!=null?e:0;verdict=s>=.9&&(e==null||e>=.7)?["good","À reconduire"]:s>=.65?["mid","Correct, à ajuster"]:["bad","À revoir"]}
 else verdict=proj!=null&&proj<.7?["bad","Écoulement en retard"]:R.some(r=>r.rupt!=null)?["mid","Rupture à prévoir"]:["good","Bon rythme"];
 return{ph,tf,el,dur,left,R,Q,V,ST,e,proj,rCA,up,ca:P.ca,mg:P.mg,verdict}}
const ptPct=x=>Math.round(x*100)+" %";
const ptEur=n=>new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:0}).format(n||0);
// constats et conseils, en phrases
function ptAdv(a,o){const L=[];const best=a.R.filter(r=>r.q).sort((x,y)=>y.e-x.e)[0],worst=a.R.filter(r=>r.q).sort((x,y)=>x.e-y.e)[0];
 if(a.ph==="fin"){
  if(a.rCA!=null)L.push(["i",`CA réalisé ${ptEur(a.ca)} pour ${ptEur(o.ca)} prévus (${ptPct(a.rCA)}), marge ${ptEur(a.mg)}${o.mg?` pour ${ptEur(o.mg)} prévus`:""}.`]);
  if(a.Q)L.push(["i",`${a.V} unités vendues sur ${a.Q} commandées (${ptPct(a.e)} écoulé).`]);
  if(a.up!=null)L.push(a.up>=1.3?["good",`Effet promo net : ventes ×${a.up.toFixed(1).replace(".",",")} par rapport à une période habituelle.`]:["warn",`Peu d'effet promo : ventes ×${a.up.toFixed(1).replace(".",",")} par rapport à une période habituelle.`]);
  if(best&&worst&&best!==worst)L.push(["i",`Meilleure référence : ${best.n} (${ptPct(best.e)} écoulé). Plus faible : ${worst.n} (${ptPct(worst.e)}).`]);
  if(a.e!=null&&a.e<.8&&a.ST>0)L.push(["warn",`Il reste ${a.ST} unités en stock : passe-les en bac soldeur ou reconduis l'opération le mois suivant.`]);
  if(a.verdict[0]==="good")L.push(["good",`À refaire${best?` en augmentant les quantités de ${best.n}`:""}. Enregistre-la comme modèle pour l'an prochain.`]);
  else if(a.verdict[0]==="bad")L.push(["warn","Pour la prochaine fois : change de mécanique (lot, 2e à -50 %), d'emplacement (TG d'entrée) ou réduis les quantités."]);
 }else{
  L.push(["i",`Jour ${a.el} sur ${a.dur} (${ptPct(a.tf)} de la durée) : ${a.V} unités vendues sur ${a.Q} commandées (${ptPct(a.e||0)}).`]);
  if(a.proj!=null)L.push(a.proj<.7?["warn",`À ce rythme, l'opération finira à ${ptPct(a.proj)} d'écoulement. Remets-la en avant : affiche, conseil au comptoir, ou meilleur emplacement.`]:a.proj>1.05?["good",`À ce rythme, tout sera vendu avant la fin (projection ${ptPct(a.proj)}).`]:["good",`Rythme conforme : projection ${ptPct(a.proj)} d'écoulement à la fin.`]);
  a.R.filter(r=>r.rupt!=null).slice(0,3).forEach(r=>L.push(["warn",`Rupture probable de ${r.n} ${r.rupt?`dans ${r.rupt} jour${r.rupt>1?"s":""}`:"dès maintenant"} (stock ${r.st}) : recommande ${r.reco} unité${r.reco>1?"s":""}.`]));
 }
 return L}
