import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

// #90: the app Menu closes when keyboard focus moves out of it, so the open
// dropdown can't cover the next control.

const root = fileURLToPath(new URL("..", import.meta.url));
const storageKey = "marketlens:current-analysis:v1";
const mockAuthId = "\0mock-firebase-auth";

const mockFirebase = {
  name: "mock-firebase-auth",
  enforce: "pre",
  resolveId(id) {
    if (id === "firebase/auth" || id.endsWith("/services/firebase") || id === "./firebase") {
      return mockAuthId;
    }
  },
  load(id) {
    if (id !== mockAuthId) return;
    return `
      export const auth = {
        currentUser: { uid: "focus-user", email: "focus-user@example.com", metadata: {}, getIdToken: async () => "t" }
      };
      export const firebaseSetupMessage = "";
      export const isFirebaseSetupError = () => false;
      export function onAuthStateChanged(auth, listener) {
        queueMicrotask(() => { listener(auth.currentUser); window.authReady = true; });
        return () => {};
      }
      export const signOut = async () => {};
      export const signInWithEmailAndPassword = async () => {};
      export const createUserWithEmailAndPassword = async () => {};
      export const updateProfile = async () => {};
    `;
  },
};

const product = {
  title: "Silicone Food Storage Bags",
  category: "270",
  categoryName: "Toys & Games",
  price: 24.99,
  originalPrice: 29.99,
  reviews: 120,
  stars: 4.5,
};
const analysis = {
  product,
  scoredProduct: product,
  prediction: { opportunity_score: 72, probability: 0.2 },
};

let cacheDir;
let server;
let browser;
let baseUrl;

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), "marketlens-menu-focusout-"));
  server = await createServer({
    root,
    cacheDir,
    plugins: [mockFirebase],
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "silent",
  });
  await server.listen();
  baseUrl = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
  await rm(cacheDir, { recursive: true, force: true });
});

async function open(path) {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  await page.route("**/api/**", (route) => route.fulfill({ json: [] }));
  page.on("pageerror", (error) => console.error("Browser error:", error.message));
  await page.addInitScript(
    ({ storageKey, analysis }) => {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ version: 1, userId: "focus-user", analysis })
      );
    },
    { storageKey, analysis }
  );
  await page.goto(baseUrl + path);
  await page.waitForFunction(() => window.authReady);
  await page.waitForLoadState("networkidle");
  return page;
}

// Walks the page with Tab and returns the text boxes whose surroundings
// look the same focused and unfocused.
const menu = (page) => page.locator("#marketlens-menu");

async function openMenu(page) {
  await page.getByRole("button", { name: "Open navigation menu" }).focus();
  await page.keyboard.press("Enter");
  await menu(page).waitFor();
}

// How many of the focused element's corners and centre are covered by
// something else (elementFromPoint), like the issue measured.
function coveredPoints(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const r = el.getBoundingClientRect();
    const points = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]];
    return points.filter(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit && hit !== el && !el.contains(hit);
    }).length;
  });
}

test("Tab past Log Out closes the menu and the next control isn't covered", async () => {
  const page = await open("/product-overview");
  await openMenu(page);
  const items = await menu(page).locator("a, button").count();
  for (let i = 0; i < items; i += 1) await page.keyboard.press("Tab");
  assert.match(await page.evaluate(() => document.activeElement.textContent.trim()), /Log Out/);
  assert.equal(await menu(page).count(), 1, "still open while focus is inside");

  await page.keyboard.press("Tab");
  assert.equal(await menu(page).count(), 0, "closed once focus left");
  assert.equal(await page.getByRole("button", { name: "Open navigation menu" }).getAttribute("aria-expanded"), "false");
  assert.equal(await coveredPoints(page), 0);
  await page.close();
});

test("Shift+Tab out of the menu (back past the toggle) closes it", async () => {
  const page = await open("/product-overview");
  await openMenu(page);
  await page.keyboard.press("Shift+Tab");
  assert.equal(await menu(page).count(), 0);
  await page.close();
});

test("moving between the toggle and the menu items keeps it open", async () => {
  const page = await open("/product-overview");
  await openMenu(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await menu(page).count(), 1);
  await page.close();
});

test("clicking a menu item still works", async () => {
  const page = await open("/product-overview");
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  await menu(page).getByText("Saved Products", { exact: true }).click();
  await page.waitForURL("**/saved-products");
  await page.close();
});
