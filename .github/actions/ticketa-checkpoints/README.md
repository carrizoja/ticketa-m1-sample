# ticketa-checkpoints

Official checkpoints for the Ticketa capstone of *NestJS from Scratch to Hero*. They test your running API **only over HTTP**, against each milestone's contract, so any internal design passes as long as the API behaves as specified. Suites are cumulative: `m4` also runs the M1–M3 checks, so a regression fails it.

## Run them locally

```bash
npx ticketa-checkpoints m3 --base-url http://localhost:3000
```

Each check prints `PASS` or `FAIL`; a failure shows the request made, the expected result and the actual one. The exit code is `0` when every check passes, `1` when any fails and `2` for a usage error.

| Option | Meaning |
|---|---|
| `<milestone>` | `m1` … `m7` (or `1` … `7`) |
| `--base-url <url>` | Your API (default `http://localhost:3000`) |
| `--json <file>` | Also write the results as JSON (what the GitHub Action uploads) |
| `--markdown <file>` | Also write a Markdown summary |
| `--version`, `--help` | Suite version, usage |

Node.js 22 or newer is required.

### Before you run a milestone

- **M4+**: your seed creates `admin@ticketa.test` / `Admin123!` and `organizer@ticketa.test` / `Organizer123!`.
- **M6+**: start the API with a short hold, for example `HOLD_TTL_SECONDS=3`: the expiry checks wait at most 15 seconds.
- **M7**: start the API with `PAYMENTS_MODE=checkpoint` (no Stripe call) and give it the webhook secret the checkpoints sign with. Export your own secret for both, for example `export STRIPE_WEBHOOK_SECRET=whsec_$(openssl rand -hex 16)`, before starting the API and running the checkpoints. Without it the checkpoints use a built-in secret that is public: **never deploy an API configured with it**, or anyone could forge payments.
- Each run creates users, events and reservations through the API, and M6/M7 sell some of the 20 seeded seats. After several runs against the same database, reset it (for example `docker compose down -v`, then migrate and seed).

## Run them in GitHub Actions

The composite action starts your stack, runs the checks, writes a job summary and uploads the results as the artifact `ticketa-checkpoints-<milestone>`. Milestone verification on the course site looks for a successful run with that artifact on your tagged commit.

```yaml
name: Checkpoints
on: [push]
jobs:
  checkpoints:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci && npm run build
      - uses: <owner>/ticketa-checkpoints@v1   # final owner: see the course README
        env:
          DATABASE_URL: postgresql://ticketa:ticketa@127.0.0.1:5432/ticketa
          JWT_SECRET: ci-only-secret
          HOLD_TTL_SECONDS: '3'
        with:
          milestone: m3
          setup-command: npm run db:migrate && npm run db:seed
          start-command: node dist/main.js
```

| Input | Default | Meaning |
|---|---|---|
| `milestone` | (required) | `m1` … `m7` |
| `base-url` | `http://localhost:3000` | Where the API listens once started |
| `working-directory` | `.` | Folder with your `docker-compose.yml` and `package.json` |
| `compose` | `auto` | Run `docker compose up -d --wait` first: `auto` (when a compose file exists), `true`, `false` |
| `setup-command` | | Run once before the API starts (migrations, seed) |
| `start-command` | | Starts the API in the background; its log goes into the artifact as `api.log` |
| `health-path` | `/health` | Polled until it answers 2xx; empty to skip |
| `wait-timeout` | `120` | Seconds to wait for the health path |
| `package` | `ticketa-checkpoints@1` | What `npx` runs: pin a version or pass a local folder |
| `node-version` | `22` | Node.js for the checkpoint CLI |

Outputs: `passed`, `failed`, `artifact-name`. The artifact holds `results.json` (suite name and version, milestone, timing and every check), `summary.md` and `api.log`.

## Develop

```bash
npm run build:checkpoints                 # from the course repository root: tsc → packages/checkpoints/dist
node packages/checkpoints/dist/bin.js m1 --base-url http://localhost:3000
```

`npm run verify:capstone` (course repository) proves every suite passes on its milestone's reference app and fails on the previous one. `.github/workflows/checkpoints-action.yml` runs the action against the M3 reference app and checks the uploaded artifact.
