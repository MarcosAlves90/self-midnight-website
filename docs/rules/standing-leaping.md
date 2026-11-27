# Standing Leaping in encounters

**Implemented:** the encounter GM can use **Usar Salto simples** beside the
normal map position controls, after choosing a destination in feet and
confirming the actor is standing on the ground and both path and landing are
clear. This moves the active mapped character's token. It does not consume a
standard or move action, deal damage on this legal landing, or change other
participants. Ordinary GM map positioning is unchanged.

The Handbook (printed pp. 11 and 167) defines a standing jump's maximum
distance rank as Leaping rank minus two, personal/free/instant for the basic
profile, and a speed cap at distance rank 7. The 2D implementation uses
straight-line distance in feet and supports only the short part (up to 2,640 ft,
even when the sheet can leap farther). Only a single-effect, unmodified,
independent Leaping power can supply the rank. If multiple separate supported
powers exist, the longest legal range is used; ranks do not add. The command
uses the shared free-action check and leaves GM discretion over repetition.
It is revision-bound: if the encounter changed, review the new origin and
resubmit rather than silently applying a stale jump.

**Not implemented:** long/airborne jumps, vertical distance, collision or
landing physics, carrying other participants, modified effects, alternate
arrays, item-linked sources, or jump adjustments under the conditions excluded
by the simple profile. The map does not verify an airborne path; the GM's
confirmation is explicit. Unsupported plays remain GM adjudications, not
automatic power results. The server reads the bound sheet from the encounter
roster in the transaction; the browser does not supply the rank or origin.
