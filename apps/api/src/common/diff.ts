/** Turns values into something comparable and JSON-safe (dates, Prisma decimals). */
function normalise(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === 'object' && 'toNumber' in v && typeof (v as { toNumber: unknown }).toNumber === 'function') {
    return (v as { toNumber(): number }).toNumber();
  }
  return v === undefined ? null : v;
}

/** { field: [oldValue, newValue] } for the fields in `changes` whose value really differs from `before`. */
export function diffFields(
  before: Record<string, unknown>,
  changes: Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [key, next] of Object.entries(changes)) {
    if (next === undefined) continue;
    const a = normalise(before[key]);
    const b = normalise(next);
    if (JSON.stringify(a) !== JSON.stringify(b)) out[key] = [a, b];
  }
  return out;
}
