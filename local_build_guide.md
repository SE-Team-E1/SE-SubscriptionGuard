# SubscriptionGuard local development

Run **Vite locally with Node.js 22** and **Django's development server plus
PostgreSQL in Docker**. Backend source is mounted into the container, so Python
changes trigger automatic reload. No local Python installation or virtual
environment is required.

Use the separate full Docker stack to test the packaged application.

## 1. Prerequisites

Install Git, Node.js 22 with its bundled npm, and Docker with Docker Compose V2.
Start Docker. The frontend `.nvmrc` is an optional hint for nvm; Node must already
be installed. From `src/frontend`, run `nvm use` if you use nvm, or select Node 22
with your preferred tool, then confirm `node --version` reports v22.

Default ports: 5173 (Vite), 8001 (Django), 4173 (Cypress), and 8080 for the separate
integration stack. PostgreSQL has no published host port in either Docker setup.
The commands below work in PowerShell and Unix shells unless marked otherwise.

## 2. Start the development backend and database

From the repository root:

```sh
docker compose -f compose.dev.yml up -d --build --wait
docker compose -f compose.dev.yml ps
```

This standalone Compose file starts PostgreSQL, runs migrations once as a startup
step, then starts Django's development server. No frontend container is started.
Python 3.14 and the backend dependencies are installed in the backend image.
The API is available at http://localhost:8001/api/schema/swagger/.

The local defaults work without creating any `.env` file. To override them, copy
the root `.env.example` to `.env` using your editor or file manager; preserve an
existing file. Compose supplies the Django and PostgreSQL settings to the
containers, so no additional backend `.env` or Python setup is needed.
These default credentials and secret key are for local use only.

## 3. Create local test data (optional)

From the repository root:

```sh
docker compose -f compose.dev.yml exec backend python manage.py seed_local
```

This creates ordinary users `demo` and `other-demo` with password
`local-demo-password`, plus example subscriptions. Repeated seeding preserves
existing accounts and edited data. Alternatively, register through the app.

## 4. Start the frontend locally

In another terminal, open `src/frontend`:

```sh
node --version
npm --version
npm ci
npm run dev
```

`npm ci` installs the locked dependencies and also downloads Cypress through the
prepare script. Run it on first setup and after frontend dependency changes.
Ordinary development starts only need `npm run dev`.

Open http://localhost:5173 (or the address Vite prints). Vite forwards `/api`
requests to Django at `localhost:8001`. No frontend environment file is required
for the real API. If an existing `.env.local` enables mocks, set
`VITE_USE_MOCK_REPOSITORIES=false` or remove that local override.
Do not put account passwords into Vite environment variables.

Sign in on `/login` or register on `/register`. The token is stored in memory;
after reloading, sign in again.

## 5. Develop and apply changes

- **Frontend source:** Vite reloads changes automatically.
- **Python source:** the mounted source directory is watched by Django's reloader;
  ordinary Python changes do not require an image rebuild.
- **Backend dependencies:** rebuild with
  `docker compose -f compose.dev.yml up -d --build --wait` after changing
  `requirements.txt`.
- **Model/schema changes:** create and apply migrations explicitly:

```sh
docker compose -f compose.dev.yml exec backend python manage.py makemigrations
docker compose -f compose.dev.yml exec backend python manage.py migrate
```

Migration files are written to the mounted source directory and should be committed
with the corresponding model changes. Startup also applies existing migrations.

Inspect backend logs from the root:

```sh
docker compose -f compose.dev.yml logs -f backend
```

## 6. Verify and run checks

Create a subscription through **Add**, open **Subscriptions**, and check its price,
currency and category. Reload, sign in again, and verify that it persists.

From `src/frontend`:

```sh
npm run build
npm run test:unit -- --run
npm run test:e2e
npm run test:e2e:mock
npm run lint:check
```

The build includes TypeScript checks. The two Cypress suites use controlled API
responses or in-memory repositories and start their own server on port 4173;
run them sequentially. `lint:check` reports problems without modifying files;
`npm run lint` is the optional auto-fixing variant.

The opt-in auth integration suite requires the running Docker development backend.
It creates a fresh account per run. In a separate frontend terminal, use:

macOS/Linux:

```sh
SG_INTEGRATION_API_URL=http://localhost:8001 npm run test:integration
```

Windows PowerShell:

```powershell
$env:SG_INTEGRATION_API_URL = "http://localhost:8001"
npm run test:integration
Remove-Item Env:SG_INTEGRATION_API_URL
```

Backend checks run in the container, from the repository root:

```sh
docker compose -f compose.dev.yml exec backend python manage.py check
docker compose -f compose.dev.yml exec backend python manage.py makemigrations --check --dry-run
docker compose -f compose.dev.yml exec backend python manage.py test
```

## 7. Test the packaged application

From the repository root:

```sh
docker compose up -d --build --wait
docker compose exec backend python manage.py seed_local
```

Open http://localhost:8080 and sign in or register. This builds Vue for Nginx
and runs Django with Gunicorn. No local Node or Python installation is used.
Backend source is packaged into the image in this mode; changes require rebuilding.

The development project (`subscriptionguard-dev`) and integration project
(`subscriptionguard-local`) use **separate database volumes**. Accounts and
subscriptions are not shared. The two stacks can run alongside each other on
their default ports. The old backend-only Compose files under `src/backend/django`
are not needed for either workflow.

## 8. Stop, restart and reset

Stop local Vite with Ctrl+C. Stop the development containers from the root:

```sh
docker compose -f compose.dev.yml down
```

Next time, run `docker compose -f compose.dev.yml up -d --wait` and start Vite with
`npm run dev`. Database data persists between restarts. Add `--build` after switching
branches or changing backend dependencies.

Stop the full integration stack with `docker compose down`.

To deliberately delete **development database data only**:

```sh
docker compose -f compose.dev.yml down -v
docker compose -f compose.dev.yml up -d --wait
docker compose -f compose.dev.yml exec backend python manage.py seed_local
```

The startup migration step recreates the schema. `docker compose down -v` without
`-f compose.dev.yml` instead deletes the integration stack's database data.

## Troubleshooting

- **Port occupied:** change `DEV_API_PORT` if another process uses 8001. For a
  non-default API port, also set `API_PROXY_TARGET` in the environment of the
  terminal starting Vite, for example `http://localhost:8002`.
- **API proxy fails:** inspect `docker compose -f compose.dev.yml ps` and
  `docker compose -f compose.dev.yml logs backend migrate db`.
- **Python changes do not reload:** check the edited files are in
  `src/backend/django`, which is mounted into the development container. New
  dependencies still require rebuilding the image.
- **Login fails after switching setups:** development and integration use separate
  databases. Seed or register in the environment you are currently testing.
- **Forgot which setup is running:** always use `-f compose.dev.yml` for
  development. Bare `docker compose` commands address the integration stack.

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
