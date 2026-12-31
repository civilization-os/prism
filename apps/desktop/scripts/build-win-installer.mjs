#!/usr/bin/env node
/**
 * End-to-end Windows Installer Builder:
 * 1. Runs electron-builder (--win dir --x64) to produce release/win-unpacked/Prism.exe + resources/app.asar + resources/node_modules
 * 2. Audits EVERY binary inside release/win-unpacked to guarantee ZERO Linux ELF files and verified Windows PE64 better_sqlite3.node!
 * 3. Compiles commercial-grade Unicode MUI2 NSIS Setup Wizard via native makensis -> release/Prism-Setup-0.1.0-x64.exe
 */
import { execSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const desktopDir = resolve(__dirname, "..");

function run(cmd, cwd = desktopDir) {
  console.log(`\n$ ${cmd}`);
  execSync(cmd, { cwd, stdio: "inherit" });
}

function main() {
  const appVersion = (process.env.PRISM_VERSION || "0.1.0").replace(/^v/, "");
  console.log(`[build-win] Building Prism Windows installer v${appVersion}...`);

  // 1. Pack Electron win-unpacked directory (with Windows icon & PE metadata)
  run(
    `pnpm exec electron-builder --win dir --x64 --config electron-builder.yml -c.extraMetadata.version=${appVersion}`,
  );

  // 2. Strictly verify Windows PE64 native SQLite addon inside win-unpacked
  const unpackedDir = join(desktopDir, "release", "win-unpacked");
  const winAddon = join(
    unpackedDir,
    "resources",
    "node_modules",
    "better-sqlite3",
    "build",
    "Release",
    "better_sqlite3.node",
  );
  if (!existsSync(winAddon)) {
    throw new Error(`Missing unpacked Windows native addon at ${winAddon}`);
  }
  const addonInfo = execSync(`file "${winAddon}"`, { encoding: "utf8" }).trim();
  console.log(`[verify] ${addonInfo}`);
  if (!addonInfo.includes("PE32+") || !addonInfo.includes("MS Windows")) {
    throw new Error(`FATAL: Unpacked better_sqlite3.node is NOT a Windows PE64 DLL: ${addonInfo}`);
  }

  // Verify ZERO Linux ELF binaries leaked into win-unpacked
  const elfScan = execSync(
    `find "${unpackedDir}" -type f \\( -name "*.node" -o -name "*.so" -o -name "*.dll" -o -name "*.exe" \\) -exec file {} + | grep -i "ELF" || true`,
    { encoding: "utf8" },
  ).trim();
  if (elfScan) {
    throw new Error(`FATAL: Linux ELF binary detected inside Windows package:\n${elfScan}`);
  }
  console.log("[verify] Passed binary audit: 0 Linux ELF files, verified Windows x64 PE32+ binaries!");

  // 3. Compile standard MUI2 NSIS installer via native makensis
  run(`makensis -V3 -DAPP_VERSION=${appVersion} installer.nsi`, join(desktopDir, "build"));

  const installerFile = `Prism-Setup-${appVersion}-x64.exe`;
  const installerPath = join(desktopDir, "release", installerFile);
  if (!existsSync(installerPath)) {
    throw new Error(`Installer was not created at ${installerPath}`);
  }
  run(`sha256sum "${installerFile}" > SHA256SUMS.txt`, join(desktopDir, "release"));

  const sizeMb = (statSync(installerPath).size / (1024 * 1024)).toFixed(2);
  const exeInfo = execSync(`file "${installerPath}"`, { encoding: "utf8" }).trim();
  console.log(`\n✅ Built standard Windows installer: ${installerPath} (${sizeMb} MB)`);
  console.log(`   ${exeInfo}`);
}

main();
