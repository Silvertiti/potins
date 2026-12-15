"""Briques visuelles officielles de la DA TikTok Potins.

Contient :
- LINK_TYPES : les 7 couleurs et traits officiels du graphe Potins
- COMMON_CSS : styles communs (fonds clair/sombre, orbes, iPhone 3D, HUD Potins, légende, End Card)
- COMMON_JS_HELPERS : courbes d'easing, Bézier quadratique partielle et animation End Card
- iphone_hud_html() : barre flottante officielle Potins (zéro barre fixe)
- cta_endcard_html() : End Card Dark Mode standardisée (BIENTÔT DISPONIBLE + CTA commentaires, zéro lien)
"""

from __future__ import annotations

LINK_TYPES = {
    "hookup":      {"label": "Couché ensemble", "short": "Couché",          "color": "#FF4D6D", "dash": ""},
    "ex":          {"label": "Ex",              "short": "Ex",              "color": "#8B5CF6", "dash": "15 11"},
    "flirt":       {"label": "Flirt / Crush",   "short": "Flirt",           "color": "#EC4899", "dash": ""},
    "drama":       {"label": "Embrouille",      "short": "Embrouille",      "color": "#F59E0B", "dash": ""},
    "best_friend": {"label": "Meilleurs potes", "short": "Meilleurs potes", "color": "#10B981", "dash": ""},
    "friend":      {"label": "Pote / Ami(e)",   "short": "Pote / Ami(e)",   "color": "#14B8A6", "dash": ""},
    "rumor":       {"label": "Rumeur / Secret", "short": "Rumeur",          "color": "#3B82F6", "dash": "6 13"},
}

COMMON_CSS = """
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1080px; height: 1920px; overflow: hidden;
    font-family: "Segoe UI Variable Display", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased; user-select: none;
  }
  #stage { position: relative; width: 1080px; height: 1920px; overflow: hidden; }
  #bg-light {
    position: absolute; inset: 0; background-color: #FAF9F6;
    background-image: radial-gradient(#D5D2C9 2.2px, transparent 2.2px); background-size: 40px 40px;
  }
  #bg-dark {
    position: absolute; inset: 0; background-color: #111114;
    background-image: radial-gradient(#2D2D3C 2.2px, transparent 2.2px); background-size: 40px 40px;
  }
  .orb { position: absolute; border-radius: 50%; filter: blur(120px); pointer-events: none; }

  /* iPhone 3D Frame */
  #phone-stage {
    position: absolute; top: 370px; left: 50%;
    width: 650px; height: 1270px; margin-left: -325px; perspective: 1600px;
  }
  #iphone {
    width: 650px; height: 1270px; border-radius: 86px; padding: 18px; transform-style: preserve-3d;
  }
  #iphone.dark-frame {
    background: linear-gradient(145deg, #3A3A46, #181820 55%, #2C2C36);
    box-shadow: 0 52px 120px rgba(0,0,0,0.65), 0 0 60px rgba(255,77,109,0.16), inset 0 0 0 3px rgba(255,255,255,0.18);
  }
  #iphone.light-frame {
    background: linear-gradient(145deg, #2B2B33, #121216 55%, #23232A);
    box-shadow: 0 48px 110px rgba(17,17,20,0.28), 0 12px 30px rgba(17,17,20,0.16), inset 0 0 0 3px rgba(255,255,255,0.16);
  }
  #iphone-screen {
    position: relative; width: 100%; height: 100%; border-radius: 68px; overflow: hidden; background-size: 28px 28px;
  }
  #iphone-screen.dark-scr { background-color: #111114; background-image: radial-gradient(#2E2E3E 1.8px, transparent 1.8px); }
  #iphone-screen.light-scr { background-color: #FAF9F6; background-image: radial-gradient(#D6D3CB 1.8px, transparent 1.8px); }
  #dynamic-island {
    position: absolute; top: 18px; left: 50%; width: 168px; height: 44px; margin-left: -84px;
    border-radius: 24px; background: #000000; z-index: 50;
  }

  /* HUD flottant officiel Potins (zéro barre fixe) */
  .hud-profile {
    position: absolute; top: 84px; left: 26px; width: 58px; height: 58px; border-radius: 50%;
    background: #FF4D6D; color: #FFFFFF; font-size: 26px; font-weight: 800;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 8px 22px rgba(255,77,109,0.40); z-index: 20;
  }
  .hud-vault-pill {
    position: absolute; top: 86px; left: 50%; transform: translateX(-50%);
    height: 54px; padding: 0 24px; border-radius: 999px;
    display: flex; align-items: center; gap: 10px;
    font-size: 22px; font-weight: 800; white-space: nowrap; z-index: 20;
  }
  .hud-vault-pill.dark { background: rgba(28,28,36,0.94); border: 1.5px solid #323242; color: #FAF9F6; }
  .hud-vault-pill.light { background: rgba(255,255,255,0.94); border: 1.5px solid #E5E2D9; color: #111114; box-shadow: 0 8px 22px rgba(17,17,20,0.08); }
  .hud-right { position: absolute; top: 84px; right: 26px; display: flex; gap: 10px; z-index: 20; }
  .hud-icon-btn { width: 54px; height: 54px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
  .hud-icon-btn.dark { background: rgba(28,28,36,0.94); border: 1.5px solid #323242; }
  .hud-icon-btn.light { background: rgba(255,255,255,0.94); border: 1.5px solid #E5E2D9; }
  .hud-fab {
    position: absolute; bottom: 42px; left: 28px; width: 78px; height: 78px; border-radius: 50%;
    background: #FF4D6D; color: #FFFFFF; font-size: 46px; font-weight: 700;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 14px 32px rgba(255,77,109,0.45); z-index: 20; line-height: 1;
  }
  .hud-zoom {
    position: absolute; bottom: 42px; right: 28px; width: 54px; border-radius: 27px;
    display: flex; flex-direction: column; align-items: center; padding: 10px 0; gap: 14px;
    font-size: 26px; font-weight: 700; z-index: 20;
  }
  .hud-zoom.dark { background: rgba(28,28,36,0.94); border: 1.5px solid #323242; color: #FAF9F6; }
  .hud-zoom.light { background: rgba(255,255,255,0.94); border: 1.5px solid #E5E2D9; color: #111114; }

  /* Graphe & Nœuds (nom intégré dans le rond, zéro badge compteur) */
  #graph-svg { position: absolute; inset: 0; width: 614px; height: 1234px; z-index: 5; }
  .node {
    position: absolute; width: 118px; height: 118px; margin-left: -59px; margin-top: -59px;
    border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; z-index: 10; box-shadow: 0 12px 28px rgba(17,17,20,0.20); border: 5px solid #FFFFFF; opacity: 0;
  }
  .node-first { font-size: 23px; font-weight: 900; color: #FFFFFF; line-height: 1.05; text-shadow: 0 2px 6px rgba(0,0,0,0.20); }
  .node-last { font-size: 14px; font-weight: 700; color: rgba(255,255,255,0.92); margin-top: 2px; }

  /* Légende couleurs flottante sous l'iPhone */
  #legend-bar {
    position: absolute; top: 1665px; left: 36px; right: 36px;
    display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; z-index: 25;
  }
  .legend-chip {
    display: flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 999px;
    font-size: 23px; font-weight: 800; color: #FFFFFF; box-shadow: 0 8px 20px rgba(0,0,0,0.18); opacity: 0;
  }
  .legend-dot { width: 11px; height: 11px; border-radius: 50%; background: rgba(255,255,255,0.92); }

  /* End Card Dark Mode standardisée (BIENTÔT DISPONIBLE + CTA Commentaires, zéro lien) */
  #scene-cta {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center;
    padding-top: 210px; gap: 32px; opacity: 0; z-index: 40;
  }
  #cta-icon-wrap { position: relative; width: 206px; height: 206px; display: flex; align-items: center; justify-content: center; }
  #cta-icon-glow { position: absolute; inset: -34px; border-radius: 50%; background: radial-gradient(circle, rgba(255,77,109,0.58) 0%, rgba(255,77,109,0) 70%); }
  #cta-icon { width: 194px; height: 194px; border-radius: 46px; box-shadow: 0 24px 60px rgba(0,0,0,0.55); border: 3px solid rgba(255,255,255,0.16); position: relative; z-index: 2; }
  #cta-logo { width: 510px; height: auto; filter: drop-shadow(0 14px 28px rgba(0,0,0,0.45)); }
  #cta-pill {
    position: relative; overflow: hidden; background: linear-gradient(135deg, #FF4D6D, #FF2E5B);
    color: #FFFFFF; font-size: 50px; font-weight: 900; letter-spacing: 0.04em;
    padding: 22px 62px 26px; border-radius: 999px; box-shadow: 0 24px 64px rgba(255,77,109,0.52);
  }
  #cta-shimmer { position: absolute; top: -40px; bottom: -40px; width: 150px; background: linear-gradient(90deg, transparent, rgba(255,255,255,0.48), transparent); transform: skewX(-24deg); left: -220px; }
  #comment-cta-box {
    width: 890px; background: rgba(28,28,36,0.94); border: 2.5px solid rgba(255,77,109,0.5);
    border-radius: 38px; padding: 32px 34px; display: flex; flex-direction: column; align-items: center; gap: 22px;
    box-shadow: 0 28px 70px rgba(0,0,0,0.5); opacity: 0;
  }
  .comment-cta-head { display: flex; align-items: center; gap: 18px; }
  .comment-bubble-icon {
    width: 68px; height: 68px; border-radius: 22px; background: rgba(255,77,109,0.18);
    border: 2px solid rgba(255,77,109,0.5); display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .comment-cta-text { font-size: 36px; font-weight: 900; color: #FAF9F6; line-height: 1.14; letter-spacing: -0.02em; text-align: left; }
  .fake-comments { width: 100%; display: flex; flex-direction: column; gap: 14px; }
  .fake-com { display: flex; align-items: center; gap: 16px; background: #14141A; border: 1.5px solid #2C2C3A; border-radius: 22px; padding: 16px 22px; opacity: 0; }
  .fake-ava { width: 48px; height: 48px; border-radius: 50%; color: #FFFFFF; font-size: 22px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .fake-user { font-size: 19px; font-weight: 800; color: #9A9AA6; margin-bottom: 2px; }
  .fake-msg { font-size: 24px; font-weight: 700; color: #FAF9F6; }
  #cta-sub { display: flex; align-items: center; gap: 18px; font-size: 30px; font-weight: 800; color: #9A9AA6; margin-top: 6px; }
  .cta-dot { width: 10px; height: 10px; border-radius: 50%; background: #FF4D6D; }
"""

COMMON_JS_HELPERS = """
function clamp(v, lo = 0, hi = 1) { return Math.max(lo, Math.min(hi, v)); }
function prog(t, t0, dur) { return clamp((t - t0) / dur, 0, 1); }
function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
function easeOutBack(x, s = 1.7) { const c3 = s + 1; return 1 + c3 * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2); }
function lerp(a, b, u) { return a + (b - a) * u; }
function quadPath(x1, y1, x2, y2, offset) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  return { cx: mx + (-dy / len) * offset, cy: my + (dx / len) * offset };
}
function partialQuadPath(x1, y1, cx, cy, x2, y2, p) {
  const q0x = lerp(x1, cx, p), q0y = lerp(y1, cy, p), q1x = lerp(cx, x2, p), q1y = lerp(cy, y2, p);
  const bx = lerp(q0x, q1x, p), by = lerp(q0y, q1y, p);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${q0x.toFixed(1)} ${q0y.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}
function animateCta(t, tStart, tCom1, tCom2, pulse) {
  const elSceneCta = document.getElementById('scene-cta');
  if (t < tStart - 0.08) { elSceneCta.style.opacity = 0; return; }
  const cIn = easeOutBack(prog(t, tStart, 0.36), 1.6);
  elSceneCta.style.opacity = clamp(prog(t, tStart, 0.14)).toFixed(3);
  document.getElementById('cta-icon-wrap').style.transform = `translateY(${lerp(-90, 0, cIn).toFixed(1)}px) scale(${(lerp(0.6, 1.0, cIn) * (1 + pulse * 0.03)).toFixed(3)})`;
  const lIn = easeOutBack(prog(t, tStart + 0.20, 0.32), 1.5);
  const elLogo = document.getElementById('cta-logo');
  elLogo.style.opacity = clamp(prog(t, tStart + 0.20, 0.14)).toFixed(3);
  elLogo.style.transform = `scale(${lerp(0.82, 1.0, lIn).toFixed(3)})`;
  const pIn = easeOutBack(prog(t, tStart + 0.48, 0.34), 1.9);
  const elPill = document.getElementById('cta-pill');
  elPill.style.opacity = clamp(prog(t, tStart + 0.48, 0.14)).toFixed(3);
  elPill.style.transform = `scale(${(lerp(0.7, 1.0, pIn) * (1 + pulse * 0.025)).toFixed(3)})`;
  const sh1 = prog(t, tStart + 1.0, 0.85), sh2 = prog(t, tStart + 3.6, 0.85);
  document.getElementById('cta-shimmer').style.left = ((t < tStart + 2.8) ? lerp(-220, 860, easeInOutCubic(sh1)) : lerp(-220, 860, easeInOutCubic(sh2))).toFixed(1) + 'px';
  const cbIn = easeOutBack(prog(t, tStart + 1.15, 0.34), 1.5);
  const elCb = document.getElementById('comment-cta-box');
  elCb.style.opacity = clamp(prog(t, tStart + 1.15, 0.14)).toFixed(3);
  elCb.style.transform = `translateY(${lerp(60, 0, cbIn).toFixed(1)}px)`;
  const f1 = easeOutBack(prog(t, tCom1, 0.28), 1.8);
  const el1 = document.getElementById('fcom-1');
  el1.style.opacity = clamp(prog(t, tCom1, 0.12)).toFixed(3);
  el1.style.transform = `translateX(${lerp(-40, 0, f1).toFixed(1)}px)`;
  const f2 = easeOutBack(prog(t, tCom2, 0.28), 1.8);
  const el2 = document.getElementById('fcom-2');
  el2.style.opacity = clamp(prog(t, tCom2, 0.12)).toFixed(3);
  el2.style.transform = `translateX(${lerp(-40, 0, f2).toFixed(1)}px)`;
  const sIn = easeOutCubic(prog(t, tStart + 1.55, 0.30));
  document.getElementById('cta-sub').style.opacity = sIn.toFixed(3);
}
"""


def iphone_hud_html(vault_name: str, initial: str = "L", mode: str = "light") -> str:
    """Retourne le HUD flottant officiel Potins ('light' ou 'dark')."""
    stroke = "#FAF9F6" if mode == "dark" else "#111114"
    sep = "#323242" if mode == "dark" else "#E5E2D9"
    return f"""
      <div id="dynamic-island"></div>
      <div class="hud-profile">{initial}</div>
      <div class="hud-vault-pill {mode}">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FF4D6D" stroke-width="2.6"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        <span>{vault_name}</span><span>▾</span>
      </div>
      <div class="hud-right">
        <div class="hud-icon-btn {mode}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="{stroke}" stroke-width="2.6"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></div>
        <div class="hud-icon-btn {mode}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="{stroke}" stroke-width="2.6"><path d="M4 6h16M7 12h10M10 18h4"/></svg></div>
      </div>
      <div class="hud-fab">+</div>
      <div class="hud-zoom {mode}"><span>+</span><div style="width:24px;height:1.5px;background:{sep};"></div><span>−</span></div>
    """


def cta_endcard_html(
    app_icon_uri: str,
    logo_light_uri: str,
    line1: str,
    line2: str,
    comment1: tuple[str, str, str, str],
    comment2: tuple[str, str, str, str],
) -> str:
    """Retourne la End Card Dark Mode officielle Potins.

    comment1 / comment2 = (handle, initial, color_hex, message_html)
    """
    u1, a1, c1, m1 = comment1
    u2, a2, c2, m2 = comment2
    return f"""
  <div id="scene-cta">
    <div id="cta-icon-wrap">
      <div id="cta-icon-glow"></div>
      <img id="cta-icon" src="{app_icon_uri}" alt="Icône Potins" />
    </div>
    <img id="cta-logo" src="{logo_light_uri}" alt="Potins" />
    <div id="cta-pill">
      <div id="cta-shimmer"></div>
      <span>BIENTÔT DISPONIBLE</span>
    </div>
    <div id="comment-cta-box">
      <div class="comment-cta-head">
        <div class="comment-bubble-icon">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#FF4D6D" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
        </div>
        <div class="comment-cta-text">{line1}<br/><span style="color:#FF4D6D;">{line2}</span></div>
      </div>
      <div class="fake-comments">
        <div id="fcom-1" class="fake-com">
          <div class="fake-ava" style="background:{c1};">{a1}</div>
          <div><div class="fake-user">{u1}</div><div class="fake-msg">{m1}</div></div>
        </div>
        <div id="fcom-2" class="fake-com">
          <div class="fake-ava" style="background:{c2};">{a2}</div>
          <div><div class="fake-user">{u2}</div><div class="fake-msg">{m2}</div></div>
        </div>
      </div>
    </div>
    <div id="cta-sub"><span>iPhone &amp; Web</span><span class="cta-dot"></span><span>Abonne-toi pour la sortie</span></div>
  </div>
"""
