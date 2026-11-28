import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

// #92: when sign-in or sign-up fails because of the network, the page says
// so instead of a generic "Unable to sign in".

const root = fileURLToPath(new URL("..", import.meta.url));
const mockAuthId = "\0mock-firebase-auth";

// Signed out; sign-in and sign-up throw the Firebase error code in
// window.__authError.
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
      export const auth = { currentUser: null };
      export const firebaseSetupMessage = "Firebase setup required.";
      export const isFirebaseSetupError = () => false;
      export function onAuthStateChanged(a, listener) {
        queueMicrotask(() => { listener(null); window.authReady = true; });
        return () => {};
      }
      const fail = async () => {
        const error = new Error("mock");
        error.code = window.__authError;
        throw error;
      };
      export const signInWithEmailAndPassword = fail;
      export const createUserWithEmailAndPassword = fail;
      export const signOut = async () => {};
      export const updateProfile = async () => {};
    `;
  },
};

let cacheDir;
let server;
let browser;
let baseUrl;

before(async () => {
  cacheDir = await mkdtemp(join(tmpdir(), "marketlens-auth-errors-"));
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

async function errorShown(path, code, fill) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript((code) => {
    window.__authError = code;
  }, code);
  await page.goto(baseUrl + path);
  await page.waitForFunction(() => window.authReady);
  await fill(page);
  const alert = page.getByRole("alert");
  await alert.waitFor();
  const text = (await alert.textContent()).trim();
  await page.close();
  return text;
}

const signIn = async (page) => {
  await page.locator("#login-email").fill("person@example.com");
  await page.locator("#login-password").fill("secret123");
  await page.getByRole("button", { name: "Sign In" }).click();
};

const signUp = async (page) => {
  await page.locator("#signup-email").fill("person@example.com");
  await page.locator("#signup-password").fill("secret123");
  await page.locator("#signup-confirm-password").fill("secret123");
  await page.locator("button[type=submit]").click();
};

const NETWORK = "Couldn't reach the sign-in service. Check your connection and try again.";

test("login: each Firebase error code gets its message", async () => {
  for (const [code, message] of [
    ["auth/invalid-credential", "Incorrect email or password."],
    ["auth/too-many-requests", "Too many attempts. Please try again later."],
    ["auth/network-request-failed", NETWORK],
    ["auth/internal-error", "Unable to sign in. Please try again."],
  ]) {
    assert.equal(await errorShown("/login", code, signIn), message, code);
  }
});

test("sign-up: each Firebase error code gets its message", async () => {
  for (const [code, message] of [
    ["auth/email-already-in-use", "An account with this email already exists."],
    ["auth/network-request-failed", NETWORK],
    ["auth/internal-error", "Unable to create your account. Please try again."],
  ]) {
    assert.equal(await errorShown("/signup", code, signUp), message, code);
  }
});
