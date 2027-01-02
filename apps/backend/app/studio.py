"""Shared media library and saved documents of the studio screens (Flows, Montage, Photo).

Files live in <home>/studio. The browser needs plain URLs for <img>, <video> and <audio>, which cannot send the access token header, so a
file is served at /studio-media/<id>/<signature>: the signature is an HMAC of the id with the access token. It opens that one file only,
the token itself never appears in a URL, and rotating the token invalidates every link.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import os
import re
import shutil
import subprocess
import time
import uuid
from pathlib import Path
from typing import AsyncIterator

from sqlalchemy import select
from sqlalchemy.orm import Session

from .core import AccessDenied
from .db import StudioDocRow, StudioMediaRow
from .oshelp import NO_WINDOW

MAX_MEDIA = 2 * 1024 * 1024 * 1024
MAX_DOC_BODY = 600 * 1024 * 1024
DOC_KINDS = ("flow", "montage", "photo")
CONTENT = "content-"  # id prefix of an approved Content Studio asset shown in the library


def sniff(head: bytes) -> tuple[str, str, str] | None:
    """(kind, mime, extension) from the first bytes. The file name is never trusted; SVG and HTML are not media here."""
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image", "image/png", ".png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image", "image/jpeg", ".jpg"
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return "image", "image/gif", ".gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image", "image/webp", ".webp"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "audio", "audio/wav", ".wav"
    if head[4:8] == b"ftyp":
        brand = head[8:12]
        if brand in (b"M4A ", b"M4B "):
            return "audio", "audio/mp4", ".m4a"
        if brand in (b"heic", b"heix", b"mif1", b"msf1", b"hevc"):
            return None  # Chrome cannot show HEIC
        if brand in (b"avif", b"avis"):
            return "image", "image/avif", ".avif"
        return ("video", "video/quicktime", ".mov") if brand == b"qt  " else ("video", "video/mp4", ".mp4")
    if head.startswith(b"\x1aE\xdf\xa3"):
        return "video", "video/webm", ".webm"
    if head.startswith(b"OggS"):
        return "audio", "audio/ogg", ".ogg"
    if head.startswith(b"fLaC"):
        return "audio", "audio/flac", ".flac"
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0):
        aac = head[:3] != b"ID3" and head[1] & 0xF6 == 0xF0
        return ("audio", "audio/aac", ".aac") if aac else ("audio", "audio/mpeg", ".mp3")
    return None


def clean_name(name: str) -> str:
    return re.sub(r"[\x00-\x1f/\\]", " ", name or "").strip()[:160] or "adsız"


class Studio:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.dir = svc.home / "studio"
        self.media_dir, self.docs_dir = self.dir / "media", self.dir / "docs"
        for d in (self.dir, self.media_dir, self.docs_dir):
            d.mkdir(parents=True, exist_ok=True, mode=0o700)
        for stale in self.media_dir.glob("*.part"):  # an upload cut off by a restart
            stale.unlink(missing_ok=True)

    # ------------------------------------------------------------------ signed links
    def sign(self, mid: str) -> str:
        return hmac.new(self.svc.token.encode(), f"studio-media:{mid}".encode(), hashlib.sha256).hexdigest()[:40]

    def url(self, mid: str) -> str:
        return f"/studio-media/{mid}/{self.sign(mid)}"

    def open_signed(self, mid: str, sig: str) -> tuple[Path, str]:
        if not hmac.compare_digest(sig.encode(), self.sign(mid).encode()):
            raise AccessDenied("bağlantının imzası geçersiz")
        return self.path(mid)

    # ------------------------------------------------------------------ media
    def _m(self, r: StudioMediaRow) -> dict:
        return dict(id=r.id, name=r.name, kind=r.kind, mime=r.mime, bytes=r.bytes, source=r.source, created=r.created, url=self.url(r.id), **(r.meta or {}))

    def probe(self, p: Path) -> dict:
        """Size and duration, measured by ffprobe. Returns {} when ffprobe is not installed."""
        ff = shutil.which(self.svc.content.config()["ffmpeg_bin"])
        cand = str(Path(ff).with_name("ffprobe")) if ff else ""
        exe = cand if cand and Path(cand).is_file() else shutil.which("ffprobe")
        if not exe:
            return {}
        try:
            o = subprocess.run([exe, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(p)], capture_output=True, timeout=30,
                               env=self.svc.content._env(), **NO_WINDOW)
            j = json.loads(o.stdout or b"{}")
        except (OSError, ValueError, subprocess.TimeoutExpired):
            return {}
        out: dict = {}
        streams = j.get("streams") or []
        v = next((s for s in streams if s.get("codec_type") == "video" and not (s.get("disposition") or {}).get("attached_pic")), None)
        if v:
            w, h = int(v.get("width") or 0), int(v.get("height") or 0)
            rot = next((abs(int(float(d["rotation"]))) for d in v.get("side_data_list") or [] if "rotation" in d), 0)
            out["width"], out["height"] = (h, w) if rot in (90, 270) else (w, h)
        out["has_audio"] = any(s.get("codec_type") == "audio" for s in streams)
        out["has_video"] = v is not None
        try:
            out["duration"] = round(float((j.get("format") or {}).get("duration") or 0), 3)
        except ValueError:
            pass
        return out

    def add_file(self, tmp: Path, name: str, source: str) -> dict:
        """Take ownership of a finished temporary file."""
        try:
            with tmp.open("rb") as fh:
                t = sniff(fh.read(64))
            if t is None:
                raise ValueError("bu dosya türü desteklenmiyor: PNG, JPG, WebP, GIF, MP4, MOV, WebM, MP3, WAV, M4A, OGG veya FLAC seçin")
            kind, mime, ext = t
            meta = self.probe(tmp)
            if meta and kind == "video" and not meta.get("has_video") and meta.get("has_audio"):
                kind, mime = "audio", "audio/mp4" if ext in (".mp4", ".mov") else "audio/webm"
            if meta and kind != "audio" and not meta.get("width"):
                raise ValueError("dosya açılamadı: bozuk ya da eksik olabilir")
            if kind == "image":
                meta = {k: v for k, v in meta.items() if k in ("width", "height")}
            meta.pop("has_video", None)
            mid = uuid.uuid4().hex
            dst = self.media_dir / (mid + ext)
            size = tmp.stat().st_size
            os.replace(tmp, dst)
            with Session(self.svc.engine) as s:
                r = StudioMediaRow(id=mid, name=clean_name(name), kind=kind, path=dst.name, mime=mime, bytes=size, meta=meta, source=source, created=time.time())
                s.add(r)
                s.commit()
                return self._m(r)
        finally:
            tmp.unlink(missing_ok=True)

    async def receive(self, chunks: AsyncIterator[bytes], limit: int) -> Path:
        tmp, n = self.media_dir / f"{uuid.uuid4().hex}.part", 0
        try:
            with tmp.open("wb") as fh:
                async for c in chunks:
                    n += len(c)
                    if n > limit:
                        raise ValueError(f"dosya çok büyük (en fazla {limit // (1024 * 1024)} MB)")
                    fh.write(c)
            if n == 0:
                raise ValueError("dosya boş")
            return tmp
        except BaseException:
            tmp.unlink(missing_ok=True)
            raise

    def _content(self, a: dict) -> dict:
        mid = CONTENT + a["id"]
        meta = a.get("meta") or {}
        name = str(meta.get("prompt") or {"image": "Görsel", "video": "Video"}.get(a["kind"], "Ses"))[:60]
        size = {k: int(meta[k]) for k in ("width", "height") if isinstance(meta.get(k), (int, float))}
        dur = meta.get("seconds")
        return dict(id=mid, name=name, kind=a["mime"].split("/")[0], mime=a["mime"], bytes=a["bytes"], source="content", created=a["created"], url=self.url(mid),
                    **size, **({"duration": float(dur)} if isinstance(dur, (int, float)) else {}))

    def list_media(self) -> list[dict]:
        with Session(self.svc.engine) as s:
            own = [self._m(r) for r in s.scalars(select(StudioMediaRow))]
        # Content Studio files keep their approval rule: only what the user approved can be used in new work
        approved = [self._content(a) for a in self.svc.content.assets(review="approved") if a["mime"].split("/")[0] in ("image", "video", "audio")]
        for m in approved:
            if m["kind"] != "image" and "duration" not in m:
                try:
                    m.update({k: v for k, v in self.probe(self.path(m["id"])[0]).items() if k != "has_video"})
                except (AccessDenied, FileNotFoundError):
                    pass
        return sorted(own + approved, key=lambda m: m["created"], reverse=True)

    def path(self, mid: str) -> tuple[Path, str]:
        if mid.startswith(CONTENT):
            aid = mid[len(CONTENT):]
            if not any(a["id"] == aid for a in self.svc.content.assets(review="approved")):
                raise FileNotFoundError(mid)
            return self.svc.content.asset_path(aid)
        with Session(self.svc.engine) as s:
            r = s.get(StudioMediaRow, mid)
            if r is None:
                raise FileNotFoundError(mid)
            p, mime = self.media_dir / r.path, r.mime
        if not p.is_file():
            raise FileNotFoundError(mid)
        return p, mime

    def used_by(self, mid: str) -> list[str]:
        with Session(self.svc.engine) as s:
            return [d.name for d in s.scalars(select(StudioDocRow).where(StudioDocRow.kind == "montage"))
                    if any(c.get("mediaId") == mid for c in (d.data or {}).get("clips", []) if isinstance(c, dict))]

    def delete(self, mid: str) -> dict:
        if mid.startswith(CONTENT):
            raise ValueError("bu dosya İçerik Stüdyosu'na ait; oradan yönetin")
        with Session(self.svc.engine) as s:
            r = s.get(StudioMediaRow, mid)
            if r is None:
                raise FileNotFoundError(mid)
            p, name = self.media_dir / r.path, r.name
            s.delete(r)
            s.commit()
        p.unlink(missing_ok=True)
        self.svc.audit.record("user", "studio.media.delete", name)
        return {"ok": True}

    # ------------------------------------------------------------------ documents
    def _d(self, r: StudioDocRow, full: bool = True) -> dict:
        d = dict(id=r.id, kind=r.kind, name=r.name, created=r.created, updated=r.updated, has_body=self._body(r.id).is_file())
        return dict(d, data=r.data) if full else d

    def _body(self, did: str) -> Path:
        return self.docs_dir / f"{did}.json"

    def docs(self, kind: str) -> list[dict]:
        with Session(self.svc.engine) as s:
            return [self._d(r, False) for r in s.scalars(select(StudioDocRow).where(StudioDocRow.kind == kind).order_by(StudioDocRow.updated.desc()))]

    def doc(self, did: str) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(StudioDocRow, did)
            if r is None:
                raise FileNotFoundError(did)
            return self._d(r)

    def save_doc(self, did: str | None, kind: str, name: str, data: dict) -> dict:
        if kind not in DOC_KINDS:
            raise ValueError(f"kind must be one of {', '.join(DOC_KINDS)}")
        now = time.time()
        with Session(self.svc.engine) as s:
            r = s.get(StudioDocRow, did) if did else None
            if did and (r is None or r.kind != kind):
                raise FileNotFoundError(did)
            if r is None:
                r = StudioDocRow(id=uuid.uuid4().hex, kind=kind, name=clean_name(name), data=data, created=now, updated=now)
                s.add(r)
            else:
                r.name, r.data, r.updated = clean_name(name), data, now
            s.commit()
            return self._d(r)

    def delete_doc(self, did: str) -> dict:
        with Session(self.svc.engine) as s:
            r = s.get(StudioDocRow, did)
            if r is None:
                raise FileNotFoundError(did)
            s.delete(r)
            s.commit()
        self._body(did).unlink(missing_ok=True)
        return {"ok": True}

    def put_body(self, did: str, tmp: Path) -> dict:
        try:
            self.doc(did)
            os.replace(tmp, self._body(did))
        finally:
            tmp.unlink(missing_ok=True)
        return {"ok": True}

    def body(self, did: str) -> Path:
        self.doc(did)
        p = self._body(did)
        if not p.is_file():
            raise FileNotFoundError(did)
        return p


def download_name(name: str, path: Path) -> str:
    stem = re.sub(r"[^\w\- ]", "_", Path(name).stem)[:80] or "medya"
    return stem + (path.suffix or mimetypes.guess_extension("application/octet-stream") or "")
