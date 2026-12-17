# MoneyMind-AI

Full-stack personal and shared finance management application built with **React 18**, **Vite**, **Tailwind CSS**, **Express 5**, **Prisma ORM**, and **MySQL 8**.

---

## Tech Stack

- **Frontend:** React 18, Vite, React Router, Tailwind CSS, Recharts
- **Backend:** Node.js 20+, Express 5, JWT + bcrypt, Helmet, CORS
- **Database:** MySQL 8 + Prisma ORM
- **Testing:** Jest + Supertest
- **AI Assistant:** Local Ollama (`OLLAMA_BASE_URL`) with built-in deterministic financial-engine fallback

---

## Project Structure

```text
MoneyMind-AI/
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── api/            # Fetch API client with JWT refresh
│   │   ├── context/        # Auth & Workspace context
│   │   ├── pages/          # Dashboard, Accounts, Transactions, Categories, Budgets, Savings, Reports, AI, Workspaces, Profile
│   │   └── utils/          # Currency and date formatters
├── server/                 # Express 5 backend
│   ├── prisma/             # Prisma schema & migrations
│   └── src/
│       ├── config/         # Prisma DB client
│       ├── controllers/    # Request validation & HTTP responses
│       ├── middleware/     # JWT auth middleware
│       ├── routes/         # API route definitions
│       ├── services/       # Business logic & atomic Prisma transactions
│       ├── tests/          # Jest + Supertest integration & E2E tests
│       └── utils/          # Token & CSV parser utilities
└── README.md
```

---

## Local Setup

### 1. Database & Environment Variables

Ensure **MySQL 8** is running locally, then configure `server/.env` (see `server/.env.example`):

```env
DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/moneymind_ai"
SHADOW_DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/moneymind_ai_shadow"
JWT_ACCESS_SECRET="replace-with-strong-secret"
JWT_REFRESH_SECRET="replace-with-strong-refresh-secret"
PORT=5000
OLLAMA_BASE_URL="http://localhost:11434"
OLLAMA_MODEL="llama3.2"
```

### 2. Backend Setup & Migrations

```bash
cd server
npm install
npx prisma migrate deploy
npx prisma generate
npm run dev
```

### 3. Frontend Setup

```bash
cd client
npm install
npm run dev
```

The Vite dev server proxies `/api/*` requests to `http://localhost:5000`.

### 4. Production Build

```bash
cd client
npm run build
```

---

## Running Tests

```bash
cd server
npm test
```

Test suites cover:
- `auth.test.js` — Registration, login, token refresh, logout, `/me`
- `workspace.test.js` — Personal & shared workspaces, membership, role permissions
- `account.test.js` — Account creation, listing, workspace isolation
- `category.test.js` — Income/expense categories, workspace isolation
- `transaction.test.js` — Income, expense, transfer, atomic balance updates, filters, pagination
- `budget.test.js` — Budget limits, real-time spent/remaining calculations, alerts
- `savings.test.js` — Savings goals, contributions, account deductions, status transitions
- `report.test.js` — Dashboard analytics, period summaries, CSV export
- `import.test.js` — CSV preview, validation, duplicate detection, atomic commit
- `ai.test.js` — Workspace-scoped AI assistant, factual vs suggestion separation
- `e2e.test.js` — Complete multi-step user journey and cross-workspace isolation

---

## API Overview

| Module | Base Path | Key Endpoints |
|---|---|---|
| Auth | `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me` |
| Workspaces | `/api/workspaces` | `GET /`, `POST /`, `GET /:workspaceId`, `PATCH /:workspaceId`, `GET/POST /:workspaceId/members` |
| Accounts | `/api/accounts` | `GET /?workspaceId=`, `POST /` |
| Categories | `/api/categories` | `GET /:workspaceId`, `POST /` |
| Transactions | `/api/transactions` | `GET /?workspaceId=`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id` |
| Budgets | `/api/budgets` | `GET /?workspaceId=`, `POST /`, `PUT /:id`, `DELETE /:id` |
| Savings | `/api/savings` | `GET /?workspaceId=`, `POST /`, `POST /:id/contribute`, `PUT /:id`, `DELETE /:id` |
| Reports | `/api/reports` | `GET /dashboard?workspaceId=`, `GET /summary?workspaceId=`, `GET /export?workspaceId=` |
| CSV Imports | `/api/imports` | `POST /preview`, `POST /commit` |
| AI Assistant | `/api/ai` | `POST /ask` |

---

## Security & Free Deployment Notes

- **Security:** Passwords hashed with `bcrypt`, short-lived JWT access tokens + hashed refresh tokens, `helmet` security headers, parameterized Prisma queries, CSV formula-injection escaping on export, and strict workspace membership verification on every endpoint.
- **Free Deployment:**
  - Frontend (`client/dist`): Deployable to **Vercel**, **Netlify**, or **Cloudflare Pages** (free tier).
  - Backend (`server/`): Deployable to **Render** or **Railway** (note: free tiers may sleep on inactivity).
  - Database: **Aiven for MySQL** or **Railway MySQL** (free/trial tiers have storage/row limits; set `DATABASE_URL` and run `npx prisma migrate deploy`).
  - AI Assistant: Works out-of-the-box with zero paid APIs via the built-in analytical engine, or connect a local/self-hosted **Ollama** instance via `OLLAMA_BASE_URL`.
