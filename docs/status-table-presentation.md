# Status table presentation

Skills is the reference for table density, labels, aligned cells and numeric
fields. StatusTable composes the platform Table primitives; it is not a
replacement for global tables. Each section owns its columns and actions.

| Decision | Source and rule |
| --- | --- |
| Header and footer | The Skills totals band uses muted/50. Paint that same token on header cells and round the top outer cells. A sticky header/footer uses theme background behind the tint, not transparent scrolling rows. Defenses has no invented footer. |
| Row accent | AttributeCard's existing colors, fallback and oklab 8% tint live in attribute-presentation.ts. Resolve the actual linked ability. Skills and Defenses opt into the line and tint; Advantages stays neutral. |
| Numeric controls | Keep the Skills full-width, bounded h-10 field with tabular numerals. Center the input and number in the same column. EffectiveValue reserves equal gutters so the asterisk never moves the numeral. For multi-digit values in a narrow column (or very long values), it moves above the number rather than narrowing it to one digit per line. Long values wrap rather than overflow. |
| Value details | Use existing traceable sources only. The Defense projection already supplies the Toughness breakdown when applicable. Skills and Advantages do not expose an authoritative equivalent in these table rows, so they show plain values rather than synthetic modifiers. |
| Controls and responsive behavior | Preserve the existing name, roll, note, configuration and warning triggers. Do not replace the Toughness information tip with its total breakdown or put editing in a tooltip. Keep the bounded sticky Advantages viewport and each section's real totals and empty states. |

Before changing another Status table, compare the computed header against the
Skills footer, compare both row accents against AttributeCard in the current
theme, measure the numeral (not its trigger) against the column center, and
exercise keyboard focus, mobile overflow, genuine warning rows and existing
editing/scroll behavior. Source tokens and verified tests take precedence over
mockups. No global table, domain math, permission or persistence changes belong
to this presentation contract.
