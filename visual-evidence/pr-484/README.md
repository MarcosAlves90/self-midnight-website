# Status defense breakdown evidence — PR #484

Microsoft Edge on RedSprite; all data is synthetic. Tested actual AdvancedStatus and DefensesProvider wired to the application's shared projection and stylesheet, under a local fixture with mocked sheet/auth context. The full Next Status route compiled (HTTP 200), but the browser did not reach app readiness in that larger harness; do not read these component captures as end-to-end authorization evidence.

- **1280×960, mouse:** plain unchanged sheet, closed disclosure, hover/click and open signed breakdown.
- **768×900, keyboard:** focus preview, Enter open, Escape close, focus restored.
- **390×844 and 320×800, emulated touch:** short tap opens, the close button dismisses, no dialog viewport overflow.
- **320×800, long list:** 12 unusually long distinct labels wrap, list is vertically scrollable and the close button remains reachable.
- Verified base 5 and applied rank contributions +3/+1 produce 9, repeat names receive ordinals, and alternate/sustained effects absent from the sheet projection are not listed. Switching synthetic sheets and loading again do not retain old sources.
- Captured change commit: cc32d888ccc8a23ac06f4f4fb4f06b6da2d56219.
