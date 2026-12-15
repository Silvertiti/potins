"""Outil CLI portable pour publier ou programmer une vidéo TikTok Potins via Zernio.

Lit automatiquement `.env.zernio` à la racine du projet (jamais commité sur Git).

Exemples :
    # Publier immédiatement :
    python promo/studio/publish_zernio.py promo/ma_video.mp4 --caption "Mon texte..." --cover-ms 9500 --now

    # Programmer (heure Europe/Paris) :
    python promo/studio/publish_zernio.py promo/ma_video.mp4 --caption "Mon texte..." --cover-ms 9500 --schedule "2026-12-20T18:30:00"
"""

from __future__ import annotations

import argparse
import json
import urllib.error
import urllib.request
from pathlib import Path

from video_engine import load_env

BASE = "https://zernio.com/api/v1"


def api_json(api_key: str, method: str, path: str, payload: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Authorization": f"Bearer {api_key}", "User-Agent": "PotinsPublisher/1.0"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Erreur Zernio HTTP {exc.code} sur {method} {path}: {body}") from exc


def main() -> None:
    parser = argparse.ArgumentParser(description="Publie ou programme un MP4 Potins sur TikTok via Zernio.")
    parser.add_argument("video", type=Path, help="Chemin du fichier .mp4")
    parser.add_argument("--caption", required=True, help="Texte + hashtags de la vidéo TikTok")
    parser.add_argument("--cover-ms", type=int, default=9000, help="Timestamp (ms) de la miniature TikTok")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--now", action="store_true", help="Publier immédiatement")
    mode.add_argument("--schedule", type=str, help="Date locale ISO Europe/Paris (ex: 2026-12-20T18:30:00)")
    parser.add_argument("--timezone", default="Europe/Paris", help="Fuseau horaire (défaut: Europe/Paris)")
    args = parser.parse_args()

    if not args.video.exists():
        raise FileNotFoundError(f"Vidéo introuvable : {args.video}")

    env = load_env(".env.zernio")
    api_key = env["ZERNIO_API_KEY"]
    account_id = env["ZERNIO_TIKTOK_ACCOUNT_ID"]

    vbytes = args.video.read_bytes()
    print(f"1. Presign {args.video.name} ({len(vbytes):,} octets)...")
    _, pre = api_json(api_key, "POST", "/media/presign", {
        "filename": args.video.name,
        "contentType": "video/mp4",
        "size": len(vbytes),
    })

    put_req = urllib.request.Request(
        pre["uploadUrl"],
        data=vbytes,
        headers={"Content-Type": "video/mp4", "Content-Length": str(len(vbytes))},
        method="PUT",
    )
    with urllib.request.urlopen(put_req, timeout=180) as pr:
        print(f"2. Upload PUT : HTTP {pr.status}")

    payload: dict = {
        "content": args.caption,
        "mediaItems": [{"type": "video", "url": pre["publicUrl"]}],
        "platforms": [{"platform": "tiktok", "accountId": account_id}],
        "tiktokSettings": {
            "privacy_level": "PUBLIC_TO_EVERYONE",
            "allow_comment": True,
            "allow_duet": True,
            "allow_stitch": True,
            "content_preview_confirmed": True,
            "express_consent_given": True,
            "video_cover_timestamp_ms": args.cover_ms,
        },
    }
    if args.now:
        payload["publishNow"] = True
    else:
        payload["scheduledFor"] = args.schedule
        payload["timezone"] = args.timezone

    st, created = api_json(api_key, "POST", "/posts", payload)
    po = created.get("post", created)
    print(f"3. Zernio OK (HTTP {st}) :")
    print(json.dumps({
        "id": po.get("_id") or po.get("id"),
        "status": po.get("status"),
        "scheduledFor": po.get("scheduledFor"),
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
