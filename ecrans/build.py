# Construit les écrans à partir des sources de ce dossier :
#  - apercu/*.html : pages autonomes (aperçu, ouvrables sans serveur)
#  - ../src/modules/pages.ts : les mêmes pages pour l'appli (liens vers les routes, données injectées par le serveur)
# Usage : python3 ecrans/build.py
import sys,re
import os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
OUT=HERE+'apercu/'
os.makedirs(OUT,exist_ok=True)
sys.path.insert(0,HERE)
import importlib, common
importlib.reload(common)
from common import header,bnav,CSS,ICON
R=lambda f:open(HERE+f).read()
P=R('planjson.js')
def build(src,out,act,extra=''):
    s=R(src).replace('__PLAN__',P).replace('__IMG_SVR__',R('img_svr.txt')).replace('__IMG_VAS__',R('img_vas.txt')).replace('__PH_RESP__',R('ph_resp.txt')).replace('__PH_PP__',R('ph_pp.txt')).replace('__PH_SAMPLE__',R('ph_sample.txt'))
    s=s.replace('__HEADER__',header(act)).replace('__BNAV__',bnav(act)).replace('</style>',CSS+extra+'</style>',1).replace('__LOGO__',R('logo_url.txt')).replace('</head>','<link rel="icon" href="'+R('icon_url.txt')+'">\n</head>',1)
    open(OUT+out,'w').write(s)
build('plan2.src.html','plan.html','plan.html')
build('planning.src.html','planning.html','planning.html',R('mob_p.css'))
build('planogramme.src.html','planogramme.html','planogramme.html')
build('affiche.src.html','affiche.html','affiche.html')
build('labos.src.html','labos.html','labos.html')
# index : nav + alertes
s=R('index.src.html')
if 'labos.html' not in s:
    s=s.replace('<a href="affiche.html">Affiche promo</a>','<a href="affiche.html">Affiche promo</a><a href="labos.html">Accords labos</a>',1)
    m=re.search(r'<a href="affiche.html">(<svg.*?</svg>)Affiche promo</a>',s)
    s=s.replace(m.group(0),m.group(0)+'<a href="labos.html">'+ICON["lab"]+'Accords labos</a>',1)
a=' {c:"crit",t:"« Coffrets de Noël » en retard : 41 % du CA prévu"'
if 'Photo de « Lèvres' not in s:
    s=s.replace(a,' {c:"crit",t:"Photo de « Lèvres & mains » en retard de 16 jours",s:"Pierre Fabre attend la preuve de mise en avant de la TG 2 pour payer 70 €.",a:"Ajouter la photo",h:"labos.html"},\n {c:"warn",t:"Preuve « Gorge & toux » à envoyer à Reckitt",s:"La photo est prise : envoie-la pour déclencher le paiement de 150 €.",a:"Envoyer",h:"labos.html"},\n'+a,1)
if '<i>+</i>Pharma Trade' in s:
    s=s.replace('<div class="logo"><i>+</i>Pharma Trade</div>','<a class="logo" href="index.html" title="Tableau de bord"><img src="__LOGO__" alt="PharmaTrade" width="188" height="44"></a>',1)
    s=s.replace('</style>','.logo img{height:40px;width:auto;display:block;background:#fff;border-radius:9px;padding:3px 9px}\n.logo{text-decoration:none}\n@media(max-width:700px){.logo img{height:34px}}\n</style>',1)
    s=s.replace('</head>','<link rel="icon" href="__ICON__">\n</head>',1)
open(HERE+'index.src.html','w').write(s)
o=s.replace('__LOGO__',R('logo_url.txt')).replace('__ICON__',R('icon_url.txt'))
open(OUT+'index.html','w').write(o)


# ---- génération pour l'appli ----
import re, json, shutil
D=OUT
R=os.path.dirname(HERE.rstrip('/'))+'/'
ROUTES={'index':'/','planning':'/plan-promo','planogramme':'/planogramme','plan':'/plan','affiche':'/affiches','labos':'/labos'}
TITLES={'index':'Tableau de bord','plan':'Plan POS','planning':'Plan promo','planogramme':'Planogramme','affiche':'Affiche promo','labos':'Accords labos'}
def tr(name):
    s=open(D+name+'.html').read()
    s=s.replace(open(HERE+'logo_url.txt').read(),'/logo.png').replace(open(HERE+'icon_url.txt').read(),'/icon.png')
    s=re.sub(r'(?<![\w/.-])(index|planning|planogramme|plan|affiche|labos)\.html',lambda m:ROUTES[m.group(1)],s)
    s=re.sub(r'<title>[^<]*</title>',f'<title>{TITLES[name]} – Pharma Trade</title>',s,1)
    s=re.sub(r'<p class="note"[^>]*>Aperçu de démonstration.*?</p>\n?','',s,flags=re.S)
    s=s.replace('document.title="Aperçu – Planogramme "','document.title="Planogramme – Pharma Trade · "')
    s=s.replace("ouvre l'aperçu dans un nouvel onglet","réessaie depuis ton navigateur").replace("ouvre l'aperçu dans u","réessaie depuis ton navigateur dans u")
    s=s.replace("Plus de proposition pour ce mois dans l'aperçu.","Plus d'autre proposition pour ce mois.")
    a='<div class="ph">Pharmacie de la Voie Romaine</div>'
    assert s.count(a)==1,(name,s.count(a))
    s=s.replace(a,'<div class="ph">__PT_PH__</div>')
    assert s.count('</head>')==1
    s=s.replace('</head>','<script>window.__PT__=__PT_JSON__;</script>\n<style>.ph{display:flex;align-items:center;gap:10px}.ph a{color:#fff;opacity:.85;text-decoration:none;font-size:12.5px}.ph a:hover{opacity:1;text-decoration:underline}.ph select{background:transparent;color:#fff;border:0;font:inherit;cursor:pointer}.ph select option{color:#111}</style>\n</head>',1)
    assert 'Aperçu' not in s.split('<script>',1)[0] or name=='index', name
    s=s.replace('Aperçu de la refonte visuelle de Pharma Trade','Pharma Trade')
    # mode rayon (téléphone) : bouton flottant
    s=s.replace('</body>','<a class="ptscan" href="/rayon" aria-label="Mode rayon : scanner un produit" title="Mode rayon">📷</a><style>.ptscan{display:none}@media(max-width:700px){.ptscan{display:grid;place-items:center;position:fixed;right:14px;bottom:78px;z-index:45;width:54px;height:54px;border-radius:999px;background:#157a46;color:#fff;font-size:24px;text-decoration:none;box-shadow:0 4px 14px #0004}}@media print{.ptscan{display:none!important}}</style>\n</body>',1)
    return s
out={n:tr(n) for n in ROUTES}
ts='// Fichier généré à partir des écrans validés (ne pas modifier à la main : voir modules/README.md).\n// Chaque écran est une page HTML autonome ; le serveur y injecte les données de la pharmacie (window.__PT__).\n'
ts+='export const MODULE_PAGES: Record<string, string> = '+json.dumps(out,ensure_ascii=False)+';\n'
open(R+'src/modules/pages.ts','w').write(ts)
print({k:len(v) for k,v in out.items()})
