# PR #454 — Shared and effect descriptors

Source: `61baccf6d94ef239044832382040ee540f825ad1` (RedSprite).

- Edge desktop (1440 × 900): shared **Magia** is visibly inherited by **Rajada ígnea**; local **Fogo** combines only with that effect.
- Firefox mobile (390 × 844): shared **Magia** is inherited by **Barreira de gelo**; local **Gelo** is shown without its sibling's **Fogo**.
- In both browsers the synthetic scenario exercised editing the shared descriptor, adding and removing a descriptor on one effect, switching effects, reload persistence, and absence of horizontal overflow or page errors.

These are actual MidNight descriptor editor components, styling and descriptor resolver in an isolated browser fixture, not screenshots of the complete signed-in character route. Browser storage is fixture-only; production persistence is checked separately in automated character pack and power builder tests.

Rules: *Mutants & Masterminds Deluxe Hero’s Handbook*, printed pp. 188–190 (Alternate Effect and arrays) and 204–207 (Descriptors). Page references are paraphrased in the PR; no handbook images or personal data are included.
