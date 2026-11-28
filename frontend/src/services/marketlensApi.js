
import { categoryUsesReviews } from "../constants/reviewCategories";
import { ApiError, requestJson } from "./apiClient";
import { auth } from "./firebase";
import { resolveApiBase } from "./apiBase";

// Dev: the Vite proxy path. Production build: VITE_MARKETLENS_API_URL.
const API_BASE_URL = resolveApiBase(
  import.meta.env.VITE_MARKETLENS_API_URL,
  "/api"
);

// ========================================
// BUILD PRODUCT PAYLOAD
// ========================================

function buildProductPayload(product) {
  const payload = {
    title: product.title.trim(),
    price: Number(product.price),
    category: Number(product.category),
  };

  if (product.originalPrice !== "") {
    payload.list_price = Number(product.originalPrice);
  }

  // Sent only as a pair. The API reads a missing value as 0, so reviews
  // alone would reach the full model as "N reviews, 0 stars". Without
  // the pair, the launch-time model scores it as a new product idea. The
  // same goes for categories with no reviews in the scorer's training data.

  if (
    categoryUsesReviews(product.category) &&
    Number.isSafeInteger(product.reviews) &&
    product.reviews > 0 &&
    product.stars >= 1
  ) {
    payload.reviews = product.reviews;
    payload.stars = product.stars;
  }

  return payload;
}

// FastAPI puts the reason in `detail`: a string, or a list of
// validation errors each with a `msg`.
function readDetail(body) {
  if (typeof body.detail === "string") {
    return body.detail;
  }

  if (Array.isArray(body.detail)) {
    return body.detail
      .map((item) => item?.msg)
      .filter(Boolean)
      .join("; ");
  }

  return "";
}

// ========================================
// API REQUEST WITH FIREBASE AUTHENTICATION
// ========================================

// The category list is the only public endpoint used by this service.
// The landing page preview runs locally without scoring API requests.
function isPublic(endpoint) {
  return endpoint === "/categories";
}

// Every other endpoint needs the signed-in user's Firebase ID token;
// requestJson then handles the timeout and error messages.
async function apiRequest(endpoint, options = {}) {
  // A 401 can mean only that the cached token went stale: fetch a fresh
  // one and try once more before telling the user to sign in (#88).
  try {
    return await send(endpoint, options, false);
  } catch (error) {
    if (error?.status !== 401 || isPublic(endpoint)) throw error;
    return send(endpoint, options, true);
  }
}

async function send(endpoint, options, forceRefresh) {
  const headers = new Headers(options.headers);

  if (!isPublic(endpoint)) {
    const user = auth?.currentUser;

    if (!user) {
      throw new ApiError(
        "You must be logged in to use MarketLens.",
        { kind: "auth", retryable: false }
      );
    }

    headers.set(
      "Authorization",
      `Bearer ${await user.getIdToken(forceRefresh)}`
    );
  }

  return requestJson(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
    service: "scoring service",
    readError: readDetail,
  });
}

// ========================================
// JSON REQUEST OPTIONS
// ========================================

function jsonOptions(payload) {
  return {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  };
}

// ========================================
// GET PRODUCT CATEGORIES
// ========================================

export async function getCategories() {
  return apiRequest("/categories");
}

// ========================================
// PREDICT PRODUCT OPPORTUNITY
// ========================================

export async function predictProduct(product) {
  return apiRequest(
    "/predict",
    jsonOptions(buildProductPayload(product))
  );
}

// ========================================
// GET PREDICTION REASONS
// ========================================

export async function getPredictionReasons(product) {
  return apiRequest(
    "/reasons",
    jsonOptions(buildProductPayload(product))
  );
}

// ========================================
// RESCORE PRODUCT
// ========================================

export async function rescoreProduct(product, changes) {
  return apiRequest(
    "/rescore",
    jsonOptions({
      product: buildProductPayload(product),
      changes,
    })
  );
}

// ========================================
// SIMULATE PRODUCT PRICES
// ========================================

export async function simulatePrices(product, prices) {
  if (
    !Array.isArray(prices) ||
    prices.length < 1 ||
    prices.length > 20 ||
    !prices.every(
      (price) =>
        Number.isFinite(price) &&
        price > 0 &&
        price <= 100000
    )
  ) {
    throw new Error(
      "Provide between 1 and 20 valid prices."
    );
  }

  return apiRequest(
    "/what-if",
    jsonOptions({
      product: buildProductPayload(product),
      prices,
    })
  );
}
