export class PrecisionOverflowError extends Error {
  constructor(operation: string, operands: number[], result: number) {
    const operandsStr = operands.map((n) => String(n)).join(", ");
    super(`${operation} overflow: [${operandsStr}] = ${result}`);
    this.name = "PrecisionOverflowError";
  }
}

// Bit masks and constants for IEEE‑754 double decoding.
const BI = {
  ONE: BigInt(1),
  ZERO: BigInt(0),
  TWO_FIFTY_TWO: BigInt(52),
  TWO_FIFTY_THREE: BigInt(53),
  EXP_BIAS: BigInt(1023),
  EXP_BITS: BigInt(0x7ff),
  MANT_MASK: BigInt("0x000fffffffffffff"),
  // 2^1074 — denominator for subnormal encoding.
  SUBNORMAL_DEN: BigInt(1) << BigInt(1074),
  // 2^52 — implicit leading bit for normal encoding.
  IMPLICIT_BIT: BigInt(1) << BigInt(52),
};

// Decodes a IEEE‑754 double into an exact rational num/den (den is a power of two).
function float64ToRational(n: number): { num: bigint; den: bigint } {
  const b = new ArrayBuffer(8);
  new Float64Array(b)[0] = n;
  const v = new DataView(b);
  // Explicit little‑endian layout matches IEEE‑754 bit order on all modern platforms.
  const lo = BigInt(v.getUint32(0, true));
  const hi = BigInt(v.getUint32(4, true));
  const bits = (hi << BigInt(32)) | lo;

  const sign = ((bits >> BigInt(63)) & BI.ONE) === BI.ONE ? -BI.ONE : BI.ONE;
  const exp = (bits >> BI.TWO_FIFTY_TWO) & BI.EXP_BITS;
  const mant = bits & BI.MANT_MASK;

  if (exp === BI.ZERO && mant === BI.ZERO) return { num: BI.ZERO, den: BI.ONE };
  if (exp === BI.ZERO) {
    // Subnormal: value = sign * mantissa * 2^(−1074)
    return { num: sign * mant, den: BI.SUBNORMAL_DEN };
  }
  if (exp === BI.EXP_BITS) {
    // Sentinel: den=0 signals Infinity/NaN — caller checks rat.den === 0n
    return { num: BI.ZERO, den: BI.ZERO };
  }
  // Normal: value = sign * (2^52 + mantissa) * 2^(exp − 1075)
  const sig = BI.IMPLICIT_BIT | mant;
  const e = exp - BI.EXP_BIAS - BI.TWO_FIFTY_TWO;
  if (e >= BI.ZERO) return { num: sign * sig * (BI.ONE << e), den: BI.ONE };
  return { num: sign * sig, den: BI.ONE << -e };
}

// Parses the canonical decimal representation of a number into a scaled integer.
// Returns { value, scale } where value = parseInt(canonical) and scale = decimal places.
// e.g. "0.75" → { value: 75n, scale: 2 }, "1e-7" → { value: 1n, scale: 7 }.
function parseDecimalToScaled(str: string): { value: bigint; scale: number } {
  let s = str.trim();
  const neg = s.startsWith("-");
  if (neg) s = s.slice(1);

  const ei = s.indexOf("e");
  let digits = s;
  let fracDigits = 0;

  if (ei !== -1) {
    const base = s.slice(0, ei);
    const exp = parseInt(s.slice(ei + 1), 10);
    const dot = base.indexOf(".");
    digits = base.replace(".", "");
    fracDigits = dot >= 0 ? base.length - dot - 1 : 0;
    // Move the decimal point according to the exponent.
    fracDigits = fracDigits - exp;
    s = digits;
  } else {
    const dot = s.indexOf(".");
    if (dot >= 0) {
      digits = s.replace(".", "");
      fracDigits = s.length - dot - 1;
      s = digits;
    }
  }

  return {
    value: BigInt(s || "0") * (neg ? -BI.ONE : BI.ONE),
    scale: Math.max(0, fracDigits),
  };
}

// Two‑sum residual: returns 0 (number) iff a ± b is exactly representable.
// Uses classic Neumaier two-sum to compute the exact rounding error.
function twoSumResidual(a: number, b: number, op: "+" | "-"): number {
  const x = op === "+" ? a + b : a - b;
  const va = op === "+" ? x - b : x + b;
  const ea = a - va;
  const eb = op === "+" ? b - (x - va) : -b - (x - va);
  return ea + eb;
}

// Core precision check: does the floating‑point operation lose meaningful decimal
// precision relative to the canonical decimal representations of the operands?
//
// Policy:
//   • Reconstruct each operand from its minimal canonical `Number.toString()` as a
//     scaled BigInt (integer × 10^(−scale)).
//   • Compute the exact decimal result using BigInt arithmetic.
//   • Decode the actual float64 result as an exact rational via DataView bits.
//   • Reject when |exact − float64| ≥ half the smallest decimal quantum among
//     the operands, EXCEPT when the TwoSum residual is zero (operation is
//     mathematically exact in binary).
//   • This is an auditable approximation based on canonical decimal precision;
//     common fractions like .1+.2 are preserved because their error is far below
//     the threshold, while cases like 2^52+0.75 are caught because the 0.75 is
//     fully absorbed at that magnitude.
function hasPrecisionLoss(a: number, b: number, op: "+" | "-"): boolean {
  const pA = parseDecimalToScaled(a.toString());
  const pB = parseDecimalToScaled(b.toString());
  const maxScale = Math.max(pA.scale, pB.scale);
  const quantum = BI.ONE * BigInt(10) ** BigInt(maxScale);
  const sA = BI.ONE * BigInt(10) ** BigInt(pA.scale);
  const sB = BI.ONE * BigInt(10) ** BigInt(pB.scale);

  // Exact arithmetic in scaled integer space.
  const exact =
    pA.value * (quantum / sA) +
    (op === "-" ? -pB.value * (quantum / sB) : pB.value * (quantum / sB));

  const rat = float64ToRational(op === "+" ? a + b : a - b);
  if (rat.den === BI.ZERO) return false; // overflow handled elsewhere

  // Two‑sum exactness exception: when the residual is zero the operation is
  // exact in binary and must always pass.
  // Note: twoSumResidual returns a plain number, so compare with 0 (not 0n).
  if (twoSumResidual(a, b, op) === 0) return false;

  // Compare without imprecise division:
  //   error = |exact/quantum − rat.num/rat.den|
  //   reject iff error ≥ 1/(2·quantum)
  //   ⇔ |exact·rat.den − rat.num·quantum| ≥ rat.den / 2
  //   ⇔ 2·|exact·rat.den − rat.num·quantum| ≥ rat.den  (avoids BigInt truncation)
  const lhs = exact * rat.den;
  const rhs = rat.num * quantum;
  const diff = lhs > rhs ? lhs - rhs : rhs - lhs;

  return diff * BigInt(2) >= rat.den;
}

// Rejeita operandos não finitos ou com magnitude > MAX_SAFE_INTEGER.
// Inteiros exigem isSafeInteger; frações passam (operações JS normais).
function assertOperand(value: number): void {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    throw new PrecisionOverflowError("invalid operand", [value], value);
  }
  if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
    throw new PrecisionOverflowError("unsafe integer", [value], value);
  }
}

// Verifica se um resultado é seguro: finito e dentro do intervalo safe.
function assertResult(
  value: number,
  operation: string,
  operands: number[],
): void {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    throw new PrecisionOverflowError(operation, operands, value);
  }
}

// Internal: exact decimal sum of original values, checking each prefix.
// Uses scaled BigInt to preserve decimal precision of originals, not intermediates.
function checkedSumInternal(values: Iterable<number>): number {
  const arr = Array.from(values);
  for (const v of arr) assertOperand(v);

  if (arr.length === 0) return 0;
  if (arr.length === 1) return arr[0];

  // Track cumulative sum in exact decimal space using max scale from originals
  let scaledSum = BigInt(0);
  let maxScale = 0;

  // First pass: determine max decimal scale from canonical representations
  for (const v of arr) {
    const p = parseDecimalToScaled(v.toString());
    if (p.scale > maxScale) maxScale = p.scale;
  }

  // Second pass: accumulate each value in scaled decimal, checking prefix sums
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    const pV = parseDecimalToScaled(v.toString());
    const scale = BigInt(maxScale);
    const vScaled = pV.value * BigInt(10) ** (scale - BigInt(pV.scale));

    const prevScaledSum = scaledSum;
    scaledSum = scaledSum + vScaled;

    // Convert prefix sum back to number for range check (exact decimal via exponent, no intermediate infinity)
    const prefixSumNum = Number(`${scaledSum}e-${maxScale}`);
    assertResult(prefixSumNum, "add", arr.slice(0, i + 1));

    // Check if this addition loses precision relative to exact decimal
    if (i > 0) {
      const prevNum = Number(`${prevScaledSum}e-${maxScale}`);
      // Use hasPrecisionLoss on the original values being added at this step
      if (hasPrecisionLoss(prevNum, v, "+")) {
        throw new PrecisionOverflowError("add", [prevNum, v], prefixSumNum);
      }
      // Absorption check
      if (
        (prefixSumNum === prevNum && v !== 0) ||
        (prefixSumNum === v && prevNum !== 0)
      ) {
        throw new PrecisionOverflowError("add", [prevNum, v], prefixSumNum);
      }
    }
  }

  // Return exact decimal result via exponent notation (no intermediate infinity, correct subnormal rounding)
  return Number(`${scaledSum}e-${maxScale}`);
}

/**
 * Sums independent values exactly in canonical decimal space, validating the
 * final aggregate rather than running prefixes. Use for summaries where rows
 * can cancel in any order, not for a sequence of individually checked changes.
 */
export function checkedFinalSum(values: readonly number[]): number {
  const ten = BigInt(10);
  const atScale = (amount: { value: bigint; scale: number }, scale: number) =>
    amount.value * ten ** BigInt(scale - amount.scale);

  let sum = { value: BI.ZERO, scale: 0 };
  for (const value of values) {
    assertOperand(value);
    const amount = parseDecimalToScaled(value.toString());
    const scale = Math.max(sum.scale, amount.scale);
    sum = { value: atScale(sum, scale) + atScale(amount, scale), scale };
  }

  const result = Number(`${sum.value}e-${sum.scale}`);
  assertResult(result, "sum", [...values]);

  // Catch decimal loss or an out-of-range sum masked by float64 rounding.
  const canonical = parseDecimalToScaled(result.toString());
  const scale = Math.max(sum.scale, canonical.scale);
  if (atScale(sum, scale) !== atScale(canonical, scale)) {
    throw new PrecisionOverflowError("sum", [...values], result);
  }
  return result;
}

export function checkedAdd(...values: number[]): number {
  return checkedSumInternal(values);
}

export function checkedSubtract(minuend: number, subtrahend: number): number {
  assertOperand(minuend);
  assertOperand(subtrahend);
  const result = minuend - subtrahend;
  assertResult(result, "subtract", [minuend, subtrahend]);
  // Detect precision loss: non-zero subtrahend fully absorbed
  if (result === minuend && subtrahend !== 0) {
    throw new PrecisionOverflowError("subtract", [minuend, subtrahend], result);
  }
  // Detect partial precision loss via canonical-decimal policy
  if (hasPrecisionLoss(minuend, subtrahend, "-")) {
    throw new PrecisionOverflowError("subtract", [minuend, subtrahend], result);
  }
  return result;
}

export function checkedSum(numbers: number[]): number {
  return checkedSumInternal(numbers);
}

export function checkedMultiply(
  multiplicand: number,
  multiplier: number,
): number {
  assertOperand(multiplicand);
  assertOperand(multiplier);
  const result = multiplicand * multiplier;
  assertResult(result, "multiply", [multiplicand, multiplier]);
  // Underflow: zero result from non-zero operands loses precision
  if (result === 0 && multiplicand !== 0 && multiplier !== 0) {
    throw new PrecisionOverflowError(
      "multiply",
      [multiplicand, multiplier],
      result,
    );
  }
  return result;
}
