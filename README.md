# M32 Pipedrive Integration Service

Node.js + Express microservice that authenticates with the Pipedrive API (API token), syncs core CRM objects into a local SQLite database via Prisma, exposes REST endpoints for your app, and can receive Pipedrive webhook events.

## What it does
- Authenticates with Pipedrive using an API token (send via query param by default).
- Sync endpoints to pull organizations, contacts (persons), and deals with pagination and idempotent upserts.
- Retry with exponential backoff for 429/5xx responses.
- Optional webhook receiver with signature verification; stores payloads for auditing.
- Local REST API to query synced data with basic filtering/sorting.

## Stack
- Node.js + Express
- TypeScript
- Prisma + SQLite (file `prisma/dev.db`)
- Axios + retry (for exponential backoff)
- Pino logging
- nodemon + ts-node (for development)

## Getting started

### Prereqs
- Node 18+ (tested with v22.2.0) and npm
- Pipedrive API token (`Settings > Personal preferences > API`)
- Publicly reachable HTTPS URL if you want to test incoming webhooks

### Install
```bash
npm install
npx prisma generate
npx prisma migrate dev --name init
```

### Environment
Copy `.env.example` to `.env` and fill values:
```
DATABASE_URL="file:./prisma/dev.db"
PIPEDRIVE_API_TOKEN=your_token_here
PIPEDRIVE_BASE_URL=https://api.pipedrive.com/v1
PORT=3000
WEBHOOK_PUBLIC_URL=https://your-host/webhook    # required only to auto-register webhooks
PIPEDRIVE_WEBHOOK_SECRET=optional_shared_secret # used to verify signatures
```

### Run
```bash
npm run dev        # Development mode with auto-reload (nodemon + ts-node)
# or
npm run build && npm start  # Production mode
```

Health check: `GET http://localhost:3000/health`

## API

### Sync
- `POST /sync` — body `{ "entities": ["organizations","contacts","deals"] }` (all by default).
- `POST /sync/all` — convenience to sync everything in order.

### Data
All data comes from local DB (not live Pipedrive calls).
- `GET /api/organizations?limit=25&offset=0&search=Acme&sort=name`
- `GET /api/contacts?orgId=123&search=john&limit=20`
- `GET /api/deals?status=won&orgId=123&personId=456`

### Webhooks
Pipedrive will POST events to `/webhook`.

Register a webhook via API:
```bash
curl -X POST http://localhost:3000/webhook/register \
  -H "Content-Type: application/json" \
  -d '{"eventAction":"*","eventObject":"*","subscriptionUrl":"https://your-host/webhook"}'
```
- Uses `PIPEDRIVE_WEBHOOK_SECRET` (or `secret` in body) to validate `x-pipedrive-signature` via HMAC-SHA256 of raw body.
- Events are stored in `WebhookEvent` table. Inspect recent ones with `GET /webhook/events?limit=50`.

### Example flow
1) `POST /sync` to populate local DB.  
2) Query `GET /api/deals` or `GET /api/contacts`.  
3) (Optional) Register webhook, then watch `GET /webhook/events`.

## Design notes
- **Idempotency**: Prisma `upsert` on unique `pipedriveId` prevents duplicates.
- **Pagination**: `getAll` utility loops over Pipedrive pagination (`start/limit`, `more_items_in_collection`).
- **Retries**: `retry` package with exponential backoff for 429/5xx, honors `Retry-After` header when present.
- **Separation of concerns**: `services/` for Pipedrive + DB logic, `routes/` for HTTP, `pipedrive/client` for API wrapper, `webhookService` for validation/storage.
- **Logging**: Pino, pretty-printed in development.
- **Security**: API token only loaded from env; webhook signature verification optional but recommended when `PIPEDRIVE_WEBHOOK_SECRET` is set.
- **Error handling**: Comprehensive error handling with structured logging and clear error messages.
- **Type safety**: Full TypeScript coverage with proper types throughout.

## Testing ideas
- Run `npm run build` to type-check.
- With a valid token, hit `POST /sync` and then query local endpoints.
- Use `ngrok` to expose your `/webhook` endpoint, register via `/webhook/register`, and trigger a change in Pipedrive to see it captured in `/webhook/events`.

## Project structure
```
src/
  config/env.ts          # env validation
  logger.ts              # pino logger
  pipedrive/client.ts    # axios + retry + pagination helpers
  services/syncService.ts
  services/webhookService.ts
  routes/                # express routers (sync, data, webhook, health)
  server.ts              # app entrypoint
prisma/
  schema.prisma
  migrations/
```

