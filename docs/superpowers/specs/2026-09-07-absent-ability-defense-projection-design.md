# Design: Absent Ability Defense Projection

## Context

The English Mutants & Masterminds PDF states that a creature without Agility
has no Dodge defense, a creature without Stamina has no Fortitude defense, and
creatures without Intellect, Awareness, or Presence have no Will defense
(Chapter 3, pp. 108–109). The session state now records explicit absent
abilities, but `projectCharacterDefenses` still uses the character's numeric
attributes for those defenses.

## Contract

`projectCharacterDefenses` consumes the existing participant-scoped session
metadata when `session` and `participantId` are supplied:

| Defense     | Absent ability that makes it unavailable |
| ----------- | ---------------------------------------- |
| `esquiva`   | `AGI`                                    |
| `fortitude` | `VIG`                                    |
| `vontade`   | any of `INT`, `PRO`, `PRE`               |

For an unavailable defense, the projection preserves `base`, `invested`, and
`weakened` for inspection, adds canonical `absentAbilities`, and sets
`total` to `0`. Active-condition projection remains downstream of this value;
Parry, Toughness/Resistance, attacks, skills, and interaction rules are not
changed.

## Explicit limits

- No absence is inferred from rank, labels, participant kind, or conditions.
- Missing session metadata keeps legacy numeric behavior.
- The slice does not change `CharacterDocument` or Firebase schemas.
- The book's broader effects (automatic check failure, physical force,
  manipulation, object damage, fatigue, interaction immunity) require separate
  contracts and source verification.
