// Renders one montage: node render.mjs job.json. Prints one JSON object per line: {"progress": 0..1} or {"error": "..."}.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const here = dirname(fileURLToPath(import.meta.url)); const root = dirname(here);
const say = (o) => process.stdout.write(JSON.stringify(o) + "\n");

/** The compiled composition: shipped next to this file in the packaged app, otherwise kept until one of its sources changes. */
async function site() {
  if (existsSync(join(here, "site", "index.html"))) return join(here, "site");
  const { bundle } = await import("@remotion/bundler");
  const files = [join(here, "root.tsx"), join(root, "src/studio/video/Composition.tsx"), join(root, "src/studio/video/timeline.ts"), join(root, "pnpm-lock.yaml")]; const h = createHash("sha256"); for (const f of files) if (existsSync(f)) h.update(readFileSync(f));
  const cache = join(root, "node_modules", ".cache", "agent-space-render"); const dir = join(cache, h.digest("hex").slice(0, 16)); if (existsSync(join(dir, "index.html"))) return dir;
  const tmp = `${dir}.${process.pid}`; await bundle({ entryPoint: files[0], outDir: tmp, enableCaching: false, onProgress: (p) => say({ progress: (p / 100) * 0.1 }) });
  if (existsSync(cache)) for (const d of readdirSync(cache)) if (!d.startsWith(tmp.split(/[\\/]/).pop())) rmSync(join(cache, d), { recursive: true, force: true });
  renameSync(tmp, dir); return dir;
}

try {
  const job = JSON.parse(readFileSync(process.argv[2], "utf8")); const serveUrl = await site(); const inputProps = { project: job.project, media: job.media };
  const shared = { serveUrl, inputProps, browserExecutable: job.browser, binariesDirectory: job.binaries ?? null, chromeMode: "chrome-for-testing", logLevel: "error", timeoutInMilliseconds: 60000 };
  const composition = await selectComposition({ ...shared, id: "montage" });
  if (job.mode === "still") await renderStill({ ...shared, composition, output: job.out, frame: Math.min(job.frame, composition.durationInFrames - 1), imageFormat: "png" });
  else await renderMedia({ ...shared, composition, codec: "h264", outputLocation: job.out, crf: job.quality === "draft" ? 28 : 18, x264Preset: job.quality === "draft" ? "veryfast" : "medium", scale: job.quality === "draft" ? 0.5 : 1, pixelFormat: "yuv420p", audioBitrate: "192k", onProgress: ({ progress }) => say({ progress: 0.1 + progress * 0.89 }) });
  process.exit(0);
} catch (e) {
  const m = String(e?.message ?? e); const fatal = m.match(/FATAL:[^\n]*/)?.[0]; // a browser that dies at start says why on one line, far below the stack
  say({ error: (fatal ? `${m.split("\n")[0]} ${fatal}` : m).slice(0, 600) }); process.exit(1);
}
