# Compact Status page

Compared base `87389770` with the redesign on the same local fixture in Ego Browser, using the existing Salmonsnake space.

| Viewport | Before | After |
| --- | --- | --- |
| Desktop, 1440 CSS px | [Screenshot](before-1440.png), 1,531 px content height | [Screenshot](after-1440.png), 1,171 px |
| Phone, 390 CSS px | [Screenshot](before-390.png), 2,040 px content height | [Screenshot](after-390.png), 1,874 px |

Heights are from the initial viewport before scrolling. Actual heights vary with sheet contents and lazy-loaded sections.

## Design review

- The first pass put attributes and progression in a shared grid row. That still left a visible hole beneath Attributes until the taller progression panel ended. The final layout uses two independent stacks: Stats and skills on the left, progression and other capabilities on the right.
- On narrow screens, the reading and keyboard order follow the single-column layout. A focusable jump target keeps Defenses and Power Points reachable without scrolling through a long skill list.
- Attribute colors use the canonical hues on a narrow accent and dice icon without making color the only identifier. Names and totals stay high contrast. All eight attribute dice buttons, and the defense dice buttons, are 44 px.
- Campaign advancement remains a disclosure with the same rules and is compact when closed.

## Validation

- Compared both layouts in Ego. Verified no horizontal overflow at 320, 390, 768, 1024, 1280, 1440, and 1640 CSS px; checked a populated skill list, the narrow-screen jump and focus, attribute edit locking, and campaign advancement disclosure.
- TypeScript and lint passed. Local Vitest: 5,192 passed, 21 skipped (Node 26 built-in Web Storage disabled so jsdom supplies it).
