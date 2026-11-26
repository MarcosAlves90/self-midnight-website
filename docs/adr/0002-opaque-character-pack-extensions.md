# Character pack extension compatibility

Extensions belong under the v2 `extensions` map. Producers should use a
namespace such as `publisher.rule-set` and a value with `version` (positive
integer or non-empty version string), `author` (non-empty string), and
`payload` (arbitrary JSON). Existing namespaced legacy values without an
envelope are also accepted as opaque. A pack can carry up to 64 KB of
encoded extension JSON.

Import attaches the opaque ledger to each imported sheet so a later individual
or batch export can restore it. It does not become a trait, alter cost,
or convey campaign approval. The dialog identifies extensions as not
interpreted; the app does not currently recognize any runtime namespaces.
When exporting a batch, equal entries deduplicate independently of JSON
object key order. Different values for the same namespace are rejected
rather than silently choosing one. Export those sheets separately.
