# Hidden-table rollout (issue #482)

A hidden table is not merely hidden in the table picker: other site admins must not receive table data from MidNight. Existing tables with no visibility field remain shared. Only the eligible owner admin can control visibility; invited eligible ordinary players remain members. An admin membership row, including one predating #481, does not override the hidden-table rule.

## Staged functionality

The draft includes authenticated server-only discovery, scoped listeners, route and local repository checks, a server-only privilege transition mirror, direct Firestore get rules, and optional creation/management controls. The new setting is off unless both `MIDNIGHT_PRIVATE_TABLES_ENABLED` (server) and `NEXT_PUBLIC_MIDNIGHT_PRIVATE_TABLES_ENABLED` (client build) are explicitly true. Do not configure either in production before the release evidence below is verified. The client flag is not an authorization control.

## Release sequence

1. Review all server routes and mutation transactions with test-only private documents. Verify #481 membership/demotion coordination and keep #481’s verified player grants ahead of the provider demotion.
2. Deploy the authenticated discovery and per-document listener app with both visibility flags off. Verify active normal listings, links, updates, member additions/revocations, and historical records that omit the field. Contact a known test client if its application needs refresh before direct list rules are retired.
3. On the matching project, deploy reviewed Firestore rules only after discovery is verified. Synthetic emulator tests must first confirm allowed/denied direct document + artwork reads, rejection of direct collection enumeration, and live revocation without receipt of the restricted snapshot. Keep the previous app available only during the compatibility window when no hidden documents exist.
4. In the staging target, run hosted-style owner/admin/player/outsider tests, activation/deactivation, clone, responsive controls and downstream action parity. Then review production flag enablement separately; no admin-console editing of table privacy data.
5. Supported role changes must flow through MidNight’s account administration path, which updates a server-only role record under the administrative fence. For provider-level administrative changes outside MidNight, sync/fence the role record and invalidate affected sessions before reopening the table; do not assume Firestore can detect identity-provider changes made behind the app's back.

## Boundary inventory

- Table discovery, table snapshot listeners, map-art document listeners, direct-link and unavailable states, cached list and active scene. The web client does not query the broad Firestore collection, does not accept cache-only snapshots, and cannot request data for undiscovered table IDs through its listener.
- Creating, cloning and removing a table; roster, sheet offers, account management, combat event and placement writes; map-art API and delivery.
- Table-dependent APIs: adventure, archive, assessments, complication proposals, complications, countering, devices, dynamic arrays, hazards, fortune, Hero Points, GM prep, information, interpose, inventions, linked offense, Luck, narrative items, object/personal powers, recovery, sensory, and individual/team/area effects.
- Cross-feature remote campaign vehicles. Visibility changes refuse linked legacy adventures so a public legacy session cannot mirror private table data across maps; private tables cannot create new such bindings. No changes to independent permission on sheets allowed elsewhere.
- A locally cached or previously downloaded copy cannot be revoked retroactively. The supported runtime clears current in-app state when authorization is withdrawn.

## Rollback and recovery

An administrative deletion writes a durable private-table denial before the provider call. A confirmed provider deletion retains a minimal server-only tombstone; it is not removed when the temporary administrative fence is released. If the provider outcome is uncertain, leave deletion pending and retry the same DELETE to reconcile. A PATCH can never clear pending or completed deletion. Do not reuse the deleted account UID.

A failed role or freeze change retains the blocked marker, even when a failed demotion has restored its original rows. While blocked, private Firestore reads, direct API operations, and discovery deny access; failing discovery clears previously displayed tables. An authorized administrator must retry or explicitly reconcile the intended role and freeze status through PATCH. Only a successful request with a fresh provider read can clear that marker. Do not edit lifecycle markers manually.

If the owner becomes ineligible, the table stays hidden. Recovery is an operator-approved ownership repair using the authoritative administrative path after confirming an eligible owner and recording the change. Never temporarily re-open the table as a recovery step. Do not roll back to rules or a backend that expose hidden documents. Keep tightened authorization in force when hiding the control; if necessary, disable the affected surfaces until a compatible version is deployed. Do not reset visibility or delete persisted records in bulk.

## Required evidence

Record exact revision, rules profile, commands, synthetic role matrix and focused route tests, full CI checks, table-list/scene regression, visual creation/settings evidence on desktop/phone and an already-open excluded admin test. Static tests do not authorize production activation.