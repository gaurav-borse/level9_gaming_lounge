import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { copyOldData, dataFolder, freePort, isAllowedExternal, isInternal, waitForHealth } from "../desktop/lib.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "desk-"));

test("only WhatsApp message links and phone-call links may leave the app", () => {
  assert.equal(isAllowedExternal("https://wa.me/919876543210?text=Hello%20there"), true);
  assert.equal(isAllowedExternal("tel:+919876543210"), true);
  assert.equal(isAllowedExternal("http://wa.me/919876543210"), false, "not plain http");
  assert.equal(isAllowedExternal("https://wa.me.evil.example/1"), false, "not a look-alike host");
  assert.equal(isAllowedExternal("https://evilwa.me/1"), false, "not a host that merely ends the same way");
  assert.equal(isAllowedExternal("https://example.com/"), false);
  assert.equal(isAllowedExternal("file:///C:/Windows/System32/calc.exe"), false);
  assert.equal(isAllowedExternal("javascript:alert(1)"), false);
  assert.equal(isAllowedExternal("not a url"), false);
});

test("the window stays on the lounge app's own address and port", () => {
  assert.equal(isInternal("http://127.0.0.1:5123/bills?x=1", 5123), true);
  assert.equal(isInternal("http://127.0.0.1:5124/", 5123), false, "another port");
  assert.equal(isInternal("http://localhost:5123/", 5123), false, "another name for it");
  assert.equal(isInternal("https://127.0.0.1:5123/", 5123), false, "another scheme");
  assert.equal(isInternal("http://127.0.0.1:5123.evil.example/", 5123), false);
  assert.equal(isInternal("???", 5123), false);
});

test("the data folder sits under the local app data folder, outside the install folder", () => {
  assert.equal(dataFolder(path.join("C:", "Users", "x", "AppData", "Local")), path.join("C:", "Users", "x", "AppData", "Local", "Level 9 Lounge", "data"));
});

test("freePort gives a port nobody is using, and waitForHealth sees a server come up, or gives up", async () => {
  const port = await freePort();
  assert.ok(port > 1024 && port < 65536);
  assert.equal(await waitForHealth(port, 400), false, "nothing is listening: gives up after the time");
  const t0 = Date.now();
  assert.equal(await waitForHealth(port, 5000, () => false), false);
  assert.ok(Date.now() - t0 < 1000, "stops at once when the server has died, not after the full wait");
  const http = await import("node:http");
  const srv = http.createServer((req, res) => { res.statusCode = req.url === "/api/health" ? 200 : 404; res.end("ok"); });
  await new Promise<void>((r) => srv.listen(port, "127.0.0.1", r));
  try {
    assert.equal(await waitForHealth(port, 3000), true);
    await assert.rejects(new Promise<void>((_, rej) => { const s = net.createServer(); s.once("error", rej); s.listen(port, "127.0.0.1", () => s.close()); }), "the port is really taken");
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

function oldFolder(dir: string) {
  fs.mkdirSync(path.join(dir, "uploads"), { recursive: true });
  fs.mkdirSync(path.join(dir, "backups"), { recursive: true });
  fs.mkdirSync(path.join(dir, "chrome-profile"), { recursive: true });
  fs.writeFileSync(path.join(dir, "lounge.db"), "DB");
  fs.writeFileSync(path.join(dir, "lounge.db-wal"), "WAL");
  fs.writeFileSync(path.join(dir, "auth-secret"), "SECRET");
  fs.writeFileSync(path.join(dir, "uploads", "logo-0123456789abcdef.png"), "PNG");
  fs.writeFileSync(path.join(dir, "backups", "lounge-20261001-100000.db"), "BK");
  fs.writeFileSync(path.join(dir, "chrome-profile", "Cookies"), "COOKIES");
  fs.writeFileSync(path.join(dir, "server.log"), "LOG");
}

test("importing the old data brings the database, logins secret, pictures and backups, and nothing else", () => {
  const root = tmp();
  try {
    const from = path.join(root, "old");
    const to = path.join(root, "new", "data");
    oldFolder(from);
    copyOldData(from, to);
    assert.deepEqual(fs.readdirSync(to).sort(), ["auth-secret", "backups", "lounge.db", "lounge.db-wal", "uploads"]);
    assert.equal(fs.readFileSync(path.join(to, "lounge.db"), "utf8"), "DB");
    assert.equal(fs.readFileSync(path.join(to, "lounge.db-wal"), "utf8"), "WAL");
    assert.equal(fs.readFileSync(path.join(to, "uploads", "logo-0123456789abcdef.png"), "utf8"), "PNG");
    assert.ok(fs.existsSync(path.join(from, "lounge.db")), "the old folder is left as it was");
    assert.equal(fs.existsSync(`${to}.importing`), false, "no side folder left behind");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("importing refuses a folder with no database and never writes over existing data", () => {
  const root = tmp();
  try {
    const empty = path.join(root, "empty");
    fs.mkdirSync(empty);
    const to = path.join(root, "data");
    assert.throws(() => copyOldData(empty, to), /no lounge\.db/);
    assert.equal(fs.existsSync(to), false, "nothing was created");
    const from = path.join(root, "old");
    oldFolder(from);
    fs.mkdirSync(to);
    fs.writeFileSync(path.join(to, "lounge.db"), "NEW DATA");
    assert.throws(() => copyOldData(from, to), /already data here/);
    assert.equal(fs.readFileSync(path.join(to, "lounge.db"), "utf8"), "NEW DATA");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
