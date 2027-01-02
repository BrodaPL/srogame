// Preserve game identifiers and don't round the values used by commands.
const decimal = new Intl.NumberFormat('en-US', { useGrouping: false, maximumFractionDigits: 2 });

export function formatGameNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Number.isInteger(value)) return String(value);
  const text = decimal.format(value);
  return text === '-0' ? '0' : text;
}

/** Generated metric descriptions may already contain the raw number as text. */
export function formatMetricText(text: string): string {
  return text.replace(/(?<![\w.])-?\d+\.\d{3,}(?!\w|\.\d)/g, value => formatGameNumber(Number(value)));
}
