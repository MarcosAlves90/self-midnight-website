# Shared Inventory authoring (#599)

The Equipment, Device and narrative flows use the existing form, modal and
Power Builder. The Power Builder is not a second storage location.

- **Device:** link an existing candidate or compose a power in a nested
  Power Builder. Use the existing effect, modifier, descriptor, rank and
  Alternate Effect controls. Closing the draft restores the item form; there
  is no sheet write, library save or cover upload from the inner editor.
  Ordinary Powers-page saves retain their existing behavior.
- **Device template:** the editable suit structure seeds only a name and
  planning notes. It neither buys nor grants any effect. Supported authored
  powers have one root and at most a flat Alternate Effect array.
- **Equipment:** the shared builder can author a simple unconditional
  Protection component. It costs one Equipment Point per rank (Deluxe Hero's
  Handbook, Chapter 7 p.221). It saves an Equipment profile, not a character
  Power or an operational preset. Armor with other modifiers and more complex
  component combinations are still manual/unsupported. Existing vehicle and
  headquarters forms remain available.
- **Narrative:** a zero-cost story item has no effect profile or power links.
  A manually entered price is not a verified cost or an automatic game
  bonus. Pricing/setting exceptions belong to the applicable GM decision.

The Device draft shows before/after PP and PE; the canonical #598 planner
checks budget and applicable NP and pricing constraints. A shared codec
normalizes catalog IDs and stores supported descriptors, scope and plain-text
notes without silently turning unsupported mechanics into default ones.
Configurations that require unverified Action/Range/Duration pricing,
component modifiers or arbitrary array shapes do not become certified.
Final checkout revalidates the asset and any new Power against the same-sheet
revision and writes them together. A rejection or cancellation does not grant
an effect or create an orphan. The separate Inventory image flow retains its
previous authorization, failed-write cleanup and existing media behavior.

## Reproduce

Run the Power Builder, Inventory interaction and catalog codec tests, plus
the Firestore emulator tests. The emulator case for this ticket verifies a
two-effect Device, its same-sheet root, descriptors and notes after the real
auth-scoped server transaction. For visual characterization the
`tools/benchmarks/inventory-browser/shared-authoring-ego.mjs` script expects an
isolated Ego task space and the local Inventory fixture on port 19746, using
the synthetic inputs described in [Chapter 7 reproduction](chapter-7-reproduce.md)
and query mode `authoring=1`. It checks desktop, 320/390 portrait, and tablet:
cancel/focus restoration, two-effect draft, zero inner writes, one outer
checkout and reload. The browser runs against synthetic transport. It does
not replace Firestore authorization, a production workflow or phone testing.

A supplemental desktop Gecko pass can be run with
`shared-authoring-gecko.cjs` and the same fixture. Start an installed Gecko
browser (the recorded run uses Zen, not stock Firefox) headless with a temporary
profile and a loopback WebDriver BiDi port 19747, then run the script with Node.
Set the optional `MIDNIGHT_GECKO_SCREENSHOT` path outside the repository to
capture the synthetic preview. It asserts one quote, zero draft-library writes,
and reload. The [WebDriver BiDi specification](https://w3c.github.io/webdriver-bidi/)
describes the browser interface used here.

[Pinned synthetic screenshots and traces](https://github.com/MarcosAlves90/self-midnight-website/tree/99e36fd48037ee017fc25bdce76db5eacad93b41/visual-evidence/issue-599).

Removing a configured effect clears its retired options, descriptors and
modifier scopes, including within alternate arrangements. The strict checkout
codec still rejects orphan options sent directly. Equipment mode shows the
actual PE quote, distinguishes unsupported builds before staging, and calls
the shared PP indicators reference-only. The
`equipment-component-ego.mjs` fixture verifies the PE quote at 1440 and 390
without adding a sheet power.
