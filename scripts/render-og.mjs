// Renders scripts/og.html to site/og.png, the 1200x630 social image.
// Needs an installed Chrome and network access for the web fonts.
// Set CHROME_PATH if Chrome is not in a usual place.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const profile = mkdtempSync(path.join(tmpdir(), "botfile-og-"));

try {
  execFileSync(findChrome(), [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    "--window-size=1200,630",
    "--virtual-time-budget=10000",
    `--user-data-dir=${profile}`,
    `--screenshot=${path.join(root, "site", "og.png")}`,
    pathToFileURL(path.join(root, "scripts", "og.html")).href,
  ], { stdio: "inherit" });
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  const found = candidates.find((file) => file && existsSync(file));
  if (!found) throw new Error("Chrome was not found. Set CHROME_PATH to its executable.");
  return found;
}
