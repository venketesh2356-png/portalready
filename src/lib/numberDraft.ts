/** Rules for a number box whose text the user is still typing. */
export interface NumberDraftRules {
  min: number;
  max: number;
  integer?: boolean;
  /** An empty box is a valid answer (committed as null) */
  allowEmpty?: boolean;
}

export type ParsedDraft = { ok: true; value: number | null } | { ok: false };

function toNumber(text: string, integer?: boolean): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return null;
  return integer ? Math.round(n) : n;
}

/** Accepts only finished, in-range values, so "5" on the way to "50" is never "corrected". */
export function parseNumberDraft(text: string, rules: NumberDraftRules): ParsedDraft {
  if (text.trim() === '') return rules.allowEmpty ? { ok: true, value: null } : { ok: false };
  const n = toNumber(text, rules.integer);
  if (n === null || n < rules.min || n > rules.max) return { ok: false };
  return { ok: true, value: n };
}

/** The value to settle on once the user leaves the box. */
export function settleNumberDraft(
  text: string,
  current: number | null,
  rules: NumberDraftRules,
): number | null {
  const parsed = parseNumberDraft(text, rules);
  if (parsed.ok) return parsed.value;
  const n = toNumber(text, rules.integer) ?? current;
  if (n === null) return rules.allowEmpty ? null : rules.min;
  return Math.min(rules.max, Math.max(rules.min, n));
}
