# Midnight #522: renderer smoke test on Moto G6 Plus

Firefox ESR headless on the Moto, using the real renderer and a local synthetic fixture. These are not production captures or the full Mesa console. On desktop-width viewport 1040x783 the authoritative d20 is 17; on the 390x740 iframe the authoritative faces are 1, 15 and 20. The fixture also checked nonblocking pointer behavior and that opt-out and reduced-motion did not request the renderer chunk or a receipt.

## Integrated Mesa console

The console captures replay the actual EncounterLiveConsole and application CSS at code e62ff1eba052e3cdfb13167d68be44cad521af90 with synthetic data and transport on the same Moto Firefox ESR. The mobile console is the 390 x 740 iframe on the left; the empty area is the harness, not a Mesa layout gap. Viewport and scroll width matched at 1040 and 390 CSS pixels. The dice panel measured 66 x 66 and 178 x 66 CSS pixels, stayed within each viewport and did not receive pointer events. The integrated opt-out smoke saw no overlay or receipt request. This is not an authenticated production session.

## Review regression: large rolls above tabletop controls

Firefox ESR on the Moto, real Mesa console and CSS at d2a6cd4f9c7499f9fbd0a462cfe8adfaaa9b8859, synthetic transport and fixtures. The app is the narrow 390x740 frame on the left. All 25 and 128 faces are present: six in the animated canvas, the rest as exact static tiles. The overlays measured 298x160 and 298x286 CSS pixels respectively, with no horizontal overflow, no pointer interception, and their bottom edge above the zoom controls. The same replay smoke checked 1 and 3 dice and no overlay/request after opt-out. These are not production captures.
