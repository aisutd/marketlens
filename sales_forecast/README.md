# MarketLens

## Description

MarketLens is an AI-powered product intelligence platform for Amazon entrepreneurs. It analyzes demand, competition, pricing, reviews, keywords, profitability, seasonality, and risk to help users evaluate product opportunities and make data-driven launch decisions.

## Planned Technologies

- Python and JavaScript
- React or Streamlit with Plotly
- FastAPI, Pandas, NumPy, and scikit-learn
- NLP, forecasting, recommendation systems, and PostgreSQL or MongoDB

## Docker Setup

Make sure Docker Desktop is installed and running.

```bash
docker compose up -d
docker compose down
docker compose ps
```

This is a generic starter configuration. The team can add project-specific dependencies and startup commands later.

## ML Backend: Financial Metric Prediction

Predicts how an Amazon **U.S.** product will perform financially, so vendors and entrepreneurs can make better investment decisions.
This part of the project covers data preparation, model training and a Python `predict` interface that the web app's API can call.

> **Data note:** the source data is an Amazon India scrape (`amazon.csv`, 1,465 rows) localised to the U.S. market.
> Sales, costs and dates don't exist in the scrape, so they are **simulated** from U.S. Amazon fee schedules and industry
> benchmarks (notebook 03). The predictions are realistic in scale and behaviour, but they aren't real seller data.

### What it predicts

| Use case | Method | Outputs |
|---|---|---|
| **"Should I invest in / launch this product?"** | `predict_launch(ProductInput)` | first 12 and 24 months: units, demand, demand share %, price, revenue, profit, margin %, ROI %; months to break even; chance it never pays back |
| **"How will my product do next month?"** | `predict_next_month(product_id, promo_depth_pct=None)` | units, demand, demand share %, price, revenue, profit, margin %, ROI per unit, cumulative ROI, plus a **demand trend** (increase / decrease vs last month) |
| **"How will my product do this year?"** | `predict_year(product_id, year)` | units, demand, demand share %, price, revenue, profit, margin %, ROI (year and cumulative), plus **demand change vs last year** (% and increase / decrease) |

Every prediction comes with a `plus_minus` (the model's typical error on unseen test data) and a `range`.

**Consistency rules:** each metric has its own model, so the predictor makes related numbers agree:
revenue = units × price and profit = revenue × margin everywhere; units sold never exceed demand;
launch and yearly units come from revenue ÷ price; monthly revenue and profit come from units × price × margin;
24-month totals are at least the 12-month totals; launch ROI is (profit − investment) ÷ investment, so it turns positive
exactly when break-even falls inside that period; monthly and yearly ROI are computed from predicted profit and the product's investment,
and cumulative ROI chains period to period. When last year is only partly observed (history ends Sep 2026), its
full-year forecast is used as "last year". These rules are for consistency and don't always improve accuracy:
on held-out data, monthly revenue, monthly profit and launch units improved, while yearly units (78% to 74%) and yearly margin (88% to 80%) got worse.

**Demand trends** come from the demand forecast compared with the last actual period, not from a separate model:
the monthly increase/decrease is right ~82% of the time; the yearly change is right ~87% on direction and typically ±7 % points.

### Getting the data and models

The data (`amazon.csv`, `data/`) and the trained models (`models/final/`) are not in git. They are kept at the tag
`sales-forecast-data-v1`. Restore them into this folder from the repository root:

```bash
git fetch origin tag sales-forecast-data-v1
git archive sales-forecast-data-v1 models/final data amazon.csv | tar -x -C sales_forecast
```

This writes 58 files (about 184 MB) to `sales_forecast/amazon.csv`, `sales_forecast/data/` and `sales_forecast/models/final/`,
all gitignored. The notebooks (`notebooks/`) and figures and metrics (`reports/`) are not on `main`; they stay at the same tag.

### Quick start

Run these from the `sales_forecast/` folder (`cd sales_forecast`):

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/pip install .            # installs the marketlens package (re-run after changing src/)
.venv/bin/python -m pytest         # 110 tests; those marked `models` skip without models/final and data/
.venv/bin/python scripts/example_predictions.py
```

```python
from marketlens import MarketLensPredictor, ProductInput

predictor = MarketLensPredictor()          # loads models/final (~1 s)

# 1) Launch / investment: a listing, or a new idea benchmarked on a comparable competitor
result = predictor.predict_launch(ProductInput(
    category="Cell Phones & Accessories",  # one of the U.S. categories in data/reference/us_category_assumptions.csv
    price=29.99, list_price=39.99,
    review_count=1200,                     # market traction: ratings on the listing / comparable competitor
    months_on_market=10,                   # how long that listing has been on Amazon
    sub_category="PowerBanks", brand="Ambrane", name="Ambrane 10000mAh power bank",
    # optional: rating, landed_cost, weight_lb, size_tier, launch_month, n_bullets, review_sentiment, ...
))
result["predictions"]["revenue_12m"]
# {'label': 'Revenue, first 12 months', 'value': 443985.11, 'unit': 'USD', 'plus_minus': 139855.31, 'range': [...]}

# 2) Next month for a catalogue product (optionally with a planned discount)
predictor.predict_next_month("B07JW9H4J1")
predictor.predict_next_month("B07JW9H4J1", promo_depth_pct=20)

# 3) Full year
predictor.predict_year("B07JW9H4J1", 2026)
```

All results are plain JSON-serialisable dicts, ready to return from an API endpoint.

The package finds the project folder (the one holding `models/final`) automatically when run from inside it.
Elsewhere, set `MARKETLENS_ROOT=/path/to/MarketLens/sales_forecast`.

### Project structure

```
amazon.csv                      raw scrape (input)
notebooks/                      the full pipeline, run in order
  01_data_cleaning              parse, fix, dedupe, map to U.S. categories, localise prices to USD
  02_eda                        distributions, drivers, correlations
  03_feature_engineering        U.S. FBA economics + simulated monthly history -> all financial targets
  04_model_ready_split          lag features, leakage-safe feature lists, train/test splits
  05_model_training             v1 models (36), early stopping, baselines
  06_model_improvement          v2: fixes, traction inputs, final test, retrain on all data -> models/final
  07_targeted_fixes             v3: break-even, launch demand share, yearly profit
                                (afterwards the two demand-growth models were retired: 34 models deployed)
src/marketlens/                 Python package
  config.py                     paths and constants
  cleaning.py                   notebook 01 as functions (reproduces data/interim exactly)
  economics.py                  U.S. Amazon fees, size tiers, landed cost
  features.py                   feature builders (product input, next month, year)
  models.py                     load bundles, predict in real units (handles composite / delta models)
  predictor.py                  MarketLensPredictor: the API-facing entry point
scripts/
  build_inference_reference.py  rebuilds models/final/inference_reference.json after retraining
  example_predictions.py        prints example outputs
tests/                          pytest suite (cleaning, fees, feature parity with training, predictor)
data/
  final/                        model-ready train/test sets + feature_spec.json + data_dictionary.csv
  reference/                    editable business assumptions: category economics, U.S. retail calendar, market sizes
  interim/, processed/          intermediate outputs of notebooks 01 and 03
models/final/                   34 production models + model_registry.csv + encoders + inference_reference.json
reports/                        figures and metrics (model_metrics*.csv)
```

### Model accuracy (held-out test data)

Scores of the final outputs, after the consistency rules, from models trained without the test data (`reports/metrics/final_output_scores.csv`).
Accuracy = 100 − average % error. R² = how much of the variation is explained (1.0 = perfect).

| Monthly | Acc. | R² | Yearly | Acc. | R² | Launch (12m / 24m) | Acc. | R² |
|---|---|---|---|---|---|---|---|---|
| Units sold | 80% | 0.90 | Units sold | 74% | 0.86 | Units 12m / 24m | 68% / 67% | 0.82 / 0.77 |
| Demand | 82% | 0.92 | Demand | 76% | 0.91 | Demand 12m | 69% | 0.83 |
| Demand share | 86% | 0.99 | Demand share | 78% | 0.98 | Avg monthly demand | 69% | 0.83 |
| Price | 95% | 0.99 | Price | 94% | 0.98 | Price 12m | 89% | 0.95 |
| Revenue | 81% | 0.94 | Revenue | 65% | 0.80 | Revenue 12m / 24m | 69% / 69% | 0.90 / 0.91 |
| Net profit | 80% | 0.95 | Net profit | 78% | 0.95 | Profit 12m / 24m | 68% / 66% | 0.90 / 0.90 |
| Margin | 91% | 0.99 | Margin | 80% | 0.93 | Margin 12m / 24m | 89% / 91% | 0.98 / 0.99 |
| ROI per unit | 90% | 0.99 | ROI (year) | 79% | 0.93 | ROI 12m / 24m | 74% / 75% | 0.89 / 0.90 |
| Cumulative ROI | ~100% | 1.00 | Cumulative ROI | 97% | 1.00 | Demand share 12m | 73% | 0.90 |
| | | | | | | Break-even (≤36m) | 75% | 0.81 |
| | | | | | | Never pays back | 96% | AUC 0.995; precision and recall 93% |

Derived trends, not models: monthly demand direction is right 82% of the time; yearly demand change is right on direction 87% of the time and typically off by 7 points.

How to read these scores:
- All scores are on simulated data, so they don't show real-world accuracy.
- Some fixes were chosen after seeing test results (for example the 36-month break-even cap), so scores may be slightly optimistic.
- Monthly scores use the actual promotions from the test months; the app estimates these unless the seller enters one.
- Launch scores use each product's lifetime review count, which includes reviews from after the first 12 months, so a new idea benchmarked on a competitor will likely do worse.
- `plus_minus` ranges use each model's typical error before the consistency rules, except yearly ROI, whose range follows profit.

### Known limitations

- **Demand growth % models were dropped:** month-to-month and year-to-year swings are mostly random in the data, and the dedicated
  models scored 47% / 39%. Trends are now derived from the (much more accurate) demand forecasts instead.
- **Discounts above about 30%** are beyond what the models saw in training, so those forecasts are unreliable.
- **Break-even** is capped at 36 months. Longer paybacks are shown as "36+ months", and `never_breaks_even` flags non-payers.
- **Launch predictions need market traction:** review count and months on market of the listing, or of a comparable competitor for a new idea.
- Monthly and yearly forecasts work for the 1,351 catalogue products (history up to Sep 2026). New products use `predict_launch`.
- Training is still in the notebooks (05–07); only inference and cleaning are packaged so far.
- `data/final/monthly_train.csv` is 52 MB (GitHub warns above 50 MB, hard limit 100 MB). Consider Git LFS if the data grows.

## FastAPI backend

The forecasting API is served by a FastAPI app on Google Cloud Run.

- Live API: https://marketlens-api-487300511969.us-central1.run.app
- Interactive docs: https://marketlens-api-487300511969.us-central1.run.app/docs

The API wraps `MarketLensPredictor` and `ProductInput` without retraining models or duplicating prediction logic. It serves the committed 34 models and catalogue. Models and history are loaded once per server process during startup; missing required files cause startup to fail. There is no database or frontend to start.

### Install and run

Use Python 3.11 or newer (validated with Python 3.12), from the `sales_forecast/` folder:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install -e '.[api,dev]'
export MARKETLENS_ROOT="$PWD"
export FIREBASE_PROJECT_ID="marketlens-backend"
export MARKETLENS_CORS_ORIGINS="http://localhost:3000,http://localhost:5173"
gcloud auth application-default login
python -m uvicorn marketlens.api.app:app --host 127.0.0.1 --port 8000 --reload
```

Alternatively, `pip install -e '.[api,dev]'` alone installs the library, API, and test dependencies without the optional notebook tools; `requirements.txt` pins the versions tested together. `--reload` is for development. Run from the `sales_forecast/` folder or set `MARKETLENS_ROOT` to its absolute path so the library can find model and data files. Each additional server worker loads its own models and histories.

`MARKETLENS_CORS_ORIGINS` lists the exact frontend origins allowed to call the API from a browser (no wildcard; with none set, browsers are refused). A production frontend calls this API cross-origin, so its origin must be listed here; see "Production build" in `frontend/README.md`.

Open `/docs` on your running server for Swagger UI, `/redoc` for ReDoc, and `/openapi.json` for the schema. For a basic readiness check:

```bash
curl http://localhost:8000/health
```

### Deploy

The live API runs on Google Cloud Run (`us-central1`) from the `Dockerfile` in this folder: one vCPU, 1 GiB of memory, at most two instances, one uvicorn worker, CPU only. The image holds the 34 models in `models/final/` and the data files the predictor reads, so restore them first (see "Getting the data and models"). `.gcloudignore` uploads only what the Dockerfile copies.

From the repository root:

```bash
gcloud run deploy marketlens-api --source sales_forecast --region us-central1 --cpu 1 --memory 1Gi --max-instances 2 --allow-unauthenticated --update-env-vars FIREBASE_PROJECT_ID=FIREBASE_PROJECT_ID,MARKETLENS_CORS_ORIGINS=http://localhost:5173
```

`FIREBASE_PROJECT_ID` is the Firebase project that issues the frontend's tokens. `MARKETLENS_CORS_ORIGINS` lists the browser origins allowed to call the API directly (see "Install and run"); the website's proxy calls it server-side, so it needs no entry there. Cloud Run sets `PORT`, and the container listens on it (8080 by default). Check a deployment with `curl https://marketlens-api-487300511969.us-central1.run.app/health`, which reports the number of loaded models.

To build and run the same image locally (then open http://localhost:8080/docs):

```bash
docker build --platform linux/amd64 -t marketlens-api sales_forecast
docker run --rm -p 8080:8080 marketlens-api
```

### Endpoints

| Method | Path | Purpose / inputs |
|---|---|---|
| GET | `/health` | Startup readiness and loaded model count |
| GET | `/api/v1/categories` | Supported U.S. category names for launch inputs |
| GET | `/api/v1/products?offset=0&limit=100` | Catalogue with `product_id`, `product_name`, `us_category`, `last_month`; includes `total`, `offset`, `limit` (maximum 500) |
| POST | `/api/v1/predictions/launch` | Required: `category`, `price`, `review_count`, `months_on_market`; optional `ProductInput` fields described in `/docs` |
| POST | `/api/v1/predictions/monthly` | Required: `product_id`; optional `promo_depth_pct` (0 ≤ discount < 100), `everyday_price` (>0 USD) |
| POST | `/api/v1/predictions/yearly` | Required: `product_id`; optional `year` (default 2026), `promo_months` (0–12) |

Monthly forecasts predict the month immediately following the product's latest recorded history, currently October 2026; they do not predict an arbitrary requested month. Yearly forecasts require previous-year history for that product; an unsupported year returns 422. Use catalogue IDs for monthly/yearly requests; use launch predictions for new products. `/api/v1/categories` provides valid category strings.

Successful responses have the form `{"data": ...}`. Prediction `data` contains the original library result, including `predictions`, `notes`, unit economics (launch), and demand trends where available. Each applicable metric retains its `label`, `value`, `unit`, `plus_minus`, and `range`; risk metrics have their original fields. The API does not invent uncertainty for metrics that have none.

Errors use `{"error":{"code":"...","message":"...","details":[]}}`: invalid inputs or unsupported category/year return 422, unknown product IDs return 404, and unexpected failures return a generic 500 with details logged on the server. Validation details identify invalid fields. Extra request fields are rejected. Prices and weights must be positive and finite; rating is >0 and ≤5, list price cannot be below selling price, and counts cannot be negative. Review count and months on market may describe a comparable competitor when evaluating a new idea.

### Authentication and frontend integration

The forecasting API uses Firebase Authentication to verify users
before allowing access to protected endpoints.

| Endpoint | Authentication |
|---|---|
| GET `/health` | Public |
| GET `/api/v1/categories` | Public |
| GET `/api/v1/products` | Required |
| POST `/api/v1/predictions/launch` | Required |
| POST `/api/v1/predictions/monthly` | Required |
| POST `/api/v1/predictions/yearly` | Required |

Protected requests must include a valid Firebase ID token in the
`Authorization: Bearer <token>` header.

### Authentication responses

- 401 Unauthorized: Missing, invalid, or expired token.
- 503 Service Unavailable: Authentication infrastructure unavailable.

For local development, configure Application Default Credentials:

```bash
gcloud auth application-default login
```

Set `FIREBASE_PROJECT_ID` to the Firebase project issuing
the frontend's tokens.

Production deployments should use a dedicated Cloud Run service
account. Never commit personal credentials.

The React frontend automatically attaches Firebase ID tokens
through `frontend/src/services/forecastingApi.js`.

CORS permits Content-Type and Authorization headers from
configured frontend origins.

### Rate limiting

The forecasting API uses SlowAPI to enforce per-user
rate limits based on verified Firebase user IDs.

| Endpoint | Rate limit |
|---|---|
| GET `/health` | Unrestricted |
| GET `/api/v1/categories` | Unrestricted |
| GET `/api/v1/products` | 60 requests/minute |
| POST `/api/v1/predictions/launch` | 10 requests/minute |
| POST `/api/v1/predictions/monthly` | 10 requests/minute |
| POST `/api/v1/predictions/yearly` | 10 requests/minute |
| All predictions combined | 200 requests/day |

Each authenticated user has an independent quota.
Limits use rolling time windows.

Requests exceeding a quota receive HTTP 429 with a
Retry-After header, without executing the prediction model.

### Rate limit configuration

| Environment variable | Default |
|---|---|
| MARKETLENS_PRODUCTS_PER_MINUTE | 60 |
| MARKETLENS_PREDICTIONS_PER_MINUTE | 10 |
| MARKETLENS_PREDICTIONS_PER_DAY | 200 |
| MARKETLENS_RATE_LIMIT_STORAGE_URI | memory:// |

### Current limitations

Rate-limit counters are stored in memory and are not shared
across multiple server processes or Cloud Run instances.
Counters reset when the server restarts.

Distributed storage, such as Redis, may be introduced
in the future if production traffic requires it.

Rate limiting for the Product Opportunity Score API and
Try It Live demo is outside the scope of this implementation.

### Rate limit testing

```bash
MARKETLENS_RATE_LIMIT_STORAGE_URI=memory:// python -m pytest tests/test_rate_limit.py -v
```



### Tests and data limitations

From the `sales_forecast/` folder:

```bash
python -m pytest tests/test_auth.py -v
python -m pytest -q                   # existing ML tests plus API tests
python -m pytest tests/test_api.py -q # API contracts with real bundled models
python scripts/example_predictions.py
```

Most tests need the trained models and data, which are gitignored (`models/final`, `data/`). They are marked
`models` and are skipped, with a reason, when those folders are missing, for example on a fresh clone or in CI.
The rest (fee rules, cleaning helpers) run anywhere:

```bash
python -m pytest -m "not models"      # model-free tests only (18), the set CI can run
MARKETLENS_ROOT=/path/to/project python -m pytest   # everything, with models/final and data/ in that folder
```

API tests cover real launch/monthly/yearly results, exact preservation of the library outputs and uncertainty, catalogue pagination, validation, unknown IDs, unsupported years, CORS, startup loading/failures, internal errors, and OpenAPI documentation.

The source scrape is Amazon India data localised to the U.S.; sales, costs, and dates used for financial training were simulated. **All forecasts, including monthly/yearly forecasts, inherit this limitation.** Error ranges describe typical held-out model errors and are not guaranteed confidence intervals. The backend exposes only existing financial prediction capabilities; sentiment analysis, competitor intelligence, recommendations, and other planned platform features have no API implementation yet.

Cleaning is reproducible across machines: products with tied review counts can sort differently on other CPU architectures, so the exact row order behind the committed data is pinned in `data/reference/cleaning_row_order.csv` (guarded by `test_cleaning_is_independent_of_tie_order`).
