// Level 9 Lounge, desktop shell: starts the lounge app's own server on a free port on this computer and shows it in its own window.
import { app, BrowserWindow, dialog, Menu, shell } from "electron";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyOldData, dataFolder, freePort, isAllowedExternal, isInternal, waitForHealth } from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SELFTEST = process.argv.includes("--selftest"); // start, load the sign-in page, write the result to LOUNGE_SELFTEST_OUT, exit
const data = process.env.LOUNGE_DATA_DIR ?? dataFolder(process.env.LOCALAPPDATA ?? app.getPath("appData"));
const serverJs = app.isPackaged ? path.join(process.resourcesPath, "app", "server.js") : path.join(here, "stage", "app", "server.js");

fs.mkdirSync(data, { recursive: true });
app.setPath("userData", path.join(path.dirname(data), "window")); // the browser part's own files, beside the data and not in the roaming profile

let win = null;
let server = null;
let quitting = false;

if (!SELFTEST && !app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

/** First start on this computer: offer to bring the data over from the old folder version. */
function offerImport() {
  if (SELFTEST || fs.existsSync(path.join(data, "lounge.db"))) return true;
  const ask = dialog.showMessageBoxSync({
    type: "question",
    title: "Level 9 Lounge",
    message: "Do you have data from the old Gaming Lounge app?",
    detail: "If you used the old version that started with start.bat, you can bring its bills, customers and settings over now. Close the old app first (stop.bat).",
    buttons: ["Choose the old data folder", "Start fresh"],
    defaultId: 0,
    cancelId: 1,
  });
  if (ask !== 0) return true;
  for (;;) {
    const pick = dialog.showOpenDialogSync({ title: "Choose the old \"data\" folder (next to start.bat)", properties: ["openDirectory"] });
    let problem = "You did not choose a folder.";
    if (pick) {
      try {
        copyOldData(pick[0], data);
        dialog.showMessageBoxSync({ type: "info", message: "Your data was copied.", detail: "The old folder was not changed." });
        return true;
      } catch (e) {
        problem = e.message;
      }
    }
    const again = dialog.showMessageBoxSync({ type: "error", message: "Could not bring the data over", detail: problem, buttons: ["Choose again", "Start fresh"], defaultId: 0, cancelId: 1 });
    if (again === 1) return true;
  }
}

async function startServer() {
  const port = await freePort();
  const out = fs.openSync(path.join(data, "server.log"), "a");
  const err = fs.openSync(path.join(data, "server-error.log"), "a");
  server = spawn(process.execPath, [serverJs], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", PORT: String(port), HOSTNAME: "127.0.0.1", NODE_ENV: "production", LOUNGE_DATA_DIR: data },
    stdio: ["ignore", out, err],
    windowsHide: true,
  });
  server.on("exit", (code) => {
    if (quitting) return;
    dialog.showErrorBox("Level 9 Lounge stopped", `The lounge app's engine stopped (code ${code}). The reason is in:\n${path.join(data, "server-error.log")}`);
    app.exit(1);
  });
  const up = await waitForHealth(port, 60_000, () => server.exitCode === null);
  return up ? port : null;
}

function showWindow(port) {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1366, height: 860, minWidth: 1024, minHeight: 640, show: false, backgroundColor: "#0f1115", title: "Level 9 Lounge",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: false, spellcheck: false, autoplayPolicy: "no-user-gesture-required" },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternal(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (isInternal(url, port)) return;
    e.preventDefault();
    if (isAllowedExternal(url)) shell.openExternal(url);
  });
  wc.on("before-input-event", (e, i) => { // no menu bar, so the few keys people expect are added by hand
    if (i.type !== "keyDown") return;
    const ctrl = i.control || i.meta;
    if (i.key === "F5" || (ctrl && i.key.toLowerCase() === "r")) { wc.reload(); e.preventDefault(); }
    else if (i.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (ctrl && (i.key === "+" || i.key === "=")) { wc.setZoomLevel(wc.getZoomLevel() + 0.5); e.preventDefault(); }
    else if (ctrl && i.key === "-") { wc.setZoomLevel(wc.getZoomLevel() - 0.5); e.preventDefault(); }
    else if (ctrl && i.key === "0") { wc.setZoomLevel(0); e.preventDefault(); }
  });
  win.on("closed", () => { win = null; });
  win.once("ready-to-show", () => { if (!SELFTEST) { win.maximize(); win.show(); } });
  return win.loadURL(`http://127.0.0.1:${port}/`).then(() => wc);
}

async function selftest(wc) {
  const result = { ok: false };
  try {
    result.url = wc.getURL();
    result.title = await wc.executeJavaScript("document.title");
    result.hasForm = await wc.executeJavaScript("!!document.querySelector('input')");
    result.audio = await wc.executeJavaScript("new AudioContext().state"); // "running" = alert sounds need no click first
    result.node = process.versions.node;
    result.electron = process.versions.electron;
    result.ok = result.hasForm && /\/(login|setup)$/.test(result.url);
  } catch (e) {
    result.error = String(e);
  }
  if (process.env.LOUNGE_SELFTEST_SHOT) fs.writeFileSync(process.env.LOUNGE_SELFTEST_SHOT, (await wc.capturePage()).toPNG());
  if (process.env.LOUNGE_SELFTEST_OUT) fs.writeFileSync(process.env.LOUNGE_SELFTEST_OUT, JSON.stringify(result));
  quit(result.ok ? 0 : 1);
}

function quit(code = 0) {
  quitting = true;
  if (server && server.exitCode === null) server.kill();
  app.exit(code);
}

app.on("window-all-closed", () => quit(0));
app.on("before-quit", () => { quitting = true; if (server && server.exitCode === null) server.kill(); });

app.whenReady().then(async () => {
  if (!offerImport()) return quit(0);
  const port = await startServer();
  if (!port) {
    dialog.showErrorBox("Level 9 Lounge did not start", `The lounge app's engine did not answer. The reason is in:\n${path.join(data, "server-error.log")}`);
    return quit(1);
  }
  const wc = await showWindow(port);
  if (SELFTEST) await selftest(wc);
});
