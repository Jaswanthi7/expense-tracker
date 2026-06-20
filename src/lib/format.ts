/** Money + date formatting helpers shared across the UI. */

export function formatMoney(amount: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    // Unknown currency code -> fall back to a plain number with the code.
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** "2026-06-20" -> "Jun 20, 2026" without timezone drift. */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Today as YYYY-MM-DD (for date input defaults). */
export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
