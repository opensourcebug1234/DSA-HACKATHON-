# CampusCache

A working cache systems laboratory with a React/TypeScript interface, FastAPI REST API, and independently tested LFU, LRU, and FIFO implementations.

## Run

Requirements: Python 3.9+ and Node.js 20.19+ (or 22.12+).

```bash
./start.sh
```

Open **http://127.0.0.1:8000**. The script installs dependencies, builds the UI, and serves everything from one Python process. Use Ctrl+C to stop. Internet access is needed for the initial dependency installation; the application itself runs locally. Inter is loaded from Google Fonts with system-font fallbacks.

If dependencies and the frontend are already built:

```bash
.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

For development, run these in separate terminals:

```bash
.venv/bin/python -m uvicorn backend.main:app --reload --port 8000
```

```bash
cd frontend
npm run dev
```

Vite proxies `/api` to FastAPI on port 8000. Open the URL printed by Vite. After rebuilding a previously absent `frontend/dist`, restart FastAPI so it mounts the production static directory.

## Integrated website

The main URL now serves the supplied retro-style website, adapted from the Figma export in `Downloads/File Cache Simulator`. Its source is in `frontend/src/website/`; the original downloaded files are unchanged. Figma-specific build plugins were not imported.

The website uses the existing FastAPI engine, not a second browser-only LFU implementation. Its visualizer reads actual frequency-bucket order from the API, and eviction explanations come from the backend. Run/step starts the edited sequence from an empty cache at the selected capacity. Changes to the editor or capacity are applied when you run the next operation, avoiding a network reset on every keystroke.

**Full dashboard** opens `/dashboard.html`. Both interfaces share the same main session through the existing browser session ID. The dashboard retains analytics, policy comparison, cache explorer, documentation, settings, and demonstration mode. Both entry points are built by Vite and served by FastAPI; no second server is necessary. The hero file cards are explicitly labelled as an illustrative example.

## Dedicated DSA explanation page

Open **http://127.0.0.1:8000/dsa.html**, or choose **DSA explained** in the website/dashboard navigation. The separate retro page explains how this project combines the key-to-node hash map, frequency-to-list hash map, sentinel-based doubly linked lists, and minimum-frequency pointer.

Its nine-step walkthrough runs real Python operations in an isolated capacity-3 session. Select map entries or nodes to inspect their values and prev/next references; step through insertion, promotion, LFU/LRU eviction, a miss, an update, minimum-frequency advancement, and non-mutating STATE. Previous/restart rebuild the chosen state. The page also shows pointer removal, complexity comparisons, and the corresponding engine methods. It shares the website's cursor companion.

## Campus simulation and game

The website now includes `#campus-simulation` and `#cache-game`, implemented in `frontend/src/website/Activities.tsx` with backend routes in `backend/activities.py`.

- **Campus traffic:** prepare 36 deterministic student requests for Exam week, Library rush, or Project deadline; run, pause, step, and change playback speed. Capacity accepts 0–12 slots. Each request executes a real GET against the Python cache; a miss explicitly fetches the simulated file and executes PUT. Results include hit ratio, origin fetches, evictions, and explanations. Response costs are a labeled model: 15 ms lookup plus 180 ms origin fetch on a miss, not measured latency. Replay at different capacities uses the same request trace and seed.
- **Cache Guardian:** ten rounds of choosing the actual next LFU/LRU victim. The backend verifies predictions, performs its correct eviction, and calculates score and streaks. Correct answers earn 100 points plus a streak bonus of 20 per successive correct answer, capped at 100 bonus points. A perfect game scores 1,700. Wrong answers get an explanation and continue from the correct cache state. The first round demonstrates an LRU tie; later rounds introduce additional reads.
- **Mouse tracking:** the supplied pixel follower works in the hero, original visualizer, campus simulation, and game. It does not intercept controls. Reduced-motion and coarse-pointer devices suppress it; all controls remain keyboard/touch accessible.

Activities use isolated, in-memory state and do not alter the main dashboard cache. Each activity type retains up to 32 sessions. Restarting Python clears activities. Duplicate campus steps and game guesses are rejected to prevent double counting.

## Demonstrate

1. Open **Overview** and click **Load sample workload**. Every displayed metric comes from these explicitly executed operations.
2. Open **Live Simulator**, select a capacity, and click **Initialise cache**. Execute commands through the form or terminal.
3. For an LRU tie: use capacity 2, then `PUT(A, 1)`, `PUT(B, 2)`, `PUT(C, 3)`. A is evicted because both A and B have frequency 1, but A is older.
4. Open **Cache Explorer** and select a key to trace its hash-map entry and linked-list node.
5. Open **Workload Laboratory**, prepare an access pattern, then run, pause, step, or replay. **Compare all policies** evaluates the entire prepared sequence independently. Use the 1,000 ops/sec setting for long runs.
6. Launch the **guided demo** from the sidebar for the six-step capacity-3 example. Previous Step rebuilds the exact earlier state.
7. **Analytics** provides real charts, eviction history, and a JSON snapshot download.

The main simulation, lab, and demo use separate sessions. Switching away from lab/demo ends that view’s playback; returning creates a fresh isolated experiment. The main session is retained across reloads while the backend process is alive.

## Architecture and contracts

- `backend/engine.py`: independent policy engine; hash map, sentinel-based doubly linked lists, frequency buckets, minimum-frequency tracking.
- `backend/main.py`: REST contracts, session isolation, workload generation, comparison, history, and explanation instrumentation.
- `frontend/src/api.ts`: typed API client, session lifecycle, command parser, and explicit sample workload.
- `frontend/src/main.tsx`: application shell and views, reusable cache cards, charts, decision traces, and history.
- `frontend/src/styles.css`: responsive charcoal/violet visual system, keyboard focus, reduced motion, and mobile navigation.

Interactive API documentation: **http://127.0.0.1:8000/docs**.

| Endpoint | Contract |
| --- | --- |
| `GET /api/health` | Runtime health |
| `POST /api/sessions` | `{ "capacity": 8 }` → session ID and state |
| `GET /api/sessions/{id}` | Metrics, files, bucket order, recent history, sampled timeline, latest eviction traces |
| `POST /api/sessions/{id}/reset` | `{ "capacity": 3 }` → fresh state |
| `POST /api/sessions/{id}/operations` | `{ "operations": [{ "op": "PUT", "key": "A", "value": 100 }] }` → updated state |
| `GET /api/sessions/{id}/history` | Filter `op`, search `q`, page with `offset` and `limit` |
| `POST /api/workloads` | `pattern`, `count`, `capacity`, `seed` → deterministic operation list |
| `POST /api/compare` | `capacity`, `operations` → independent FIFO, LRU, LFU results |

GET misses never insert. PUT updates count as accesses. New files enter at frequency 1. STATE leaves recency and frequency untouched. Capacity counts files, not bytes. Hit ratio counts GETs only. FIFO updates preserve insertion order; LRU updates refresh access order. LFU has no frequency decay.

Core GET/PUT/victim selection are average O(1); STATE and visual/explanation instrumentation are O(n). The cache core has O(capacity) space. History uses additional space. The API retains complete event history up to 12,000 operations, with candidate details for the latest 40 evictions. Normal state responses include the latest 200 events; the history endpoint paginates all events. Charts sample long runs, while aggregate metrics include all operations.

## Validation

```bash
.venv/bin/python -m pytest backend -q
cd frontend
npm run build
npm test
```

The React integration suite renders the interface in jsdom and talks to a real isolated FastAPI process. It covers navigation, sample loading, commands, parser validation, cache inspection, lab playback and comparison, custom workloads, settings, zero capacity, and demo replay. Chart components are stubbed because jsdom has no layout; these tests do not replace visual browser QA.

Backend tests cover insertions, hits/misses, updates, frequency promotion, LFU selection, LRU ties, zero/single capacity, repeated reads, non-mutating STATE, API validation, history filtering, deterministic workloads, and comparison. Each policy is checked against an independent reference model across 12,000 operations at capacity 200.

## Runtime scope

This is a single-process local simulator, not a shared production cache service. Sessions live in memory and are lost on restart. Up to 32 sessions are retained; creating another retires the least recently modified session. Run one Uvicorn worker. Maximum capacity is 200 files, and each session accepts 12,000 operations before reset. Values are scalar strings (up to 1,000 characters), numbers, or booleans; keys contain 1–100 characters.

The requested Python backend cannot run on Sites’ Cloudflare Worker hosting. The complete full-stack app is delivered locally; it can be deployed on a Python-capable host by installing the requirements, building `frontend/dist`, and starting Uvicorn with that host’s port/bind settings.
