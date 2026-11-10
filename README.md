# Chartemis

Private trading journal, replay and backtesting app for intraday EUR/USD and USD/CAD.
Chart + Artemis: wait, never chase, one clean shot.

- **Spec:** `trading/chartemis_spec.md` (Claude project "Trading")
- **Rules source of truth:** `playbook.md`, `audit_rubric.md`, `risk_management.md` — every rule in
  `packages/core/src/config/rules.ts` cites its doc section.

## Layout

```
apps/web/          React + Vite + TypeScript + Tailwind app (Firebase Hosting)
packages/core/     Pure rule engines: rules config, taxonomy, sessions/time (Vitest)
docs/              Phase handovers and decisions log
firestore.rules    Allowlist-gated security rules
```

## Commands (run from the repo root)

| Command | What it does |
|---|---|
| `npm install` | Install everything |
| `npm run dev` | Local app at http://localhost:5173 (needs one deploy first — see docs/phase-0.md) |
| `npm test` | Unit tests |
| `npm run check` | Typecheck + tests + production build |
| `npm run deploy` | `check`, then deploy Hosting + Firestore rules to `chartemis-75566` |

Start with **docs/phase-0.md**.
