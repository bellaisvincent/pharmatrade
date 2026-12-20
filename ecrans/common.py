CSS = """
.logo img{height:40px;width:auto;display:block;background:#fff;border-radius:9px;padding:3px 9px}
.logo{text-decoration:none}
@media(max-width:700px){.logo img{height:34px}}
.bnav{display:none}
@media(max-width:700px){
 header nav,header .ph{display:none}
 body{padding-bottom:70px}
 .bnav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:40;background:#fff;border-top:1px solid #e5e7eb;box-shadow:0 -2px 10px #0001}
 .bnav a{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 0 10px;font-size:11.5px;color:#6b7280;text-decoration:none;min-height:56px}
 .bnav a svg{width:22px;height:22px}
 .bnav a.on{color:#0f4d30;font-weight:700}
}
"""
ICON = {
 "dash":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
 "plan":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 4h18v16H3z"/><path d="M9 4v7H3M15 20v-6h6"/></svg>',
 "shelf":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 3v18M20 3v18M4 9h16M4 15h16M4 21h16"/><path d="M7 6v3M10 5v4M14 12v3M17 11v4M8 18v3"/></svg>',
 "lab":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3h8M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 14h9"/></svg>',
 "poster":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="2" width="14" height="20" rx="1.5"/><circle cx="14" cy="15" r="3.2"/><path d="M8 6h8M8 9h5"/></svg>',
 "promo":'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
}
PAGES=[("index.html","Tableau de bord","dash"),("plan.html","Plan POS","plan"),("planning.html","Plan promo","promo"),("planogramme.html","Planogramme","shelf"),("affiche.html","Affiche promo","poster"),("labos.html","Accords labos","lab")]
def header(active):
    nav="".join(f'<a href="{h}"{" class=\"on\"" if h==active else ""}>{t}</a>' for h,t,_ in PAGES)
    return f'<header><a class="logo" href="index.html" title="Tableau de bord"><img src="__LOGO__" alt="PharmaTrade" width="188" height="44"></a><nav>{nav}</nav><div class="ph">Pharmacie de la Voie Romaine</div></header>'
def bnav(active):
    return '<nav class="bnav" aria-label="Navigation">'+"".join(f'<a href="{h}"{" class=\"on\"" if h==active else ""}>{ICON[i]}{t}</a>' for h,t,i in PAGES)+'</nav>'
