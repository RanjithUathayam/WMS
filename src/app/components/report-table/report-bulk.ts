/** Helpers shared by reports that offer multi-select actions (Pallet Mapping / Pre-Binning delete). */

/** Same rule as the API's checkPermission: Admin passes everything, others need the right's pattern. */
export function hasReportRight(pattern: string): boolean {
  let rights: string[] = [];
  try { rights = JSON.parse(localStorage.getItem('WMS-Rights') || '[]') || []; } catch { rights = []; }
  const isAdmin = (localStorage.getItem('UserGroup') || '').toLowerCase() === 'admin'
    || (localStorage.getItem('UserName') || '').toLowerCase() === 'admin';
  return isAdmin || rights.some((r: any) => String(r).trim().toLowerCase() === pattern.toLowerCase());
}

export function escapeHtml(value: any): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
}

/** Compact list of the selected boxes for a confirm dialog (first `max`, then "+N more"). */
export function boxListHtml(boxNumbers: string[], max: number = 10): string {
  const shown = boxNumbers.slice(0, max).map((b) => `<b>${escapeHtml(b)}</b>`).join(', ');
  const more = boxNumbers.length > max ? ` and ${boxNumbers.length - max} more` : '';
  return shown + more;
}

/** Per-box failure list for the result dialog of a bulk action. */
export function failuresHtml(failed: { boxNumber: string, message: string }[]): string {
  if (!failed?.length) return '';
  const items = failed.map((f) => `<li><b>${escapeHtml(f.boxNumber)}</b>: ${escapeHtml(f.message)}</li>`).join('');
  return `<div style="text-align:left;max-height:220px;overflow:auto;margin-top:8px;font-size:0.9rem">` +
    `<p class="mb-1">Not deleted:</p><ul class="mb-0 pl-3">${items}</ul></div>`;
}
