"""Exemple de référence complet (Épisode #6 — Graphe de 6 potes en hexagone).

Sert de modèle de départ pour créer de nouveaux épisodes TikTok Potins dans exactement
la même DA sur n'importe quel PC.

Usage :
    python promo/studio/example_v6_groupe.py
"""

from __future__ import annotations

from templates_scenes import COMMON_CSS, COMMON_JS_HELPERS, cta_endcard_html, iphone_hud_html
from video_engine import (
    BUILD_DIR,
    PROMO_DIR,
    build_soundtrack,
    load_brand_assets,
    render_html_to_mp4,
    synth_gemini_segments,
)


def main() -> None:
    bpm = 128.0
    total_beats = 36  # 16.875s @ 128 BPM

    # 1. Voix-off naturelle Google Gemini Flash TTS (Puck)
    segments = [
        ("v6_hook",  3.80, "Imagine ton groupe de potes… si vous mettiez TOUS vos dossiers sur un seul graphe !"),
        ("v6_graph", 5.80, "Tu rajoutes un pote, un ex, une embrouille, un flirt… et en deux minutes l'arbre part complètement en vrille !"),
        ("v6_cta",   5.40, "Potins arrive très bientôt ! Tag le pote qui aurait le plus de liens, et dis en commentaire si t'es hype !"),
    ]
    vos = synth_gemini_segments(segments, voice="Puck", out_dir=BUILD_DIR / "v6_demo")

    # 2. Mix bande-son 128 BPM + auto-ducking voix + SFX UI
    audio_wav = BUILD_DIR / "v6_demo" / "soundtrack.wav"
    sfx_events = [
        ("pop", 0.08, 380, 760), ("pop", 0.90, 460, 900),
        ("pop", 4.20, 420, 760), ("pop", 4.42, 480, 820), ("pop", 4.64, 540, 880),
        ("pop", 4.86, 600, 940), ("pop", 5.08, 660, 1000), ("pop", 5.30, 720, 1080),
        ("pop", 5.65, 440, 820), ("pop", 6.15, 500, 880), ("pop", 6.65, 560, 940),
        ("pop", 7.15, 620, 1000), ("pop", 7.65, 680, 1060), ("pop", 8.15, 740, 1140),
        ("pop", 8.65, 800, 1200), ("pop", 9.10, 860, 1260),
        ("chime", 10.15, [69, 76, 81, 84]),
        ("pop", 13.10, 540, 940), ("pop", 13.75, 620, 1060),
    ]
    duration = build_soundtrack(
        out_wav=audio_wav,
        bpm=bpm,
        total_beats=total_beats,
        vo_placements=[
            (vos["v6_hook"][0], 0.08),
            (vos["v6_graph"][0], 4.10),
            (vos["v6_cta"][0], 10.30),
        ],
        sfx_events=sfx_events,
        intro_beats=8,
        seed=606,
    )

    # 3. Scène HTML 1080x1920 dans la DA officielle Potins
    brand = load_brand_assets()
    html = f"""<!doctype html><html lang="fr"><head><meta charset="utf-8" /><style>
{COMMON_CSS}
  #bg-dark {{ opacity: 0; }}
  #o1 {{ width:700px; height:700px; background:rgba(255,77,109,0.26); top:-120px; left:190px; }}
  #o2 {{ width:600px; height:600px; background:rgba(139,92,246,0.22); bottom:100px; right:-120px; }}

  #s1 {{ position:absolute; top:510px; left:50px; right:50px; display:flex; flex-direction:column; align-items:center; gap:26px; }}
  .h-t {{ font-size:80px; font-weight:900; color:#111114; text-align:center; letter-spacing:-0.035em; line-height:1.04; opacity:0; }}
  .h-p {{ background:#FF4D6D; color:#FFF; font-size:84px; font-weight:900; padding:16px 48px 22px; border-radius:32px; box-shadow:0 24px 56px rgba(255,77,109,0.40); opacity:0; }}

  #s2 {{ position:absolute; inset:0; opacity:0; z-index:20; }}
  #s2-top {{ position:absolute; top:128px; left:50px; right:50px; display:flex; flex-direction:column; align-items:center; gap:12px; }}
  #s2-count {{ background:#111114; color:#FAF9F6; font-size:34px; font-weight:900; padding:10px 30px; border-radius:999px; letter-spacing:0.04em; }}
  #s2-title {{ font-size:54px; font-weight:900; color:#111114; letter-spacing:-0.03em; }}
</style></head><body><div id="stage">
  <div id="bg-light"></div><div id="bg-dark"></div>
  <div class="orb" id="o1"></div><div class="orb" id="o2"></div>

  <div id="s1">
    <div id="h1" class="h-t">IMAGINE TON GROUPE</div>
    <div id="h2" class="h-p">SUR UN SEUL GRAPHE</div>
    <div id="h3" class="h-t" style="font-size:64px;">ÇA PART VITE EN VRILLE...</div>
  </div>

  <div id="s2">
    <div id="s2-top">
      <div id="s2-count">6 POTES · 0 LIEN</div>
      <div id="s2-title">La Vraie Bande</div>
    </div>
    <div id="phone-stage"><div id="iphone" class="light-frame"><div id="iphone-screen" class="light-scr">
      {iphone_hud_html("La Vraie Bande", initial="L", mode="light")}
      <svg id="graph-svg" viewBox="0 0 614 1234">
        <path id="e0" fill="none" stroke="#FF4D6D" stroke-width="8.5" stroke-linecap="round" />
        <path id="e1" fill="none" stroke="#8B5CF6" stroke-width="8" stroke-linecap="round" stroke-dasharray="15 11" />
        <path id="e2" fill="none" stroke="#F59E0B" stroke-width="8" stroke-linecap="round" />
        <path id="e3" fill="none" stroke="#EC4899" stroke-width="8" stroke-linecap="round" />
        <path id="e4" fill="none" stroke="#10B981" stroke-width="8" stroke-linecap="round" />
        <path id="e5" fill="none" stroke="#14B8A6" stroke-width="8" stroke-linecap="round" />
        <path id="e6" fill="none" stroke="#3B82F6" stroke-width="8" stroke-linecap="round" stroke-dasharray="6 13" />
        <path id="e7" fill="none" stroke="#FF4D6D" stroke-width="8.5" stroke-linecap="round" />
      </svg>
      <div id="n0" class="node" style="background:linear-gradient(145deg,#FB7185,#E11D48);"><div class="node-first">Léna</div><div class="node-last">Dupont</div></div>
      <div id="n1" class="node" style="background:linear-gradient(145deg,#818CF8,#4F46E5);"><div class="node-first">Mathis</div><div class="node-last">Roy</div></div>
      <div id="n2" class="node" style="background:linear-gradient(145deg,#F472B6,#DB2777);"><div class="node-first">Zoé</div><div class="node-last">Martin</div></div>
      <div id="n3" class="node" style="background:linear-gradient(145deg,#10B981,#047857);"><div class="node-first">Tom</div><div class="node-last">Vidal</div></div>
      <div id="n4" class="node" style="background:linear-gradient(145deg,#F59E0B,#D97706);"><div class="node-first">Eva</div><div class="node-last">Gros</div></div>
      <div id="n5" class="node" style="background:linear-gradient(145deg,#14B8A6,#0F766E);"><div class="node-first">Noa</div><div class="node-last">Morel</div></div>
    </div></div></div>
    <div id="legend-bar">
      <div id="lc0" class="legend-chip" style="background:#FF4D6D;"><span class="legend-dot"></span>Couché</div>
      <div id="lc1" class="legend-chip" style="background:#8B5CF6;"><span class="legend-dot"></span>Ex</div>
      <div id="lc2" class="legend-chip" style="background:#F59E0B;"><span class="legend-dot"></span>Embrouille</div>
      <div id="lc3" class="legend-chip" style="background:#EC4899;"><span class="legend-dot"></span>Flirt</div>
      <div id="lc4" class="legend-chip" style="background:#10B981;"><span class="legend-dot"></span>Meilleurs potes</div>
      <div id="lc5" class="legend-chip" style="background:#14B8A6;"><span class="legend-dot"></span>Pote / Ami(e)</div>
      <div id="lc6" class="legend-chip" style="background:#3B82F6;"><span class="legend-dot"></span>Rumeur</div>
    </div>
  </div>

  {cta_endcard_html(
      brand["app_icon_light"],
      brand["logo_light"],
      "TAG LE POTE QUI AURAIT",
      "LE PLUS DE LIENS !",
      ("@zoe_mrt", "Z", "#FF4D6D", "<span style='color:#FF4D6D;'>@mathis.r</span> t'es au centre direct mdrr"),
      ("@tom.vdl", "T", "#8B5CF6", "Trop hype vivement la sortie !!"),
  )}
</div><script>
const BEAT = 60 / {bpm};
{COMMON_JS_HELPERS}
const pts = [
  {{x:307,y:285}}, {{x:495,y:455}}, {{x:485,y:745}},
  {{x:307,y:935}}, {{x:128,y:745}}, {{x:120,y:455}},
];
const edgeSpecs = [
  [0,1,-42,5.65,0], [1,2,46,6.15,1], [1,2,-46,6.65,2], [2,3,44,7.15,3],
  [0,5,-44,7.65,4], [5,4,-44,8.15,5], [4,3,44,8.65,6], [0,3,68,9.10,0],
];

window.renderFrame = function(t) {{
  const bp = t / BEAT, pulse = Math.exp(-(bp - Math.floor(bp)) * 7.5);
  document.getElementById('bg-light').style.backgroundPosition = `${{(t*14)%40}}px ${{(t*10)%40}}px`;
  document.getElementById('bg-dark').style.opacity = easeInOutCubic(prog(t, 9.85, 0.42)).toFixed(3);

  const s1 = document.getElementById('s1');
  if (t < 4.10) {{
    const ex = easeInOutCubic(prog(t, 3.72, 0.30));
    s1.style.opacity = (1 - ex).toFixed(3);
    s1.style.transform = `translateY(${{(-ex*140).toFixed(1)}}px)`;
    const p1 = easeOutBack(prog(t, 0.08, 0.28), 1.8);
    document.getElementById('h1').style.opacity = clamp(prog(t, 0.08, 0.12)).toFixed(3);
    document.getElementById('h1').style.transform = `translateY(${{lerp(52,0,p1).toFixed(1)}}px)`;
    const p2 = easeOutBack(prog(t, 0.78, 0.30), 2.1);
    document.getElementById('h2').style.opacity = clamp(prog(t, 0.78, 0.12)).toFixed(3);
    document.getElementById('h2').style.transform = `rotate(-2deg) scale(${{lerp(0.65,1,p2).toFixed(3)}})`;
    const p3 = easeOutBack(prog(t, 1.55, 0.30), 1.7);
    document.getElementById('h3').style.opacity = clamp(prog(t, 1.55, 0.12)).toFixed(3);
    document.getElementById('h3').style.transform = `translateY(${{lerp(48,0,p3).toFixed(1)}}px)`;
  }} else {{ s1.style.opacity = 0; }}

  const s2 = document.getElementById('s2');
  if (t >= 3.85 && t < 10.35) {{
    const pin = easeOutCubic(prog(t, 3.92, 0.40)), pout = easeInOutCubic(prog(t, 9.75, 0.40));
    s2.style.opacity = (clamp(prog(t, 3.92, 0.16)) * (1 - pout)).toFixed(3);
    const sh = (t >= 9.10 && t < 9.50) ? Math.sin((t-9.10)*68)*(1-(t-9.10)/0.40)*14 : 0;
    document.getElementById('iphone').style.transform = `translate3d(${{sh.toFixed(1)}}px,${{(lerp(200,0,pin)-pout*180).toFixed(1)}}px,0) scale(${{(lerp(0.86,1,pin)*(1-pout*0.1)).toFixed(3)}})`;
    pts.forEach((pt, idx) => {{
      const n = document.getElementById('n' + idx), st = 4.18 + idx * 0.22;
      const p = easeOutBack(prog(t, st, 0.30), 2.1);
      n.style.left = pt.x + 'px'; n.style.top = pt.y + 'px';
      n.style.opacity = clamp(prog(t, st, 0.10)).toFixed(3);
      n.style.transform = `scale(${{lerp(0.2,1,p).toFixed(3)}})`;
    }});
    let linksCount = 0;
    edgeSpecs.forEach(([a,b,off,st,lci], idx) => {{
      const p = easeOutCubic(prog(t, st, 0.36)), el = document.getElementById('e' + idx);
      if (t >= st) linksCount++;
      const q = quadPath(pts[a].x, pts[a].y, pts[b].x, pts[b].y, off);
      if (p <= 0.001) el.style.opacity = 0;
      else {{ el.style.opacity = 1; el.setAttribute('d', partialQuadPath(pts[a].x, pts[a].y, q.cx, q.cy, pts[b].x, pts[b].y, p)); }}
      if (idx < 7) {{
        const lc = document.getElementById('lc' + lci), lp = easeOutBack(prog(t, st+0.04, 0.24), 1.7);
        lc.style.opacity = clamp(prog(t, st+0.04, 0.12)).toFixed(3);
        lc.style.transform = `scale(${{lerp(0.75,1,lp).toFixed(3)}})`;
      }}
    }});
    document.getElementById('s2-count').textContent = `6 POTES · ${{linksCount}} LIEN${{linksCount>1?'S':''}}`;
  }} else {{ s2.style.opacity = 0; }}

  animateCta(t, 10.05, 13.10, 13.75, pulse);
}};
window.renderFrame(0);
</script></body></html>
"""

    # 4. Rendu MP4 1080x1920 60fps + 2 captures QA
    render_html_to_mp4(
        html_content=html,
        audio_wav=audio_wav,
        out_mp4=PROMO_DIR / "potins_tiktok_v6_groupe_test.mp4",
        duration=duration,
        fps=60,
        qa_times={9.50: "qa_v6_graph.jpg", 14.80: "qa_v6_cta.jpg"},
        work_dir=BUILD_DIR / "v6_demo",
    )


if __name__ == "__main__":
    main()
