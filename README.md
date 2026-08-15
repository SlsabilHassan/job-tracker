<h1 align="center">Job Tracker</h1>

<p align="center">
  A job application tracker that runs on your own machine.<br>
  React + TypeScript on the front, Express + SQLite behind it, your data in one file you own.
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=flat-square">
  <img alt="React" src="https://img.shields.io/badge/React-19-149eca?style=flat-square">
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-local%20file-003b57?style=flat-square">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-black?style=flat-square">
</p>

![Dashboard](docs/dashboard.png)

I got tired of maintaining a job search in Notion — the databases were fiddly, the
rollups never told me anything useful, and the one question I actually wanted
answered (*is this working?*) took manual counting. So this tracks the pipeline
properly and does the arithmetic for me.

---

## What it does

### Every application, fully captured

Company, role, job link, and **the full job description pasted in** — which stays
searchable long after the posting comes down. Plus source, location, comp,
recruiter contact, tags, and free-form notes. Everything autosaves as you type;
there's no save button.

### A stage timeline, not just a status field

```
Saved → Applied → Assessment → Phone screen → Interview → Final round → Offer
```

…plus terminal states (Accepted, Declined, Rejected, Withdrawn, Ghosted). Each
application keeps a dated **event log**, and that log — not a single mutable
status column — is what the funnel reads.

That detail matters: it keeps the funnel monotonic. If you jump straight from
"Applied" to "Interview" without logging the phone screen, the application still
counts as having cleared every earlier stage, so the funnel can never show more
interviews than applications.

### Resumes as a library, with receipts

Upload the actual PDF/DOCX. Files are stored once and attached to as many
applications as you want, so the dashboard can answer the question that actually
matters: **which version of my resume gets replies?**

### A dashboard that updates live

Reply rate, interview rate, offers, median days to first reply, pipeline funnel
with stage-to-stage conversion, applications per week, and where everything
currently stands. Every write pushes over SSE, so the charts redraw instantly —
including edits made in another tab.

### A board for the drag-and-drop people

![Board](docs/board.png)

Drag a card between columns and it logs a dated stage change.

### Light mode too

![Applications](docs/applications.png)

---

## Running it

```bash
npm install
npm run dev
```

Starts the API on `:3001` and the UI on `:5173`. Open http://localhost:5173.

For daily use:

```bash
npm start
```

Builds the UI and serves everything from a single process on
http://localhost:3001 — one thing to keep running.

> **Settings → Load sample data** fills an empty tracker with a realistic season
> of applications so you can see the charts populated before you have your own.

### Put it in the macOS Dock

```bash
./scripts/install-macos-app.sh
```

Builds `~/Applications/Job Tracker.app`. Launch it once, then right-click its
Dock icon → **Options → Keep in Dock**.

One click starts the server if it isn't running, waits until the API actually
answers, and opens the UI in a chrome-less browser window — so it behaves like a
real app rather than a bookmark. Click it again and it focuses the window you
already have instead of stacking another.

Two things that make it work, both non-obvious:

- **Node is resolved by absolute path.** Apps launched from the Dock get a bare
  `PATH` — Finder never runs your shell profile — so `node` is simply not found
  otherwise.
- **The browser hand-off runs in the foreground.** Backgrounding it looks right
  but fails silently: launching via the Dock reaps the child process the moment
  the launcher exits, and no window ever appears.

Re-run the installer if you move the project — the absolute path is baked into
the bundle at install time.

---

## Where your data lives

```
data/jobs.db
```

One SQLite file. Applications, stage timelines, and the resume PDFs themselves
are all inside it. Copy that file and you've copied everything. Nothing lives in
the browser, so clearing site data, switching browsers, or reinstalling Chrome
doesn't touch it.

Point it at a synced folder if you want:

```bash
JOB_TRACKER_DB=~/Dropbox/jobs.db npm start
```

**The database deliberately runs in rollback-journal mode rather than WAL.** WAL
keeps recent writes in a separate `-wal` sidecar file, which means copying
`jobs.db` on its own can miss them, and a sync client carrying the two files out
of step can corrupt the database. Rollback journal keeps everything inside the one
file between transactions — which is the entire point of storing it this way. At
this scale the throughput difference is irrelevant.

### Not losing it

A single file on a single disk is a single point of failure, so the server keeps
rotating snapshots in `data/backups/` using SQLite's online backup API (a
consistent copy, not a filesystem `cp` that could catch a half-written file):

| When | Why |
|---|---|
| On startup, if the newest is >6h old | Covers "I only open this once a week" |
| Every 24h while running | Routine |
| **Immediately before a reset or import** | The only two operations that can destroy data |

The 30 most recent are kept. To restore: stop the server, copy a snapshot over
`data/jobs.db`, start it again. Settings → Database lists them with download
links.

That covers everything that can go wrong *on this machine*. It does **not** cover
losing the machine — the snapshots sit on the same disk. For that, use
**Settings → Download database file** into a synced folder, run with
`JOB_TRACKER_DB` pointed somewhere synced, or let Time Machine cover the folder.

> If you sync the live database, use it from one machine at a time. Two machines
> writing the same file through Dropbox is how you get a conflicted copy.

---

## Layout

```
server/index.js     Express + better-sqlite3 — schema, REST, SSE, file blobs, snapshots
src/data.ts         Client data layer; every mutation goes through here
src/store.ts        useStore() — holds state, subscribes to the SSE stream
src/lib/stats.ts    Funnel, KPIs, weekly series, resume performance
src/lib/stages.ts   Stage definitions and the furthest-stage derivation
src/charts/         Funnel, applications-over-time, outcomes, resume table
src/components/     Views, detail drawer, board, shared UI
scripts/            macOS .app launcher and installer
```

### How live updates work

Every write bumps a revision on the server, which pushes it over SSE
(`/api/stream`). Clients refetch on a revision change — so a second tab, or even
a `curl` against the API, redraws the charts without a refresh. No polling.

### API

| Method | Route | |
|---|---|---|
| `GET` | `/api/state` | Everything the UI renders |
| `GET` | `/api/stream` | SSE revision stream |
| `POST` `PATCH` `DELETE` | `/api/applications[/:id]` | CRUD |
| `POST` | `/api/files` | Raw-body upload; metadata rides in headers |
| `GET` | `/api/files/:id` | Streams the blob back |
| `GET` | `/api/export` · `POST` `/api/import` | Portable JSON, resumes embedded |
| `GET` | `/api/db` · `/api/backups[/:name]` | Snapshots and downloads |

---

## Details worth knowing

- **Dates are local calendar days** (`YYYY-MM-DD`), never round-tripped through
  UTC. `toISOString()` on a local-midnight date shifts the day for anyone west of
  Greenwich; an early version bucketed weeks that way and silently produced zeros.
- **The API binds `API_PORT` (default 3001), deliberately not `PORT`** — dev
  harnesses inject that for the web server, and the collision is confusing.
- **Vite runs with `strictPort`**, so a busy 5173 fails loudly instead of quietly
  moving to 5174.
- **Chart colors follow a validated palette.** One series gets one color (bar
  length already encodes the value, so shading bars by size would waste the color
  channel). Status colors — rejected, ghosted, accepted — always ride next to a
  text label, never carrying meaning by hue alone.

## License

MIT
