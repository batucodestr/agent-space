# PyInstaller spec for Agent Space (one spec, three platforms). Build from the repo root after `pnpm build`:
#   pyinstaller --noconfirm --clean packaging/agent-space.spec
# macOS -> dist/Agent Space.app   Windows -> dist/Agent-Space-Windows.exe   Linux -> dist/agent-space/ (folder)
import sys
from pathlib import Path
from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).parent
BACKEND = ROOT / "apps" / "backend"
UI = ROOT / "apps" / "frontend" / "dist"
RENDER = ROOT / "apps" / "frontend" / "dist-render"
assert (UI / "index.html").is_file(), "build the UI first: cd apps/frontend && pnpm install && pnpm build"

assert (RENDER / "render.mjs").is_file() and (RENDER / "site" / "index.html").is_file(), "build the render code first: cd apps/frontend && node render/pack.mjs"

# Anthropic's official `ant` CLI (fetched + SHA256-checked by packaging/fetch_ant.py) so Claude sign-in needs no extra install.
ANT = ROOT / "build" / "ant"
ANT_EXE = ANT / ("ant.exe" if sys.platform == "win32" else "ant")
assert ANT_EXE.is_file(), "fetch the ant CLI first: python packaging/fetch_ant.py"

hidden = collect_submodules("uvicorn") + collect_submodules("asyncssh") + collect_submodules("keyring.backends") + collect_submodules("app")
if sys.platform.startswith("linux"):
    hidden += collect_submodules("secretstorage") + collect_submodules("jeepney")

a = Analysis(
    [str(ROOT / "packaging" / "launcher.py")],
    pathex=[str(BACKEND)],
    binaries=[(str(ANT_EXE), "ant")],
    datas=[(str(UI), "frontend_dist"), (str(RENDER), "render_dist"), (str(ANT / "LICENSE"), "ant"), (str(ANT / "LICENSE-MIT"), "ant"),
           (str(ROOT / "THIRD_PARTY_NOTICES.md"), "licenses"), (str(ROOT / "LICENSE"), "licenses"),
           (str(ROOT / "apps" / "frontend" / "src" / "office3d" / "LICENSE"), "licenses/agent-office-3d")],
    hiddenimports=hidden,
    excludes=["tkinter", "pytest", "psycopg", "psycopg_binary", "IPython"],  # desktop build uses SQLite; PostgreSQL is for source installs
    noarchive=False,
)
pyz = PYZ(a.pure)
NAME = "Agent Space"
ICONS = ROOT / "packaging" / "icons"  # made from apps/frontend/public/logo.svg

if sys.platform == "win32":
    exe = EXE(pyz, a.scripts, a.binaries, a.datas, [], name="Agent-Space-Windows", console=False, upx=False, icon=str(ICONS / "agent-space.ico"))
else:
    exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="agent-space", console=sys.platform.startswith("linux"), upx=False)
    coll = COLLECT(exe, a.binaries, a.datas, name="agent-space", upx=False)
    if sys.platform == "darwin":
        app = BUNDLE(coll, name=f"{NAME}.app", icon=str(ICONS / "agent-space.icns"), bundle_identifier="com.batucodes.agentspace",
                     info_plist={"CFBundleShortVersionString": "1.7.0", "CFBundleVersion": "1.7.0", "LSUIElement": True,
                                 "NSHumanReadableCopyright": "Agent Space", "LSMinimumSystemVersion": "12.0"})
