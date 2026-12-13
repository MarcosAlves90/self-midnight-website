# Spike: does skill adjudication belong in the Tabletop?

Issue [#548](https://github.com/MarcosAlves90/self-midnight-website/issues/548). Reviewed against main at `52fe8981b285d5864a4536b68816abf2cca71c53`. Research only; no release or migration proposed in this PR.

## Recommendation

Do not keep **Adjudication** as a permanent action on every eligible character token. Keep Gamemaster discretion and preserve the records. Before changing the interface, ask whether Gamemasters revisit specific rulings between sessions and what they need to retrieve. If that need is demonstrated, move the authoring and read-back together to Session as **Record a skill ruling**. If not, retire the standalone editor and remove the Skill Check dialog's instruction to use it. Do not delete existing records or treat a map note as a substitute for a confidential ruling.

## Rule versus product

*Mutants & Masterminds Deluxe Hero’s Handbook*, ch. 9, pp. 253–256 (edition and chapter recorded in #548), describes challenges and Gamemaster judgment. Green Ronin's [third-edition Quick-Start](https://freeronin.com/3e_files/MnM3_Quickstart.pdf#page=2), “Difficulty Class,” “Checks,” “Degrees,” and “Check Examples,” independently explains the rules in publicly accessible publisher material. It distinguishes automatic outcomes, uncertain checks, and contextual modifiers. It does not prescribe a record editor.

- Something plainly visible is an example of DC 0: tell the player what they see and continue. A record is not part of resolution.
- Hearing an approaching guard is an example of a DC 10 Perception check. The GM sets the context and the existing Skill Check dialog resolves the arithmetic and degrees. If what the hero learns is uncertain or will matter next session, a clearly labeled optional ruling record could be useful; it should not roll again or automatically reveal information.
- An unusual use of a trained skill might be allowed or refused for this scene. A durable record of that decision can be useful across sessions; it is not a skill entitlement, automatic NPC attitude change, or equivalent to granting a Hero Point.

These are product inferences from the rules and the code, not observed customer usage.

## What the current product does

- A Gamemaster can open the form under a placed token's **Mestre** submenu when that piece is also a registered session character. The form locks the selected participant, stores skill, optional specialization and contextual use, approval, task context, outcome summary and decision. This is a manual session append, not a roll, combat-state change, or automatic narrative consequence.
- The ordinary Skill Check dialog computes a check and can display guidance for contextual outcomes. Its text tells the player that the Gamemaster can record the decision; it does not pass the roll or target to the record form. Moving or removing the editor also requires updating that text.
- The entry is copied with session state and is included in eligible owner-only encounter archives, subject to normal portability and access checks. There is no dedicated skill-ruling history consumer found in the current source or in the Tabletop action/undo registry. Other features whose names contain “adjudication” (including Complications and Hero Point decisions) have different data and consumers and are out of scope.
- Authoring, reading, and exporting are separate. Only an authorized Gamemaster can create a record. Admitted participants and qualifying administrators receive the shared session, including these records; restricted tables have additional admission checks. Archive export is limited to the eligible encounter owner. This current technical audience does not establish whom Gamemasters want to see future rulings. Do not present the form as secret or repurpose its existing records as confidential GM notes. No real entries were inspected.

## Alternatives and tradeoffs

| Option | Benefit | Cost or risk |
| --- | --- | --- |
| Keep on token | Closest to the character, no migration | Takes up a prominent slot for a record with no visible read-back |
| Rename in place | “Record a skill ruling” tells the truth | Does not solve retrieval, duplication, or uncertainty about the audience |
| Move to Session | Authoring and retrieval can be together; keeps #153's intent | Needs a demonstrated use case and deliberate audience, archive and retention choices |
| Retire editor, keep records | Simpler token menu; normal checks and GM judgment are unaffected | New rulings would no longer be recorded in this form; revise the existing help text and confirm historical preservation |

No recommendation to auto-apply rulings. The scene notes are map objects and not a like-for-like replacement for decisions tied to a character and the table's history.

## Verification and limits

- Code trace: token menu → skill-ruling form → session event admission → session append; independent archive mapping and Skill Check help reviewed. See [#153](https://github.com/MarcosAlves90/self-midnight-website/issues/153) for the original narrative-skill intent, [#438](https://github.com/MarcosAlves90/self-midnight-website/issues/438) for the character/GM menu separation, and [#10](https://github.com/MarcosAlves90/self-midnight-website/issues/10) / [#149](https://github.com/MarcosAlves90/self-midnight-website/issues/149) for separate Complication and reward decisions.
- Two targeted existing route tests passed: a synthetic Gamemaster append persists without changing encounter state, and an ordinary participant cannot submit it. No production writes or customer telemetry were used.
- Ego Browser (Chromium, 1440×900, synthetic content): the Gamemaster opened the form from a registered character, with that character locked as the target. The player run had its own player controls but the same right-click did not expose the form or GM actions. The player fixture showed no menu in that particular case; the server denial above is the direct write-access check. Neither browser run submitted a change.
- Separate targeted tests confirmed the session append is isolated and the portable archive can preserve session state. The archive conclusion for this field is from the generic mapping, not a separate round-trip test of an adjudication record.
- Open question: do Gamemasters currently need to find past rulings (and who should see them), or is the ordinary check plus verbal decision sufficient? The recommendation is not authorization to implement a follow-up.
