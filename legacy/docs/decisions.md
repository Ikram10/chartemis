# Decisions log

| Date | Decision | Why |
|---|---|---|
| 2026-11-10 | Name: **Chartemis** (brand + app). Engine keeps the name **SMC Engine V1**. Modules use plain labels. | Confirmed by owner. |
| 2026-11-10 | **Single user now**, multi-user-ready foundations (data under `users/{uid}`, allowlist sign-in, rules in a settings doc). Group features parked (spec §9). | Confirmed by owner. |
| 2026-11-10 | Firebase **Blaze** with a £1 budget alert. Project `chartemis-75566`. | Storage + Cloud Functions require Blaze since Feb 2026; usage stays in the free allowance. |
| 2026-11-10 | Code delivered via GitHub repo `Ikram10/chartemis`. | Owner choice (Q13). |
| 2026-11-10 | Sessions anchored to New York time; DST-mismatch weeks derived with `Intl`, not hard-coded. | playbook.md §1; tested against the playbook's listed 2027 dates. |
| 2026-11-10 | Firebase web config loaded from Hosting's `/__/firebase/init.json` (proxied in dev). | No config files or `.env` to manage; config is not a secret. |
| 2026-11-10 | Rubric's 3 recommended mistake tags seeded as `recommended`, not `active`. | Awaiting Q9; no rule invented. |
| 2026-11-10 | FTMO limits left `null`. | Awaiting Q3; no rule invented. |
| 2026-11-10 | Dev machine Node 24; CI on Node 24. | Node 20 reached end of life April 2026. |
