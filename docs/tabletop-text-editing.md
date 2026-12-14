# Tabletop text editing

Map text and scene notes share one inline textarea. Its draft owns text,
whole-object styles, the property currently open, and the versioned save/cancel
lifecycle. Plain text does not expose note paper color or dimensions.

The workspace owns the mobile formatting slot. An active editor registers its
identity and portals its actions there without moving the textarea or treating
those controls as outside clicks. The slot replaces (not overlays) the mobile
command bar. The usual selection dock renders a compact editing identity and
explains why conflicting object actions are unavailable. A new draft is not a
saved selection. Desktop still fits the same actions around the field. If a property switch or layout change
destroys the focused toolbar input, focus returns to the existing textarea
with its native range intact. Unrelated controls keep their focus.

Workspace layout measures the command strip and the open property panel as
occupied rectangles using the existing visual viewport listener. Positions
are sampled again after inset changes move a dock without resizing it.
The textarea may temporarily refit to the available space; saved coordinates
and dimensions do not depend on viewport geometry.

Formatting commands currently update the whole object. The textarea keeps its
native selection and composition. Range formatting and typing attributes would
need a separate content/command model, serialization and a backwards-compatible
renderer. This layout does not introduce those semantics or a data migration.
