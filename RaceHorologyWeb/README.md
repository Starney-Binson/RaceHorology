# RaceHorologyWeb

New web client for Race Horology (React + TypeScript, built with Vite). It replaced the previous Vue client and is served by RaceHorology at `/` (port 8081).

- `npm ci` – install dependencies
- `npm run dev` – dev server with hot reload; `/api` and the `/api/LiveData` WebSocket are proxied to a running RaceHorology (default `http://localhost:8081`, override with `RH_SERVER`)
- `npm run build` – production build into `dist/`

## Video overlay (OBS)

`/overlay/` is a second page: a transparent overlay for live streams (lower third with start number, name and running time; after the finish time, rank, difference and the ranking around the participant). It only uses the WebSocket `/api/LiveData`; rank, total time and difference are taken as calculated by RaceHorology, i.e. according to the race configuration (time combination, grouping).

In OBS add a *Browser* source with the URL `http://<RaceHorology computer>:8081/overlay/` (mind the trailing slash), size 1920×1080, and disable *Shutdown source when not visible*.

URL parameters, e.g. `/overlay/?hold=10&delay=300`:

| Parameter | Default | Meaning |
|---|---|---|
| `hold` | 8 | seconds the result of a finished participant stays visible |
| `panelDelay` | 2 | seconds after the finish until the ranking appears |
| `outHold` | 4 | seconds a participant without valid time (DNF, DSQ) stays visible |
| `neighbours` | 2 | ranks shown before and after the participant in the ranking |
| `delay` | 0 | milliseconds all data is delayed, to match the latency of the camera feed |
| `focus` | `finish` | with several participants on track: `finish` shows the one who started first, `start` the one who started last |
| `scale` | 1 | scales the whole overlay |
| `demo` | – | simulates a race without RaceHorology (`demo=2`: 2nd run) |

The logic lives in `src/overlay/overlayModel.ts` (pure state machine: which participant is shown, clock, hold times), what is shown in `src/overlay/view.ts`.

Building `RaceHorology.csproj` runs `npm ci` / `npm run build` automatically and copies the result to `webroot\`. Pass `/p:SkipWebBuild=true` to skip this if Node.js is not installed.
