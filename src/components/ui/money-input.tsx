import { useEffect, useState } from 'react';
import { Input } from './field';
import { parseMoney, currencyExponent, toMajor } from '@/lib/money';

/** Text-based amount input that parses locale-tolerant input into integer minor units. */
export function MoneyInput({ value, onChange, currency, label, error, help, autoFocus, placeholder, id, hint, disabled, allowNegative = false, className }: {
  value: number | null; onChange: (minor: number | null) => void; currency: string; label?: string; error?: string; help?: string; autoFocus?: boolean; placeholder?: string; id?: string; hint?: string; disabled?: boolean; allowNegative?: boolean; className?: string;
}) {
  const exp = currencyExponent(currency);
  const [text, setText] = useState(value == null ? '' : toMajor(value, currency).toFixed(exp));
  useEffect(() => {
    // keep in sync when parent resets the value (e.g. after save)
    const parsed = parseMoney(text, currency);
    if (value == null && text !== '' && parsed !== null) setText('');
    else if (value != null && parsed !== value) setText(toMajor(value, currency).toFixed(exp));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, currency]);
  return (
    <Input
      id={id}
      label={label}
      hint={hint}
      error={error}
      help={help}
      inputMode="decimal"
      autoComplete="off"
      autoFocus={autoFocus}
      disabled={disabled}
      placeholder={placeholder ?? (exp > 0 ? `0.${'0'.repeat(exp)}` : '0')}
      prefix={<span className="font-medium">{currency}</span>}
      value={text}
      className={className}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const m = parseMoney(raw, currency);
        if (m === null) onChange(null);
        else onChange(allowNegative ? m : Math.abs(m));
      }}
      onBlur={() => { const m = parseMoney(text, currency); if (m !== null) setText(toMajor(allowNegative ? m : Math.abs(m), currency).toFixed(exp)); }}
    />
  );
}
