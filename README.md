# Gym Management System

Responsive React workspace for gym operations. This repository now includes an Express API foundation with MongoDB/Mongoose tenant and user records and credential-based JWT authentication. The business modules are still backed by the existing browser-local sample store until their APIs are implemented.

## Stack and requirements

- Node.js 20.19+ or 22.12+
- npm
- MongoDB 7+ (local or managed deployment)

## Local setup

1. Install packages and create a private environment file:

   ```powershell
   npm install --legacy-peer-deps
   Copy-Item .env.example .env
   ```

2. Edit `.env`. Set `MONGODB_URI` and replace both secret/password examples. Generate a JWT secret with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

3. Start MongoDB, then create the first tenant owner account once:

   ```powershell
   npm run bootstrap:owner
   ```

   The command uses `BOOTSTRAP_OWNER_*` and `BOOTSTRAP_TENANT_*` variables from `.env`. It hashes the password with bcrypt and refuses to modify an existing account. Do not commit `.env`.

4. Start the API and frontend in separate terminals:

   ```powershell
   npm run server:watch
   npm run dev
   ```

   The API listens on port `4000`; Vite listens on `3000` and proxies `/api` to the API. Use the workspace code, owner email, and password from the bootstrap step to sign in.

## API currently implemented

- `GET /api/health` — reports API configuration readiness.
- `POST /api/auth/login` — validates workspace code/email/password, verifies the bcrypt hash, and issues a short-lived JWT in an HTTP-only, same-site cookie.
- `GET /api/auth/me` — verifies the cookie and rechecks active user and tenant membership in MongoDB.
- `POST /api/auth/logout` — clears the session cookie.

Login has request validation and IP rate limiting. Tenant identity comes from the database-backed account and signed token; the API does not accept a tenant ID from request bodies. User and tenant records have unique indexes initialized on API startup. Role guard middleware is available for subsequent module routes.

## Production run

Build the frontend and run the API from the project root with production environment values:

```powershell
npm run build
$env:NODE_ENV = 'production'
npm run start
```

The build compiles the frontend and backend. The Express process serves the built frontend and API from the same origin. Terminate with `Ctrl+C`; the API closes the HTTP listener and MongoDB connection gracefully. Configure TLS at the deployment edge, restrict MongoDB network access, use a managed secret store, and set `TRUST_PROXY=true` only behind a trusted proxy.

## Current boundaries

- The frontend login is connected to the API and no longer stores authentication identity in localStorage. Password reset delivery is not configured; the recovery screen tells users to contact the workspace owner.
- Member, attendance, payment, fitness, reports, staff, and settings workflows still use existing browser-local sample state. They are not yet tenant-persisted or protected by API authorization. Keep this deployment away from live member or payment data until those module endpoints are completed.
- The bootstrap owner command provisions one tenant and owner; staff invitation and user administration endpoints are not implemented yet.
- A MongoDB-backed login and tenant isolation test requires a configured MongoDB server. The local test suite covers API health, unauthenticated requests, login input validation, cookie clearing, and existing frontend rule tests.

## Checks

```powershell
npm test
npm run lint
npm run build
```

The PRD describes attendance, payments, reporting, and tenant access requirements; the architecture document specifies a MERN modular monolith and tenant-scoped MongoDB persistence. Those sources are under `public/assets/aistudio/`.
