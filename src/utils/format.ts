export function formatInt(value: number): string {
  return Math.round(value).toLocaleString('fr-BE');
}

export function formatKm(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('fr-BE', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 1,
    maximumFractionDigits: 1,
  });
}

export function formatPct(value: number): string {
  return value.toLocaleString('fr-BE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }) + ' %';
}
