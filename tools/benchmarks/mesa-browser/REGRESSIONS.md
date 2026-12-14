# Mixed tabletop regression harness

This opt-in harness mounts the real `EncounterLiveConsole` with fictional data.
It is separate from the [performance benchmark](README.md): reference scenes,
runner defaults and Moto G6 records are unchanged.

## Browser scenarios (synthetic transport, not production authentication)

From the repository root, start a loopback-only Vite server:

```sh
MESA_REGRESSION=1 MESA_BENCH_PORT=19649 \
  node node_modules/vite/bin/vite.js --config tools/benchmarks/mesa-browser/vite.config.mjs
```

Create a disposable **Ego Browser** workspace with `p1`, not a saved review
workspace. Set its numeric ID below. The runner uses a second page (`p2` if
already created; otherwise omit the `peer` field to let it create one). Run
twice and keep the JSON lines alongside the exact `git rev-parse HEAD`.

```sh
{
  printf '%s\n' 'const regressionOptions = {"space":5,"peer":"p2","evidence":"/tmp/mesa-regression-images"};'
  cat tools/benchmarks/mesa-browser/regression-ego.mjs
} | ego-browser nodejs
```

The default matrix uses desktop mouse and keyboard (1440×900), touch emulation
(390×844 and 844×390), and two local browsing contexts relaying messages via
BroadcastChannel. It checks real hit targets, keyboard focus, bounds, stage
visibility, and local pan versus persisted movement. It holds the drag-preview
response, canonical command and watcher deliveries separately; watcher queues
can be delivered newest first. A native rapid mouse drop can commit or fail
while the trace logs distinct painted positions. These are UI and transport
observations, not evidence from a physical touchscreen or from production.

An expected failure can be demonstrated by setting `"invert":true` (demands two
writes and must exit nonzero with “one canonical write for a successful drop”).
The runner verifies #531 by default: empty click/tap clears all selected
pieces, hides Group, and writes nothing. Set `"strictClear":false` only when
characterizing selection on a compatible older build. A two-finger touch gesture must keep the current selection. The grouping matrix also
checks #532: Shift works without a desktop toggle, the mobile toggle is
keyboard-operable, group and ungroup each send one simulated command, and
touch-to-mouse and capability changes do not leave the mode armed. Layout
checks compare the group controls against the existing docks. Use
`"groupingOnly":true` to run only the grouping, overlay and hybrid scenarios.
The existing ownership/lock badge interaction on tiny tokens remains out of scope.

Add new cases to `regression-ego.mjs`; use the gate/pending helpers and real DOM
observations rather than sleeps. The narrow group adapter handles group/ungroup
for the fixture; it does not implement move-group, authorize accounts, or persist anything. Fixture art mutations are limited to placement; creation, removal and edits
remain unsupported. Do not use this fixture as a permission, performance, or browser
support claim.

## Rapid artwork drop (#533)

Use the same opt-in server, on port 19633 or a port you pass below, and a
disposable Ego space with two pages. The runner records the pointer down/up
interval and rendered coordinates separately from writes and revisions. It
deselects each of the image, stroke and text after release while the first
preview is still outstanding, then independently opens the preview, canonical
write and snapshot gates. Old and new snapshots are delivered in reverse order
to exercise the viewer projection. The observer reload reads one saved
synthetic placement from an isolated local-only storage key which the runner
removes after verification.

```sh
{
  printf '%s\n' 'const rapidOptions = {"space":8,"peer":"p2","port":19633,"evidence":"/tmp/rapid-art-evidence"};'
  cat tools/benchmarks/mesa-browser/rapid-art-ego.mjs
} | ego-browser nodejs
```

The focused component cases separately test cancellation, a failed 409 write
and release projection without claiming real network behavior. The integration
test below also exercises real local Text and Drag routes, authenticated
observer snapshots, a stale update, and fresh sign-in after the commit.
Group offsets remain an independent path; these art traces do not prove
group movement semantics.

## Direct artwork movement (#534)

The focused runner demonstrates starting on the visible body of an unselected
image, stroke or text at desktop and mobile sizes. It tests the stroke above
an overlapping image, one placement for the hit object, grab offset, and reload
from the same isolated synthetic store. The default matrix covers Shift and
individual/group actions; the component suite separately covers tap selection,
pinch, locked and grouped guards, cancellation and controls at drop.

```sh
{
  printf '%s\n' 'const directOptions = {"space":9,"port":19634,"evidence":"/tmp/direct-art-evidence"};'
  cat tools/benchmarks/mesa-browser/direct-art-ego.mjs
} | ego-browser nodejs
```

Use the opt-in Vite server on the matching port. This is not hosted permission
or physical touchscreen proof.

## Selection position controls (#544)

Use the opt-in Vite server at port 19644 (or pass a different port). This
exercise starts a fictional movement-capable pilot and remote vehicle. It opens
the actual landscape/compact context menus and verifies that generic Move is
absent, then selects each art kind, token, remote vehicle and scene note to
open the separate position control. Only confirmation writes. Exercise
keyboard activation/focus restoration at desktop width, CDP touch at portrait
width, and the read-only player view. The separate component cases retain
vehicle and created-object actions and stale/locked behavior. The script also
removes selected art through a synthetic watcher snapshot and verifies that
no participant or remote vehicle dock reappears after deletion (#611), without an extra write.

```sh
{
  printf '%s\n' 'const positionOptions = {"space":11,"port":19644,"evidence":"/tmp/position-control-evidence"};'
  cat tools/benchmarks/mesa-browser/position-control-ego.mjs
} | ego-browser nodejs
```

## Inline text editor (#535)

Use the opt-in loopback Vite server at port 19635. The real console is exercised
in a disposable Ego Browser space. Pass its ID:

```sh
{
  printf '%s\n' 'const inlineTextOptions = {"space":12,"port":19635,"evidence":"/tmp/inline-text-evidence"};'
  cat tools/benchmarks/mesa-browser/inline-text-ego.mjs
} | ego-browser nodejs
```

The script uses keyboard text/line breaks, a second fictional browser until
reload, an injected failed edit (keeps the open draft), and CDP touch near a
mobile map edge. The 390×480 viewport simulates reduced height, not a physical
phone keyboard. Composition and a new revision during editing have component
coverage. The separate local emulator verifies create/edit/reload and permission
checks with distinct authenticated SDKs through real routes.

## Pencil color swatches (#536)

With the loopback Vite fixture on port 19636, use a disposable Ego workspace:

```sh
{
  printf '%s\n' 'const pencilOptions = {"space":13,"port":19636,"evidence":"/tmp/pencil-swatches-evidence"};'
  cat tools/benchmarks/mesa-browser/pencil-swatches-ego.mjs
} | ego-browser nodejs
```

The runner checks native radio names, keyboard focus and arrow selection, mouse
and CDP touch with 44 px hit areas, reachable camera controls down to the
500×400 landscape regression, and matches the
selected color with preview, one canonical fixture write and watcher-backed
stroke rendering. It uses the production dark tokens and explicit contrasting
light test tokens (Midnight does not currently expose a light theme).
The final player case verifies that the brush palette is absent.

## Inline sticky notes and text styles (#543)

Use the loopback Vite fixture on port 19643 in a disposable Ego workspace:

```sh
{
  printf '%s\n' 'const stickyOptions = {"space":14,"port":19643,"evidence":"/tmp/sticky-notes-evidence"};'
  cat tools/benchmarks/mesa-browser/sticky-notes-ego.mjs
} | ego-browser nodejs
```

Covers keyboard and pointer placement, a disabled-write blank/Escape path,
square note style and width vs font, failed inline edits preserving drafts,
focus staying on a newer camera control after a held save completes,
text style, measured mixed group bounds, and a second fictional viewer plus
reload. The touch run uses CDP, not a physical touchscreen. The isolated real
Auth/Firestore suite also checks styled map-art commands, rejection while a
note is locked, and atomic style updates after an authorized unlock.

## Direct note and map-text editing (#572)

The shared editor now uses Enter for a newline. Use Control+Enter,
Command+Enter, or the visible save button to save. Escape discards the draft.
Clicking outside can save a valid change, but camera controls keep the editor
open. A blank new draft or unchanged existing draft does not write. Text-tool
placement and note-tray placement still use Enter when focus is on the map.

Run the opt-in synthetic fixture in a disposable Ego workspace with two
agent-owned tabs. Set `baselinePort` only when a verified earlier build runs:

```sh
{
  printf '%s
' 'const directNoteOptions = {space:24,actor:"p2",peer:"p3",port:19649,evidence:"/tmp/direct-note-proof"};'
  cat tools/benchmarks/mesa-browser/direct-note-ego.mjs
} | ego-browser nodejs
```

Covers display-frame caret placement, distinct note and label styling, no-op
save, remote lock and unlock, keyboard and touch input, outside commit, camera
zoom, watcher synchronization and reload. A clipped note offers a non-modal
full-content view instead of a redundant read action on a readable note. The
local backend case separately covers a rejected locked edit and a valid style
update after unlocking. Browser touch is emulated, not physical.

Run `direct-note-safety-ego.mjs` with `directNoteSafetyOptions` (space,
page, port, and evidence) for a real short pointer drag followed by a
double-click while the deferred save is pending, then inspect expanded
formatting around the visible camera/tray/play/tool docks. The keyboard
case shrinks only the reported visual viewport; it is an emulation of a
software-keyboard overlay, not a physical keyboard. Both Save and Cancel
must still be directly hittable while options scroll within the free rectangle.

## Stroke resizing (#537)

With the loopback Vite fixture on port 19637, use a disposable Ego workspace:

```sh
{
  printf '%s\n' 'const resizeOptions = {"space":15,"port":19637,"evidence":"/tmp/stroke-resize-evidence"};'
  cat tools/benchmarks/mesa-browser/stroke-resize-ego.mjs
} | ego-browser nodejs
```

The matrix measures visible ink, round caps/joins, SVG hit boundaries,
centerline and anchor before, during a held write, after save and on reload.
It covers horizontal/vertical/diagonal/closed strokes, thin/thick ink, 1×
baseline and both 0.5× and 2× controls, plus a degenerate round dot, CDP touch,
camera zoom, group ink bounds, empty-canvas touch assistance (including selecting a saved group without individual resize), and image aspect-ratio compatibility. The
separate real Auth/Firestore case verifies a half-size vertical placement,
immutable source data, permissions, revisions and a fresh viewer.

## Real local Auth + Firestore (separate Node SDKs)

Use Java 21 and Firebase Tools from the repository. Start fresh disposable
emulators with the repository rules; the suite refuses other hosts/projects.
The example runs the emulators from a temp directory so logs cannot change
tracked files.

```sh
repo="$(pwd -P)"
scratch="$(mktemp -d)"
node -e '
  const fs = require("node:fs");
  fs.writeFileSync(process.argv[1], JSON.stringify({
    firestore: { rules: process.argv[2] },
    emulators: {
      auth: { host: "127.0.0.1", port: 19949 },
      firestore: { host: "127.0.0.1", port: 18949 },
      ui: { enabled: false }
    }
  }));
' "$scratch/firebase.json" "$repo/firebase/firestore.rules"
(
  cd "$scratch"
  node "$repo/node_modules/firebase-tools/lib/bin/firebase.js" emulators:start \
    --only auth,firestore --project demo-midnight-browser-549 --config "$scratch/firebase.json"
)
```

In a second terminal at the repo root (Node 20):

```sh
MIDNIGHT_BROWSER_EMULATOR=1 FIREBASE_PROJECT_ID=demo-midnight-browser-549 \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:19949 \
  FIRESTORE_EMULATOR_HOST=127.0.0.1:18949 \
  npx vitest run src/app/api/encounters/tabletop-browser-emulator.test.ts
```

The GM and player independently sign in to local Auth and subscribe as real
Firestore SDK clients. The test invokes production routes with local ID tokens,
checks an outsider and denied member mutation, reads the final board from a
fresh SDK instance, and replays a genuine captured older projection after the
confirmed one. Ordering is induced at the consumer, not blamed on Firestore.
No DOM, mock ID-token verifier, production credentials or shared tabletop data
are involved in this path. Stop the emulators after the run.

## Layer order and adjacent canvas handoffs (#538)

Start the synthetic console with `MESA_REGRESSION=1 MESA_BENCH_PORT=19638`
as above. Point `MIDNIGHT_SOURCE` at an unchanged checkout to measure the
baseline using the same fixture; keep its port and Vite cache separate.
Use two tabs in a disposable Ego space:

```sh
{
  printf '%s\n' 'const layerTimingOptions={"space":16,"port":19638};'
  cat tools/benchmarks/mesa-browser/layer-timing-ego.mjs
} | ego-browser nodejs
{
  printf '%s\n' 'const handoffOptions={"space":16,"port":19638};'
  cat tools/benchmarks/mesa-browser/canvas-handoff-timing-ego.mjs
} | ego-browser nodejs
```

For the old runtime, pass `"baseline":true` and that server's port to the
layer runner. Record the SHA of each runtime with the results. The first
runner opens production menu widgets, holds each synthetic request for at least
500 ms, and checks the same drawing's painted z-index in the acting tab, the
read-only peer and a reload. Two GM views demonstrate opposite local
projections, one commit, a stale 409 and convergence without an automatic
retry. A forced 503 during recovery verifies the retry button makes only
another read and restores commands. The second runner labels separately the local draft/trail and the
first durable group, text or drawing DOM. Timestamps use DOM mutations and the
simulated commit, not browser compositing, physical touch, server throughput or
production latency. Firestore/Auth route tests separately verify access,
the expected token and exactly one journal entry for accepted concurrent moves.


## Layers tool (#540)

Use two tabs in a disposable Ego space with the synthetic console running
on loopback (`MESA_REGRESSION=1 MESA_BENCH_PORT=19640`):

```sh
{
  printf '%s\n' 'const layerPanelOptions={"space":17,"port":19640};'
  cat tools/benchmarks/mesa-browser/layer-panel-ego.mjs
} | ego-browser nodejs
```

The fixture includes placed tokens, a remote vehicle, a placed rules object,
a post-it, an image, a stroke, ordinary text and distant long text. Compare
panel order with the actual z-index of each layer, not DOM order or initiative.
Observe the active apparent identity, private source labels and unplaced records
excluded from the list. One GM changes the stack while pending; a second
read-only tab and a reload converge only after commit. Verify the label text
does not depend on paint rank. Locate distant text without zooming or writing;
check focus on return and the compact 390×844, 500×400 and 320×568 controls.
The short screen tests use CDP touch, not a physical device. Empty/loading and
read retry are exercised separately by the component tests.

Run the crowded-stack visibility check in the same disposable space:

```sh
{
  printf '%s\n' 'const coveredLocateOptions={"space":17,"port":19640};'
  cat tools/benchmarks/mesa-browser/locate-covered-layer-ego.mjs
} | ego-browser nodejs
```

The 26-layer variant places an opaque top card over the located layer. The
probe temporarily opts the passive ring into hit testing, without sending an
event, then restores pointer behavior. It checks that the ring remains above
the opaque card and introduces no write. The modal read-recovery test also
covers a 503 after a prior successful snapshot: it keeps the list and offers
a GET-only retry from inside the dialog.

## Account-wide tabletop preferences (#541)

Run the local console on port 19641 (`MESA_REGRESSION=1`), with two pages
inside a disposable Ego space:

```sh
{
  printf '%s\n' 'const personalOptions={"space":18,"port":19641};'
  cat tools/benchmarks/mesa-browser/personal-preferences-ego.mjs
} | ego-browser nodejs
```

The fixture scopes preferences to fictional accounts, not scenes. It checks
the default-off image and note menu alternatives (selection dock, context
click and keyboard), a held optimistic write, a different table and reload,
the second account remaining unchanged, 503 rollback and refresh, and the
accessible switch and selected-object action on a 390×844 CDP touch viewport.
The synthetic storage is not evidence of real authentication. The opt-in
Auth/Firestore suite covers independent tokens, the account-bound server API,
denied cross-account input, direct-client rule denial, a second session, and
no encounter version change. The preference is server-only and is deleted
with the account; it does not share the dice store or participate in the
scene audit.

Also run the default-off chooser-to-action keyboard handoff:

```sh
{
  printf '%s\n' 'const prefLocateOptions={"space":18,"port":19641};'
  cat tools/benchmarks/mesa-browser/pref-locate-focus-ego.mjs
} | ego-browser nodejs
```

It covers image, stroke and text through Layers plus the existing piece finder,
then opens each correct dock menu with Enter without writing the scene.
The emulator rules suite covers successful administrative deletion and a
provider failure that leaves a durable deletion fence: the private setting
is retained for recovery but cannot be read or changed until resolved.


## Shared object context menu (#542)

Use a disposable Ego workspace with one tab and the same opt-in loopback server:

```sh
{
  printf '%s\n' 'const contextMenuOptions = {"space":5,"port":19649,"evidence":"/tmp/mesa-context-menus"};'
  cat tools/benchmarks/mesa-browser/object-context-menu-ego.mjs
} | ego-browser nodejs
```

Checks menu and focus parity on the fictional tabletop for placed tokens, map
art, notes, mounts, remote vehicles and groups; verifies the default HUD, one
menu owner, no unintended write on hold, editor handoff, and drag/pinch
arbitration. For #578 it also verifies a single horizontal selection row,
precision before actions when both apply, and invocation-specific menu anchors
(pointer, focused surface, toolbar control and held touch). Touch is Chromium
emulation, not a physical device. Keep the
personal preference and exact-position regressions as separate checks.

## Artwork keyboard focus without a floating Move handle (#574)

```sh
{
  printf '%s\n' 'const artFocusOptions = {"space":5,"port":19738,"evidence":"/tmp/mesa-art-focus"};'
  cat tools/benchmarks/mesa-browser/art-keyboard-focus-ego.mjs
} | ego-browser nodejs
```

Use a disposable space and the opt-in synthetic loopback fixture. Images,
strokes and text retain a click-through keyboard target and visible focus
outline, quarter-cell arrow movement, full-cell Shift movement and independent
precision positioning. Map-focused arrows still pan. The opt-in indicators
fixture verifies that selected locked artwork shows one shared lock cue, with
no move write. The direct-art and rapid-art regressions now drag only painted
surfaces; the workspace suite retains the resize hit target even when an
oversized stroke has a clipped keyboard outline.

## Map-first mobile tabletop (#595)

Run the same fictional fixture against the candidate and an optional untouched
baseline source with `MIDNIGHT_SOURCE` and a different loopback port:

```sh
{
  printf '%s\n' 'const mobileCompositionOptions = {"space":7,"port":19740,"baselinePort":19741,"evidence":"/tmp/mesa-mobile"};'
  cat tools/benchmarks/mesa-browser/mobile-composition-ego.mjs
} | ego-browser nodejs
```

The shared workspace observer chooses the mode from measured width and height,
plus coarse-pointer capability for short landscape. It reserves visible controls,
safe areas, the command bar, combat strip, and the actual visual viewport.
Mobile command buttons disclose one primary panel at a time; inactive panels
remain mounted for recoverable state but are hidden and inert. Existing desktop
rails keep their controls. Piece placement parks the library, focuses the board,
and returns to the Peças command without discarding the browsing query. Grouping
is an opt-in Cursor action on touch; only an active selection adds map controls.
The same authorized advance button is moved to combat status, not cloned.

Use the synthetic traces to compare an 8-pixel map hit grid, not total rendered
pixel area. The tests cover 320, 390, 430, coarse short landscape, tablet and
wide desktop, 44 px command targets, focus, exclusive panels, drawer browsing,
placement, context and permissions for combat and text access, rotation,
draft preservation and routine movement notices. CDP touch and shortened
viewport do not replace hardware, Firefox or a real soft keyboard.

## Shared workspace dock clearance (#550)

Run this scenario against the opt-in loopback fixture in a disposable Ego space:

```sh
{
  printf '%s\n' 'const clearanceOptions = {"space":5,"port":19649,"evidence":"/tmp/mesa-clearance"};'
  cat tools/benchmarks/mesa-browser/dock-clearance-ego.mjs
} | ego-browser nodejs
```

At 320×568, 390×844, 844×390, 768×1024 and 1440×900, test sidebar compact
and expanded, tray closed/compact/expanded, dice, a real art resize handle,
and the Layers dialog. Assertions exclude the deliberate modal overlap
while Layers is open; its close control must be hittable and return focus.
On narrow/short workspaces, check Tab cannot reach the rails while the tray
has priority. Also shrink a wide expanded-tray workspace while a rail owns
focus and verify the handoff. The fixture's dice receipt remains artificial,
and CDP touch is not a physical handset.

### Layout source inventory

- The workspace defines safe-area edges and the camera stack in CSS; the
  camera's measured height feeds the stack used by the narrow tray, camera
  settings panel, and map notice. The notice also clears the measured tray.
- A workspace-scoped ResizeObserver tracks the few live slots, including
  dynamic selection, group, brush, and settings panels. The same map-relative
  rectangles inform art handle placement and dice presentation. This replaces
  the per-selected-art tray lookup/observer and the dice wrapper's fixed
  bottom offset. Observation responds to slot/viewport size and workspace
  scroll, never an object pointer move.
- The previous narrow-container and short-window tray/rail hiding branches
  now mark one priority contract with the same OR condition. Hidden rails
  are inert, and workspace focus restoration falls back to the tray or map.
- Deliberately local: the standalone non-docked tray fallback and the brush
  palette's narrow-landscape editor sizing remain. Sidebar contents (#539)
  and dice timing, appearance, and component internals (#547) remain owned
  by their feature slices.

## Unified play sidebar (#539)

Run on the opt-in loopback fixture in a disposable Ego space:

```sh
{
  printf '%s\n' 'const sidebarOptions = {"space":21,"port":19711,"evidence":"/tmp/mesa-sidebar"};'
  cat tools/benchmarks/mesa-browser/play-sidebar-ego.mjs
} | ego-browser nodejs
```

Covers GM and player in free play and combat at 320×568, 390×844, 844×390,
768×1024 and 1440×900. Check stable controls and accessible names in both modes,
no camera or data mutation, phase/turn, off-turn reaction and save cues,
and focus restoration from dialogs. Extras preserves outside-click focus,
returns keyboard focus on Escape, and hands off focus to the selected dialog. With the tray expanded, verify resizing to a short viewport
keeps the open dialog available and returns focus to the tray instead of the
hidden sidebar. Touch input is Chromium emulation, not physical hardware.

## Dice presentation timing and clearance (#547)

Run the loopback fixture in a disposable Ego space:

```sh
{
  printf '%s\n' 'const diceOptions = {"space":21,"port":19713,"evidence":"/tmp/mesa-dice"};'
  cat tools/benchmarks/mesa-browser/dice-presentation-ego.mjs
} | ego-browser nodejs
```

The fixture measures the first and last Canvas paints and the removal of the
stage. Test closed, compact and expanded trays at desktop, 320 px, 390 px and
short landscape, with 1, 3, 25 and 128 authorized faces. Only six dice may use
Canvas; all remaining faces are static. Assert no control intersections,
input interception, or Tabletop writes. Also test consecutive, private and
opted-out receipts, reduced motion, and disconnect during the reading window. Swap one die for 128 and back
while the tray is expanded; a replacement waits for its own safe placement.
This is synthetic transport; the route/privacy tests remain separate.

## Canvas indicators (#560)

Placed tabletop status cues use `canvas-indicator-layout.ts` and
`canvas-map-indicators.tsx`. Register a future cue once with a stable semantic
ID, priority (smaller is more important), label, glyph, theme classes and
anchor. Ownership starts at bottom-left, current sheet perspective at
bottom-right, and position lock at top-right; top-left is for future contextual
status. Do not reserve slots for absent groups or pass pixel offsets per object.

The policy uses the painted CSS-pixel frame (the rendered footprint, not the
stored world bounds). It scales using the shorter edge, caps the diameter at
20 px, mirrors bottom corners out by 20% of diameter, and keeps top corners
inset. When an adjoining action would cover only a bottom badge's overhang,
that badge is tucked flush to its own corner instead of overlapping or
jumping inward by a whole slot. Clusters grow inward in priority/stable-ID order with a shared edge
budget and at most three spots per corner. The last spot indicates overflow
unless that would replace the only visible primary. Below 12 px the glyph uses
more of the smaller dial; below 2 px or when a control covers all candidate
spots, status stays available through the accessible name, not an oversized
badge. For future in-frame controls, pass control rectangles in frame-local
CSS pixels rather than overriding the anchors. Overlays remain pointer
transparent and do not alter the parent object's bounds or stacking.

Participant/remote-token and note/mount buttons name their own applied states;
unselected art exposes its status as an image label. Selected editable art
already presents a named lock glyph in its existing selection control, so it
does not duplicate the badge over selection/resize controls. Scene-object
participants use the regular token renderer. The tray remains outside the
placed-object convention. Geometry may be a tight painted frame for drawings
or text. Notes and mount labels measure their rendered buttons, including
any transition during layout, rather than the neighboring action controls.


When an attached action hits only the outward overhang, the whole cluster
tucks flush so every subsequent badge keeps its normal spacing. Note and mount
labels reserve a narrow inset status column next to their top-right lock cue.
A neighboring embedded action can slide a marker lock down that same edge;
when even that column is covered, only the decorative glyph is hidden, not the
lock state in the marker button name. The compact Ego fixture checks actual
note text rectangles, selected control and lock clearance, and pointer hit-through.

Run `indicator-layout-ego.mjs` with the local Vite regression server and a
disposable Ego workspace with agent-owned `p1`. For a paired run, start a
second server with the same fixture checkout and `MIDNIGHT_SOURCE` pointing
at the baseline application checkout:

```sh
{
  printf '%s\n' 'const indicatorOptions = {space:5,port:19649,baselinePort:19650,evidence:"/tmp/mesa-indicators"};'
  cat tools/benchmarks/mesa-browser/indicator-layout-ego.mjs
} | ego-browser nodejs
```

Omit `baselinePort` to test only the current candidate. The runner uses
fictional actors, assets and locks and checks desktop/mobile geometry at
normal, minimum and maximum zoom. It records the active-sheet and ownership
bounds and asserts they do not overlap the adjoining embedded action.

## Compact map tool rail (#561)

Historical comparison only: #612 replaced the curved silhouette, permanent
labels and landscape rows. Use `icon-tool-rail-ego.mjs` for the current vertical
rail and mobile tool verification.

Use the same local synthetic fixture to record a baseline and candidate.
Run with a disposable Ego workspace, an agent-owned page and the appropriate
local Vite port for each build:

```sh
{
  printf '%s\n' 'const toolRailOptions = {space:5,port:19649,output:"/tmp/mesa-tool-rail",phase:"after"};'
  cat tools/benchmarks/mesa-browser/tool-rail-ego.mjs
} | ego-browser nodejs
```

Run `phase:"before"` against the old source for baseline geometry. The
candidate checks four vertical widths and four short landscapes, including
the three-column fallback at 320×240 and 360×280. It checks label backing,
label hit targets, the full-size clickable controls, active and expanded states,
thin borders, decorative hit-through,
and keyboard or touch selection. It opens brush options, the image menu and
Layers without turning either menu into a mode, verifies focus return, then
expands and collapses the tray. At the two narrowest landscapes, it scrolls
the compact tray and verifies each category hit before activating Objects. Synthetic local UI only; no claim of hosted or physical-touch testing.

## Map-text delivery handoff (#573)

Run `text-handoff-ego.mjs` using two agent-owned tabs in a disposable Ego
space and the regression dev server. Set
`textHandoffOptions={space,actor,peer,port,evidence}` before the runner; use
`baseline:true` only against the parent source that showed the missing frame.
The synthetic fixture holds the writer's snapshot while a second authorized
viewer receives it, then reverses the order by holding the text response.
Check that actor-only acknowledged paint is explicitly pending, there is no
double paint, and the committed object remains after the second viewer reloads.
The same run checks the edit handoff and the transparent styling for new text
without restyling a legacy label. This is not evidence about a hosted incident.
Auth and Firestore emulator tests separately cover real route receipts,
authoritative revision, denied writes and a delayed create after deletion.

The follow-up also places pending text over an opaque ranked image, drops a
create response before retry with changed input (with and without snapshot
delivery), and emits a cache-only metadata transition. An unchanged retry
remains idempotent; a different submission keeps its draft and reports a
conflict. Cache-only delivery never replaces verified content or claims it is
fresh. A later authoritative snapshot restores normal status.

## Compact piece library (#575)

Run `piece-tray-ego.mjs` on an agent-owned tab in a disposable space with
`pieceTrayOptions={space,actor,port,evidence}`. The local `trayLibrary=1`
fixture supplies two accounts with the same display name, thirty fictional
sheets, scene objects and a separately stored synthetic placement result.
The runner covers closed/compact/expanded modes, stationary category controls
while scrolling, retained position and one lazy fetch across same-scope
reopening, simple and sheet mounts, Post-it choices, keyboard placement,
native pointer-driven drag/drop, and simulated touch placement. It verifies
that the source can disappear after a drop without leaving the tray stranded.
Separately run the existing dock-clearance harness for priority, focus
restoration, overlaps and visible map controls.

The review edge-case runner `piece-tray-review-ego.mjs` verifies a sheet query
cannot hide manual objects, a fresh replay restores deeper paginated scroll
after leaving Characters or sheet mounts, and a delayed native drop keeps the
single pending message visible until the synthetic API rejects it. Set
`trayReviewOptions={space,actor,port,evidence}`; use `original:true` only
against the initially reviewed source with the same transport fixture.

## Immersive tabletop navigation (#576)

Use `immersive-navigation-ego.mjs` with
`immersiveOptions={space,actor,peer,port,evidence}` and the local regression
server. An optional `immersiveNavigation=1` fixture mounts the real sidebar
provider/trigger and a dashboard-shaped shell; its list and alternate route
are fictional. It tests header height and map growth, upper-left target bounds,
desktop and mobile menu interactions, play-rail separation, list/query/focus
restoration, and an independent viewer. Leaving with a changed text draft
requires explicit confirmation; cancel leaves the draft intact, and navigating
does not submit a write. Use `baseline:true` on the parent source for the old
header measurement.

The review regression `immersive-navigation-review-ego.mjs` holds pencil and
inline text writes while X is activated. It checks that a pencil request is
not aborted and explicitly restores focus to X if the saved editor unmounts
before the busy dialog is dismissed. Set `exitReviewOptions={space,actor,port,evidence}`
or add `original:true` only against the initially reviewed source.

The follow-up `immersive-navigation-scene-ego.mjs` additionally holds a
nonmodal note position-lock request and checks that the shared scene write
fence prevents leaving. It also exercises real mobile drawer focus restoration
and the guarded return in a 475 px-high emulated viewport. Configure
`sceneExitOptions={space,actor,port,evidence}`, with `original:true` only for
the prior reviewed candidate that still allowed exit during the held lock.
