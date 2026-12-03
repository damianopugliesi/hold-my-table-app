# Chapter 03: Setup and publish

- Due date: 2026-12-08
- Branch: `chapter/03-setup`
- Phase: 1

## Scope

- Onboarding (spec 5): checklist, links to each step, "Pubblica il locale"; redirect to
  `/onboarding` while `published: false`.
- Restaurant essentials (part of 13a): fields of the `profile` step (name, phone, address
  line, city, postal code: spec Q2); no logo, no EN texts.
- Sala minimal (part of 12): areas, tables, shared omakase counter; no combinations.
- Confirmation mode switch (part of 13b) on `PUT /restaurant/booking-settings`.
- Weekly shifts (part of 13c): days, rolling or fixed times, duration, max covers, area,
  active; after-midnight support stays in the form but is not a priority case. No closures.
- OWNER-only editing, read-only for other roles.
- Icons to Material Symbols Outlined (ADR 004, point 4): devops adds the font, frontend-dev
  adds one icon wrapper and replaces the `MaterialIcons` uses.
- Local seed script (devops, scripts only): signs up, verifies via Mailpit and configures a
  restaurant like the first real one (room, omakase counter, aperitivo table).

## Blocked by

- Nothing. Q2 and Q5 resolved 2026-12-03 (spec, Resolved questions).

## Definition of done

- Common DoD of chapter 01.
- From an empty account, an owner sets up restaurant data, the room, the omakase counter,
  the aperitivo table, weekly shifts and manual confirmation, then publishes: verified with
  MSW and by hand on the local backend.
- Unpublished restaurants land on `/onboarding`; `422 ONBOARDING_INCOMPLETE` lists the
  missing steps; `409 CONCURRENT_MODIFICATION` is handled.
- Non-OWNER roles see every setup screen read-only (MSW tests).
- The seed script recreates the configured restaurant on the local backend.
