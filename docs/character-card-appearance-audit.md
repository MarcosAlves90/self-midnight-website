# Character card appearance: baseline and delivery plan

**Tracking:** #619. **Source baseline:** `5d6e680addc490ed534e85bcb5f4cb6c281f762a`.
This first slice inventories the shipped card and proposes a narrow contract.
It does not add appearance data, implement a renderer, approve artwork, or
claim that the feature is complete.

## Shipped behavior to preserve

| Surface | Actual path | Contract to retain |
| --- | --- | --- |
| Gallery | `src/components/pages/gallery/gallery-grid.tsx` → `character-card.tsx` → `character-card-surface.tsx` | Gallery determines account/folder context and permitted menu actions; the interactive card owns focus, clicks, menu propagation and delete state. The renderer does not decide access. |
| Recent sheets | `src/app/dashboard/page.tsx` and `src/components/pages/dashboard/use-dashboard-recent-characters.ts` | The same CharacterCard, a distinct grid and read subscription, no Gallery-only actions. Use data already loaded with the sheet, not a per-card fetch. |
| Identity | `src/components/pages/individual/identity-card/identity-card-preview.tsx` | Shared Surface, semantically different heading, no Gallery actions. It takes a narrow set of real identity fields and the actual power level. |
| Identity PNG | `src/components/pages/individual/individual.tsx` → `identity-export-card.tsx` → `src/lib/image-utils.ts` | Snapshot current identity, mount a separate 320px presentation, wait for image decode, then export at pixel ratio 2 through html-to-image. It is not a screenshot of the interactive card. |
| Character packs | `src/lib/character-exchange/{types,validate,import,export}.ts` | Pack export is not PNG or template export. General identity export spreads identity fields; character-level pack import deliberately carries unknown fields through its import plan and both repositories. Neither path is an appearance allowlist. |
| Ownership/visibility | `gallery-grid.tsx`, `character-card.tsx`, Dashboard's effective folder visibility, `firebase/firestore.rules` | Preserve source-owned sheet/folder visibility, existing red/eye cue and action permissions. Existing generic owner/admin writes are not a validation or authorization contract for a new appearance field. |
| Save/normalization | `src/contexts/CharacterSheetContext.tsx`, `src/lib/mappers/character-mapper.ts`, local and Firestore character repositories | Existing section autosave and versioned repository paths handle identity data. Do not route template drafts through generic per-keystroke identity autosave or blindly spread them into storage. |

Modern is the actual existing CSS: 5:7 grid envelope, rail, trimmed portrait,
opposite cuts, metal/foil and a dark footer. Favorite color accepts only 3- or
6-digit hex at the shared surface; otherwise the existing theme accent is used.
The hidden cue derives from trusted context and overrides/tints the card.
`CharacterImage` owns image/fallback behavior and existing vertical position.
Do not infer design tokens from reference sketches.

### Pack passthrough is a separate write boundary

`toCharacterImportFields` in `character-exchange/validate.ts` clones and spreads
unknown top-level character keys into the import plan. The Firebase repository's
`prepareCharacterPayload` preserves keys outside its reserved set before writing
the payload; the local repository likewise spreads imported character data
before applying its canonical ownership/identity fields. The nested identity
normalizer does not protect a new top-level appearance key. This is current
forward-compatibility behavior, not evidence of an existing appearance issue.
The Firestore read mapper constructs a known-field `CharacterDocument` rather
than exposing all keys written. When adding appearance, explicitly project
only validated accepted data in that mapper and the equivalent local read
path; do not assume the new key becomes available safely by TypeScript alone.

For the initial omission policy, reserve the proposed appearance field in the
pack-import plan and both import repositories, reject or strip it explicitly
before storage, and enforce that ordinary direct character creates/updates
cannot set it around the trusted write path. Do not infer this behavior from
TypeScript or from omission on export. Add synthetic tests proving ordinary
unrelated forward-compatible fields and opaque extensions remain preserved
while the appearance field is rejected/omitted at parser, direct import and
storage boundaries. Never project opaque extensions as live appearance. A
future supported pack round trip must opt in explicitly to the same strict schema
and authorization contract.

## Measured reference (local Chromium in Ego)

Synthetic fixtures only, current dark UI; no physical device or production
network. All three surfaces retained 5:7 at 1440, 768, 390 and 320 px, without
horizontal page overflow. The gallery's first card measured 258.25 × 361.55 px
at 1440, 174 × 243.59 px at 390 and 208 × 291.19 px at 320, where the grid drops
to one column; this existing nonmonotonic size is not a regression. The
trusted hidden accent and eye cue remained distinct from the normal favorite
color at 390 px. The preview showed no action menu. The actual identity
download path produced a 640 × 896 PNG (673,764 bytes) for a no-portrait fixture
with a long name and NP 99. It retained the mask, foil, rail and name, and did
not include Gallery actions. This is a scoped export baseline, not portrait,
custom frame or failure-path certification.

Warm desktop local dev reference, three runs per count. Ready is navigation
start through the benchmark-observed complete set of card surfaces, not an
LCP/INP or production budget; browser automation polling contributes to timing.

| Gallery cards | Median ready | Run range | Local resource entries | External |
| --- | ---: | ---: | ---: | ---: |
| 3 | 435 ms | 433–449 ms | 16 | 0 |
| 20 | 423 ms | 408–431 ms | 16 | 0 |
| 50 | 442 ms | 441–462 ms | 16 | 0 |
| 100 | 490 ms | 454–526 ms | 16 | 0 |

Reproduce with `tools/benchmarks/page-loading/character-card-baseline-ego.mjs`
in a disposable agent-owned space pointed at the local-mode dev server. The
benchmark seeds isolated browser storage; do not run it against a real
account. Six existing focused test files passed (26 tests). Cold/throttled
profiles and production builds for performance comparisons remain pending.

## Proposed boundaries for the implementation slice

1. Keep one immutable definition per native preset and one common resolver.
   No appearance or unknown/unreadable appearance takes the **unchanged**
   modern path. No migration. Future versioned data must not be silently
   overwritten on read or reset during an unrelated sheet edit.
2. Use a strictly parsed, explicitly versioned declarative MCF template.
   Accept only known fields and enumerated primitives. Bound bytes, depth,
   strings and ornament count; reject nonfinite/out-of-range geometry. Choose
   and document an unambiguous duplicate-key policy before accepting files.
   Keep a narrow preset/layout/fit union and normalized hex colors.
3. Rendering may consume validated configuration only; use trusted primitive
   elements, finite CSS numbers and enumerated layouts/motifs. Ornaments are
   decorative, inert, clipped to allowed regions and never sit over real
   headings, NP, privacy marks or hit targets. Do not allow markup, URLs,
   arbitrary style, animation, network loading or behavior in a template.
4. Proposed persistence: an optional typed character-level appearance field
   (not a generic identity patch), included in existing scoped projections.
   Use a trusted version-checked update/reset contract with the current
   authorization policy and an explicit direct-write boundary. Design how
   ordinary writes preserve the field, how existing admin access differs
   from appearance authorship, and how local mode mirrors the accepted
   contract. Confirm the owner/GM decision before expanding roles.
5. Validate file import before using it for any preview; validate again at
   persistence. Preview/draft stays local until explicit save; preserve draft
   on conflicts/rejected updates and never reinterpret a future saved
   format as an editable modern draft. Export only normalized template fields
   and no character or account data. Decide pack behavior explicitly;
   safest initial behavior is explicit export omission and import exclusion
   at each boundary pending a separately verified round trip.
6. Treat PNG parity as its own acceptance gate: measure the **downloaded**
   raster at real size with actual portrait and known failures. Prefer an
   approved inert static representative for a native ornament only when
   normal browser CSS cannot be faithfully exported. The visual preview
   alone does not establish PNG parity.

## Sequencing and gates

- Audit/measure actual Contemporâneo and review these boundaries.
- Add renderer/registry, strict parser and authenticated persistence without
  changing legacy appearance; cover rejection, retries, stale versions,
  hidden inheritance, scope changes and direct-write boundaries with
  controlled fixtures.
- Ship one native pilot after a real-size visual review, then finish native
  frames in reviewable batches. Each frame needs independent visual approval,
  recognizable silhouette/material at card size and thumbnail, and no
  protected-control overlap. Distinguish Mesozoico, Primitivo and Glacial
  through fossil/vegetation, flint/pigment, and ice/crystal cues respectively.
- Add the editor and normalized import/export, preview/save/cancel/reset,
  visible rejection and safe recovery. Reuse existing Dialog/Sheet controls.
- Verify actual PNG, existing galleries/recents and packs, and test 3/20/50
  cards plus 100-card stress with comparative warm/cold measurements.
  Check no template-generated requests or per-card reads, and preserve
  geometry, keyboard, focus, large NP, long names and mobile behavior.
  No production data, cross-account testing, or real user sheets are needed.

## Egito Antigo — native frame proposal, not activated

A first follow-up to the Corsário pilot, using the real card surface with a
trusted fixture-only opt-in. The stepped upper contour, matte gold, lapis
and faience-like inlays distinguish the frame without relying on the sheet's
accent. The lower solar disk and concentric relief are behind the portrait;
the frame does not place or restyle the heading, power badge, host actions,
or the hidden rail. The production registry still resolves only modern and
Corsário for pilot presentation, so a decoded Egypt template remains
unavailable in the editor and cannot activate this artwork.

Visual review should compare both silhouettes at 240, 177 and 142 CSS px of
card width. Use a fictional portrait, the fallback mask, hidden visibility,
and a non-blue accent. Validate the no-overflow and 5:7 contract plus identical
heading and action hit geometry. This is a proposal and requires individual
approval. Live gallery/recents/export parity, browser coverage outside
Chromium, and full-performance comparisons have not been established here.

## Glacial — native frame proposal, not activated

Glacial uses irregular fractured edges, cold blue quartz planes and static
mineral veins. There is no foliage, fossil inclusion, chipped tool, cave
pigment, extra image layer, or motion. The ordinary hidden rail is unchanged.
The trusted review host can opt in; validated user templates still cannot
activate Glacial in either the preview editor or live surfaces.

Review the ice silhouette and readable UI with the same fictitious sheet
at 240, 177 and 142 CSS px, including portrait fallback, long name, NP 99,
custom accent and inherited hidden treatment. The shared visual surface
clips paint without clipping the outer focus-ring host. PNG preflight uses
the unmodified identity export/capture pipeline with a fixture-only selector.
Compare against Modern and Corsário; no production wiring is being certified.
