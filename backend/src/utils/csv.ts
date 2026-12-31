type Cell = string | number | null | undefined;

/**
 * One cell of a CSV file for Excel. Customers type names and messages: text that starts like a formula
 * gets an apostrophe, so opening the file never runs it. Long numbers (UPI transaction IDs) are written
 * as text, otherwise Excel shows 4.12346E+11.
 */
function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  if (/^\d{12,}$/.test(value)) return `"=""${value}"""`;
  const text = /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const csvLine = (cells: Cell[]): string => cells.map(csvCell).join(',');

/** "2026-12-31 14:05" in India; Excel reads it as a date. */
export function indiaTime(at: Date | string | null | undefined): string {
  return at ? new Date(new Date(at).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ') : '';
}
