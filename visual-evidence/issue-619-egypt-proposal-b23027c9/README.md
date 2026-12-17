# Egypt proposed artwork · issue #619

Reviewed implementation: b23027c9. Chromium, actual CharacterCardSurface,
fictitious portrait, local Next.js development. Viewports: 1440, 768, 390 and
320 CSS pixels wide, all 920 pixels high. Captures show modern vs Egypt for
long name/NP 99, existing fictional portrait, fallback portrait, effective
hidden rail, and independent accent. Same 5:7 geometry and heading/action
positions; zero horizontal document overflow or external requests, and the
first action is reachable by Tab. The app's existing Next development
indicator may appear in the screenshots; it is not part of the artwork.

To replay in a disposable worktree at the reviewed revision, copy fixture.tsx
to src/app/qa-card-619/page.tsx and start the Next development server in
local mode at 127.0.0.1:37619. Run review.cjs with PLAYWRIGHT_DIR set to the
local Playwright module, CHROMIUM set to the local Chromium executable and a
writable screenshot output directory as the first argument. Remove the
temporary fixture after review. Do not install this route in production.
