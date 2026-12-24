import { useEffect, useId, useState } from 'react';
import { parseNumberDraft, settleNumberDraft, type NumberDraftRules } from '../lib/numberDraft';
import { useTr } from '../i18n';

interface NumberFieldProps extends NumberDraftRules {
  id?: string;
  value: number | null;
  onCommit: (value: number | null) => void;
  placeholder?: string;
  className?: string;
}

const toText = (value: number | null) => (value === null ? '' : String(value));

/**
 * Number box that never rewrites what is being typed. Valid values apply
 * immediately; anything else waits, and is settled when the user leaves the box.
 */
export function NumberField({
  id,
  value,
  onCommit,
  placeholder,
  className = '',
  ...rules
}: NumberFieldProps) {
  const tr = useTr();
  const hintId = useId();
  const [draft, setDraft] = useState(() => toText(value));
  const parsed = parseNumberDraft(draft, rules);

  // Follow changes made elsewhere (a preset, a "Use 700 KB" button) but keep the
  // user's own text when it already means the same number, e.g. "3.50"
  useEffect(() => {
    setDraft((prev) => {
      const current = parseNumberDraft(prev, rules);
      return current.ok && current.value === value ? prev : toText(value);
    });
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const settle = () => {
    const next = settleNumberDraft(draft, value, rules);
    setDraft(toText(next));
    if (next !== value) onCommit(next);
  };

  return (
    <>
      <input
        id={id}
        type="number"
        inputMode={rules.integer ? 'numeric' : 'decimal'}
        min={rules.min}
        max={rules.max}
        step="any"
        placeholder={placeholder}
        value={draft}
        aria-invalid={!parsed.ok}
        aria-describedby={parsed.ok ? undefined : hintId}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          // Unreadable text such as "1e" arrives as '' and must not count as "empty"
          if (e.target.validity.badInput) return;
          const next = parseNumberDraft(text, rules);
          if (next.ok && next.value !== value) onCommit(next.value);
        }}
        onBlur={settle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') settle();
        }}
        className={`${className} aria-invalid:border-amber-500`}
      />
      {!parsed.ok && (
        <span id={hintId} className="block text-[11px] font-medium text-amber-800">
          {tr(`Use ${rules.min}–${rules.max}`)}
        </span>
      )}
    </>
  );
}
