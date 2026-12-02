/**
 * Default From/To dates for report filters, as yyyy-MM-dd in the user's LOCAL time.
 * The API filters on CAST(<column> AS DATE) of local (GETDATE()) timestamps, so the filter date must be local too.
 * toISOString() gives the UTC date, which in IST is still "yesterday" until 05:30 — that hid today's rows.
 */
export class ReportDates {
  static daysAgo(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() - days);
    const pad = (n: number) => (n < 10 ? '0' + n : '' + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
}
