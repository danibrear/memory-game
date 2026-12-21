/**
 * Renders the favicon, home screen icons and link preview image into public/.
 *
 *   npm run share-assets
 *
 * Everything is drawn from code (the logo below, the game tiles from
 * app/gameCatalog.ts), so rerun this after adding a game or changing the logo.
 * Needs Google Chrome. Set CHROME_PATH if it isn't in the usual place.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { GAMES } from "../../app/gameCatalog.ts";

const PUBLIC = join(import.meta.dirname, "../../public");

// ─── Icon ─────────────────────────────────────────────────────────────────────

/** The controller from app/components/Logo.tsx, tidied up to hold at large sizes. */
const CONTROLLER = `
  <rect x="10" y="22" width="44" height="22" rx="11" fill="#fff"/>
  <rect x="10" y="28" width="14" height="18" rx="6.5" fill="#fff"/>
  <rect x="40" y="28" width="14" height="18" rx="6.5" fill="#fff"/>
  <rect x="16" y="30" width="10" height="4" rx="2" fill="#6366f1"/>
  <rect x="19" y="27" width="4" height="10" rx="2" fill="#6366f1"/>
  <circle cx="43" cy="27" r="2.2" fill="#f87171"/>
  <circle cx="50" cy="33" r="2.2" fill="#4ade80"/>
  <circle cx="36" cy="33" r="2.2" fill="#60a5fa"/>
  <circle cx="43" cy="39" r="2.2" fill="#facc15"/>
  <rect x="27.4" y="30.5" width="2.6" height="3" rx="1.3" fill="#6366f1" opacity="0.5"/>
  <rect x="30.8" y="30.5" width="2.6" height="3" rx="1.3" fill="#6366f1" opacity="0.5"/>`;

/**
 * @param radius Corner radius. Phones cut their own corners, so only the
 *   browser tab icons are rounded here.
 * @param width How much of the tile the controller fills. Android may crop a
 *   "maskable" icon down to its middle 80%, so that one is drawn smaller.
 */
function iconSvg({ radius = 0, width = 0.74 } = {}) {
  const scale = (width * 64) / 44;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#a78bfa"/>
      <stop offset="1" stop-color="#f472b6"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="${radius}" fill="url(#bg)"/>
  <g transform="translate(32 32) scale(${scale.toFixed(4)}) translate(-32 -34)">${CONTROLLER}
  </g>
</svg>
`;
}

const TAB_ICON = iconSvg({ radius: 14, width: 0.8 });
const APP_ICON = iconSvg();
const MASKABLE_ICON = iconSvg({ width: 0.58 });

// ─── Link preview ─────────────────────────────────────────────────────────────

const TILE = 128;
const GAP = 22;

function gameTile(game, index) {
  const [w, h, , , path] = game.icon.icon;
  const col = index % 4;
  const row = Math.floor(index / 4);
  const scale = (TILE * 0.46) / Math.max(w, h);
  return `
    <g transform="translate(${col * (TILE + GAP)} ${row * (TILE + GAP)})">
      <linearGradient id="g${index}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${game.colors.from}"/>
        <stop offset="1" stop-color="${game.colors.to}"/>
      </linearGradient>
      <rect y="7" width="${TILE}" height="${TILE}" rx="34" fill="#000" opacity="0.28"/>
      <rect width="${TILE}" height="${TILE}" rx="34" fill="url(#g${index})"/>
      <rect width="${TILE}" height="${TILE}" rx="34" fill="url(#gloss)"/>
      <g transform="translate(${TILE / 2} ${TILE / 2}) scale(${scale}) translate(${-w / 2} ${-h / 2})">
        <path d="${[path].flat().join(" ")}" fill="#fff"/>
      </g>
    </g>`;
}

function previewSvg() {
  const font = readFileSync(join(import.meta.dirname, "fredoka.woff2")).toString("base64");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <defs>
    <style>
      @font-face { font-family: Fredoka; font-weight: 300 700; src: url(data:font/woff2;base64,${font}); }
      text { font-family: Fredoka; }
    </style>
    <linearGradient id="page" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c1445"/>
      <stop offset="0.55" stop-color="#33195f"/>
      <stop offset="1" stop-color="#5a1c58"/>
    </linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#a78bfa"/>
      <stop offset="1" stop-color="#f472b6"/>
    </linearGradient>
    <linearGradient id="word" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#fde047"/>
      <stop offset="0.45" stop-color="#fb923c"/>
      <stop offset="1" stop-color="#f472b6"/>
    </linearGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity="0.28"/>
      <stop offset="0.5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#page)"/>
  <g transform="translate(655 78) rotate(-7 290 215)">${GAMES.slice(0, 12).map(gameTile).join("")}
  </g>
  <g transform="translate(72 96) scale(1.75)">
    <rect width="64" height="64" rx="14" fill="url(#bg)"/>${CONTROLLER}
  </g>
  <text x="70" y="316" font-size="104" font-weight="700" fill="#fff">DaniB’s</text>
  <text x="70" y="418" font-size="104" font-weight="700" fill="url(#word)">Games</text>
  <text x="72" y="486" font-size="35" font-weight="500" fill="#fff">Free games for the whole family</text>
  <text x="72" y="536" font-size="28" font-weight="500" fill="#d4c8f2">No ads, no sign-up</text>
</svg>`;
}

// ─── Rendering ────────────────────────────────────────────────────────────────

/** Draws each SVG at its exact pixel size in headless Chrome. */
function render(jobs) {
  const chrome = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((path) => path && existsSync(path));
  if (!chrome) throw new Error("Google Chrome not found. Set CHROME_PATH to run this.");

  const dir = mkdtempSync(join(tmpdir(), "share-assets-"));
  try {
    const page = join(dir, "page.html");
    const payload = jobs.map(({ svg, w, h, type = "image/png" }) => ({
      src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      w,
      h,
      type,
    }));
    writeFileSync(
      page,
      `<!doctype html><pre id="out"></pre><script>
      const load = (src, w, h) => new Promise((ok, no) => {
        const img = new Image(w, h);
        img.onload = () => ok(img); img.onerror = no; img.src = src;
      });
      (async () => {
        const out = [];
        for (const { src, w, h, type } of ${JSON.stringify(payload)}) {
          const img = await load(src, w, h);
          const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          out.push(canvas.toDataURL(type, 0.9).split(",")[1]);
        }
        document.getElementById("out").textContent = "IMAGES:" + out.join("|") + ":END";
      })();
      </script>`,
    );
    const html = execFileSync(
      chrome,
      [
        "--headless=new",
        "--disable-gpu",
        ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
        `--user-data-dir=${join(dir, "profile")}`,
        "--virtual-time-budget=20000",
        "--dump-dom",
        pathToFileURL(page).href,
      ],
      { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] },
    ).toString();
    const found = html.match(/IMAGES:([^:<"]+):END/);
    if (!found) throw new Error("Chrome did not finish drawing the images.");
    return found[1].split("|").map((data) => Buffer.from(data, "base64"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Packs PNGs into one .ico file. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.png)]);
}

const ICO_SIZES = [16, 32, 48];
const FILES = [
  { name: "favicon-96x96.png", svg: TAB_ICON, w: 96, h: 96 },
  { name: "apple-touch-icon.png", svg: APP_ICON, w: 180, h: 180 },
  { name: "web-app-manifest-192x192.png", svg: APP_ICON, w: 192, h: 192 },
  { name: "web-app-manifest-512x512.png", svg: APP_ICON, w: 512, h: 512 },
  { name: "web-app-manifest-maskable-192x192.png", svg: MASKABLE_ICON, w: 192, h: 192 },
  { name: "web-app-manifest-maskable-512x512.png", svg: MASKABLE_ICON, w: 512, h: 512 },
  // JPEG, because some chat apps skip preview images over a few hundred KB.
  { name: "og-image.jpg", svg: previewSvg(), w: 1200, h: 630, type: "image/jpeg" },
];

const images = render([...FILES, ...ICO_SIZES.map((size) => ({ svg: TAB_ICON, w: size, h: size }))]);
const save = (name, data) => {
  writeFileSync(join(PUBLIC, name), data);
  console.log(`public/${name}  ${(data.length / 1024).toFixed(1)} KB`);
};

save("favicon.svg", TAB_ICON);
FILES.forEach(({ name }, i) => save(name, images[i]));
save("favicon.ico", ico(ICO_SIZES.map((size, i) => ({ size, png: images[FILES.length + i] }))));
