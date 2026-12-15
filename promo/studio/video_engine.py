"""Moteur portable de production vidéo TikTok/Shorts pour Potins.

Regroupe :
- Chargement des clés locales (.env.gemini / .env.zernio) sans chemin codé en dur
- Synthèse vocale Google Gemini Flash TTS (Puck / Kore / Aoede) sans distorsion tanh
- Génération bande-son procédurale 124-128 BPM + sidechain + auto-ducking voix + SFX UI
- Rendu déterministe 1080x1920 60fps (Playwright Chromium CDP -> FFmpeg libx264/AAC)
"""

from __future__ import annotations

import base64
import math
import os
import subprocess
import time
import wave
from pathlib import Path
from typing import Iterable, Sequence

import imageio_ffmpeg
import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
ASSETS_DIR = REPO_ROOT / "assets" / "icons"
PROMO_DIR = REPO_ROOT / "promo"
BUILD_DIR = PROMO_DIR / "build"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 44100

DEFAULT_TTS_MODELS = [
    "gemini-2.5-flash-preview-tts",
    "gemini-3.1-flash-tts-preview",
]

DEFAULT_VOICE_STYLE = (
    "Parle en français de France à un rythme TikTok vif, naturel, spontané, drôle et énergique "
    "(comme un jeune de 20 ans qui présente une app virale à ses potes, rythme enlevé, zéro hésitation). "
    "Dis uniquement le texte suivant :\n\n"
)

DEFAULT_CHORDS = [
    [57, 60, 64, 67],  # Am7
    [53, 57, 60, 64],  # FMaj7
    [48, 52, 55, 59],  # CMaj7
    [55, 59, 62, 67],  # G6
]
DEFAULT_BASS_ROOTS = [45, 41, 36, 43]


def load_env(filename: str) -> dict[str, str]:
    """Charge un fichier .env* situé à la racine du dépôt."""
    path = REPO_ROOT / filename
    if not path.exists():
        raise FileNotFoundError(
            f"Fichier secret introuvable : {path}\n"
            f"Copie {filename}.example vers {filename} et renseigne tes clés."
        )
    data: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        data[k.strip()] = v.strip()
    return data


def _b64_png(path: Path) -> str:
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def load_brand_assets() -> dict[str, str]:
    """Retourne les icônes et logos officiels Potins encodés en data URI PNG."""
    return {
        "app_icon_light": _b64_png(ASSETS_DIR / "app_icon_light.png"),
        "app_icon_dark": _b64_png(ASSETS_DIR / "app_icon_dark.png"),
        "app_icon_coral": _b64_png(ASSETS_DIR / "app_icon_coral.png"),
        "logo_light": _b64_png(ASSETS_DIR / "logo_transparent_light_ink.png"),
        "logo_dark": _b64_png(ASSETS_DIR / "logo_transparent_dark_ink.png"),
    }


def synth_gemini_segments(
    segments: Sequence[tuple[str, float, str]],
    voice: str = "Puck",
    style: str = DEFAULT_VOICE_STYLE,
    out_dir: Path | None = None,
    models: Sequence[str] = DEFAULT_TTS_MODELS,
    reuse_existing: bool = False,
) -> dict[str, tuple[Path, float]]:
    """Synthétise une liste de segments (nom, max_dur_s, texte) via Gemini Flash TTS.

    Voix recommandées FR : 'Puck' (homme jeune), 'Kore' (femme dynamique), 'Aoede' (femme chaleureuse).
    Retourne {nom: (chemin_wav_44khz, duree_reelle_sec)}.
    """
    from google import genai
    from google.genai import types

    target_dir = Path(out_dir) if out_dir else BUILD_DIR
    target_dir.mkdir(parents=True, exist_ok=True)

    env = load_env(".env.gemini")
    client = genai.Client(
        vertexai=False,
        api_key=env["GEMINI_API_KEY"],
        http_options={"api_version": "v1beta"},
    )

    disabled_models: set[str] = set()
    results: dict[str, tuple[Path, float]] = {}

    for idx, (name, max_dur, text) in enumerate(segments):
        raw_wav = target_dir / f"{name}_raw.wav"
        tmp_wav = target_dir / f"{name}_44.wav"
        out_wav = target_dir / f"{name}.wav"

        if reuse_existing and out_wav.exists():
            with wave.open(str(out_wav), "rb") as wf:
                dur = wf.getnframes() / float(wf.getframerate())
            print(f"[TTS cache] {name}: {dur:.2f}s", flush=True)
            results[name] = (out_wav, dur)
            continue

        pcm: bytes | None = None
        used_model = ""
        for model_name in models:
            if model_name in disabled_models:
                continue
            for attempt in range(4):
                try:
                    resp = client.models.generate_content(
                        model=model_name,
                        contents=style + text,
                        config=types.GenerateContentConfig(
                            response_modalities=["AUDIO"],
                            speech_config=types.SpeechConfig(
                                voice_config=types.VoiceConfig(
                                    prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                        voice_name=voice
                                    )
                                )
                            ),
                        ),
                    )
                    pcm = resp.candidates[0].content.parts[0].inline_data.data
                    used_model = model_name
                    break
                except Exception as exc:
                    msg = str(exc)
                    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "503" in msg:
                        if attempt < 2:
                            wait_s = 10 * (attempt + 1)
                            print(f"[TTS retry] {model_name} rate-limit sur {name}, attente {wait_s}s...", flush=True)
                            time.sleep(wait_s)
                            continue
                        disabled_models.add(model_name)
                        break
                    if "404" in msg or "400" in msg:
                        disabled_models.add(model_name)
                        break
                    raise
            if pcm is not None:
                break

        if pcm is None:
            raise RuntimeError(f"Impossible de synthétiser '{name}' : quotas Gemini TTS épuisés.")

        with wave.open(str(raw_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(24000)
            wf.writeframes(pcm)

        subprocess.run(
            [FFMPEG, "-y", "-i", str(raw_wav), "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(tmp_wav)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        with wave.open(str(tmp_wav), "rb") as wf:
            arr = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0

        nz = np.where(np.abs(arr) > 0.012)[0]
        if len(nz) > 0:
            pad = int(0.03 * SR)
            arr = arr[max(0, nz[0] - pad) : min(len(arr), nz[-1] + pad)]
        trimmed_dur = len(arr) / float(SR)

        with wave.open(str(tmp_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(np.clip(arr * 32767.0, -32768, 32767).astype(np.int16).tobytes())

        if trimmed_dur > max_dur:
            tempo = min(1.20, trimmed_dur / max_dur)
            subprocess.run(
                [
                    FFMPEG, "-y", "-i", str(tmp_wav),
                    "-filter:a", f"atempo={tempo:.4f}",
                    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(out_wav),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            with wave.open(str(out_wav), "rb") as wf:
                final_dur = wf.getnframes() / float(SR)
            print(f"[TTS] {name} ({used_model}/{voice}): {trimmed_dur:.2f}s -> {final_dur:.2f}s (atempo={tempo:.2f})", flush=True)
        else:
            os.replace(tmp_wav, out_wav)
            final_dur = trimmed_dur
            print(f"[TTS] {name} ({used_model}/{voice}): {final_dur:.2f}s OK natif", flush=True)

        results[name] = (out_wav, final_dur)
        if idx < len(segments) - 1:
            time.sleep(2.2)

    return results


# --- DSP & Synthèse musicale/SFX procédurale ---

def _midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def _lp(x: np.ndarray, cutoff: float) -> np.ndarray:
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1.0 + (f / cutoff) ** 4), n=len(x))


def _hp(x: np.ndarray, cutoff: float) -> np.ndarray:
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    return np.fft.irfft(np.fft.rfft(x) / np.sqrt(1.0 + (cutoff / np.maximum(f, 1e-3)) ** 4), n=len(x))


def _add_stereo(buf: np.ndarray, n_samples: int, start_s: float, left: np.ndarray, right: np.ndarray | None = None) -> None:
    if right is None:
        right = left
    i0 = int(round(start_s * SR))
    if i0 >= n_samples or i0 + len(left) <= 0:
        return
    src0, dst0 = max(0, -i0), max(0, i0)
    k = min(len(left) - src0, n_samples - dst0)
    if k > 0:
        buf[0, dst0 : dst0 + k] += left[src0 : src0 + k]
        buf[1, dst0 : dst0 + k] += right[src0 : src0 + k]


def _make_kick(amp: float = 0.68) -> np.ndarray:
    t = np.linspace(0, 0.22, int(0.22 * SR), endpoint=False)
    f = 46.0 + 108.0 * np.exp(-t * 38.0)
    return amp * np.minimum(1.0, t / 0.002) * (
        np.sin(2.0 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 13.0)
        + 0.22 * np.sin(2.0 * np.pi * 1700.0 * t) * np.exp(-t * 190.0)
    )


def _make_clap(rng: np.random.Generator, amp: float = 0.24) -> tuple[np.ndarray, np.ndarray]:
    n = int(0.17 * SR)
    t = np.linspace(0, 0.17, n, endpoint=False)
    cl_l = amp * _lp(_hp(rng.standard_normal(n), 950.0), 4500.0) * np.exp(-t * 24.0)
    return cl_l, np.roll(cl_l, int(0.004 * SR)) * 0.95


def _make_hat(rng: np.random.Generator, open_hat: bool = False) -> np.ndarray:
    dur = 0.12 if open_hat else 0.04
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    amp = 0.10 if open_hat else 0.08
    decay = 25.0 if open_hat else 105.0
    return amp * _hp(rng.standard_normal(n), 7200.0) * np.exp(-t * decay)


def _make_bass(midi_note: float, dur_s: float, amp: float = 0.28) -> np.ndarray:
    t = np.linspace(0, dur_s, int(dur_s * SR), endpoint=False)
    hz = _midi_to_hz(midi_note)
    env = np.minimum(1.0, t / 0.007) * np.exp(-t * 5.0) * np.minimum(1.0, (dur_s - t) / 0.025)
    return amp * env * (0.70 * np.sin(2.0 * np.pi * hz * t) + 0.36 * _lp(2.0 * ((hz * t) % 1.0) - 1.0, 410.0))


def _make_chord(midi_notes: Sequence[float], dur_s: float, amp: float = 0.095) -> tuple[np.ndarray, np.ndarray]:
    t = np.linspace(0, dur_s, int(dur_s * SR), endpoint=False)
    sl, sr = np.zeros_like(t), np.zeros_like(t)
    env = np.minimum(1.0, t / 0.01) * np.exp(-t * 3.3) * np.minimum(1.0, (dur_s - t) / 0.035)
    for i, m in enumerate(midi_notes):
        hz = _midi_to_hz(m)
        tone = np.sin(2.0 * np.pi * hz * t) + 0.28 * np.sin(2.0 * np.pi * hz * 2.0 * t) * np.exp(-t * 6.5)
        pan = (i / max(1, len(midi_notes) - 1)) * 0.6 + 0.2
        sl += tone * math.cos(pan * math.pi / 2.0)
        sr += tone * math.sin(pan * math.pi / 2.0)
    return amp * env * sl, amp * env * sr


def _make_pop(f0: float = 440.0, f1: float = 900.0) -> np.ndarray:
    t = np.linspace(0, 0.09, int(0.09 * SR), endpoint=False)
    f = f0 + (f1 - f0) * (1.0 - np.exp(-t * 36.0))
    return 0.20 * np.minimum(1.0, t / 0.004) * np.exp(-t * 33.0) * np.sin(2.0 * np.pi * np.cumsum(f) / SR)


def _make_whoosh(rng: np.random.Generator, dur: float = 0.30, reverse: bool = False) -> tuple[np.ndarray, np.ndarray]:
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    bp = _lp(_hp(rng.standard_normal(n), 330.0), 2600.0)
    u = t / dur
    env = (np.sin(np.pi * u) ** 1.6) if not reverse else (u ** 2.2) * np.minimum(1.0, (1.0 - u) / 0.06)
    sl = 0.14 * bp * env
    return sl, np.roll(sl, int(0.006 * SR))


def _make_sub(amp: float = 0.44) -> np.ndarray:
    t = np.linspace(0, 0.48, int(0.48 * SR), endpoint=False)
    f = 37.0 + 74.0 * np.exp(-t * 18.0)
    return amp * np.minimum(1.0, t / 0.004) * np.exp(-t * 5.6) * np.sin(2.0 * np.pi * np.cumsum(f) / SR)


def _make_chime(midi_notes: Sequence[float]) -> np.ndarray:
    t = np.linspace(0, 0.46, int(0.46 * SR), endpoint=False)
    out = np.zeros_like(t)
    for i, m in enumerate(midi_notes):
        d = i * 0.055
        tt = np.maximum(0.0, t - d)
        hz = _midi_to_hz(m)
        out += (t >= d) * (np.sin(2.0 * np.pi * hz * tt) + 0.25 * np.sin(2.0 * np.pi * hz * 2.0 * tt)) * np.exp(-tt * 7.5)
    return 0.18 * out


def build_soundtrack(
    out_wav: Path,
    bpm: float,
    total_beats: int,
    vo_placements: Sequence[tuple[Path, float]],
    sfx_events: Iterable[tuple],
    chords: Sequence[Sequence[float]] = DEFAULT_CHORDS,
    bass_roots: Sequence[float] = DEFAULT_BASS_ROOTS,
    intro_beats: int = 8,
    seed: int = 606,
) -> float:
    """Assemble le mix stéréo propre (musique 124-128 BPM + auto-ducking + SFX + voix Gemini).

    Format de sfx_events :
      - ("pop", ts_sec, f0_hz, f1_hz)
      - ("whoosh", ts_sec, dur_sec, reverse_bool)
      - ("sub", ts_sec, amp)
      - ("chime", ts_sec, [midi_notes...])
    """
    out_wav = Path(out_wav)
    out_wav.parent.mkdir(parents=True, exist_ok=True)

    beat = 60.0 / bpm
    duration = total_beats * beat
    n_samples = int(round(duration * SR))
    rng = np.random.default_rng(seed)

    drums = np.zeros((2, n_samples))
    music = np.zeros((2, n_samples))
    sfx = np.zeros((2, n_samples))
    vbus = np.zeros((2, n_samples))
    sidechain = np.ones(n_samples)
    venv = np.zeros(n_samples)

    kick = _make_kick()
    cl_l, cl_r = _make_clap(rng)
    hat_c = _make_hat(rng, open_hat=False)
    hat_o = _make_hat(rng, open_hat=True)

    for b in range(total_beats):
        tb = b * beat
        if (b < intro_beats and b % 2 == 0) or (intro_beats <= b <= total_beats - 3):
            _add_stereo(drums, n_samples, tb, kick * (0.65 if b < intro_beats else 1.0))
            i0 = int(tb * SR)
            dl = min(int(0.14 * SR), n_samples - i0)
            if dl > 0:
                sidechain[i0 : i0 + dl] *= 0.45 + 0.55 * (np.linspace(0, 1, dl) ** 1.5)
        if intro_beats <= b <= total_beats - 3:
            if b % 2 == 1:
                _add_stereo(drums, n_samples, tb, cl_l, cl_r)
            _add_stereo(drums, n_samples, tb + 0.5 * beat, hat_o if b % 2 == 1 else hat_c)
            _add_stereo(drums, n_samples, tb + 0.25 * beat, hat_c * 0.5)
            _add_stereo(drums, n_samples, tb + 0.75 * beat, hat_c * 0.6)

    num_bars = math.ceil(total_beats / 4)
    for bar in range(num_bars):
        bt = bar * 4.0 * beat
        ci = bar % len(chords)
        if bar == 0:
            l, r = _make_chord(chords[ci], 3.8 * beat, 0.08)
            _add_stereo(music, n_samples, bt, l, r)
        elif bar == num_bars - 1:
            rem = max(0.5, duration - bt)
            l, r = _make_chord(chords[0], rem, 0.10)
            _add_stereo(music, n_samples, bt, l, r)
            _add_stereo(music, n_samples, bt, _make_bass(bass_roots[0], rem * 0.9, 0.26))
        else:
            for stab in (0.0, 0.75, 1.5, 2.5, 3.25):
                l, r = _make_chord(chords[ci], 0.58 * beat, 0.09)
                _add_stereo(music, n_samples, bt + stab * beat, l, r)
            for pos, oct_up in ((0.0, 0), (0.75, 0), (1.5, 12), (2.0, 0), (2.75, 0), (3.5, 7)):
                _add_stereo(music, n_samples, bt + pos * beat, _make_bass(bass_roots[ci] + oct_up, 0.42 * beat, 0.28))

    # Placement voix Gemini — ZERO clipping tanh !
    for wav_path, ts in vo_placements:
        with wave.open(str(wav_path), "rb") as wf:
            x = np.frombuffer(wf.readframes(wf.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
        x = _hp(x, 75.0)
        x = x / (np.max(np.abs(x)) or 1.0) * 0.85
        _add_stereo(vbus, n_samples, ts, x, x)
        i0 = int(round(ts * SR))
        i1 = min(n_samples, i0 + len(x))
        if i1 > i0:
            venv[i0:i1] = np.maximum(venv[i0:i1], np.abs(x[: i1 - i0]))
        print(f"[MIX VO] {Path(wav_path).name}: {ts:.2f}s -> {ts + len(x) / SR:.2f}s", flush=True)

    win = np.hanning(int(0.20 * SR))
    win /= win.sum()
    duck = 1.0 - 0.58 * np.clip(np.convolve(venv, win, mode="same") * 8.0, 0.0, 1.0)

    for ev in sfx_events:
        kind, ts = ev[0], ev[1]
        if kind == "pop":
            _add_stereo(sfx, n_samples, ts, _make_pop(ev[2], ev[3]))
        elif kind == "whoosh":
            wl, wr = _make_whoosh(rng, ev[2], ev[3])
            _add_stereo(sfx, n_samples, ts, wl, wr)
        elif kind == "sub":
            _add_stereo(sfx, n_samples, ts, _make_sub(ev[2]))
        elif kind == "chime":
            _add_stereo(sfx, n_samples, ts, _make_chime(ev[2]))

    mix = ((drums * 0.72 + music * sidechain[None, :] * 0.80) * duck[None, :]) + (sfx * 0.80) + (vbus * 1.05)
    fade_n = int(0.40 * SR)
    mix[:, -fade_n:] *= np.linspace(1.0, 0.0, fade_n)[None, :]
    pk = np.max(np.abs(mix)) or 1.0
    if pk > 0.92:
        mix = mix / pk * 0.92

    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(np.clip(mix.T * 32767.0, -32768, 32767).astype(np.int16).tobytes())

    return duration


def render_html_to_mp4(
    html_content: str,
    audio_wav: Path,
    out_mp4: Path,
    duration: float,
    fps: int = 60,
    qa_times: dict[float, str] | None = None,
    work_dir: Path | None = None,
) -> Path:
    """Rend un fichier HTML (exposant window.renderFrame(t)) en MP4 1080x1920 60fps."""
    from playwright.sync_api import sync_playwright

    wdir = Path(work_dir) if work_dir else BUILD_DIR
    wdir.mkdir(parents=True, exist_ok=True)
    out_mp4 = Path(out_mp4)
    out_mp4.parent.mkdir(parents=True, exist_ok=True)

    html_path = wdir / (out_mp4.stem + ".html")
    html_path.write_text(html_content, encoding="utf-8")

    total_frames = int(round(duration * fps))
    qa_frames = {int(round(t * fps)): fname for t, fname in (qa_times or {}).items()}

    cmd = [
        FFMPEG, "-y",
        "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(fps), "-i", "-",
        "-i", str(audio_wav),
        "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        str(out_mp4),
    ]

    t0 = time.time()
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=os.environ.get("POTINS_CHROMIUM") or None)
        ctx = browser.new_context(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
        page = ctx.new_page()
        page.goto(html_path.as_uri(), wait_until="load")
        cdp = ctx.new_cdp_session(page)
        for idx in range(total_frames):
            page.evaluate("t => window.renderFrame(t)", idx / float(fps))
            jpg = base64.b64decode(cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 94})["data"])
            proc.stdin.write(jpg)
            if idx in qa_frames:
                qa_path = wdir / qa_frames[idx]
                qa_path.write_bytes(jpg)
                print(f"[QA] Capture enregistrée : {qa_path}", flush=True)
            if (idx + 1) % 240 == 0 or idx == total_frames - 1:
                rate = (idx + 1) / max(0.01, time.time() - t0)
                print(f"[RENDER] {idx + 1}/{total_frames} frames ({rate:.1f} fps)", flush=True)
        browser.close()

    proc.stdin.close()
    _, err = proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(err.decode("utf-8", errors="replace")[-600:])

    mb = out_mp4.stat().st_size / (1024 * 1024)
    print(f"[OK] {out_mp4} ({mb:.2f} MB, {duration:.2f}s rendus en {time.time() - t0:.1f}s)", flush=True)
    return out_mp4
