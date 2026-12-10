# PR 469 — tabletop objects, mounts, and notes

RedSprite · Microsoft Edge · source revision `b961461ee8460c43d401c10e0a1b4ae062b78c51`.

| Viewport emulation | Create object | Placed object and note |
| --- | --- | --- |
| Phone portrait, 320 × 740 | [Dialog](objeto-320x740.png) | [Map](anotacao-320x740.png) |
| Phone landscape, 740 × 360 | [Dialog](objeto-740x360.png) | [Map](anotacao-740x360.png) |
| Tablet, 768 × 850 | [Dialog](objeto-768x850.png) | [Map](anotacao-768x850.png) |
| Desktop, 1440 × 900 | [Dialog](objeto-1440x900.png) | [Map](anotacao-1440x900.png) |

[Desktop with a simple mount](montaria-1440x900.png).

- The actual production tabletop components, theme and state reducer ran inside an isolated browser fixture with fictional data. This is not a production service or physical-device run.
- On all four viewports: saved a reusable stone column, placed it via keyboard, chose a yellow note, positioned it, saved the text and checked that the note fit horizontally. Checked actual computed ink and paper colors in the dark theme. Four configured text/background pairs calculate to 8.15–8.57:1 contrast.
- Desktop: added and placed a simple mount, used drag/drop for a second note, opened the existing note in a simulated player's separate tab, confirmed it had no edit control, reloaded the GM's view and removed the note. The player view lost the note and its dialog. The fixture uses local storage for the snapshot and cross-tab events; it does not claim Firebase end-to-end synchronization.
- The 24 domain, API-transaction and UI regressions cover role checks, stale/concurrent updates, retry without losing input, material Toughness and non-combat markers. The styling correction above was verified by running the browser fixture again.

Canon: *Mutants & Masterminds Deluxe Hero's Handbook*, 3e, printed p. 244 (object material Toughness) and pp. 221–225 (full vehicle traits). The scene note and the simple visual mount do not invent traits or add combatants.
