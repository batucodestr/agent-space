"""Encrypted secret storage (Fernet). Secrets (SSH passwords/keys, AI API keys) are encrypted in the database; the Fernet master key
lives outside the database, so a leaked DB file alone does not reveal them. Secrets are write-only through the API.

Where the master key lives (``<home>/keystore.json``):
  * ``file`` (default, and what existing installs have): ``<home>/secret.key`` with mode 0600.
  * ``os``: the operating-system vault via ``keyring``: macOS Keychain, Windows Credential Manager, Linux Secret Service.

Moving between them is an explicit, verified user action (``migrate_to_os`` / ``migrate_to_file``). There is never a silent fallback:
if the vault is selected but cannot be read, startup fails with a clear message instead of quietly creating a new (insecure or empty) key.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
import uuid

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from .db import SecretRow
from .oshelp import make_private

SERVICE = "agent-space"
# keyring backends that are not a real OS vault (plain files, "fail", "null"): never used as the OS vault
NOT_A_VAULT = ("keyring.backends.fail", "keyring.backends.null", "keyrings.alt", "keyring.backends.chainer")


class VaultError(RuntimeError):
    pass


def _keyring():
    try:
        import keyring  # noqa: PLC0415
        return keyring
    except ImportError:
        return None


class SecretStore:
    def __init__(self, svc) -> None:
        self.svc = svc
        self.file = svc.home / "secret.key"
        self.state_file = svc.home / "keystore.json"
        self.backup_file = svc.home / "secret.key.pre-os-vault"
        self.account = "master-key-" + hashlib.sha256(str(svc.home.resolve()).encode()).hexdigest()[:16]  # one entry per data folder
        self.backend = self._state().get("backend", "file")
        if self.backend == "os":
            key = self._vault_get()
            if not key:
                raise VaultError(
                    f"Agent Space anahtarı işletim sistemi kasasında bekleniyordu ama okunamadı ({self._vault_name()}). "
                    f"Kasanın kilidini açıp yeniden başlatın. Yedek dosya varsa ({self.backup_file.name}) geri dönmek için "
                    f"onu secret.key olarak yeniden adlandırıp {self.state_file.name} dosyasını silin.")
        else:
            if not self.file.exists():
                fd = os.open(self.file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
                with os.fdopen(fd, "wb") as fh:
                    fh.write(Fernet.generate_key())
                make_private(self.file)
            key = self.file.read_bytes().strip()
        self._fernet = Fernet(key)

    # ------------------------------------------------------------------ vault plumbing
    def _state(self) -> dict:
        try:
            return json.loads(self.state_file.read_text())
        except (OSError, ValueError):
            return {}

    def _write_state(self, backend: str) -> None:
        tmp = self.state_file.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            json.dump({"backend": backend, "changed": time.time()}, fh)
        os.replace(tmp, self.state_file)
        make_private(self.state_file)
        self.backend = backend

    def _vault_name(self) -> str:
        kr = _keyring()
        if kr is None:
            return "keyring modülü kurulu değil"
        b = kr.get_keyring()
        return f"{type(b).__module__}.{type(b).__name__}"

    def os_available(self) -> tuple[bool, str]:
        kr = _keyring()
        if kr is None:
            return False, "keyring Python modülü kurulu değil (pip install keyring)"
        try:
            b = kr.get_keyring()
        except Exception as e:  # noqa: BLE001
            return False, f"kasa yüklenemedi: {type(e).__name__}"
        mod = type(b).__module__
        if any(mod.startswith(x) for x in NOT_A_VAULT) or getattr(b, "priority", 0) <= 0:
            return False, f"kullanılabilir bir işletim sistemi kasası bulunamadı ({mod}.{type(b).__name__})"
        return True, f"{mod}.{type(b).__name__}"

    def _vault_get(self) -> bytes | None:
        kr = _keyring()
        if kr is None:
            return None
        try:
            v = kr.get_password(SERVICE, self.account)
        except Exception:  # noqa: BLE001 - locked or unavailable vault
            return None
        return v.encode() if v else None

    # ------------------------------------------------------------------ migration (explicit user actions)
    def backend_info(self) -> dict:
        ok, name = self.os_available()
        if self.backend == "os":
            detail = f"ana anahtar işletim sistemi kasasında ({name})"
        else:
            detail = f"ana anahtar dosyada ({self.file}, izin 0600)" + ("; işletim sistemi kasası kullanılabilir" if ok else f"; işletim sistemi kasası yok: {name}")
        return dict(backend=self.backend, os_available=ok, os_backend=name, detail=detail, file_backup_present=self.backup_file.exists())

    def _verify_all(self, f: Fernet) -> int:
        with Session(self.svc.engine) as s:
            rows = s.query(SecretRow).all()
        for r in rows:
            f.decrypt(r.ciphertext.encode())  # raises InvalidToken if the key would not open an existing secret
        return len(rows)

    def migrate_to_os(self) -> dict:
        if self.backend == "os":
            return self.backend_info()
        ok, name = self.os_available()
        if not ok:
            raise VaultError(f"taşınamadı: {name}. Anahtar dosyada kalmaya devam ediyor")
        key = self.file.read_bytes().strip()
        kr = _keyring()
        try:
            kr.set_password(SERVICE, self.account, key.decode())
        except Exception as e:  # noqa: BLE001
            raise VaultError(f"kasaya yazılamadı ({type(e).__name__}); anahtar dosyada kalmaya devam ediyor") from e
        back = self._vault_get()
        if back != key:
            raise VaultError("kasadan geri okunan anahtar eşleşmedi; anahtar dosyada kalmaya devam ediyor")
        try:
            n = self._verify_all(Fernet(back))
        except InvalidToken as e:
            raise VaultError("mevcut gizli bilgiler kasadaki anahtarla açılamadı; taşıma yapılmadı") from e
        os.replace(self.file, self.backup_file)  # recovery copy until the user deletes it (same protection as before: 0600)
        os.chmod(self.backup_file, 0o600)
        make_private(self.backup_file)
        self._write_state("os")
        self.svc.audit.record("user", "secrets.migrate", "os", detail={"vault": name, "secrets_verified": n})
        return self.backend_info()

    def migrate_to_file(self) -> dict:
        if self.backend == "file":
            return self.backend_info()
        key = self._vault_get()
        if not key:
            raise VaultError("kasadan anahtar okunamadı; geri taşıma yapılmadı")
        fd = os.open(self.file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "wb") as fh:
            fh.write(key)
        make_private(self.file)
        if self.file.read_bytes().strip() != key:
            raise VaultError("dosyaya yazılan anahtar doğrulanamadı")
        self._write_state("file")
        try:
            _keyring().delete_password(SERVICE, self.account)
        except Exception:  # noqa: BLE001 - leaving a stale vault entry is harmless; the file is now authoritative
            pass
        self.backup_file.unlink(missing_ok=True)
        self.svc.audit.record("user", "secrets.migrate", "file")
        return self.backend_info()

    def delete_file_backup(self) -> dict:
        if self.backend != "os":
            raise VaultError("anahtar hâlâ dosyada; yedek silme yalnızca kasaya taşıdıktan sonra yapılır")
        if self._vault_get() is None:
            raise VaultError("kasadaki anahtar okunamadı; yedek silinmedi")
        self.backup_file.unlink(missing_ok=True)
        self.svc.audit.record("user", "secrets.backup_deleted", str(self.backup_file))
        return self.backend_info()

    # ------------------------------------------------------------------ secrets
    def put(self, data: dict, secret_id: str | None = None) -> str:
        sid = secret_id or uuid.uuid4().hex
        token = self._fernet.encrypt(json.dumps(data).encode()).decode()
        with Session(self.svc.engine) as s:
            row = s.get(SecretRow, sid)
            if row:
                row.ciphertext = token
            else:
                s.add(SecretRow(id=sid, ciphertext=token))
            s.commit()
        return sid

    def get(self, secret_id: str | None) -> dict:
        if not secret_id:
            return {}
        with Session(self.svc.engine) as s:
            row = s.get(SecretRow, secret_id)
            return json.loads(self._fernet.decrypt(row.ciphertext.encode())) if row else {}

    def delete(self, secret_id: str | None) -> None:
        if not secret_id:
            return
        with Session(self.svc.engine) as s:
            row = s.get(SecretRow, secret_id)
            if row:
                s.delete(row)
                s.commit()
