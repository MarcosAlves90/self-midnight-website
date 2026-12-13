# Page loading conventions

Show what is already known. Skeletons are only for unavailable values, artwork or content in an authorized context. Keep a static page shell in the same layout before and after resolution; do not imply access by rendering private names or actionable data before admission.

- Reuse `PageHeading`, the page's layout and the `Skeleton` primitive. Each page-level pending data region uses `LoadingContent`: one meaningful status outside that busy region. Skeletons are decorative and animate only without a reduced-motion preference.
- Use real, disabled controls when their labels and layout are known but the action depends on unresolved data. Static navigation that points to content already present can remain usable. In a foreign Gallery, the Contas root remains an independent way back to the account list, even if the selected owner’s observers fail. Do not use fake, focusable buttons.
- Keep the current authorized payload during same-scope background refresh. Scope route admission, volatile lists and sheet providers by the relevant viewer/owner/character, not just by a document ID. Foreign folder visibility must resolve before rendering a list that depends on it. A folder update cannot clear a character-stream error; it can still remove previously admitted cards when folder visibility changes.
- Empty, unavailable, error and retry states are outcomes, not reasons to keep a loading placeholder. Localized details can load without replacing surrounding content. Background saves, inline validation, dialog submission and image loading remain independent.

## Route inventory

The file audit covers all `src/app/**/page.tsx` entries and dashboard wrapper/provider fallbacks. There is no App Router `loading.tsx` in the tracked tree; the live page fallbacks below are mostly client component or lazy provider boundaries.

| Route | Stable content | Deferred or separate |
| --- | --- | --- |
| `/` | Landing title, explanatory content, links | Static page; background art and CTA interaction do not replace the shell |
| `/login` | Sign-in form and legal navigation | Auth redirect and submit feedback; password dialog chunk only |
| `/signup` | Registration form and legal navigation | Auth redirect and submit feedback, not a page skeleton |
| `/politica-de-privacidade` | Entire policy and navigation | Static content and independent media |
| `/conta/exclusao` | Receipt form and explanatory copy | Only receipt lookup and results; no page skeleton |
| `/dashboard` | Heading, actions for the admitted context, shortcuts, recent-cards section | Character cards only; wait for foreign folder visibility. Genuine empty/error state stays distinct |
| `/dashboard/conta` | Profile/security structure | Account-specific fields and individual upload/erasure operations; no active full-page skeleton |
| `/dashboard/galeria` | Gallery shell, actual hierarchy and labels when known | Card grid or scoped account list; owner/role changes reset pending controls. Dialog chunk fallback is independent |
| `/dashboard/anotacoes` | Notes shell and known authorized sheet name | Notes/folder data only; known controls disabled while unavailable; no indefinite skeleton for signed-out state |
| `/dashboard/individual` | Identity heading, section and field labels | Selected ID and redirect; explicit no-character state |
| `/dashboard/individual/[id]` | Same Identity shell and actual field labels, even inside deferred section chunks | Authorized portrait and field values; owner and folder admission first |
| `/dashboard/status` | Status heading, jump link and section/attribute/defense labels | Selected ID and redirect; no-character state distinct |
| `/dashboard/status/[id]` | Same Status shell and section headings | Authorized numeric values and rows; Powers loads at its own boundary |
| `/dashboard/inventario` | Inventory title and real disabled actions/search/view controls | Selected ID and redirect, budget and items |
| `/dashboard/inventario/[id]` | Same Inventory header and controls | Scoped sheet/item values. Media sidecar fills only cover thumbnails after the rest is ready |
| `/dashboard/mesas` | Compact list heading and shell; no private table title before admission | Scoped list rows; active map loads on the authorized record. Signed-out, unavailable and subscription errors are separate |
| `/dashboard/novo` | Redirect alias | No intermediate page skeleton |

The dashboard provides the global navigation and route-specific lazy context. Identity's deferred sections retain their labels; Status Powers is an independent area; Tabletop tray/catalog, image thumbnails and modals have local loading feedback. The campaign management component currently has no application page importer. The unused full-page Gallery skeleton was removed; its live grid fallback remains.

## Verification

Cover pending and restored state in the route boundary and verify a different account, character or owner never inherits the previous editable view. Compare loading and loaded headings at desktop and mobile widths. Check full keyboard access after resolving and verify disabled controls, hidden placeholders and animation under reduced motion. Don't infer physical screen-reader speech or production network performance from browser emulation.

### Real routes in a local browser

Run Next in development using `NEXT_PUBLIC_LOCAL_MODE=true` and a loopback host.
Create a disposable character with name `Pessoa sintética #556` and alias
`Sentinela 556` in the Ego test space, and pass its local ID to
`tools/benchmarks/page-loading/ego.mjs`. The runner opens direct URLs once
without Next client chunks and once normally; it compares the heading offset
relative to the page content, not width/position changes in the global
dashboard sidebar during hydration. It checks desktop, tablet, and phone
viewports, reduced motion on the narrow viewport, and a missing character
resolving to an error. It is not a production latency measurement.

```sh
{
  printf '%s\n' 'const routeOptions = {"space":21,"port":19716,"id":"<local-character-id>","evidence":"/tmp/page-loading"};'
  cat tools/benchmarks/page-loading/ego.mjs
} | ego-browser nodejs
```
