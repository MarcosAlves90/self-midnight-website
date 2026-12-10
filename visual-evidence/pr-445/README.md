# PR #445 — Enhanced Trait browser evidence

Application commit: `e5255dae0e5b2dee0098ee7b78be08ae980b59b5`.

These are isolated browser renders of the actual power editor component and cost calculation with synthetic data, not screenshots of the full application route. The fixture adds the surrounding price-summary panel. Screenshots contain no user data.

- Edge desktop: mixed traits, linked reduced Stamina, and Limited scoped to Strength. The real pricing function returns 3 PP: 1 for the linked Strength/Reduced Stamina line plus 2 for Intimidation.
- Firefox mobile (390 × 844 viewport; full-page image): one Ultimate Effort purchase per distinct focus, priced separately, with the warning that application in Mesas requires the GM.

Mesas runtime behavior is covered separately by the engine regression suite, including turn expiry and power-level caps.
