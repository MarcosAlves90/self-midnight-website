# PR 469 — integrated RedSprite check

Microsoft Edge, isolated fixture with the actual tabletop map/tray components, MidNight theme, and real scene and removal reducers. Fictional test data; no production services or physical-device access.

- Application code: `24d143f51090454bb615e51294267a67ec070d68` on main `86ec3fd2` (#465, #466, #467). Final PR head `49d10d77ae930004c876b59e14663452a4d0b742` adds only the passing parked-row regression.
- 30 focused tests passed together after integrating; a further UI regression passed in the rerun (31 distinct passing cases). Covered scoped permissions, version conflict handling, canonical material, note save/retry, legacy form removal, sheet consultation and vehicle preparation preserved, and parked object reuse without replacing its session state.
- The browser checked object creation and placement plus note placement, editing, edge fit and contrast at every emulated viewport. Desktop additionally removed the object from the real context menu (**Mestre → Remover da mesa**) and repositioned the same stored record, placed a simple mount, dragged a note, and verified player read-only access and cross-tab removal. Cross-tab sync in this fixture uses browser storage, not Firebase.

| Viewport | Object form | Place and edit note |
| --- | --- | --- |
| Phone portrait, 320 × 740 | [Form](objeto-320x740.png) | [Map](anotacao-320x740.png) |
| Phone landscape, 740 × 360 | [Form](objeto-740x360.png) | [Map](anotacao-740x360.png) |
| Tablet, 768 × 850 | [Form](objeto-768x850.png) | [Map](anotacao-768x850.png) |
| Desktop, 1440 × 900 | [Form](objeto-1440x900.png) | [Map](anotacao-1440x900.png) |

[Repositioned object](objeto-reposicionado-1440x900.png) · [Simple mount](montaria-1440x900.png)

Canon: *Mutants & Masterminds Deluxe Hero’s Handbook*, 3e, printed p. 244 (Toughness of Materials) and pp. 221–225 (full vehicle traits). The simple marker and annotation do not invent rules or add combatants.
