# Changelog

All relevant changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Unreleased]

### Changed

- Arrange tabletop controls around the map: scene tools, room activity, camera controls, and the pieces dock. Keep MidNight's visual theme and tabletop rules.

- Give tabletop maps the full workspace with floating controls, distinguish each player's own sheets, and mark tools restricted to the GM.
- Allow manual Toughness adjustments in the sheet with an inline rules notice; campaign advancement still follows the standard rule.
- Support a separate signed manual bonus for every defense, included in sheet and tabletop totals and Power Level checks without buying ranks. Enable only after the compatible Firestore rules are published and the app's rollout flag is set.

### Fixed

- Validate Power Level by attack and resistance mechanics, including Area, Perception and ordinary Nullify, without capping utility effects like Quickness.

- Use the handbook's inclusive degree-of-failure boundaries so exact five-point shortfalls do not apply excessive consequences.
- Validate the final defense pairs against the Power Level and preserve existing Toughness adjustments.
- Apply the handbook's +5 Aid bonus after three or more degrees of success in combat resolution.
- Keep Gallery loading placeholders to one row and prevent desktop scrollbars from changing dashboard layout widths during navigation.
- Follow minion rules for critical hits, routine attacks, and the consequences of failed Damage or Affliction resistance.
- Price restored Construct abilities from rank −5 and preserve their independent effects on movement, cognition, and commands.

### Added

- Explain permanent Protection contributions next to Toughness in Status, with exact source names and a touch- and keyboard-accessible breakdown.

- Give GMs a right-side map toolbar for a shared transient pointer, persistent drawing, and an uploaded map background. Guests can view these layers without editing them.

- Resolve verified Immortality returns in encounters using fictional time and round boundaries, with GM-controlled limitations and no duplicate revival after reload.
- Start an independent adventure without a campaign; retain Luck and Hero Points when switching maps, and let a player roll and finalize the GM's prepared skill check.

- Estimate routine skill-task durations using purchased Quickness, respecting task restrictions and leaving free actions to the GM.

- Let tabletop GMs resolve Aid with a verified attack profile for an ally’s attack or active defense, with a foe-specific bonus that expires at the end of the ally’s next turn.

- Allows normal untrained Expertise checks without training, using only task context and explicit GM approval, limited to DC 10–15.
- Records the approved context alongside the skill check result.
- Let encounter participants use purchased Extra Limbs to assist a Grab without spending another action.

- Lets GMs approve specific Second Chance combat focuses for a linked character sheet.

### Changed

- Give Encontros a full-viewport tabletop and move initiative preparation and table activity into dedicated controls, without changing the combat rules. Add a visible tray for unplaced pieces and make dropping them onto the grid work.

- Redesign character cards as framed trading cards in the dashboard and gallery, with a square portrait and visible actions.
- Integrate Campaigns into the dashboard shell and standardize its page heading, panels, and controls.
- Remove the divider below dashboard page headings while keeping titles, descriptions, and actions.
- Remove the standalone character sheet overview and move its child pages directly under the dashboard.
- Rebuild the dashboard shell and shortcut cards from shadcn/ui's dashboard block while retaining the MidNight Blue palette and square character portraits.
- Standardize text fields, checkboxes, single-choice selects, the skills table, password controls, and dashboard feedback on shadcn/ui primitives without changing game rules.

- Blocks routine tests, Skill Mastery, and passive opposition for this exception.
- Prevents Expertise dialog content from being cut off on short screens.
- Translated the README, CHANGELOG, and issue template into English and added the English-only documentation rule in CONTRIBUTING.md.
