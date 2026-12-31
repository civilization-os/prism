#!/usr/bin/env node
/**
 * Stages a completely self-contained, symlink-free Windows Electron app directory (`apps/desktop/stage`)
 * containing:
 *  - Bundled Electron main.cjs (with @prism/server + @prism/mcp + @prism/db + @prism/core inlined via esbuild)
 *  - Bundled Electron preload.cjs
 *  - Static built Web UI (`apps/web/dist` -> `stage/web-dist`)
 *  - App icons (`build/icon.png` -> `stage/assets/icon.png`)
 *  - Real Windows x64 Electron v133 prebuilt `better_sqlite3.node` PE64 DLL + JS wrapper (`bindings`, `file-uri-to-path`)
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(__dirname, "..");
const repoRoot = resolve(desktopDir, "..", "..");
const stageDir = join(desktopDir, "stage");
const webDistSrc = join(repoRoot, "apps", "web", "dist");

const BETTER_SQLITE_VERSION = "11.10.0";
const ELECTRON_ABI = "v133"; // Electron 35.x ABI
const PREBUILD_URL = `https://github.com/WiseLibs/better-sqlite3/releases/download/v${BETTER_SQLITE_VERSION}/better-sqlite3-v${BETTER_SQLITE_VERSION}-electron-${ELECTRON_ABI}-win32-x64.tar.gz`;

async function main() {
  if (!existsSync(webDistSrc)) {
    throw new Error(`Web dist not found at ${webDistSrc}. Run 'pnpm --filter @prism/web build' first.`);
  }

  rmSync(stageDir, { recursive: true, force: true });
  mkdirSync(stageDir, { recursive: true });

  console.log("[stage] Bundling Electron main.cjs & preload.cjs with esbuild...");
  await esbuild.build({
    entryPoints: [join(desktopDir, "src", "main.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    outfile: join(stageDir, "main.cjs"),
    external: ["electron", "better-sqlite3"],
    sourcemap: false,
    minify: false,
  });

  await esbuild.build({
    entryPoints: [join(desktopDir, "src", "preload.ts")],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node22",
    outfile: join(stageDir, "preload.cjs"),
    external: ["electron"],
  });

  console.log("[stage] Copying web-dist and brand assets...");
  cpSync(webDistSrc, join(stageDir, "web-dist"), { recursive: true });
  mkdirSync(join(stageDir, "assets"), { recursive: true });
  cpSync(join(desktopDir, "build", "icon.png"), join(stageDir, "assets", "icon.png"));

  console.log("[stage] Copying better-sqlite3 JS wrapper + bindings...");
  const requireFromDb = createRequire(join(repoRoot, "packages", "db", "package.json"));
  const bsqlPkgPath = requireFromDb.resolve("better-sqlite3/package.json");
  const bsqlDir = dirname(bsqlPkgPath);

  const requireFromBsql = createRequire(bsqlPkgPath);
  const bindingsDir = dirname(requireFromBsql.resolve("bindings/package.json"));
  const requireFromBindings = createRequire(join(bindingsDir, "package.json"));
  const fileUriDir = dirname(requireFromBindings.resolve("file-uri-to-path/package.json"));

  const nativeStageRoot = join(desktopDir, "stage-native");
  rmSync(nativeStageRoot, { recursive: true, force: true });
  const stageNodeModules = join(nativeStageRoot, "node_modules");
  mkdirSync(stageNodeModules, { recursive: true });

  const destBsql = join(stageNodeModules, "better-sqlite3");
  mkdirSync(destBsql, { recursive: true });
  cpSync(join(bsqlDir, "package.json"), join(destBsql, "package.json"));
  cpSync(join(bsqlDir, "lib"), join(destBsql, "lib"), { recursive: true });

  cpSync(bindingsDir, join(stageNodeModules, "bindings"), { recursive: true });
  cpSync(fileUriDir, join(stageNodeModules, "file-uri-to-path"), { recursive: true });

  // Download official Windows x64 Electron v133 PE64 native DLL for better-sqlite3!
  const cacheDir = join(desktopDir, ".cache");
  mkdirSync(cacheDir, { recursive: true });
  const tarball = join(
    cacheDir,
    `better-sqlite3-v${BETTER_SQLITE_VERSION}-electron-${ELECTRON_ABI}-win32-x64.tar.gz`,
  );

  if (!existsSync(tarball)) {
    console.log(`[stage] Downloading Windows x64 Electron ${ELECTRON_ABI} better-sqlite3 prebuild...`);
    execSync(`curl -fsSL "${PREBUILD_URL}" -o "${tarball}"`, { stdio: "inherit" });
  } else {
    console.log("[stage] Using cached Windows x64 better-sqlite3 prebuild.");
  }

  execSync(`tar -xzf "${tarball}" -C "${destBsql}"`, { stdio: "inherit" });

  const winNodeBinary = join(destBsql, "build", "Release", "better_sqlite3.node");
  if (!existsSync(winNodeBinary)) {
    throw new Error(`Expected Windows binary missing at ${winNodeBinary}`);
  }

  const fileDesc = execSync(`file "${winNodeBinary}"`, { encoding: "utf8" }).trim();
  console.log(`[stage] Verified native SQLite addon: ${fileDesc}`);
  if (!fileDesc.includes("PE32+") || !fileDesc.includes("MS Windows")) {
    throw new Error(`Native addon is NOT a Windows x64 PE32+ DLL: ${fileDesc}`);
  }

  const appVersion = (process.env.PRISM_VERSION || "0.1.0").replace(/^v/, "");

  // Minimal package.json for electron-builder app directory
  writeFileSync(
    join(stageDir, "package.json"),
    JSON.stringify(
      {
        name: "prism-desktop",
        version: appVersion,
        description: "Prism — Dynamic, MCP-native Requirement & Domino Scheduling Hub",
        author: "Prism Team",
        license: "MIT",
        main: "main.cjs",
      },
      null,
      2,
    ),
  );

  console.log("[stage] Staging complete at apps/desktop/stage!");
}

main().catch((err) => {
  console.error("[stage] FAILED:", err);
  process.exit(1);
});
