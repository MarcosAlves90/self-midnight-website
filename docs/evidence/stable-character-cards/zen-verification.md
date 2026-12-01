# Zen regression verification

Tested in the installed Zen 1.24.3b binary (Gecko 160), headless with a temporary profile. The prior main revision was `05a0a8ae`; the tested fix was `487a1801`. Both local previews used the same synthetic folder and four cards with square, tall, wide, and absent portraits. One card carried the existing hidden-status footer.

| Viewport | Main: maximum card width / document width | Fix: maximum card width / document width |
| --- | ---: | ---: |
| 1638 px | 1294 / 2385 px | 246 / 1638 px |
| 1440 px | 1294 / 2431 px | 262 / 1440 px |
| 768 px | 336 / 756 px | 336 / 756 px |
| 390 px | 336 / 378 px | 336 / 378 px |
| 320 px | 336 / 352 px | 276 / 308 px |

The Gallery bug reproduced on main at desktop sizes and 320 px. On the fix, the card surface matched the outer 5:7 frame, the images stayed in their art panels, and the document did not overflow. The Gallery retained desktop hover; opening the actions menu stopped its tilt and did not navigate at 1440 or 390 px. Escape closed the menu in both cases.

Three Overview↔Gallery round trips on the fix produced 108 Overview card samples with no oversize, surface mismatch, or transform. The reported Overview flicker did not reproduce on main in this isolated fixture either. This confirms stable geometry on the fix during the tested route transitions, not a before/after reproduction of the flicker.

[Gallery before](zen-gallery-before.png) · [Gallery after](zen-gallery-after.png) · [Mobile Gallery](zen-gallery-mobile.png) · [Overview](zen-overview.png) · [Measurements](zen-metrics.json)
