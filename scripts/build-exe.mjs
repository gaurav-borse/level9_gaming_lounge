// Builds the Windows installer:  npm run exe
// Output: desktop/dist/Level9-Lounge-Setup-<version>.exe (the installer) and desktop/dist/win-unpacked/ (the same app, runnable without installing).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { stageApp } from "./stage-app.mjs";

const root = process.cwd();
const desktop = path.join(root, "desktop");
const run = (cmd, cwd) => {
  const r = spawnSync(cmd, { cwd, stdio: "inherit", shell: true });
  if (r.status !== 0) throw new Error(`${cmd} failed`);
};

run("npm run build", root);
stageApp(root, path.join(desktop, "stage", "app"));
if (!fs.existsSync(path.join(desktop, "node_modules", "electron-builder"))) run("npm install --no-audit --no-fund", desktop);
// electron-builder looks for the Electron binary in desktop/node_modules; npm may have skipped its download script.
if (!fs.existsSync(path.join(desktop, "node_modules", "electron", "dist", "electron.exe"))) run("node node_modules/electron/install.js", desktop);
run("npx electron-builder --win", desktop);
console.log(`\nInstaller ready: ${path.join(desktop, "dist")}\nRun "Level 9 Lounge.exe" from win-unpacked to try it without installing.`);
