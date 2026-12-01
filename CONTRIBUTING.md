# Contributing

Prose in the public-facing docs — **README.md**, **CHANGELOG.md**, **.github/ISSUE_TEMPLATE/standard.md**, and this file — must be written in English.

This rule applies only to those four files. It does **not** apply to:

- `.polis/`
- Internal development documentation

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
