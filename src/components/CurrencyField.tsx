import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatLakhs, safeNumberInput } from '../lib/formatters.ts';

interface CurrencyFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
  hint?: string;
  cap?: number;
  capLabel?: string;
  onApplyCap?: () => void;
  disabled?: boolean;
}

function formatIndianDraft(raw: string): string {
  if (!raw) return '';
  const hasDot = raw.includes('.');
  const [intPart, decPart] = raw.split('.');
  const cleanInt = intPart.replace(/[^\d]/g, '');
  const formattedInt = cleanInt ? Number(cleanInt).toLocaleString('en-IN') : '0';
  if (hasDot) {
    return `${formattedInt}.${(decPart ?? '').replace(/[^\d]/g, '').slice(0, 2)}`;
  }
  return cleanInt ? formattedInt : '';
}

function countDigitsAndDotBefore(str: string, cursorPos: number): number {
  let count = 0;
  for (let i = 0; i < Math.min(cursorPos, str.length); i++) {
    const ch = str[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') count++;
  }
  return count;
}

function cursorIndexForSignificantCount(formatted: string, targetCount: number): number {
  if (targetCount <= 0) return 0;
  let count = 0;
  for (let i = 0; i < formatted.length; i++) {
    const ch = formatted[i];
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      count++;
      if (count === targetCount) return i + 1;
    }
  }
  return formatted.length;
}

export const CurrencyField: React.FC<CurrencyFieldProps> = ({
  id,
  label,
  value,
  onChange,
  hint,
  cap,
  capLabel,
  onApplyCap,
  disabled = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState(() => (value === 0 ? '' : value.toLocaleString('en-IN')));
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const pendingCaretSigCount = useRef<number | null>(null);

  // Sync external value changes (presets, Max button, Reset, profile load) when not actively editing
  useEffect(() => {
    if (!isFocused) {
      setDraft(value === 0 ? '' : value.toLocaleString('en-IN'));
      setValidationMsg(null);
    }
  }, [value, isFocused]);

  // Restore caret position accurately after Indian comma regrouping
  useLayoutEffect(() => {
    if (isFocused && pendingCaretSigCount.current !== null && inputRef.current) {
      const nextPos = cursorIndexForSignificantCount(draft, pendingCaretSigCount.current);
      try {
        inputRef.current.setSelectionRange(nextPos, nextPos);
      } catch {
        // Ignore if input type doesn't support selection range
      }
      pendingCaretSigCount.current = null;
    }
  }, [draft, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const caret = e.target.selectionStart ?? raw.length;

    if (raw.includes('-')) {
      setValidationMsg('Negative amounts are not allowed.');
    } else if (/[^\d,.\s]/.test(raw)) {
      setValidationMsg('Enter digits only (decimals up to 2 places allowed).');
    } else {
      setValidationMsg(null);
    }

    // Keep only digits and first decimal dot, max 2 fractional digits
    const stripped = raw.replace(/[^\d.]/g, '');
    const firstDot = stripped.indexOf('.');
    const normalized =
      firstDot === -1
        ? stripped
        : stripped.slice(0, firstDot + 1) + stripped.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);

    const parsedNum = safeNumberInput(normalized);
    if (normalized.length > 0 && parsedNum >= 1_000_000_000) {
      setValidationMsg('Maximum supported amount is ₹100 Cr.');
    }

    const formatted = formatIndianDraft(normalized);
    pendingCaretSigCount.current = countDigitsAndDotBefore(raw, caret);
    setDraft(formatted);
    onChange(parsedNum);
  };

  const handleFocus = () => {
    setIsFocused(true);
    setDraft(value === 0 ? '' : value.toLocaleString('en-IN'));
  };

  const handleBlur = () => {
    setIsFocused(false);
    setValidationMsg(null);
    setDraft(value === 0 ? '' : value.toLocaleString('en-IN'));
  };

  const isOverCap = cap !== undefined && cap > 0 && value > cap;
  const showScalePreview = value >= 100_000;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-slate-800">
          {label}
        </label>
        <div className="flex items-center gap-2 shrink-0">
          {cap !== undefined && cap > 0 && (
            <span
              className={`text-[12px] font-mono tabular-nums ${
                isOverCap ? 'text-amber-700 font-medium' : 'text-slate-500'
              }`}
            >
              {capLabel ?? `Cap ${formatLakhs(cap)}`}
            </span>
          )}
          {onApplyCap && cap !== undefined && value < cap && !disabled && (
            <button
              type="button"
              onClick={onApplyCap}
              className="text-[12px] font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap cursor-pointer"
            >
              Max
            </button>
          )}
        </div>
      </div>

      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 text-sm font-mono text-slate-400 select-none"
        >
          ₹
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={draft}
          placeholder="0"
          onFocus={handleFocus}
          onBlur={handleBlur}
          onChange={handleChange}
          aria-invalid={Boolean(validationMsg)}
          className={`w-full rounded-md border bg-white pl-7 pr-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-300 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:bg-slate-50 disabled:text-slate-400 ${
            validationMsg
              ? 'border-rose-400'
              : isOverCap
              ? 'border-amber-400'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        />
      </div>

      {(validationMsg || isOverCap || hint || showScalePreview) && (
        <div className="flex items-start justify-between gap-2 text-[12px] leading-snug">
          <p
            className={
              validationMsg
                ? 'text-rose-700'
                : isOverCap
                ? 'text-amber-700'
                : 'text-slate-500'
            }
          >
            {validationMsg
              ? validationMsg
              : isOverCap
              ? `Exceeds statutory deduction limit of ${formatLakhs(cap!)}; excess is ignored in tax math.`
              : hint ?? ''}
          </p>
          {showScalePreview && (
            <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
              {formatLakhs(value)}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
