# PR #447 — Token action perspectives and GM tools

Captured on RedSprite using Microsoft Edge against the actual `/dashboard/mesas` entry point with isolated Firebase Auth and Firestore emulators. The Mesa, profiles and character sheets are synthetic. Desktop is 1440 × 900; the phone-sized viewport is 390 × 844 with touch enabled.

- [Atacar keyboard submenu](edge-gm-attack-submenu-1440.png) lists the ordinary Damage path and only Alfa's named Affliction power. It does not invent a Weaken power.
- [Bound attack confirmation](edge-gm-bound-power-1440.png) retains Alfa, clicked Gama, and Pulso Neural without selecting them again. No attack roll was needed for this assertion.
- [GM keyboard submenu](edge-gm-submenu-1440.png) shows the shield and visible **Só GM** labels.
- [Bound GM grant](edge-gm-bound-target-1440.png) locks the clicked Gama instead of granting to the active Alfa. The ordinary account received HTTP 403; the GM grant succeeded and added one point to Gama.
- [Ordinary player, touch](edge-player-touch-390.png) retains the ordinary attack while showing neither GM controls nor powers that this sheet lacks. The viewport had no horizontal overflow.

## Range follow-up on ebe585e1

The two captures below use the same actual Mesas route on RedSprite and an isolated Firebase emulated table. Alfa is active throughout:

- [Adjacent Beta, 5 ft](edge-gm-near-range-1440.png) offers both close-range Toque de Cinza and ranged Pulso Neural.
- [Distant Gama, 30 ft](edge-gm-distant-range-1440.png) offers only ranged Pulso Neural. The authenticated options response independently reported Beta and Gama for Pulso Neural, but only Beta for Toque de Cinza.

Deluxe Hero's Handbook (3e), chapter 6, p. 147: an effect's default range can be changed by modifiers; Close needs physical reach, while ranged effects use the rules for ranged attacks. Affliction (p. 149) and Weaken (pp. 186–187) default to Close. The contextual preview reuses the execution policy and does not replace its server-side range check.
