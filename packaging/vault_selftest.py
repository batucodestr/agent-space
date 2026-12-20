"""Real OS vault round trip (no mocks): Keychain on macOS, Credential Manager on Windows, Secret Service on Linux.
Uses a throwaway data folder; its vault entry is removed at the end. Run from apps/backend: python ../../packaging/vault_selftest.py"""
import sys
import tempfile
from pathlib import Path

import keyring

sys.path.insert(0, ".")
from app.core import Services  # noqa: E402

tmp = Path(tempfile.mkdtemp())
home = tmp / "home"
url = f"sqlite:///{tmp}/t.db"
s = Services(home, db_url=url)
ok, name = s.secrets.os_available()
print("vault:", name, "available:", ok)
if not ok:
    print("VAULT SELFTEST: SKIP (no OS vault in this environment)")
    sys.exit(0 if "--allow-missing" in sys.argv else 2)
sid = s.secrets.put({"k": "v"})
assert s.secrets.migrate_to_os()["backend"] == "os" and not (home / "secret.key").exists()
s2 = Services(home, db_url=url)
assert s2.secrets.get(sid) == {"k": "v"}, "fresh process could not open the secret with the vault key"
assert keyring.get_password("agent-space", s2.secrets.account)
assert s2.secrets.migrate_to_file()["backend"] == "file"
assert keyring.get_password("agent-space", s2.secrets.account) is None and s2.secrets.get(sid) == {"k": "v"}
print("VAULT SELFTEST: PASS on", sys.platform)
