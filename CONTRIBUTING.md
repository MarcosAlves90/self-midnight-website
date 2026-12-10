# Contributing

Prose in the public-facing docs — **README.md**, **CHANGELOG.md**, **.github/ISSUE_TEMPLATE/standard.yml**, and this file — must be written in English.

This rule applies only to those four files. It does **not** apply to:

- `.polis/`
- Internal development documentation

## Issue specifications

Use the **Issue specification** form for every new ticket. Issues opened by
automation must include the same sections and pass the readiness checklist.
GitHub checks that the form is filled in; triage checks that the requirements
and acceptance criteria are specific and testable. Mark an issue as not ready
while a required decision, dependency, or piece of evidence is missing.

## Visual evidence for pull requests

For a visible change, capture screenshots at desktop and mobile widths. Put
screenshots or recordings in a unique directory on the `visual-evidence`
branch (for example, `visual-evidence/pr-123/`). Keep that branch for evidence
only; do not merge it into `main` or put the media on a feature branch.

In the PR description, link to the files on the evidence branch using the full
commit SHA in the GitHub URL so the links stay valid after later uploads:
`https://github.com/MarcosAlves90/self-midnight-website/blob/<evidence-commit-sha>/visual-evidence/pr-123/mobile.png`.
Label each link with the browser, viewport, and scenario. Use test data and
remove any credentials or personal information before uploading.

## Inventory photo persistence and release

Hosted inventory uploads bind to one owner, character and item. The binding is
not part of the portable character data or an external image link. Copying or
importing a character preserves ordinary external image links, not another
sheet's owned photo. An external URL can disappear at its host; the inventory
uses its item icon if that happens.

The trusted inventory endpoint is the only writer of
`users/{owner}/inventoryItemMedia/{character}`. The existing Firestore rules
already deny direct writes by both regular and admin clients under unlisted
`users` subcollections; they do not require a separate rules deployment for
this feature. Keep that restriction in place. The endpoint applies character
ownership/admin authorization and the current character revision. Media
associated with a new upload is owned by the character's account. The worker
checks the same exact binding before claiming deletion, rather than scanning
all characters. Standard portable imports/clones cannot create the binding.

Release the application and its existing internal account-erasure worker
together. Removal/replacement records pending cleanup in the same transaction
as the item update. If the browser disappears, the worker can still process
it; if the provider is unavailable it retries. A newly uploaded but never
attached object has a two-hour safety window. Active images are periodically
rechecked at the individual binding so deleting a whole character can be
reconciled. Historical ready media without the new inventory protocol marker
is retained for explicit account-erasure handling and is never inferred to be
an orphan.

For a smoke test, use a disposable project/character: add a local upload and
an external URL, replace the upload without issuing a browser DELETE, verify
the protected binding points only at the new photo, and run the internal
worker against a provider stub. Verify that the stub receives the previous
owned image ID, not the external URL. Do not test against production media.
