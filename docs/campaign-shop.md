# Campaign shop economy
This is a MidNight product convention, not a Handbook rule. Prices use
non-negative whole fictional credits scoped to each campaign. Credits are
never real money, Hero Points, Power Points, Equipment Points, or `pointCost`.
GMs can list a good or service with a stock count and per-member lifetime
quantity cap (null means no cap). A withdrawn listing remains stored for
audit, but is not visible to players. Publication never mutates an asset,
character budget or sheet. Goods and services may later be fulfilled as
campaign inventory/history; a listing never grants mechanical benefits.

## Campaign service fulfillment

**MidNight product policy (#316), not a Handbook rule.** Service purchases
remain pending until an administrator of that campaign records completion
or cancellation. There is no automatic expiry. A completion confirms work
already done in the campaign; it does not apply an effect or change a sheet.
A cancellation is a terminal decision that atomically refunds the historical
fictional credits, releases the quantity from the buyer's lifetime limit,
and returns the verified reservation to limited stock. Repricing, withdrawal,
and retries do not change the amount originally paid.

| Coverage | Behavior |
| --- | --- |
| Verified | Buyer can read their own receipt and status; the campaign GM can view and resolve service orders. Completion and cancellation compete for one terminal decision, and retrying the same request has no new financial or gameplay effect. |
| Partial | Legacy purchases without a recorded reservation can still be refunded and release their limit. If limited stock or the original listing cannot be verified, the record flags a GM stock review instead of inventing availability. A missing or inconsistent historical wallet/count prevents a partial refund. |
| GM-adjudicated | The GM determines whether the requested service was performed during play. The service record is proof of that decision, not proof of a repair or other engine operation. |
| Not supported | Automatic equipment grants, point conversions, inspection of another user's sheet, and automatic mechanical repair by product name. Current service listings do not link an authorized repair profile or target. Use the existing repair rules separately when applicable. |

**Canonical boundary:** the Deluxe *Hero's Handbook*, printed p. 213
(Equipment Cost), allocates regular equipment from the Equipment advantage,
and printed pp. 213–214 (Damaging Equipment and Repairing and Replacing
Equipment) separate repair/replacement from purchase. Printed pp. 209–210
describe how Devices use Power Points separately. A service refund or record
never provides Equipment Points, Power Points, a Device, or an equipment
asset, and cannot invoke repairs by inference.


Shop collections under a campaign are server-only, including for site-admin
Firestore clients. The authenticated API applies the campaign role, filters
buyer history, and checks both the acting GM and the recorded buyer’s account
fences inside the same service settlement transaction. Historical ledgers
remain subject to the account erasure inventory's existing conservative
treatment of shared records.

Release order: publish the checked-in Firestore rules before enabling the
service UI in an environment that deploys the web application separately.
The POLIS emulator check verifies the rules but does not publish them.
