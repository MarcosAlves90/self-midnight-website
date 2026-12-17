# PR #673: WebKit fixture recheck

Exact application HEAD 6ed2da425c95cb5390d9ad7fe3d3034975060aa4.
Playwright WebKit (local embedded engine, not Safari or a physical device).
The checked-in shared card and the previously published fictional
preview fixture were served in local mode over loopback.

At 1440/768/390/320 CSS px, Modern and Egyptian card geometry, heading,
action targets, official NP text, hidden status, and accent matched.
The default surface had no clip; the Egyptian surface had its proposed
clip. Fixture controls passed programmatic focus and pointer actionability
checks. Zero horizontal overflow and zero external requests.
Conservative fallback-to-gold gaps: 23.8/23.8/11.3/6.7 CSS px.

This is synthetic display evidence, not WebKit export or native Safari
coverage, not sequential keyboard navigation, and not live activation.
Compare the log and the fallback-card crops in this directory.
