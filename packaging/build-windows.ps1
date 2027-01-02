# Builds release\Agent-Space-Windows.exe on Windows (or the windows-latest CI runner). UNSIGNED unless you sign it yourself.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
python -m venv .build-venv
.\.build-venv\Scripts\pip install -q -r apps\backend\requirements.txt "pyinstaller>=6.16"
Push-Location apps\frontend; pnpm install --frozen-lockfile; pnpm build; node render/pack.mjs; if ($LASTEXITCODE -ne 0) { throw "render pack failed" }; Pop-Location
.\.build-venv\Scripts\python packaging\fetch_ant.py
if ($LASTEXITCODE -ne 0) { throw "fetch_ant failed" }
.\.build-venv\Scripts\pyinstaller --noconfirm --clean --distpath build\dist --workpath build\work packaging\agent-space.spec
New-Item -ItemType Directory -Force release | Out-Null
Copy-Item build\dist\Agent-Space-Windows.exe release\Agent-Space-Windows.exe -Force
Write-Host "OK: release\Agent-Space-Windows.exe (unsigned)"
