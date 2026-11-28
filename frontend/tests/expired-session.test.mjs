import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

// #88: when the API rejects the sign-in token (401), every page says the
// session expired and offers "Sign in again" (back to the same page), never
// a Try again that would fail the same way. A stale token is refreshed once
// before that.

const root = fileURLToPath(new URL("..", import.meta.url));
const storageKey = "marketlens:current-analysis:v1";
const mockAuthId = "\0mock-firebase-auth";

// Signed in. getIdToken records whether a fresh token was forced.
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
      window.__tokenCalls = [];
      const user = {
        uid: "session-user", email: "session-user@example.com", metadata: {},
        getIdToken: async (force) => { window.__tokenCalls.push(Boolean(force)); return force ? "fresh" : "stale"; },
      };
      export const auth = { currentUser: user };
      export const firebaseSetupMessage = "";
      export const isFirebaseSetupError = () => false;
      let listeners = [];
      export function onAuthStateChanged(a, listener) {
        listeners.push(listener);
        queueMicrotask(() => { listener(user); window.authReady = true; });
        return () => { listeners = listeners.filter((l) => l !== listener); };
      }
      export const signInWithEmailAndPassword = async () => { listeners.forEach((l) => l(user)); return { user }; };
      export const createUserWithEmailAndPassword = async () => ({ user });
      export const signOut = async () => {};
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

const EXPIRED = "Your session has expired. Sign in again to continue.";
const unauthorized = { status: 401, json: { detail: "Invalid token" } };

let cacheDir;
let server;
let browser;
let baseUrl;

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), "marketlens-expired-session-"));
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

// `api` maps an endpoint to a function (request) => response. Requests
// are recorded with their Authorization header.
async function open(path, api = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const requests = [];
  await page.route("**/api/**", async (route) => {
    const endpoint = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    const authorization = route.request().headers().authorization ?? null;
    requests.push({ endpoint, authorization });
    const respond = api[endpoint];
    const { status = 200, json = [] } = respond ? respond({ authorization }) : {};
    await route.fulfill({ status, json }).catch(() => {});
  });
  await page.addInitScript(
    ({ storageKey, analysis }) => {
      localStorage.setItem(storageKey, JSON.stringify({ version: 1, userId: "session-user", analysis }));
    },
    { storageKey, analysis }
  );
  await page.goto(baseUrl + path);
  await page.waitForFunction(() => window.authReady);
  await page.waitForLoadState("networkidle");
  return { page, requests };
}

const categories = () => ({ json: [{ id: "270", name: "Toys & Games" }] });

async function analyze(page) {
  await page.locator("#field-details-title").fill("Silicone Food Storage Bags");
  await page.locator("#field-details-category").selectOption("270");
  await page.locator("#field-details-price").fill("24.99");
  await page.getByRole("button", { name: "Analyze opportunity" }).click();
}

test("Discover: a 401 says the session expired, offers Sign in again and no Try again", async () => {
  const { page, requests } = await open("/discover", { "/categories": categories, "/predict": () => unauthorized });
  await analyze(page);
  const alert = page.getByRole("alert").filter({ hasText: "Unable to complete analysis" });
  await alert.waitFor();
  const text = await alert.textContent();
  assert.match(text, new RegExp(EXPIRED.replace(/\./g, "\\.")));
  assert.doesNotMatch(text, /Invalid token/);
  assert.equal(await alert.getByRole("link", { name: "Sign in again" }).count(), 1);
  assert.equal(await alert.getByRole("button", { name: "Try again" }).count(), 0);

  // The stale token was replaced with a fresh one once before giving up.
  const predicts = requests.filter((r) => r.endpoint === "/predict").map((r) => r.authorization);
  assert.deepEqual(predicts, ["Bearer stale", "Bearer fresh"]);
  await page.close();
});

test("Overview findings: a 401 gives Sign in again instead of Try again", async () => {
  const { page } = await open("/product-overview", { "/reasons": () => unauthorized });
  const alert = page.getByRole("alert").filter({ hasText: EXPIRED });
  await alert.waitFor();
  assert.equal(await alert.getByRole("link", { name: "Sign in again" }).count(), 1);
  assert.equal(await alert.getByRole("button", { name: "Try again" }).count(), 0);
  await page.close();
});

test("Score details: a 401 gives Sign in again instead of Try again", async () => {
  const { page } = await open("/score-details", { "/reasons": () => unauthorized });
  const alert = page.getByRole("alert").filter({ hasText: EXPIRED });
  await alert.waitFor();
  assert.equal(await alert.getByRole("link", { name: "Sign in again" }).count(), 1);
  assert.equal(await alert.getByRole("button", { name: "Try again" }).count(), 0);
  await page.close();
});

test("a stale token that a refresh fixes shows no error at all", async () => {
  const reasons = { json: { reasons_up: [], reasons_down: [] } };
  const { page } = await open("/product-overview", {
    "/reasons": ({ authorization }) => (authorization === "Bearer fresh" ? reasons : unauthorized),
  });
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole("alert").count(), 0);
  await page.close();
});

test("Sign in again opens the login form and returns to the page with the analysis kept", async () => {
  const { page } = await open("/product-overview", { "/reasons": () => unauthorized });
  await page.getByRole("link", { name: "Sign in again" }).click();
  await page.waitForURL("**/login");
  await page.locator("#login-email").fill("session-user@example.com");
  await page.locator("#login-password").fill("secret123");
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL("**/product-overview");
  // The saved analysis is still there.
  await page.getByText("Silicone Food Storage Bags").first().waitFor({ timeout: 5000 });
  assert.equal(new URL(page.url()).pathname, "/product-overview");
  await page.close();
});

test("signed-in users who open /login directly are still sent on", async () => {
  const { page } = await open("/login");
  await page.waitForURL("**/discover");
  await page.close();
});

test("other errors are unchanged: 422 shows the server's message, 500 offers Try again", async () => {
  {
    const { page } = await open("/discover", {
      "/categories": categories,
      "/predict": () => ({ status: 422, json: { detail: "Input should be greater than 0" } }),
    });
    await analyze(page);
    const alert = page.getByRole("alert").filter({ hasText: "Unable to complete analysis" });
    await alert.waitFor();
    assert.match(await alert.textContent(), /Input should be greater than 0/);
    assert.equal(await alert.getByRole("link", { name: "Sign in again" }).count(), 0);
    await page.close();
  }
  {
    const { page } = await open("/product-overview", { "/reasons": () => ({ status: 500, json: {} }) });
    const alert = page.getByRole("alert").filter({ hasText: "We couldn't load your product findings" });
    await alert.waitFor();
    assert.equal(await alert.getByRole("button", { name: "Try again" }).count(), 1);
    await page.close();
  }
});
