 <h1 align="center">MarketLens</h1>

<p align="center">
  Product intelligence and financial forecasting for Amazon sellers.
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#my-contributions">My Contributions</a> ·
  <a href="#features">Features</a> ·
  <a href="#technology">Technology</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#contributing">Contributing</a>
</p>

![MarketLens landing page](docs/screenshots/landing.png)

## Overview

MarketLens helps Amazon sellers evaluate product opportunities before investing in inventory.

The platform combines machine learning, opportunity scoring, and financial forecasting to help users assess product potential, understand market factors, and estimate launch performance.

## My Contributions

MarketLens was developed collaboratively by the AIS team at UT Dallas. This fork highlights my individual contributions to the project, spanning frontend development, product experience, and backend security.

- **Frontend development and UI/UX:** Implemented the React dashboard, redesigned the landing page and navigation, and improved the product discovery and opportunity scoring experience. ([PR #5](https://github.com/aisutd/marketlens/pull/5), [#12](https://github.com/aisutd/marketlens/pull/12), [#16](https://github.com/aisutd/marketlens/pull/16), [#18](https://github.com/aisutd/marketlens/pull/18))
- **Financial forecasting:** Integrated forecasting APIs, developed interactive financial visualizations and 12- and 24-month forecast comparisons, and refined the launch feasibility experience with scenario inputs and forecast disclaimers. ([PR #12](https://github.com/aisutd/marketlens/pull/12), [#15](https://github.com/aisutd/marketlens/pull/15), [#18](https://github.com/aisutd/marketlens/pull/18))
- **Authentication and account features:** Standardized login and registration interfaces, implemented account profiles, and added browser-local saved product analyses. ([PR #55](https://github.com/aisutd/marketlens/pull/55), [#56](https://github.com/aisutd/marketlens/pull/56))
- **Backend security:** Protected forecasting endpoints with server-side Firebase ID token verification, integrated authenticated frontend requests, and implemented per-user API rate limiting. ([PR #64](https://github.com/aisutd/marketlens/pull/64), [#65](https://github.com/aisutd/marketlens/pull/65))
- **Performance and reliability:** Replaced the public ML-powered demo with an interactive client-side preview to eliminate demo scoring API requests. Added accessible yearly forecast error feedback, retry functionality, and regression tests. ([PR #67](https://github.com/aisutd/marketlens/pull/67), [#105](https://github.com/aisutd/marketlens/pull/105))

**Contribution history:** [My commits](https://github.com/aisutd/marketlens/commits/main/?author=arthurholobaugh) · [My pull requests](https://github.com/aisutd/marketlens/pulls?q=is%3Apr+author%3Aarthurholobaugh) · [Original AIS repository](https://github.com/aisutd/marketlens)

## Features

### Product Opportunity Scoring

Evaluate product ideas with an opportunity score from 0 to 100, compared against other products in the same category.

MarketLens highlights factors that contribute positively or negatively to a product's score, helping users understand the evaluation.

<p align="center">
  <img src="docs/screenshots/opportunity-score.png" width="85%" alt="MarketLens product opportunity scoring">
</p>

### Financial Forecasting

Estimate potential revenue, profit, margins, ROI, and break-even performance before launching a product.

Explore launch forecasts and compare financial projections across 12-month and 24-month periods.

<p align="center">
  <img src="docs/screenshots/forecasting.png" width="85%" alt="MarketLens financial forecasting">
</p>

### Other Features

- **Product Discovery** — Browse supported products and explore potential opportunities.
- **Score Explanations** — Understand the product characteristics influencing an opportunity score.
- **Launch Feasibility** — Evaluate estimated financial performance and launch considerations.
- **Monthly and Yearly Forecasts** — Explore financial predictions for supported catalogue products.
- **User Authentication** — Create an account and sign in with Firebase Authentication.

## Technology

| Component | Technologies |
| --- | --- |
| Frontend | React, JavaScript, Vite, Tailwind CSS |
| UI | React Router, Recharts, Lucide React, Motion |
| Authentication | Firebase Authentication |
| Backend | Python, FastAPI |
| Machine Learning | XGBoost, scikit-learn, Pandas, NumPy |
| Model Serving | ONNX Runtime, Google Cloud Run |

## Getting Started

### Prerequisites

- Git
- Node.js and npm
- Python for local backend development

### Installation

Clone the repository.

```bash
git clone https://github.com/aisutd/marketlens.git
cd marketlens
```

Install the frontend dependencies.

```bash
cd frontend
npm install
```

### Environment Configuration

Copy the example environment file.

```bash
cp .env.example .env.local
```

To enable account features, configure Firebase Authentication using the environment variables described in the [frontend documentation](frontend/README.md).

The landing page and anonymous demo can run without Firebase configuration. Account features require a configured Firebase project.

### Running the Frontend

From the `frontend/` directory:

```bash
npm run dev
```

Open the local URL displayed in your terminal, typically `http://localhost:5173`.

The frontend uses a Vite development proxy to communicate with the backend services. Backend-dependent functionality requires the corresponding services to be available.

For additional configuration, see the [frontend development guide](frontend/README.md).

## Backend Services

MarketLens uses two separate FastAPI services for product evaluation and financial forecasting.

### Product Success API

The product success model evaluates product ideas using an XGBoost classifier and generates opportunity scores with explanations.

The scoring API is deployed on Google Cloud Run.

- [API Documentation](https://marketlens-api-643561615020.us-central1.run.app/docs)
- [Product Success Developer Guide](product_success/README.md)

Local development requires the appropriate Python dependencies, model artifacts, and authentication configuration for protected endpoints.

### Sales Forecasting API

The sales forecasting service provides launch, monthly, and yearly financial predictions for supported products.

Predictions include estimated sales, revenue, profit, margins, ROI, and break-even performance.

- [Sales Forecasting Developer Guide](sales_forecast/README.md)

The service runs locally on port `8000` by default. Follow its developer guide to configure dependencies, restore model files, and start the API.

**Data limitations:** Financial forecasting models were trained using simulated sales, cost, and historical data derived from an Amazon product dataset. Reported error ranges are based on held-out model evaluations and are not guaranteed confidence intervals. Real-world forecasting accuracy has not been established.

## Project Structure

```text
marketlens/
├── docs/
│   └── screenshots/
│       ├── landing.png
│       ├── opportunity-score.png
│       └── forecasting.png
├── frontend/
├── product_success/
├── sales_forecast/
├── Dockerfile
├── docker-compose.yml
└── README.md
```

| Directory | Description |
| --- | --- |
| [`frontend/`](frontend/README.md) | React web application, authentication, and user interface |
| [`product_success/`](product_success/README.md) | Opportunity scoring model and FastAPI service |
| [`sales_forecast/`](sales_forecast/README.md) | Financial forecasting models and FastAPI service |
| `docs/screenshots/` | Screenshots used in this README |

Each component maintains its own documentation, dependencies, and development instructions.

## Development

### Frontend

From the `frontend/` directory:

```bash
npm run lint
npm run build
npm run check:categories
npm run check:score-factors
npm run test:price-history
```

### Product Success

From the repository root, with the appropriate Python dependencies installed:

```bash
pytest product_success/api/tests
```

See the [Product Success README](product_success/README.md) for additional setup and testing instructions.

### Sales Forecasting

From the `sales_forecast/` directory:

```bash
python -m pytest -q
```

See the [Sales Forecasting README](sales_forecast/README.md) for model tests, API tests, and example predictions.

### Docker

The root `Dockerfile` builds the website into a single image and serves it with `vite preview` on port `8080` (or `$PORT` when set). `vite preview` reuses the proxy in [`frontend/vite.config.js`](frontend/vite.config.js), so `/api` and `/api/forecasting` are forwarded to the two live Cloud Run APIs just as they are in `npm run dev`. The image contains no model files and runs neither API itself. See [AIM submission build](#aim-submission-build) for the steps.

`product_success/Dockerfile` and `sales_forecast/Dockerfile` build the two APIs, but they don't build from a fresh clone: they need model files that are not in git. Restore those first, as each component's README describes.

The root `docker-compose.yml` is a placeholder development container. It does not start the frontend or either backend API.

## AIM submission build

From the repository root:

1. Add the Firebase web config, which Vite reads at build time:

   ```bash
   cp frontend/.env.example frontend/.env.local
   ```

   Fill in the six `VITE_FIREBASE_*` values. Leave `VITE_MARKETLENS_API_URL` and `VITE_FORECASTING_API_URL` unset, so the app calls `/api` and the proxy forwards those calls. The image also builds without this file, but then sign-in is unavailable, and scoring and forecasting need a signed-in user.

2. Build and run the image:

   ```bash
   docker build -t marketlens .
   docker run --rm -p 8080:8080 marketlens
   ```

   Open `http://localhost:8080`. To listen on another port, set `PORT`, for example `docker run --rm -e PORT=9000 -p 9000:9000 marketlens`.

The container needs outbound internet access to reach the two APIs:

- Scoring: `https://marketlens-api-643561615020.us-central1.run.app/`
- Forecasting: `https://marketlens-api-487300511969.us-central1.run.app/`

When the image is deployed under a domain other than `localhost`, add that domain to the Firebase project's **Authentication → Settings → Authorized domains**, or sign-in will fail.
