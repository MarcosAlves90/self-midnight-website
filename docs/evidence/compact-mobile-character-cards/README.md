# Compact character cards

Compared main (`30ac4e52`) and the fix in Ego Browser, in the existing Salmonsnake space. Screenshots use local-mode fixture characters and a fixture folder.

| View at 390 CSS px | Main | Fix |
| --- | --- | --- |
| Gallery | Single column, 336 × 470 px | Two columns, 174 × 244 px |
| Overview | Single column, 288 × 403 px | Two columns, 161 × 225 px |

## Screenshots

- Gallery mobile: [before](before-gallery-390.png) · [after](gallery-390.png)
- Overview mobile: [before](before-overview-390.png) · [after](overview-390.png)
- Identity mobile: [224 px portrait](identity-390.png)
- Desktop: [Gallery](gallery-1440.png) · [Overview](overview-1440.png)

## Validation

- Gallery and Overview at 320, 360, 390, 430, 600, 640, 767, 768, 834, 1024, and 1440 CSS px. No horizontal overflow. At 320 px, the single column caps cards at 208 px.
- Covered long names, hidden status, multiple portrait shapes and a missing portrait. The 5:7 card proportions and independent 44 px targets remained intact. Opened and dismissed the actions menu on mobile, then opened the corresponding Identity page.
- TypeScript, scoped ESLint, and 54 focused Vitest tests passed.
