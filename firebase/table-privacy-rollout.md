# Hidden-table rollout (issue #482)

A hidden table is not merely hidden in the table picker: other site admins must not receive table data from MidNight. Existing tables with no visibility field remain shared. Only the eligible owner admin can control visibility. Invited, eligible ordinary players remain members. An admin membership row, including one predating #481, does not override the hidden-table rule.

## Foundation status

The pure policy, authenticated server-side ID discovery, and API map-art guard are implemented here. Nothing in this change enables the setting or sends a private-table write. Existing listeners still use the previous query, shared resource authorization is not complete, and Firestore rules are unchanged. Do not enable private tables until the following sequence is complete.

## Release sequence

1. While there are no hidden tables, establish one server-side access policy across listing, gameplay, child reads and writes, cloning, and removal. Evaluate permission using the table state from the same snapshot as the operation. Use current role and account eligibility for private access; maintain the existing erasure/privilege-transition write guards. Retain existing action-level permissions for admitted players.
2. Migrate the table discovery reader off its broad Firestore admin query. Use authenticated server-side discovery with no-store responses, preserving the existing missing-means-shared behavior, plus scoped realtime listeners for authorized tables. Refresh discovery as needed for new admissions and unhidden tables. Do not fetch unrestricted table documents in a browser and filter afterward. Replacing discovery first matters because Firestore rules authorize the whole query rather than filtering denied documents from a broad admin branch.
3. Deploy compatible Firestore rules guarding single-table and map-art listeners, and any other direct readers identified in the boundary inventory. Confirm with synthetic accounts in the emulator, including permission changes while listeners are open and membership history. Inspect storage/resource delivery and confirm that any external URLs referenced by table content are not presented as privately hosted assets unless actually protected.
4. Enable the creation/settings control only after the complete boundary and rollout are verified. Save the setting with the table/clone atomically. Missing remains shared; do not perform a bulk visibility reset. Validate the configuration used for the hosted target, not just the local flag.

## Boundary inventory to cover before enabling

- Authenticated table discovery; table snapshot listeners and map-art document listeners; direct-link and unavailable states; cached list and active scene; no metadata in denied responses.
- Create, clone and removal; tabletop roster, player sheet offers and account management; combat-event and character/scene placement writes; map-art API and delivery.
- Table-dependent gameplay and auxiliary routes: adventure, archive, assessments, complication proposals, complications, countering, devices, dynamic arrays, environmental hazards, fortune, hero point adjudications/grants, GM prep, information opportunities, interpose, inventions, linked offense, luck, narrative items, object/personal powers, recovery, sensory, and the individual/team/area effect routes.
- Cross-feature transactions that read or change an encounter from outside the encounters routes (including campaign vehicles); local repository and any non-Firestore variants.
- Alternative discovery paths: URL/site navigation state, recent table caches, clone dialogs and independent sheet permissions. A hidden table is not a new global restriction on sheets legitimately accessible elsewhere.

## Transitions, fallback and verification

Authoritative writes must recheck access in their transaction, and active clients must stop applying results/updates after losing access. A removed view clears table-specific cached state where possible; the product cannot revoke legitimately downloaded content. If the owner becomes ineligible, keep the table hidden. Recovery is an operator-approved ownership repair via the authoritative administrative path, after confirming the intended eligible owner and recording the change. Never recover by temporarily opening the table.

Do not ship a rollback that exposes hidden documents. Retain tightened rules and backend checks when disabling the control; take affected surfaces offline if they cannot be restored safely. Run synthetic owner/admin/player/nonmember scenarios, existing-rule regressions, and responsive browser evidence. A domain-only test is not runtime evidence or authorization to enable the setting.