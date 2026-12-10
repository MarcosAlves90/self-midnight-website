# PR 458: tabletop layout verification

Captured on RedSprite with the real Next.js /dashboard/mesas route, isolated Firebase emulators and synthetic accounts/characters. No production data or tabletop rules were changed.

- Desktop Edge, 1440×900: room and activity, map tools, scene navigation, bottom dock and camera controls; tools close with Escape and focus returns to the trigger.
- Narrow Edge, 320×740: real Activity panel remains 12 px inside both edges.
- Landscape Edge, 740×360: expanded dock stays readable and its disclosure button receives an actual pointer click. The shorter viewport no longer lets the combat button intercept the tray.
- Checked the primary control zones for overlap at 320×740, 390×844, 656×820, 768×850, 1004×768, 1440×900 and 740×360; these are simulated viewport sizes, not physical phones.

See the [Owlbear room guide](https://docs.owlbear.rodeo/docs/getting-started/) and [asset dock guide](https://docs.owlbear.rodeo/docs/managing-assets/) for the placement reference. Screenshots show MidNight's own theme.

- Edge at 390x844, active combat: End combat does not overlap map tools.
- Edge at 320x740, guest: initiative is visible, while preparing combat and the GM tray are not.
- Edge at 1440x900, delayed placement: the tray shows pending placement and retains the outlined destination until the request resolves.
