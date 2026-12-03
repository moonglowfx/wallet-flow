// Utilidades de meses en formato `YYYY-MM` (fechas civiles: nunca pasan por UTC).
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function formatMonthName(monthKey) {
  if (!monthKey) return '';
  const [year, month] = monthKey.split('-');
  return `${MONTHS[parseInt(month, 10) - 1] || month} ${year}`;
}

/** «nov» o «nov 25» si el año no es el actual. */
export function formatMonthShort(monthKey) {
  if (!monthKey) return '';
  const [year, month] = monthKey.split('-');
  const name = (MONTHS[parseInt(month, 10) - 1] || month).slice(0, 3).toLowerCase();
  return year === String(new Date().getFullYear()) ? name : `${name} ${year.slice(2)}`;
}

/** Desplaza un mes `YYYY-MM` n meses (n negativo = hacia atrás). */
export function shiftMonth(monthKey, n) {
  const [year, month] = monthKey.split('-').map(Number);
  const index = year * 12 + (month - 1) + n;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}
