# 0001: Negative Skill Ranks as House Rule

## Status
Proposed

## Context
Mutants & Masterminds Deluxe Hero's Handbook (p.108) defines attribute ranks from -5 to 20. Each negative rank grants +2 PP. Page 110 states a character becomes Debilitated when any effective ability drops below -5. Page 113 covers skill training — ranks are purchased with power points (1 PP per 2 ranks). Campaign level PL+10 is per page 25.

The existing Midnight codebase does not allow negative skill ranks in UI input or validation. Negative skill ranks are a requested house rule — the Handbook does not define negative skill ranks. Only negative attribute ranks (-5 to 20) and their modifiers are official rules (p.108).

## Decision
Negative skill ranks are permitted as a house rule with the following constraints:

- **Allow**: users may set skill ranks from -9999 to 9999 in the editor and data model.
- **Non-blocking warning**: a runtime warning alerts users that negative ranks deviate from default behavior but do not prevent the action.
- **No PP credit**: negative ranks do not grant Power Points retroactively; purchase cost remains unchanged.
- **No positive compensation**: negative skill ranks do not offset or balance positive attributes/skills elsewhere.
- **onlyTrained requires positive rank**: the `onlyTrained` filter/resolver continues to require rank > 0; negative ranks are treated as untrained.
- **Quantity limit**: no cap on the number of traits with negative ranks — each trait is independent.

This decision aligns with the Deluxe rules where attribute ranks can start at -5 (p.108), debilitation triggers below -5 (p.110), and skill training follows normal rank acquisition (p.113).

## Consequences
### Positive
- Enables GMs to run campaigns using negative skill ranks without workarounds.
- Maintains backward compatibility — positive ranks behave identically.
- Clear documentation of deviation prevents confusion with official modifier logic.

### Negative / Trade-offs
- UI must display and validate a wider numeric range (-9999..9999).
- Warning UX adds complexity to editing flows.
- `onlyTrained` semantics diverge from "negative rank = trained" intuition; requires explicit developer awareness.

## Alternatives Considered
- **Full PP refund for negative ranks** — rejected because it would require rework of the power point state system and could interact unexpectedly with other balance mechanics.
- **Hard block on negative values** — rejected because it prevents the requested house-rule configuration.
- **Implicit handling without warning** — rejected because users should be aware this is a house rule deviation from default behavior.

## Related
- Handbook p.108 (attribute rank range and PP gain)
- Handbook p.110 (Debilitated condition trigger)
- Handbook p.113 (skill training and ranks)
- Handbook p.25 (PL+10 baseline)
