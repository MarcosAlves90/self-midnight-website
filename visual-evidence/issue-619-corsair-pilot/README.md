# Corsair appearance pilot (#619)

Candidate 14955da25998b1180f74177b2517d84514580ea4; base 80957c963967c3f5ed869c72edf497b7aea18448. Browser measurements used the same pilot sources on preparatory head 32fc229f9834797c8f5fd71352b79c35cc9dc19f, before the catalog-audit-only main refresh.

Synthetic fixtures only. Left is actual modern surface, right is opt-in Corsair. Upper row normal; lower row hidden. Chromium measurements at 1440/768/390/320; Gecko at 1440/390/320 permits normal float rounding under 0.05px. This checks geometry and the preserved hidden cue, not final art approval, physical mobile or pilot PNG parity. No stored state, route for real users, or production network.

## Exact passed revision

Replayed both visual comparisons directly on published candidate 14955da25998b1180f74177b2517d84514580ea4, base 80957c963967c3f5ed869c72edf497b7aea18448. Exact fixture and surface/style blob IDs are in exact-source-blobs.txt. The fixture was copied unmodified to a temporary local route and removed. Chromium additionally scrolled each of its four synthetic card action buttons into view at each viewport, verified the real center hit via DOM hit-testing, and confirmed focus when invoked, all 16 paths. No claim of real gallery menu interactions or physical devices. The exact captures are named exact-[width].png.
