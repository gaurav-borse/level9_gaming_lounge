// Copies the built app (Next's standalone output + static files + public) into a folder that can be shipped.
// Used by the .exe build. Never copies the developer's own data/ or release/ folders, whatever Next's file tracer decided to pull in.
import fs from "node:fs";
import path from "node:path";

export function stageApp(root, appDir) {
  const standalone = path.join(root, ".next", "standalone");
  fs.rmSync(appDir, { recursive: true, force: true });
  fs.mkdirSync(appDir, { recursive: true });
  const isLocal = (src) => ["data", "release", "desktop"].includes(path.relative(standalone, src).split(path.sep)[0]);
  fs.cpSync(standalone, appDir, { recursive: true, filter: (src) => !isLocal(src) });
  fs.cpSync(path.join(root, ".next", "static"), path.join(appDir, ".next", "static"), { recursive: true });
  fs.cpSync(path.join(root, "public"), path.join(appDir, "public"), { recursive: true });
  for (const leaked of ["data", "release", "desktop"]) {
    if (fs.existsSync(path.join(appDir, leaked))) throw new Error(`${appDir}/${leaked} must not exist. Refusing to ship local data.`);
  }
}
