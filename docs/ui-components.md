# MidNight Blue UI components

The UI uses [shadcn/ui](https://ui.shadcn.com/) New York components with Tailwind CSS v4, Radix, and Lucide. The existing blue-slate theme tokens in `src/app/globals.css` are the source of truth; do not import a new palette along with a registry item.

- Start with a component in `src/components/ui`. When missing, inspect the [official registry](https://ui.shadcn.com/docs/components) for a matching New York v4 item and import only the files used. Map the imports to the project's aliases. Review the diff rather than overwriting local behavior in bulk.
- The dashboard uses the [dashboard-01 block](https://ui.shadcn.com/blocks): inset sidebar, compact header, responsive section cards, then a substantive content panel. The links and recent-character cards use MidNight data; the stock analytics and sample transactions are intentionally not shipped.
- Boolean choices use the registry Checkbox with the individual Radix package, including within native forms.
- Single-choice fields use Native Select instead of reimplementing form semantics. Native multi-selection stays a listbox because the registry's single-choice Native Select has a dropdown chevron and assumes a single row. Preserve native selection, keyboard and change-event behavior when choosing a replacement.
- Keep app-specific compositions (for example, the character portrait and actions, a map, or a dice control) where there is no matching registry component. Build those compositions from existing primitives wherever possible.

Registry code is distributed under the [upstream MIT notice](licenses/shadcn-ui.txt).
