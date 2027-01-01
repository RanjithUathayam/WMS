import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface ReportColumn {
  header: string;
  data: string;
  sortable?: boolean;
  sum?: boolean;
  /** Rendered as a link-styled cell when the table's rowClickable is on. */
  link?: boolean;
}

/** Optional per-row button rendered in a trailing "Actions" column. */
export interface ReportRowAction {
  key: string;
  label: string;
  /** Font Awesome class, e.g. 'fa-trash'. */
  icon?: string;
  /** Extra css class for the button, e.g. 'danger'. */
  cssClass?: string;
  /** When given, the button is only shown on rows for which this returns true. */
  visible?: (row: any) => boolean;
}

@Component({
  selector: 'app-report-table',
  templateUrl: './report-table.component.html',
  styleUrls: ['./report-table.component.css']
})
export class ReportTableComponent {
  @Input() columns: ReportColumn[] = [];
  @Input() rows: any[] = [];
  @Input() loading: boolean = false;
  @Input() page: number = 1;
  @Input() pageSize: number = 25;
  @Input() totalRecords: number = 0;
  @Input() totalPages: number = 0;
  @Input() sortBy: string = '';
  @Input() sortDir: string = 'ASC';
  @Input() totals: { [key: string]: number } = {};
  /** Opt-in: when true, rows show a pointer and emit rowClick (used for drill-down reports). */
  @Input() rowClickable: boolean = false;

  /** Opt-in: buttons shown on every row; clicking one emits actionClick and does not trigger rowClick. */
  @Input() rowActions: ReportRowAction[] = [];

  /**
   * Opt-in multi-select: shows a checkbox column. The parent owns the selection (so it survives paging):
   * rowKey maps a row to its selection key (rows sharing a key, e.g. lines of the same box, select
   * together), selectedKeys is the current selection, and selectionToggle reports each change.
   */
  @Input() selectable: boolean = false;
  @Input() rowKey: (row: any) => string = () => '';
  @Input() selectedKeys: Set<string> = new Set<string>();

  @Output() pageChange = new EventEmitter<number>();
  @Output() sortChange = new EventEmitter<{ sortBy: string, sortDir: string }>();
  @Output() rowClick = new EventEmitter<any>();
  @Output() actionClick = new EventEmitter<{ action: string, row: any }>();
  @Output() selectionToggle = new EventEmitter<{ rows: any[], selected: boolean }>();

  isSelected(row: any): boolean {
    const key = this.rowKey(row);
    return !!key && this.selectedKeys.has(key);
  }

  /** Header checkbox state: checked when every selectable row on this page is selected. */
  get allOnPageSelected(): boolean {
    const keyed = this.rows.filter((row) => !!this.rowKey(row));
    return keyed.length > 0 && keyed.every((row) => this.selectedKeys.has(this.rowKey(row)));
  }

  get someOnPageSelected(): boolean {
    return !this.allOnPageSelected && this.rows.some((row) => this.isSelected(row));
  }

  onToggleRow(event: Event, row: any): void {
    event.stopPropagation();
    this.selectionToggle.emit({ rows: [row], selected: (event.target as HTMLInputElement).checked });
  }

  onToggleAll(event: Event): void {
    this.selectionToggle.emit({ rows: this.rows.filter((row) => !!this.rowKey(row)), selected: (event.target as HTMLInputElement).checked });
  }

  onActionClick(event: Event, action: ReportRowAction, row: any): void {
    event.stopPropagation();
    this.actionClick.emit({ action: action.key, row });
  }

  onRowClick(row: any): void {
    if (this.rowClickable) this.rowClick.emit(row);
  }

  getValue(row: any, path: string): any {
    if (!path || row == null) return null;
    const value = path.split('.').reduce((acc: any, key: string) => (acc == null ? acc : acc[key]), row);
    return value === undefined ? null : value;
  }

  get sumColumns(): ReportColumn[] {
    return this.columns.filter((col) => col.sum);
  }

  getColumnSum(col: ReportColumn): number {
    // Sums reflect the whole filtered/searched result set on the server, not just this page,
    // so they stay correct regardless of which page is currently displayed.
    const overallTotal = this.totals ? this.totals[col.data] : undefined;
    if (overallTotal !== undefined && overallTotal !== null) {
      return overallTotal;
    }
    return this.rows.reduce((total, row) => total + (Number(this.getValue(row, col.data)) || 0), 0);
  }

  sortIcon(column: ReportColumn): string {
    if (!column.sortable) return '';
    if (this.sortBy !== column.data) return 'fa-sort';
    return this.sortDir === 'ASC' ? 'fa-sort-asc' : 'fa-sort-desc';
  }

  onSort(column: ReportColumn): void {
    if (!column.sortable) return;
    const nextDir = (this.sortBy === column.data && this.sortDir === 'ASC') ? 'DESC' : 'ASC';
    this.sortChange.emit({ sortBy: column.data, sortDir: nextDir });
  }

  goToPage(p: number): void {
    if (p < 1 || (this.totalPages > 0 && p > this.totalPages) || p === this.page) return;
    this.pageChange.emit(p);
  }
}
