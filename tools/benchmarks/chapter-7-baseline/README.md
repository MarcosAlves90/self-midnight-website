# Chapter 7 performance comparison: current pricing and balances (#645)

This is a local comparison point for grouped Gear quotes, Inventory price diagnosis, and EP balances, not a release check. Each block of ten fictional records contains eight recognized pieces of equipment, one free narrative item, and one legacy recorded price. Three of the recognized items form one alternate group. The fixture verifies expected group totals, EP balance, classification, an absent-member rejection, and no change to the input records. It does not test Device/PP calculations or owned-effect storage.

From the repository root with dependencies installed:

```sh
MIDNIGHT_CHAPTER_7_PRICING_BASELINE=1 ./node_modules/.bin/vitest run tools/benchmarks/chapter-7-baseline/pricing.local.test.ts
```

One local Black Water sample (macOS arm64, Node 20.20.2) against runtime baseline `893656bb5395efb99ebd98f2e036bbaeeb6f4601`; 300 iterations warm-up and 100 timed batches of 50 iterations per operation. Values are milliseconds per operation (p50 / p95 across batch averages), not single-call tail latency. The whole fixture has no network or browser. Timings never decide whether the test passes.

| Items / groups | All group quotes | All item price diagnoses | EP balance | Synthetic input JSON bytes |
| --- | ---: | ---: | ---: | ---: |
| 10 / 1 | 0.0012 / 0.0022 | 0.0006 / 0.0034 | 0.0023 / 0.0076 | 1,782 |
| 50 / 5 | 0.0065 / 0.0117 | 0.0024 / 0.0039 | 0.0143 / 0.0229 | 8,770 |
| 100 / 10 | 0.0227 / 0.0241 | 0.0047 / 0.0058 | 0.0407 / 0.0421 | 17,505 |

Repeat matched current/new runs on the same machine without watching dev servers, with the same fixture and Node version. These numbers do not set an acceptable budget or establish costs for Status projection, rendered scroll/interaction, requests, memory, Firestore, browser, physical phones, or real data. #645 and the epic remain open until the full integration evidence is available.
