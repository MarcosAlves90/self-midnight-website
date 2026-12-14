# Midnight #616: Toughness adjustment help

Baseline: d5d7723db9b39ba30a492bb2d921006609f89508. Candidate: c21483a19ff9f23c98e9c197d6d7e84fadc20028.

Ego Chromium, local-mode fictional sheet only. The previous explanatory
disclosures occupied 153 px on desktop, 169 px on tablet and 217 px at
320 px when expanded. The new informational tooltip adds no detail row
when there is no real warning or rejected input.

All five primary defense rows measured 53 px at 1440/768 and 69 px at
390/320 both before and after. In the 320 px fixture the input dimensions
remained about 45 × 36 px, the new icon was 24 × 24 px with no horizontal
overflow, and the closed-tooltip input descriptions were present in
Chromium's accessibility tree. Separate rejection, limit and disparity
warnings still display and are keyboard-accessible. Touch long press
is emulated; no physical mobile or screen reader was used.

The screenshots show the old disclosures, the new shared tooltip and
genuine validation feedback. A second Gecko run checked focus, Escape
and aligned rows at desktop and 320 px.
