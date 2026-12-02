# Progress

<!-- One line per task: date | task | what was done | what changed vs the plan -->
2026-11-30 | Design review of stitch_design | Wrote docs/design/review.md (8 blocking, 21 major, 15 minor) and docs/design/tokens.md; all blocking recommendations accepted | Added tokens gutter-sm2, sizes, scrim; input border changed to outline
2026-12-02 | Write docs/spec.md | v1 scope, screens, roles, out of scope | v1 is a responsive web app instead of phone-only native (design review B8 changed)
2026-12-02 | ADR 001 web session token storage | Proposed: access token in memory, refresh token in the API HttpOnly cookie, single-flight and cross-tab refresh | Amends the CLAUDE.md expo-secure-store rule once accepted
2026-12-02 | Devops task: fonts and icons | Wrote docs/tasks/devops-fonts-icons.md (expo-font, 3 Google Fonts, MaterialIcons coverage check) | Not installed: no package.json yet and dependencies belong to devops
2026-12-02 | Accept ADR 001 | Status accepted; CLAUDE.md token rule updated in the working tree (not committed, file has other pending edits) | — 
2026-12-02 | Backend answer on web sessions | ADR 001 consequences updated (same site, custom domains, port 5173); wrote docs/tasks/devops-web-hosting.md | Sliding vs absolute 30-day session still open
2026-12-02 | Hosting decision | Web app and API on one origin https://holdmytable.devarchitect.it behind a reverse proxy on the user's VPS | — 
2026-12-02 | Write docs/architecture.md | Routes, guards, responsive shell, query keys, auth, errors, theme, infrastructure, open decisions; ADR 001 records the sliding 30-day session | Detail route uses the reservation code (no GET by id in the API); spec updated
2026-12-02 | ADR 002 frontend libraries | Proposed comparison and recommendations for API client, i18n, dates, forms, e2e | Found a YAML defect in ApiKeyView.prefix in the contract
2026-12-02 | Accept ADR 002 | Libraries recorded in architecture.md; devops task docs/tasks/devops-frontend-libraries.md; CLAUDE.md e2e command changed in the working tree (not committed) | Playwright replaces Maestro for v1
2026-12-02 | Kick-off | Decisions recorded in docs/spec.md (sign-up by direct link only, staff use the owner account, EN complete from phase 1, first restaurant layout, open questions Q1–Q5); chapter files 01–06 with due dates and DoD | Seed script assigned to chapter 03; notes.md is a chapter 01 docs task
2026-12-02 | Task 01-08 API notes | Filled docs/api-contract/notes.md (auth, environments, errors, pagination, upload, rate limits, open items Q2 and Q4); approved by the reviewer after one round | Logo upload types and size not in the contract; task listed a DELETE /restaurant/logo that does not exist (fixed)
