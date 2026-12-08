# SubscriptionGuard frontend

## Recommended: complete local Docker setup

From the repository root:

```sh
./scripts/dev.sh
docker compose -f compose.yml -f compose.dev.yml exec backend python manage.py seed_local
```

Open http://localhost:8080 and sign in through `/login`. After seeding, use
`demo` / `local-demo-password` (or `other-demo` with the same password).
Development mode uses the real Django API. No host Node.js installation or
frontend `.env.local` is needed for the container setup.

Use `./scripts/stop.sh` to stop, or `./scripts/integration.sh` to switch to the
packaged application. Both retain database data and support the login screen.
The session is stored in memory, so sign in again after reloading the page.

See [Deployment & Betrieb](docs/technical/deployment.adoc) for configuration,
seeding, reset commands, and the CI/release plan.

## Alternative: host Vite with backend containers — temporary first draft

This is a **temporary first draft** of the local development setup. It documents
this branch's current workflow. It is not a production deployment guide.

### 1. Prerequisites

Install Git, Node.js 24 with npm, and Docker Desktop with Docker Compose. Start
Docker Desktop. Python and PostgreSQL are provided by the containers.

```sh
git --version
node --version
npm --version
docker compose version
```

Keep ports 5173 (frontend), 8001 (backend), 5432 (PostgreSQL), and 5050 (pgAdmin)
available. Automated UI tests use port 4173.

Run the following setup steps from the repository root unless stated otherwise.

### 2. Configure and start the backend

```sh
cd src/backend/django
cp .env.example .env
```

Edit `.env` and replace the `SECRET_KEY`
placeholder with a random local secret. On macOS/Linux, `openssl rand -hex 32`
can generate a value. Copy the output into `SECRET_KEY`, then start the containers:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Use **both Compose files** for this workflow. The development override builds the
backend from local source and configures PostgreSQL, including overriding the
example's `USE_POSTGRESQL=false`. It also supplies local database and pgAdmin
credentials. Django applies database migrations automatically on startup.

Check startup from the same directory:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs --tail=100 web
```

The initial image build and database startup can take a while. Wait until Django
is running, then open the [API documentation](http://localhost:8001/api/schema/swagger/).
If the API is not ready, inspect the logs; do not continue with account creation
until the backend responds.

### 3. Create a local test account

Create an account in the app itself: open the registration page of the running
frontend (step 4) and register with a username, an email address, and a
password. Registering signs you in directly.

Alternatively, create a superuser on the command line:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec web python manage.py createsuperuser
```

A superuser has administrator privileges in this local database only; they are
unnecessary for the app's normal API operations. Regular accounts can also be
created through `POST /api/auth/register/` in Swagger.

The account and subscriptions persist in the Docker database volume after the
containers stop. Account creation is only required once for a fresh database.

### 4. Configure and start the frontend

In a second terminal, open the cloned repository and run:

```sh
cd src/frontend
cp .env.example .env.local
npm ci
```

These copy commands assume a clean setup. Keep existing `.env` and `.env.local`
files when restarting an already configured checkout. `npm ci` installs the
lockfile versions; the install script also downloads Cypress.

`.env.local` only contains `VITE_USE_MOCK_REPOSITORIES=false`. There are no
credentials to configure: you sign in through the login page of the app.

Start Vite:

```sh
npm run dev
```

Open the URL printed by Vite, normally [localhost:5173](http://localhost:5173).
Vite forwards `/api` requests to the backend at `localhost:8001`.

Sign in on `/login` with your email address or username, or register on
`/register`. The access token is kept in memory only, so reloading the page signs
you out. The subscription pages (`/list`, `/add`) redirect to `/login` while you
are signed out. The "continue locally" mode is not available yet.

`VITE_*` values are accessible to browser code. Do not commit `.env` or
`.env.local`. Production API routing needs its own setup.

### 5. Verify the app manually

Create a subscription through **Add**, then open **Subscriptions**. Confirm the
name, price, currency symbol, and selected category icon. Reload the page to
confirm the subscription was saved in the backend. A fresh account initially has
no subscriptions; providers and categories are shared between authenticated users.

### 6. Run automated checks

Run these commands from `src/frontend`:

```sh
npm run test:unit -- --run
npm run build
npm run test:e2e
npm run test:e2e:mock
```

- `test:unit` runs unit tests once.
- `build` checks TypeScript and creates the production build.
- `test:e2e` starts a preview server and runs Cypress with intercepted API responses.
  Run `build` first.
- `test:e2e:mock` starts Vite in mock mode and runs `cypress/mock` tests against
  the app's in-memory repositories.

The integration test runs the REST auth repository and the subscription API
against the running backend (step 2). It is skipped unless the base URL is set,
and it creates a fresh user per run, so it can be repeated without resetting the
database:

```sh
SG_INTEGRATION_API_URL=http://localhost:8001 npm run test:integration
```

The two UI suites start and stop their own server on port 4173. Run them
sequentially with that port free. Neither suite requires a running backend;
manual testing against Django is a separate check.

For interactive Cypress tests against the development server:

```sh
npm run test:e2e:dev
```

For linting:

```sh
npm run lint
```

The lint command automatically fixes files where possible.

### 7. Optional frontend-only development

Stop the existing Vite process with Ctrl+C, then run from `src/frontend`:

```sh
npm run dev -- --mode mock
```

This uses `.env.mock` to select the in-memory repositories. No backend is
required: sign in with the demo account `otto` / `passwort123`, or register a new
in-memory account. Created subscriptions survive navigation within the app but reset on
page reload.

### 8. Stop and restart

Stop Vite with Ctrl+C. From `src/backend/django`, stop the backend containers:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

This preserves database volumes. On subsequent starts, run from the same directory:

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

Then run `npm run dev` from `src/frontend`. Rebuild the backend with
`up -d --build` after changing backend source or dependencies, since source is
copied into the image rather than mounted for live reload. Run `npm ci` again
when the frontend lockfile changes.

### Common startup problems

- **Port already in use:** stop the conflicting process. PostgreSQL commonly
  conflicts on 5432; UI test servers require 4173.
- **Login fails or the subscription pages show an error:** verify the account
  exists in this local database and sign in again. The access token expires after
  an hour and is lost on reload; open `/login` to sign in again.
- **Connection refused or 502:** check Docker is running and inspect the `web`,
  `db`, and `nginx` logs with the same two Compose files.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).
