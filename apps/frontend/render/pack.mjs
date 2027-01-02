// Builds dist-render/ for the packaged app: render.mjs as one file plus the compiled composition. Run after `pnpm install`.
// Node and the Remotion encoder are NOT copied: the encoder's FFmpeg build may not be redistributed, so the app fetches both from
// their official sources on first use (apps/backend/app/studio_engine.py).
import { copyFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url)); const out = join(dirname(here), "dist-render");
rmSync(out, { recursive: true, force: true });
await build({ entryPoints: [join(here, "render.mjs")], outfile: join(out, "render.mjs"), bundle: true, platform: "node", format: "esm", target: "node22", external: ["@remotion/bundler", "@remotion/compositor-*"], logLevel: "warning",
  banner: { js: 'import { createRequire as __cr } from "node:module"; import { fileURLToPath as __fu } from "node:url"; import { dirname as __dn } from "node:path"; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);' } });
await bundle({ entryPoint: join(here, "root.tsx"), outDir: join(out, "site"), enableCaching: false });
// the renderer reads bundle.js.map when it starts; the other maps only name lines in error texts
for (const f of readdirSync(join(out, "site"), { recursive: true })) if (String(f).endsWith(".map") && String(f) !== "bundle.js.map") rmSync(join(out, "site", String(f)));
const renderer = createRequire(createRequire(import.meta.url).resolve("@remotion/renderer")); copyFileSync(renderer.resolve("source-map/lib/mappings.wasm"), join(out, "mappings.wasm"));
const size = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? size(join(d, e.name)) : statSync(join(d, e.name)).size), 0);
console.log(`dist-render: ${(size(out) / 1e6).toFixed(1)} MB`);
