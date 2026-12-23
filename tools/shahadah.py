#!/usr/bin/env python3
"""Draws the fixed part of the Arabic certificate (shahadah) in Traditional Arabic and saves it as pictures,
so the font file itself never goes into this public repository. The pupil's details and the course name are
written on top by shahadah.js in Amiri. Run:  python3 tools/shahadah.py /path/to/Traditional_Arabic.ttf"""
import base64, json, pathlib, sys, tempfile
from playwright.sync_api import sync_playwright
repo = pathlib.Path(__file__).resolve().parent.parent
b = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()
FONT = b(sys.argv[1])
W,H=1754,1240; G='#1d6b45'; N='#0a1f55'; Y='#d9a93a'; R='#a8262d'
def flower(x,y,r,c1,c2):
    p=''.join(f'<ellipse cx="{x}" cy="{y-r*.55}" rx="{r*.28}" ry="{r*.52}" fill="{c1}" transform="rotate({a} {x} {y})"/>' for a in range(0,360,45))
    return p+f'<circle cx="{x}" cy="{y}" r="{r*.28}" fill="{c2}"/><circle cx="{x}" cy="{y}" r="{r*.11}" fill="#fff"/>'
def leaf(x,y,a): return f'<path d="M{x} {y} q14 -13 28 0 q-14 13 -28 0z" fill="{G}" transform="rotate({a} {x} {y})"/>'
svg=f'<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" style="position:absolute;inset:0">'
svg+=f'<rect x="12" y="12" width="{W-24}" height="{H-24}" fill="none" stroke="{N}" stroke-width="6"/><rect x="24" y="24" width="{W-48}" height="{H-48}" fill="none" stroke="#eef6ee" stroke-width="62" transform="translate(0 0)"/>'
def run(n,x0,y0,dx,dy,ang):
    out=''
    for i in range(n+1):
        x,y=x0+dx*i,y0+dy*i
        out+=flower(x,y,27,R if i%2==0 else '#2458a6',Y)
        if i<n:
            mx,my=x+dx/2,y+dy/2
            out+=leaf(mx,my,ang+40)+leaf(mx,my,ang+220)+flower(mx,my,11,Y,R)
    return out
svg+=run(22,58,58,(W-116)/22,0,0)+run(22,58,H-58,(W-116)/22,0,0)+run(15,58,58,0,(H-116)/15,90)+run(15,W-58,58,0,(H-116)/15,90)
svg+=f'<rect x="98" y="98" width="{W-196}" height="{H-196}" fill="none" stroke="{Y}" stroke-width="6"/><rect x="110" y="110" width="{W-220}" height="{H-220}" fill="none" stroke="{G}" stroke-width="2"/></svg>'
# An open Quran on a wooden stand, drawn here.
rehal=f'''<svg width="270" height="200" viewBox="0 0 270 200"><path d="M70 118 L200 190 L222 186 L98 112z M200 118 L70 190 L48 186 L172 112z" fill="#8a5427"/>
<path d="M135 62 C105 38 60 34 22 46 L34 128 C70 116 108 118 135 138 C162 118 200 116 236 128 L248 46 C210 34 165 38 135 62z" fill="{G}"/>
<path d="M135 68 C108 48 68 44 32 54 L42 118 C74 108 108 110 135 126 C162 110 196 108 228 118 L238 54 C202 44 162 48 135 68z" fill="#fff8e6"/>
<path d="M135 68 V126" stroke="#c9b98c" stroke-width="3"/>'''+''.join(f'<path d="M50 {68+i*11} q34 -7 70 8 M150 {76+i*11} q36 -15 70 -8" stroke="#7a6a45" stroke-width="2" fill="none"/>' for i in range(4))+'</svg>'

def slot(key, w): return f'<span class="s" data-s="{key}" style="width:{w}px">&nbsp;</span>'
def page(folder, school, girl):
    who = "الطَّالِبَةَ" if girl else "الطَّالِبَ"
    son = "بِنْتَ" if girl else "بْنَ"
    born = "الْمَوْلُوْدَةَ" if girl else "الْمَوْلُوْدَ"
    done = "قَدْ أَتَمَّتْ" if girl else "قَدْ أَتَمَّ"
    him, other = ("ـهَا", "غَيْرَهَا") if girl else ("ـهُ", "غَيْرَهُ")
    advise = "وَنُوْصِيْهَا" if girl else "وَنُوْصِيْهِ"
    html = f'''<meta charset="utf-8"><style>
@font-face{{font-family:TA;src:url(data:font/ttf;base64,{FONT})}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{width:{W}px;height:{H}px;position:relative;background:#fdf9e8;font-family:TA,serif;direction:rtl;color:#141414;overflow:hidden}}
div{{position:absolute;text-align:center}} .s{{display:inline-block;border-bottom:2px dotted #777;line-height:1;vertical-align:baseline}} .c{{border:0}}
</style><body>{svg}
<div style="left:0;right:0;top:118px;font-size:52px;color:{N}">بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ</div>
<div style="left:0;right:0;top:170px;font-size:128px;font-weight:700;color:{G};line-height:1.5">الشَّهَادَة</div>
<div style="left:500px;right:500px;top:352px;height:90px" data-s="title"></div>
<div style="left:160px;top:150px;width:270px"><img src="data:image/png;base64,{b(repo / folder / "logo.png")}" style="max-width:250px;max-height:260px"></div>
<div style="right:165px;top:150px;width:270px"><div style="position:static;white-space:nowrap;font-size:44px;font-weight:700;color:{N}"><bdi>{school}</bdi></div>{rehal}</div>
<div style="left:130px;right:130px;top:465px;font-size:46px;line-height:1.8">
الْحَمْدُ لِلهِ الَّذِيْ أَنْزَلَ عَلَىٰ عَبْدِهِ الْكِتَابَ، وَالصَّلَاةُ وَالسَّلَامُ عَلَىٰ خَاتَمِ النَّبِيِّيْنَ، وَعَلَىٰ آلِهِ وَأَصْحَابِهِ أَجْمَعِيْنَ، أَمَّا بَعْدُ:<br>
فَتَشْهَدُ إِدَارَةُ <b style="color:{R}"><bdi>{school}</bdi></b> بِأَنَّ {who} {slot("name", 360)} {son} {slot("father", 360)}<br>
{born} فِيْ عَامِ {slot("born", 140)} {done} دَوْرَةَ {slot("course", 420)} بِنَجَاحٍ فِيْ عَامِ {slot("year", 140)}<br>
{advise} بِتَقْوَى اللهِ فِي السِّرِّ وَالْعَلَنِ، وَالْمُدَاوَمَةِ عَلَىٰ تِلَاوَةِ الْقُرْآنِ، وَالْعَمَلِ بِهِ، وَتَعْلِيْمِهِ {other}.<br>
<span style="color:{G}">وَاللهُ وَلِيُّ التَّوْفِيْقِ</span></div>
<div style="right:170px;top:872px;font-size:38px;text-align:right;line-height:2">الدَّرَجَات: <span class="s c" data-s="marks" style="width:220px">&nbsp;</span><br>التَّقْدِيْر: <span class="s c" data-s="grade" style="width:260px">&nbsp;</span></div>
<div style="left:170px;top:872px;width:260px;font-size:38px;line-height:2">تَارِيْخُ الْإِصْدَار<br><span class="s c" data-s="date" style="width:240px">&nbsp;</span></div>'''
    for i,(t,c) in enumerate([('تَوْقِيْعُ الْمُعَلِّم',G),('تَوْقِيْعُ مُدِيْرِ الْمَدْرَسَة',R),('تَوْقِيْعُ مُدِيْرِ التَّعْلِيْم',N),('خَتْمُ الْمَدْرَسَة','#8a6a14')]):
        html += f'<div style="left:{W-530-i*340}px;top:1060px;width:300px;font-size:36px;border-top:2px solid #444;padding-top:6px;color:{c}">{t}</div>'
    return html

slots = {}
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': W, 'height': H})
    for code, folder, school in (("TQC", ".", "TQC Institute"), ("Darul Furqan", "furqan", "مدرسة دار الفرقان")):
        for kind in ("m", "f"):
            f = pathlib.Path(tmp) / "s.html"; f.write_text(page(folder, school, kind == "f"), encoding="utf-8")
            pg.goto(f.as_uri()); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
            pg.screenshot(path=str(repo / folder / f"shahadah-{kind}.jpg"), type="jpeg", quality=90)
            slots[code + " " + kind] = pg.evaluate("""Object.fromEntries([...document.querySelectorAll('[data-s]')].map(e => {
              const r = e.getBoundingClientRect(); return [e.dataset.s, [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2), Math.round(r.width)]]; }))""")
    br.close()
(repo / "shahadah-slots.js").write_text("// Written by tools/shahadah.py: centre x, centre y and width of each blank on the certificate picture.\nconst SHAHADAH_SLOTS = " + json.dumps(slots) + ";\n", encoding="utf-8")
