# Fix recommendations — payload reference

Status: **computed and exposed, not rendered.** M2 stops at the receipt. This note
records what is already available to the interface so M3 can render it without
changing the engine.

## Where it lives

`BuildEvaluation.fixes` — already on every evaluation the façade returns:

```ts
const evaluation = engine.evaluate(build);   // src/core/engine.ts
const fixes = evaluation.fixes;              // Array<Fix>
```

TypeScript shape: `src/core/generated/Fix.ts` (generated from Rust by ts-rs, so it
cannot drift from the serialised struct).

## Shape

```ts
type Fix = {
  rule_id: string;             // the violated rule this fix addresses
  slot: Category;              // which component is replaced: "gpu", "case", …
  from_part_id: string;        // the part currently installed in that slot
  to_part_id: string;          // the catalog part proposed instead
  to_model: string;            // display name of the replacement
  price_delta_inr: number | null;  // new − old; null when either price is unknown
  resulting_verdict: Verdict;  // the verdict after the swap, from a real re-evaluation
  message: string;             // one sentence the engine wrote about the outcome
};
```

## What a fix is, and is not

- **It is a re-evaluation.** `recommend::fixes_for` swaps each candidate into the
  slot, runs the whole rule set again, and keeps only candidates whose verdict
  ranks strictly better than the current one. A recommendation cannot be a guess
  that was never tested.
- **It is not ranked by opinion.** Fixes sort by resulting verdict (best first),
  then by lowest price delta, and the list is truncated to four.
- **`price_delta_inr` can be `null`.** A missing price is unknown, not zero; the
  interface must not render a delta in that case.
- **`resulting_verdict` can still be worse than "fits".** A swap may resolve one
  violation and leave a disclaimer or a new unknown; the field says which, so the
  interface never promises a clean pass it did not verify.

## Real output (S3, Q58 + 4090)

```json
{
  "rule_id": "gpu_length",
  "slot": "gpu",
  "from_part_id": "gpu-msi-rtx-4090-suprim-x",
  "to_part_id": "gpu-msi-rtx-4070-ti-super-ventus-3x",
  "to_model": "MSI GeForce RTX 4070 Ti SUPER 16G VENTUS 3X",
  "price_delta_inr": -117000,
  "resulting_verdict": "COMPATIBLE_WITH_DISCLAIMERS",
  "message": "Replace gpu-msi-rtx-4090-suprim-x with MSI GeForce RTX 4070 Ti SUPER 16G VENTUS 3X (gpu-msi-rtx-4070-ti-super-ventus-3x) — resolves this violation but leaves a disclaimer."
}
```

The 336 mm card is the only violation, and the catalog holds one shorter GPU, so
the list has exactly one entry. A larger catalog would return up to four.

## Verified

`src/core/engine.test.ts` asserts, against the real wasm build:

- `fixes` is non-empty for the rejected build and contains a GPU recommendation;
- every `to_part_id` exists in the catalog and differs from `from_part_id`;
- `price_delta_inr` is a finite number or `null`;
- the first fix improves the verdict.

## What M3 would need

1. A fix list in the report, showing the replacement, the price delta (only when
   it is a number) and the resulting verdict with its own state colour.
2. A decision on interaction: "apply this fix" needs build state that can be
   edited in the interface — M2's builds are fixed scenario constants.
3. No new engine work: the payload above is already sufficient.
