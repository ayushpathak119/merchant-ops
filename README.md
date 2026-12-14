# MerchantOps AI

MerchantOps AI is an autonomous AI teammate concept for the Paytm Build for India AI Hackathon, Mumbai Edition. It turns a merchant request into a visible workflow: understand, analyze, recommend, request approval, execute safely, and log the result.

## Demo scope

This repository contains a polished frontend demo and a runnable local API. It uses synthetic data for Sharma Electronics and simulated execution. It does not claim official Paytm access, real customer data, real message delivery, or real financial actions.

The demo intentionally keeps consequential actions behind an approval step. After approval, the campaign is simulated and recorded in the Activity view.

## Run locally

```bash
npm install
npm run server
# in another terminal
npm run dev
```

Open the local Vite URL, choose **Enter Demo Mode**, and use **Ask your teammate** to open the recovery workflow.

Production checks:

```bash
npm run build
npm run lint
npm run test:api
```

## Features

- **Dark Mode Support**: Full theme toggle (Moon/Sun) in topbar and workspace settings with `localStorage` persistence and curated dark-mode color tokens.
- **Client-Side CSV Export**: Instant export of Orders, Payments, and Inventory reports to formatted `.csv` files for offline merchant reconciliation.
- **Interactive Multi-Criteria Filtering**: Filter orders and inventory by status chips (e.g., Processing, Shipped, Delivered, Payment Issues, Critical Stock) or by clicking directly on dashboard metric cards.
- **Real-Time Operational Footer**: Dynamic system status banner displaying live uptime status (99.98% SLA), application version (`v1.2.0`), encrypted session status (AES-256), and copyright notice.
- **Optimized Testing & Git Configuration**: Robust `test:api` runner with IPv4 binding support and `.gitignore` safeguards for local SQLite database artifacts.

The API listens on `http://localhost:8787`. It uses SQLite by default so the full demo works without PostgreSQL. Copy `.env.example` to `.env` to configure the port, CORS origin, JWT secret, or database file.

On Vercel, connect a private Vercel Blob store named `merchantops-db`. The API loads the SQLite database from that store and saves mutation results back to it, so account credentials and merchant records survive deployments and serverless instance restarts. The connected store supplies `BLOB_STORE_ID` and Vercel OIDC credentials automatically.

## Backend API

The API includes:

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `POST /api/demo/enter`
- `GET /api/dashboard/summary`, `GET /api/dashboard/trends`
- `GET /api/analytics/revenue`, `/products`, `/customers`, `/anomalies`
- `POST /api/ai/chat`, `/analyze`, `/action-plan`
- `GET/POST /api/actions`, plus approve, reject, and execute routes
- `GET/POST /api/reports`
- `GET /api/activity` and `GET/PATCH /api/settings`

Authentication uses JWT bearer tokens. All merchant-scoped routes resolve the merchant from the authenticated user. Consequential actions are rejected unless an approval record exists, and every recommendation, approval, rejection, and execution is written to the audit log.

## Presentation flow

1. Enter Demo Mode from the welcome screen.
2. Show the Sharma Electronics dashboard and the AI alerts.
3. Open AI Teammate and point out the four completed analysis sources.
4. Review the proposed campaign action and its reason and expected effect.
5. Select **Approve & Execute**.
6. Show the simulated execution result and open Activity to show the audit trail.

## Product areas

- Dashboard: synthetic revenue, order, customer, product, and alert views.
- AI Teammate: structured understanding, findings, recommendation, and approval card.
- Actions: pending approval and completed execution states.
- Analytics: revenue trend and category performance.
- Reports: daily report generation surface and report history.
- Activity: chronological AI and action audit log.
- Settings: workspace and approval preferences.

## Production integration boundary

The local backend is intentionally dependency-light. For production, replace the SQLite adapter with PostgreSQL via `DATABASE_URL`, connect the structured AI service to `AI_API_KEY` and `AI_MODEL`, add Sarvam through `SARVAM_API_KEY`, and route approved actions to `N8N_WEBHOOK_URL`. External integrations remain optional and the application keeps a Demo Mode fallback.
