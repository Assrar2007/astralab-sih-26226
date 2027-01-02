# AstraLab

A mission-control web app for a student planetary rover: plan a route, see what it will cost in power and time, run it in a simulator, inject faults and review what happened.

Built for Smart India Hackathon, problem statement 26226: "Student Innovation — Space technology refers to the application of engineering principles to the design, development, manufacture, and operation of devices and systems for space travel and exploration".

**Live demo:** https://astralab-sih-26226.vercel.app

> AstraLab is an independent student concept. It is not affiliated with ISRO or any space agency. With no hardware connected, all telemetry comes from a labelled, deterministic simulator.

## Why

Student space projects often stop at a slide deck or a single hardware build. We wanted the whole loop in one place: plan a rover mission, check whether the battery and time budget hold up, run it, deal with faults as they happen, and keep a record you can show a judge or a teacher. All of it runs on a laptop with no accounts and no cloud.

## What you can do

- **Plan** a route on a 0–100 m grid, choosing an action at each waypoint (survey, panorama, relay burst and so on), validate it, and import or export it as JSON.
- **Analyse** route length, duration and energy, with the working for each estimate shown. Move assumption sliders, mark hazard zones and compare two or three plans side by side.
- **Pick payloads** (Environmental Sensor Pack, Terrain Camera, Sample-Observation Log) and see the change in mass, energy and data against the deck limit.
- **Simulate** a run at 1×, 2× or 4× speed in one of four scenarios, inject low battery, sensor, comms or mobility faults, then acknowledge and mitigate them.
- **Review** the operations timeline with filters, a telemetry snapshot for each event and replay. Export JSON or print a report.
- **Verify** on the Verification Bench, which runs 24 expected-vs-observed software checks per scenario.
- **Plan hardware** in the Hardware Lab: a proposed block diagram, an indicative BOM, a staged build plan and a telemetry packet validator.

## How it works

The simulation engine, estimates, timeline, portfolio and bench checks are pure TypeScript functions in `src/domain/` and `src/sim/`. Pages call them and render the result. Runs use a seeded Mulberry32 generator, so the same seed gives the same run. Every page has its own hash URL, so back, forward and bookmarks work.

Data is saved in the browser under `astralab.workspace.v1` (schema version 2). Older workspaces are migrated on load. If saved data is damaged, valid plans and runs are kept and the original text is copied to a backup key. Up to 50 runs and 30 bench results are kept.

A future ESP32, Arduino or Raspberry Pi rover would send JSON frames in the `astralab.telemetry.v1` format. `src/sim/hardwareAdapter.ts` validates them with Zod.

## Tech stack

React 19 · TypeScript (strict) · Vite 6 · Tailwind CSS v4 · Zod · lucide-react · Vitest · hand-written SVG charts

## Run locally

```bash
npm install
npm run dev
npm run test        # Vitest unit tests
npm run typecheck
npm run lint
npm run build
```

No environment variables or API keys are needed. Fonts load from Google Fonts when online; nothing else leaves the browser.

## Project layout

```
src/domain/    types, estimates, payloads, timeline, portfolio, validation
src/sim/       simulation engine, bench checks, seeded PRNG, hardware adapter
src/storage/   versioned localStorage with migration and recovery
src/pages/     one file per page
src/test/      unit tests
```

## Quick demo

1. In **Mission Portfolio**, open a saved plan with **Analyze**.
2. In **Mission Analysis**, open "How each estimate is calculated" and move a slider.
3. In **Science & Payload**, add the Environmental Sensor Pack, then choose **Run this plan**.
4. In **Simulation**, trigger **Sensor Dropout** while driving, acknowledge it and apply the fix.
5. In **Operations Timeline**, filter to faults and replay the run, then export it from **Data & Reports**.

## Status and limits

- All model numbers are classroom estimates (for example 0.45 m/s, a 48 Wh pack, a 15% reserve) and have not been checked against a real rover. Payload values were picked by the team, not taken from datasheets.
- The live simulator runs faster than the planner model so a mission fits in a demo, so their numbers are not meant to match.
- Hazard zones are informational only. Terrain has no elevation data.
- The rover, payload hardware, live microcontroller streaming and field trials are proposed, not built.
- The Verification Bench checks the software against its own rules. It is not a physical test, and there are no browser end-to-end tests.

## Author

Mohammed Assrarullah ([@Assrar2007](https://github.com/Assrar2007)), B.Tech AI & Data Science, BSA Crescent Institute, Chennai.
