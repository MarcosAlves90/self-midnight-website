# Midnight #615: shared public background blur

Baseline: 5472885f028aea21724e0d0193e43e78bb0635d2. Candidate: 03db5ad5bacff626336132d66f09a56255d56275.

Captured in Ego Chromium using local production-mode preview builds and fake
authentication configuration. No accounts, credentials or real user data
were used, and no authentication submission was made. The two desktop GIF
screenshots may show different moments of the same animation; compare the
mobile stills for a fixed frame. This is not physical-device or Safari evidence.

Cloudinary public delivery was checked for four scenes. First-frame JPEG size
also decreased for each scene. Desktop animation retained its verified frame
count and duration:

| Scene | Original GIF | Blurred WebP | Frames | Duration |
|---|---:|---:|---:|---:|
| Hero | 2,556,617 B | 904,734 B | 96 | 11.52 s |
| Secondary landing | 376,094 B | 195,398 B | 42 | 3.70 s |
| Login/signup | 376,704 B | 275,534 B | 52 | 2.28 s |
| Privacy banner | 626,004 B | 235,120 B | 48 | 1.72 s |

Hero desktop is pre-resized to 960×480: full-size processing exceeded the
provider's 50 MP frame budget. Still selection remains width ≤ 768 px or
reduced motion. Throttled mobile comparison: 390×844; 100 ms artificial
latency at 200,000 B/s down; three runs each per cache condition; values
are in throttled-mobile.json. These are local measurements, not a claim
about production performance. Chromium also verified 844×240 fine-pointer
edge coverage and a blocked static image's themed fallback. Gecko checked
one selected image per route (or cache reuse), including both auth pages.
