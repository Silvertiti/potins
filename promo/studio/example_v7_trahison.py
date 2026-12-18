"""Épisode #7 — « Elle a couché avec l'ex de sa meilleure pote » (story-first, sans voix IA).

Différences volontaires avec les épisodes #1-#6 (qui ressemblaient à des pubs) :
- Le potin passe AVANT l'app : hook visible dès la frame 0, histoire en faux chat de groupe.
- Pas de voix TTS : le récit est dans le texte à l'écran (lisible sans le son).
- Le graphe Potins n'arrive qu'en « preuve » à la fin du récit (3 potes, 3 liens).
- CTA = débat (TEAM LÉA / TEAM CHLOÉ) au lieu de « tag un pote ».

Usage :
    python promo/studio/example_v7_trahison.py          # version musique + SFX
    python promo/studio/example_v7_trahison.py --voix   # + voix Léa (Kore) / Chloé (Aoede) Gemini TTS
"""

from __future__ import annotations

import math

from templates_scenes import COMMON_CSS, COMMON_JS_HELPERS, cta_endcard_html, iphone_hud_html
from video_engine import BUILD_DIR, PROMO_DIR, build_soundtrack, load_brand_assets, render_html_to_mp4

BPM = 128.0
TOTAL_BEATS = 40  # 18.75 s

# (auteur, couleur, initiale, texte, t_apparition)  — auteur None = message système
CHAT = [
    ("Léa",   "#FF4D6D", "L", "bon faut que je vous avoue un truc 😬", 2.90),
    ("Léa",   "#FF4D6D", "L", "hier soir j'ai fini chez Max", 3.75),
    ("Chloé", "#14B8A6", "C", "Max… MON Max ??", 4.95),
    ("Chloé", "#14B8A6", "C", "mon ex de 2 ans ??", 5.65),
    ("Léa",   "#FF4D6D", "L", "je pensais que t'avais tourné la page…", 6.80),
    ("Chloé", "#14B8A6", "C", "t'étais ma meilleure pote.", 8.00),
    (None,    "#111114", "",  "Chloé a quitté le groupe", 9.10),
]


def chat_html(chat) -> str:
    rows = []
    for i, (who, color, ini, text, _t) in enumerate(chat):
        if who is None:
            rows.append(f'<div id="m{i}" class="msg sys"><span>{text}</span></div>')
        else:
            rows.append(
                f'<div id="m{i}" class="msg"><div class="ava" style="background:{color};">{ini}</div>'
                f'<div><div class="who" style="color:{color};">{who}</div><div class="bub">{text}</div></div></div>'
            )
    return "\n".join(rows)


# Texte réellement dit par chaque voix (sans emoji) : index du message -> (voix Gemini, texte parlé, durée max en s)
VOICES = {
    0: ("Kore",   "Bon, faut que je vous avoue un truc.", 1.9),
    1: ("Kore",   "Hier soir, j'ai fini chez Max.", 1.5),
    2: ("Aoede",  "Max ?! Mon Max ?!", 1.3),
    3: ("Aoede",  "Mon ex de deux ans ?!", 1.4),
    4: ("Kore",   "Je pensais que t'avais tourné la page…", 1.9),
    5: ("Aoede",  "T'étais ma meilleure pote.", 1.6),
}
STYLES = {
    "Kore": (
        "Parle en français de France, ton naturel d'un message vocal entre potes de 20 ans : gênée, hésitante mais honnête, "
        "voix un peu basse, sans jouer le robot. Dis uniquement le texte suivant :\n\n"
    ),
    "Aoede": (
        "Parle en français de France, ton naturel d'une jeune de 20 ans sous le choc puis blessée, voix qui monte puis se casse, "
        "débit rapide, sans jouer le robot. Dis uniquement le texte suivant :\n\n"
    ),
}
VOICE_GAP = 0.30   # silence entre deux messages quand les voix sont actives
CHAT_START = 2.90  # apparition du 1er message


def synth_voices():
    """Génère les voix Léa (Kore) / Chloé (Aoede) via Gemini TTS. Nécessite .env.gemini."""
    from video_engine import synth_gemini_segments

    out = BUILD_DIR / "v7" / "voix"
    res = {}
    for voice in ("Kore", "Aoede"):
        segs = [(f"v7_m{i}", mx, tx) for i, (v, tx, mx) in VOICES.items() if v == voice]
        res.update(synth_gemini_segments(segs, voice=voice, style=STYLES[voice], out_dir=out, reuse_existing=True))
    return {i: res[f"v7_m{i}"] for i in VOICES}


def main(with_voice: bool = False) -> None:
    chat = list(CHAT)
    vo_placements = []
    delta = 0.0
    total_beats = TOTAL_BEATS
    if with_voice:
        vos = synth_voices()
        t = CHAT_START
        for i in range(len(CHAT) - 1):
            wav, dur = vos[i]
            w, c, ini, tx, _ = chat[i]
            chat[i] = (w, c, ini, tx, t)
            vo_placements.append((wav, t + 0.05))
            t += dur + VOICE_GAP
        w, c, ini, tx, _ = chat[-1]
        chat[-1] = (w, c, ini, tx, t + 0.15)
        delta = max(0.0, (chat[-1][4] - CHAT[-1][4]))
        total_beats = TOTAL_BEATS + math.ceil(delta / (60.0 / BPM))
        delta = (total_beats - TOTAL_BEATS) * (60.0 / BPM)  # D multiple exact de temps, calé sur le grid musical
        # si le chat finit après le décalage, on recale le message système
        chat[-1] = (chat[-1][0], chat[-1][1], chat[-1][2], chat[-1][3], min(chat[-1][4], CHAT[-1][4] + delta))

    D = delta
    sfx_events = [("pop", 0.05, 380, 760), ("pop", 0.25, 440, 840), ("pop", 0.45, 500, 900)]
    sfx_events += [("pop", c[4], 520 + 30 * i, 940) for i, c in enumerate(chat[:-1])]
    sys_t = chat[-1][4]
    sfx_events += [
        ("sub", sys_t, 0.5),
        ("whoosh", 9.75 + D, 0.35, False),
        ("pop", 10.45 + D, 440, 820), ("pop", 10.65 + D, 500, 880), ("pop", 10.85 + D, 560, 940),
        ("pop", 11.00 + D, 480, 840), ("pop", 11.55 + D, 600, 1000),
        ("pop", 12.25 + D, 620, 1020), ("sub", 12.25 + D, 0.4),
        ("chime", 13.45 + D, [69, 76, 81, 84]),
        ("pop", 16.20 + D, 540, 940), ("pop", 17.00 + D, 620, 1060),
    ]
    audio_wav = BUILD_DIR / "v7" / ("soundtrack_voix.wav" if with_voice else "soundtrack.wav")
    duration = build_soundtrack(
        out_wav=audio_wav, bpm=BPM, total_beats=total_beats,
        vo_placements=vo_placements, sfx_events=sfx_events, intro_beats=4, seed=707,
    )

    brand = load_brand_assets()
    chat_times = [c[4] for c in chat]

    html = """<!doctype html><html lang="fr"><head><meta charset="utf-8" /><style>
__CSS__
  #bg-dark { opacity: 0; }
  #o1 { width:700px; height:700px; background:rgba(255,77,109,0.26); top:-120px; left:190px; }
  #o2 { width:600px; height:600px; background:rgba(139,92,246,0.22); bottom:100px; right:-120px; }

  /* HOOK (visible dès la frame 0) */
  #s1 { position:absolute; top:430px; left:50px; right:50px; display:flex; flex-direction:column; align-items:center; gap:26px; }
  .h-t { font-size:84px; font-weight:900; color:#111114; text-align:center; letter-spacing:-0.035em; line-height:1.04; }
  .h-p { background:#FF4D6D; color:#FFF; font-size:96px; font-weight:900; padding:16px 54px 22px; border-radius:32px; box-shadow:0 24px 56px rgba(255,77,109,0.40); }
  .h-s { font-size:44px; font-weight:800; color:#6B6B76; text-align:center; margin-top:18px; }

  /* CHAT DE GROUPE */
  #s-chat { position:absolute; inset:0; opacity:0; }
  #chat-head { position:absolute; top:190px; left:0; right:0; display:flex; justify-content:center; }
  #chat-pill { background:#111114; color:#FAF9F6; font-size:38px; font-weight:900; padding:16px 38px; border-radius:999px; letter-spacing:-0.01em; }
  #chat { position:absolute; top:330px; left:60px; right:60px; display:flex; flex-direction:column; gap:22px; }
  .msg { display:flex; align-items:flex-end; gap:18px; opacity:0; }
  .ava { width:70px; height:70px; border-radius:50%; color:#fff; font-size:32px; font-weight:900; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
  .who { font-size:24px; font-weight:800; margin:0 0 6px 8px; }
  .bub { background:#FFFFFF; border:2px solid #E5E2D9; border-radius:34px 34px 34px 10px; padding:22px 32px; font-size:44px; font-weight:800; color:#111114; line-height:1.14; max-width:800px; box-shadow:0 10px 26px rgba(17,17,20,0.07); }
  .msg.sys { justify-content:center; margin-top:14px; }
  .msg.sys span { background:#111114; color:#FAF9F6; font-size:40px; font-weight:900; padding:20px 44px; border-radius:999px; box-shadow:0 20px 50px rgba(17,17,20,0.30); }

  /* GRAPHE */
  #s2 { position:absolute; inset:0; opacity:0; z-index:20; }
  #s2-top { position:absolute; top:128px; left:50px; right:50px; display:flex; flex-direction:column; align-items:center; gap:12px; }
  #s2-count { background:#111114; color:#FAF9F6; font-size:34px; font-weight:900; padding:10px 30px; border-radius:999px; letter-spacing:0.04em; }
  #s2-title { font-size:54px; font-weight:900; color:#111114; letter-spacing:-0.03em; }
</style></head><body><div id="stage">
  <div id="bg-light"></div><div id="bg-dark"></div>
  <div class="orb" id="o1"></div><div class="orb" id="o2"></div>

  <div id="s1">
    <div id="h1" class="h-t">ELLE A COUCHÉ</div>
    <div id="h2" class="h-p">AVEC L'EX</div>
    <div id="h3" class="h-t" style="font-size:66px;">DE SA MEILLEURE POTE</div>
    <div id="h4" class="h-s">POV : t'es dans le groupe</div>
  </div>

  <div id="s-chat">
    <div id="chat-head"><div id="chat-pill">Les inséparables · 3</div></div>
    <div id="chat">
__CHAT__
    </div>
  </div>

  <div id="s2">
    <div id="s2-top">
      <div id="s2-count">3 POTES · 0 LIEN</div>
      <div id="s2-title">Les inséparables</div>
    </div>
    <div id="phone-stage"><div id="iphone" class="light-frame"><div id="iphone-screen" class="light-scr">
      __HUD__
      <svg id="graph-svg" viewBox="0 0 614 1234">
        <path id="e0" fill="none" stroke="#10B981" stroke-width="8" stroke-linecap="round" />
        <path id="e1" fill="none" stroke="#8B5CF6" stroke-width="8" stroke-linecap="round" stroke-dasharray="15 11" />
        <path id="e2" fill="none" stroke="#FF4D6D" stroke-width="9" stroke-linecap="round" />
        <path id="e3" fill="none" stroke="#F59E0B" stroke-width="9" stroke-linecap="round" />
      </svg>
      <div id="n0" class="node" style="background:linear-gradient(145deg,#FB7185,#E11D48);"><div class="node-first">Léa</div><div class="node-last">Dupont</div></div>
      <div id="n1" class="node" style="background:linear-gradient(145deg,#818CF8,#4F46E5);"><div class="node-first">Max</div><div class="node-last">Roy</div></div>
      <div id="n2" class="node" style="background:linear-gradient(145deg,#14B8A6,#0F766E);"><div class="node-first">Chloé</div><div class="node-last">Martin</div></div>
    </div></div></div>
    <div id="legend-bar">
      <div id="lc0" class="legend-chip" style="background:#10B981;"><span class="legend-dot"></span>Meilleures potes</div>
      <div id="lc1" class="legend-chip" style="background:#8B5CF6;"><span class="legend-dot"></span>Ex</div>
      <div id="lc2" class="legend-chip" style="background:#FF4D6D;"><span class="legend-dot"></span>Couché</div>
      <div id="lc3" class="legend-chip" style="background:#F59E0B;"><span class="legend-dot"></span>Embrouille</div>
    </div>
  </div>

  __CTA__
</div><script>
const BEAT = 60 / __BPM__;
const CHAT_T = __CHAT_T__;
const D = __D__;
__HELPERS__
const pts = [ {x:307,y:360}, {x:490,y:800}, {x:124,y:800} ];
// [a, b, offset, t_start, legendIdx]
const edgeSpecs = [ [0,2,-40,10.45,0], [1,2,0,11.00,1], [0,1,40,11.55,2], [0,2,-40,12.25,3] ];

window.renderFrame = function(t) {
  const bp = t / BEAT, pulse = Math.exp(-(bp - Math.floor(bp)) * 7.5);
  const u = t - D;  // temps « après le chat » (décalé quand les voix allongent le chat)
  const SYS = CHAT_T[CHAT_T.length - 1];
  document.getElementById('bg-light').style.backgroundPosition = `${(t*14)%40}px ${(t*10)%40}px`;
  document.getElementById('bg-dark').style.opacity = easeInOutCubic(prog(u, 13.05, 0.40)).toFixed(3);

  // HOOK — visible dès 0.00 s
  const s1 = document.getElementById('s1');
  if (t < 2.9) {
    const ex = easeInOutCubic(prog(t, 2.45, 0.30));
    s1.style.opacity = (1 - ex).toFixed(3);
    s1.style.transform = `translateY(${(-ex*140).toFixed(1)}px)`;
    [['h1',0.00,52],['h2',0.18,0],['h3',0.40,48],['h4',0.75,30]].forEach(([id, st, dy]) => {
      const el = document.getElementById(id), p = easeOutBack(prog(t, st, 0.30), 1.9);
      el.style.opacity = (0.92 + 0.08*clamp(prog(t, st, 0.10))).toFixed(3);
      if (id === 'h2') el.style.transform = `rotate(-2deg) scale(${lerp(0.7,1,p).toFixed(3)})`;
      else el.style.transform = `translateY(${lerp(dy,0,p).toFixed(1)}px)`;
    });
  } else { s1.style.opacity = 0; }

  // CHAT
  const sc = document.getElementById('s-chat');
  if (t >= 2.5 && t < 10.3 + D) {
    const pout = easeInOutCubic(prog(t, 9.65 + D, 0.40));
    sc.style.opacity = (clamp(prog(t, 2.55, 0.20)) * (1 - pout)).toFixed(3);
    sc.style.transform = `translateY(${(-pout*160).toFixed(1)}px)`;
    CHAT_T.forEach((ts, i) => {
      const el = document.getElementById('m' + i), p = easeOutBack(prog(t, ts, 0.26), 1.7);
      el.style.opacity = clamp(prog(t, ts, 0.10)).toFixed(3);
      el.style.transform = `translateY(${lerp(34,0,p).toFixed(1)}px) scale(${lerp(0.92,1,p).toFixed(3)})`;
    });
    // secousse sur le message système
    if (t >= SYS && t < SYS + 0.35) {
      sc.style.transform = `translate(${(Math.sin((t-SYS)*70)*(1-(t-SYS)/0.35)*12).toFixed(1)}px, 0)`;
    }
  } else { sc.style.opacity = 0; }

  // GRAPHE
  const s2 = document.getElementById('s2');
  if (u >= 9.8 && u < 13.7) {
    const t = u;
    const pin = easeOutCubic(prog(t, 9.85, 0.40)), pout = easeInOutCubic(prog(t, 13.05, 0.40));
    s2.style.opacity = (clamp(prog(t, 9.85, 0.16)) * (1 - pout)).toFixed(3);
    const sh = (t >= 12.25 && t < 12.65) ? Math.sin((t-12.25)*68)*(1-(t-12.25)/0.40)*14 : 0;
    document.getElementById('iphone').style.transform = `translate3d(${sh.toFixed(1)}px,${(lerp(200,0,pin)-pout*180).toFixed(1)}px,0) scale(${(lerp(0.86,1,pin)*(1-pout*0.1)).toFixed(3)})`;
    pts.forEach((pt, idx) => {
      const n = document.getElementById('n' + idx), st = 10.05 + idx * 0.20;
      const p = easeOutBack(prog(t, st, 0.30), 2.1);
      n.style.left = pt.x + 'px'; n.style.top = pt.y + 'px';
      n.style.opacity = clamp(prog(t, st, 0.10)).toFixed(3);
      n.style.transform = `scale(${lerp(0.2,1,p).toFixed(3)})`;
    });
    let links = 0;
    edgeSpecs.forEach(([a,b,off,st,lci], idx) => {
      const p = easeOutCubic(prog(t, st, 0.36)), el = document.getElementById('e' + idx);
      if (t >= st && idx < 3) links++;
      const q = quadPath(pts[a].x, pts[a].y, pts[b].x, pts[b].y, off);
      if (p <= 0.001) el.style.opacity = 0;
      else { el.style.opacity = 1; el.setAttribute('d', partialQuadPath(pts[a].x, pts[a].y, q.cx, q.cy, pts[b].x, pts[b].y, p)); }
      const lc = document.getElementById('lc' + lci), lp = easeOutBack(prog(t, st+0.04, 0.24), 1.7);
      lc.style.opacity = clamp(prog(t, st+0.04, 0.12)).toFixed(3);
      lc.style.transform = `scale(${lerp(0.75,1,lp).toFixed(3)})`;
    });
    document.getElementById('s2-count').textContent = `3 POTES · ${links} LIEN${links>1?'S':''}`;
  } else { s2.style.opacity = 0; }

  animateCta(u, 13.40, 16.20, 17.00, pulse);
};
window.renderFrame(0);
</script></body></html>
"""
    cta = cta_endcard_html(
        brand["app_icon_light"], brand["logo_light"],
        "TEAM LÉA OU TEAM CHLOÉ ?", "DIS-MOI EN COMMENTAIRE !",
        ("@zoe_mrt", "Z", "#14B8A6", "<span style='color:#14B8A6;'>Team Chloé</span> direct, c'est sa meilleure pote"),
        ("@tom.vdl", "T", "#FF4D6D", "Team Léa, elle a au moins eu le courage de le dire"),
    )
    html = (
        html.replace("__CSS__", COMMON_CSS)
        .replace("__HELPERS__", COMMON_JS_HELPERS)
        .replace("__CHAT__", chat_html(chat))
        .replace("__HUD__", iphone_hud_html("Les inséparables", initial="L", mode="light"))
        .replace("__CTA__", cta)
        .replace("__BPM__", str(BPM))
        .replace("__CHAT_T__", str(chat_times))
        .replace("__D__", str(round(D, 4)))
    )

    render_html_to_mp4(
        html_content=html, audio_wav=audio_wav,
        out_mp4=PROMO_DIR / ("potins_tiktok_v7_trahison_voix.mp4" if with_voice else "potins_tiktok_v7_trahison.mp4"),
        duration=duration, fps=60,
        qa_times={0.5: "qa_v7_hook.jpg", 6.0: "qa_v7_chat.jpg", sys_t + 0.3: "qa_v7_chat_end.jpg",
                  12.9 + D: "qa_v7_graph.jpg", 16.6 + D: "qa_v7_cta.jpg"},
        work_dir=BUILD_DIR / "v7",
    )


if __name__ == "__main__":
    import sys

    main(with_voice="--voix" in sys.argv)
