# Delegated tabletop actions, first evidence checkpoint (#515)

Code: 7c7d233ea27262bfad383b7dc3335637e4ea734f

Synthetic browser fixture uses the app's scoped action panel with fake browser transport and data. It is not a production login or a test of all action families. The desktop primary controls and attack used keyboard activation at 1240 × 900; select and attack were activated via touch emulation at 390 × 760. Neither had permission requests before selecting the active token. After a synthetic hide and version change, the server fixture returned no active sheet, and the attack controls were absent. Both flows activated growth and requested a direct attack on the synthetic target. Separately, the Firestore emulator used real route handlers, permission rules and transactions to test the deployed code paths against synthetic records, never production data.
