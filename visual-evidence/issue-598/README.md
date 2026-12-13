# #598: confirmation before changing a stored asset price

Loopback Inventory fixture with a fictional single-root Device and synthetic
transport. Captures are at 1440×900 and 390×844 (emulated touch). The original
7 PP amount remains editable and unchanged while the 4 PP amount is previewed.
Applying the quote explicitly changes the displayed amount, and the recorded
checkout sends a single 4 PP quote. Reload restores that value. The enforced
write path is tested separately with synthetic Firestore and transaction tests;
these captures do not establish a production workflow.
