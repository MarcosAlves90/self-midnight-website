# PR 443 visual evidence

Captured on RedSprite from full Next.js /dashboard/mesas, with synthetic local-mode data and code head 91a58554879500ea39e4638e32451470837640d8.

- Edge 1440x900 and Firefox 390x844: open the old dashboard path for a seeded legacy record; arrive at the global selector with that record unavailable, the canonical table visible, and both row buttons within the card. The legacy data is still present in the synthetic store.
- On both: opening the canonical table shows the character roster control and the Sessao panel without a nested saved-map picker. The page has no horizontal overflow.
- The screenshot account is the built-in local-mode fixture with no real account data. Shared guest access and hosted admission are covered by behavioral/API tests rather than these local-mode screenshots.
- Rules reference: Steve Kenson, Mutants & Masterminds Deluxe Hero's Handbook, 3e, printed pp. 235-236. Initiative governs a conflict; late arrivals join the existing order. Changing map navigation does not change those rules.