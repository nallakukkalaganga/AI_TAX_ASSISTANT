export function formatINR(value: number, showDecimals = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatLakhs(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (Math.abs(safe) >= 10000000) {
    return `₹${(safe / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  }
  if (Math.abs(safe) >= 100000) {
    return `₹${(safe / 100000).toFixed(2).replace(/\.00$/, '')} L`;
  }
  if (Math.abs(safe) >= 1000) {
    return `₹${(safe / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `₹${Math.round(safe)}`;
}

export function formatPercent(value: number, digits = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(digits)}%`;
}

export function safeNumberInput(raw: string, max = 1_000_000_000): number {
  const stripped = raw.replace(/[^\d.]/g, '');
  if (!stripped) return 0;
  // Preserve only the first decimal point so inputs like "1.2.3" never collapse to NaN -> 0
  const firstDot = stripped.indexOf('.');
  const normalized =
    firstDot === -1
      ? stripped
      : `${stripped.slice(0, firstDot + 1)}${stripped.slice(firstDot + 1).replace(/\./g, '')}`;
  if (normalized === '.' || !normalized) return 0;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, max);
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Prevent CSV formula injection in spreadsheets
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
