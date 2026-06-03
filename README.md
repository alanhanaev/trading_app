# TradeApp

Automated cryptocurrency trading bot built with **NestJS** and **TypeScript**. It connects to **Binance** (Spot, USDT-M, and COIN-M futures), persists strategy state in **MongoDB**, and sends trade alerts via **Telegram**. Strategies are enabled and configured through environment variables—no code changes required to turn a strategy on or off.

> **Disclaimer:** Educational and portfolio project only—not financial advice. Use [Binance testnet](https://testnet.binance.vision/) and paper trading before risking real funds.

## Features

- **Binance integration** — Spot, USDT-M futures, and COIN-M futures APIs with rate limiting
- **Pluggable strategies** (configured via JSON in `.env`):
  - **Spot PBM** — spot market strategy
  - **USDT-M MACD** — futures MACD-based strategy
  - **COIN-M PBM** — coin-margined futures PBM strategy
  - **USDT-M Cross Bollinger Bands** — websocket-driven entries with TP/SL management
  - **HHLL (USDT-M)** — higher-high / lower-low futures strategy with MongoDB persistence
- **Scheduled tasks** — `@nestjs/schedule` cron jobs (active only when `NODE_ENV=production`)
- **Telegram notifications** — optional bot for trade and system messages
- **Health checks** — `GET /health-check` (MongoDB ping via Terminus)
- **Dev UI** — static chart page at `/` when not in production (`GET /api/chart-data`)

## Tech stack

NestJS 11 · TypeScript · MongoDB (Mongoose) · Binance API · Telegraf · Jest · Docker

## Prerequisites

- **Node.js** ≥ 20
- **Yarn** 4 (`corepack enable`)
- **MongoDB** (local or remote)
- **Binance API keys** (testnet recommended for development)
- **Telegram bot** (optional)

## Getting started

### 1. Clone and install

```bash
git clone <your-repo-url>
cd tradeapp
corepack enable
yarn install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

| Variable | Required | Description |
|----------|----------|-------------|
| `MONGO` | Yes | MongoDB URI, e.g. `mongodb://localhost:27017/tradeapp` |
| `BINANCE_API_KEY` / `BINANCE_API_SECRET` | For live trading | Binance API credentials |
| `NODE_ENV` | Recommended | `development` locally; `production` enables cron-based trading |
| `PORT` | No | HTTP port (default `3000`) |
| `STRATEGY_*` | No | Single-line JSON per strategy; leave empty to disable |
| `TG_*` | No | Telegram bot settings |

See `.env.example` for strategy JSON examples.

### 3. Start MongoDB

Use an existing MongoDB instance, or run one in Docker:

```bash
docker run -d --name tradeapp-mongo -p 27017:27017 mongo:7
```

### 4. Run the application

**Development** (hot reload, static chart UI, crons disabled):

```bash
yarn start:dev
```

**Alternate env file** (e.g. `.env.local`):

```bash
yarn start:local
```

**Production** (compiled build; set `NODE_ENV=production` to enable crons):

```bash
yarn build
yarn start:production
```

Or run the built output directly:

```bash
NODE_ENV=production node dist/src/main.js
```

**Endpoints**

| URL | Description |
|-----|-------------|
| http://localhost:3000/ | Chart UI (non-production only) |
| http://localhost:3000/health-check | Health check (includes MongoDB) |
| http://localhost:3000/health-check/hello | Simple hello endpoint |

> Cron jobs in `strategies.tasks.ts` only run when `NODE_ENV` is exactly `production`. The default fallback in config is `prod`, which does **not** enable crons—set `NODE_ENV=production` explicitly for live scheduled trading.

## Scripts

| Command | Description |
|---------|-------------|
| `yarn start:dev` | Dev server with watch mode |
| `yarn start:local` | Start with `.env.local` |
| `yarn start:production` | Start with `.env.production` |
| `yarn build` | Compile to `dist/` |
| `yarn lint` | ESLint |
| `yarn test` | Unit tests (Jest) |
| `yarn test:e2e` | End-to-end tests |
| `docker compose run --rm ci` | CI: build and test in Docker |

## Docker

**CI:**

```bash
docker compose run --rm ci
```

**Production image:**

```bash
docker build --target production -t tradeapp .
docker run -p 3000:3000 --env-file .env tradeapp
```

The `mongo` service in `docker-compose.yml` is optional for the current CI pipeline (build + test only). For local development, point `MONGO` in `.env` at your host MongoDB (e.g. `mongodb://localhost:27017/tradeapp`).

## Project structure

```
src/
├── config.ts                 # Environment-based configuration
├── modules/
│   ├── binance/              # Binance Spot / USDM / COINM clients
│   ├── db/                   # Mongoose schemas and services
│   ├── strategies/           # Spot and futures strategies + cron tasks
│   ├── strategies-usdm/      # HHLL USDT-M strategy
│   ├── telegram/             # Telegram bot
│   └── health/               # Health endpoints
public/                       # Static chart UI (development)
scripts/                      # Fee, slippage, and analysis utilities
test/                         # E2E tests
```

## Security

- Never commit `.env` files or API keys.
- Rotate credentials if they were ever pushed to a remote.
- Prefer Binance testnet keys while developing.

## License

MIT
