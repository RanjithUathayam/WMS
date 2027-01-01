import { Component, HostListener, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn, ReportRowAction } from '../components/report-table/report-table.component';
import { SearchSelectOption } from '../components/search-select/search-select.component';
import { escapeHtml, hasReportRight } from '../components/report-table/report-bulk';
import Swal from 'sweetalert2';

/**
 * Rack Inventory — current loose-item stock held in racks (Rack Store / Rack Picking on the HHT),
 * one row per warehouse + rack + item (GET /reports/rackinventory). Rack stock is a separate ledger
 * from the pallet / box inventory, so it is shown on its own screen.
 * Clicking a row opens the Store / Pick / Delete / Edit movements behind that location + item (GET /reports/racktransactions).
 * Users with inventory_rack_deletes can select rows and delete those items (or every item) from their
 * Location Code (POST /rack/rackinventorydelete).
 * Users with inventory_rack_modifies get an Edit Qty button per row (POST /rack/rackinventoryedit).
 */
@Component({
  selector: 'app-rack-inventory',
  templateUrl: './rack-inventory.component.html',
  styleUrls: ['./rack-inventory.component.css']
})
export class RackInventoryComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';

  columns: ReportColumn[] = [
    { header: 'Warehouse', data: 'warehouseCode', sortable: true },
    { header: 'Location Code', data: 'rackCode', sortable: true, link: true },
    { header: 'Item Code', data: 'itemCode', sortable: true, link: true },
    { header: 'Item Name', data: 'itemMaster.itemName', sortable: true },
    { header: 'Item Group', data: 'itemGroup', sortable: true },
    { header: 'Quantity', data: 'quantity', sortable: true, sum: true },
    { header: 'Labelled Pieces', data: 'labelledPieces', sortable: true, sum: true },
    { header: 'Color', data: 'itemMaster.color' },
    { header: 'Size', data: 'itemMaster.size' },
    { header: 'Style', data: 'itemMaster.style' },
    { header: 'First Stored At', data: 'firstStoredAt', sortable: true },
    { header: 'Last Updated By', data: 'lastUpdatedBy', sortable: true },
    { header: 'Last Updated At', data: 'lastUpdatedAt', sortable: true }
  ];

  rows: any[] = [];
  loading: boolean = false;
  page: number = 1;
  pageSize: number = 25;
  totalRecords: number = 0;
  totalPages: number = 0;
  sortBy: string = 'warehouseCode';
  sortDir: string = 'ASC';
  totals: { [key: string]: number } = {};
  warehouseOptions: SearchSelectOption[] = [];
  lastUpdatedDateTime: Date = new Date();

  // ---- Drill-down: Store / Pick movements for one rack + item ----
  detailOpen: boolean = false;
  selectedRow: any = null;
  detailColumns: ReportColumn[] = [
    { header: 'Transaction No', data: 'transactionNo', sortable: true },
    { header: 'Type', data: 'transactionType', sortable: true },
    { header: 'Date', data: 'createdAt', sortable: true },
    { header: 'GRN No', data: 'grnNo', sortable: true },
    { header: 'Item Type', data: 'itemType' },
    { header: 'Unique No', data: 'uniqueNumber' },
    { header: 'Stored Qty', data: 'storedQty', sortable: true, sum: true },
    { header: 'Picked Qty', data: 'pickedQty', sortable: true, sum: true },
    { header: 'Deleted Qty', data: 'deletedQty', sortable: true, sum: true },
    { header: 'Adjusted Qty', data: 'adjustedQty', sortable: true, sum: true },
    { header: 'Qty Before', data: 'qtyBefore', sortable: true },
    { header: 'Qty After', data: 'qtyAfter', sortable: true },
    { header: 'User', data: 'createdBy', sortable: true },
    { header: 'Device', data: 'deviceId' }
  ];
  detailType: string = '';
  detailSearch: string = '';
  detailRows: any[] = [];
  detailLoading: boolean = false;
  detailPage: number = 1;
  detailPageSize: number = 25;
  detailTotalRecords: number = 0;
  detailTotalPages: number = 0;
  detailSortBy: string = 'createdAt';
  detailSortDir: string = 'DESC';
  detailTotals: { [key: string]: number } = {};

  // ---- Location Code based delete (needs inventory_rack_deletes) ----
  // Keyed by warehouse + location + item, which is unique per rack inventory row.
  canDelete: boolean = false;
  selectedKeys: Set<string> = new Set<string>();
  private selectedRows: Map<string, any> = new Map<string, any>();
  readonly rowKey = (row: any): string =>
    (row?.warehouseCode && row?.rackCode && row?.itemCode && Number(row?.quantity) > 0)
      ? `${row.warehouseCode}|${row.rackCode}|${row.itemCode}` : '';

  // ---- Quantity edit (needs inventory_rack_modifies) ----
  rowActions: ReportRowAction[] = [];

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      warehouseCode: [''],
      rackCode: [''],
      itemCode: [''],
      itemName: [''],
      itemGroup: [''],
      includeEmpty: [false]
    });
    this.canDelete = hasReportRight('inventory_rack_deletes');
    if (hasReportRight('inventory_rack_modifies')) {
      this.rowActions = [{ key: 'editQty', label: 'Edit Qty', icon: 'fa-pencil', visible: (row) => !!this.rowKey(row) }];
    }
    this.loadWarehouses();
    this.load();
  }

  loadWarehouses(): void {
    this.apiservice.getWarehouseList().subscribe((res: any) => {
      const warehouses = res.success ? res.data : [];
      this.warehouseOptions = warehouses.map((wh: any) => ({ value: wh.warehouseCode, label: `${wh.warehouseName} (${wh.warehouseCode})` }));
    }, () => {
      this.warehouseOptions = [];
    });
  }

  private buildFilters(): any {
    const v = this.filterForm.value;
    return {
      warehouseCode: v.warehouseCode, rackCode: v.rackCode, itemCode: v.itemCode, itemName: v.itemName,
      itemGroup: v.itemGroup, includeEmpty: v.includeEmpty ? 'true' : '', search: this.searchTerm
    };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    return ['warehouseCode', 'rackCode', 'itemCode', 'itemName', 'itemGroup', 'includeEmpty'].filter((k) => !!v[k]).length;
  }

  /** The API sends report timestamps exactly as stored in the DB ("YYYY-MM-DD HH:mm:ss"); re-parsing them with new Date() shifted the time. */
  private formatDate(value: any): string | null {
    return value || null;
  }

  private toDisplayRow(row: any): any {
    return { ...row, firstStoredAt: this.formatDate(row.firstStoredAt), lastUpdatedAt: this.formatDate(row.lastUpdatedAt) };
  }

  load(): void {
    this.loading = true;
    this.appComponent.showLoading('Rack Inventory Loading...');
    this.apiservice.getReportData('rackinventory', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
      this.loading = false;
      this.appComponent.hideLoading();
      this.lastUpdatedDateTime = new Date();
      if (res.success) {
        this.rows = (res.data || []).map((r: any) => this.toDisplayRow(r));
        this.totalRecords = res.pagination.totalRecords;
        this.totalPages = res.pagination.totalPages;
        this.totals = res.totals || {};
      } else {
        this.rows = [];
        this.totalRecords = 0;
        this.totalPages = 0;
        this.totals = {};
        this.swal.error('Error', res.message);
      }
    }, (err: any) => {
      this.loading = false;
      this.appComponent.hideLoading();
      this.rows = [];
      this.totals = {};
      this.swal.error('Error', err?.error?.message || 'Failed to load the Rack Inventory.');
    });
  }

  onSearchChange(term: string): void {
    this.clearSelection();
    this.searchTerm = term;
    this.page = 1;
    this.load();
  }

  searchData(): void {
    this.clearSelection();
    this.page = 1;
    this.load();
    if (this.flagset) this.closesidebar();
  }

  clear(): void {
    this.searchTerm = '';
    this.filterForm.reset({ warehouseCode: '', rackCode: '', itemCode: '', itemName: '', itemGroup: '', includeEmpty: false });
    this.searchData();
  }

  onPageChange(p: number): void {
    this.page = p;
    this.load();
  }

  onSortChange(evt: { sortBy: string, sortDir: string }): void {
    this.sortBy = evt.sortBy;
    this.sortDir = evt.sortDir;
    this.page = 1;
    this.load();
  }

  export(format: string): void {
    this.apiservice.exportReportData('rackinventory', this.buildFilters(), this.sortBy, this.sortDir, format, 'Rack_Inventory',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Rack Inventory.'));
  }

  // ---- Drill-down ----
  openDetails(row: any): void {
    this.selectedRow = row;
    this.detailOpen = true;
    this.detailPage = 1;
    this.detailSearch = '';
    this.detailType = '';
    this.detailSortBy = 'createdAt';
    this.detailSortDir = 'DESC';
    this.detailRows = [];
    this.loadDetails();
  }

  closeDetails(): void {
    this.detailOpen = false;
    this.selectedRow = null;
    this.detailRows = [];
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.detailOpen) this.closeDetails();
  }

  private buildDetailFilters(): any {
    return {
      warehouseCode: this.selectedRow?.warehouseCode,
      exactRackCode: this.selectedRow?.rackCode,
      exactItemCode: this.selectedRow?.itemCode,
      transactionType: this.detailType,
      search: this.detailSearch
    };
  }

  loadDetails(): void {
    if (!this.selectedRow) return;
    this.detailLoading = true;
    this.apiservice.getReportData('racktransactions', this.buildDetailFilters(), this.detailPage, this.detailPageSize, this.detailSortBy, this.detailSortDir).subscribe((res: any) => {
      this.detailLoading = false;
      if (res.success) {
        this.detailRows = (res.data || []).map((r: any) => ({ ...r, createdAt: this.formatDate(r.createdAt) }));
        this.detailTotalRecords = res.pagination.totalRecords;
        this.detailTotalPages = res.pagination.totalPages;
        this.detailTotals = res.totals || {};
      } else {
        this.detailRows = [];
        this.detailTotalRecords = 0;
        this.detailTotalPages = 0;
        this.detailTotals = {};
        this.swal.error('Error', res.message);
      }
    }, (err: any) => {
      this.detailLoading = false;
      this.detailRows = [];
      this.detailTotals = {};
      this.swal.error('Error', err?.error?.message || 'Failed to load the rack movements.');
    });
  }

  onDetailTypeChange(type: string): void {
    this.detailType = type;
    this.detailPage = 1;
    this.loadDetails();
  }

  onDetailSearchChange(term: string): void {
    this.detailSearch = term;
    this.detailPage = 1;
    this.loadDetails();
  }

  clearDetailSearch(): void {
    this.detailSearch = '';
    this.detailType = '';
    this.detailPage = 1;
    this.loadDetails();
  }

  onDetailPageChange(p: number): void {
    this.detailPage = p;
    this.loadDetails();
  }

  onDetailSortChange(evt: { sortBy: string, sortDir: string }): void {
    this.detailSortBy = evt.sortBy;
    this.detailSortDir = evt.sortDir;
    this.detailPage = 1;
    this.loadDetails();
  }

  exportDetails(format: string): void {
    const fileName = `Location_Movements_${this.selectedRow?.rackCode}_${this.selectedRow?.itemCode}`;
    this.apiservice.exportReportData('racktransactions', this.buildDetailFilters(), this.detailSortBy, this.detailSortDir, format, fileName,
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the rack movements.'));
  }

  // ---- Quantity edit ----
  onRowAction(evt: { action: string, row: any }): void {
    if (evt.action === 'editQty') this.editQty(evt.row);
  }

  editQty(row: any): void {
    const currentQty = Number(row.quantity);
    const labelled = Number(row.labelledPieces) || 0;
    Swal.fire({
      title: 'Edit Quantity',
      html: `Item: <b>${escapeHtml(row.itemCode)}</b><br>Location Code: <b>${escapeHtml(row.rackCode)}</b> (${escapeHtml(row.warehouseCode)})<br>` +
        `Current Qty: <b>${escapeHtml(currentQty)}</b>` +
        (labelled ? `<br><br><small>This item has ${labelled} labelled piece(s) here. Their labels are not changed by this edit.</small>` : ''),
      input: 'text',
      inputLabel: 'New Qty',
      inputValue: String(currentQty),
      inputAttributes: { inputmode: 'decimal', autocomplete: 'off', maxlength: '13' },
      inputValidator: (value) => this.validateNewQty(value, currentQty),
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Save'
    }).then((result) => {
      if (!result.isConfirmed) return;
      const newQty = Number(result.value);
      this.appComponent.showLoading('Saving...');
      this.apiservice.editRackInventoryQty({
        warehouseCode: row.warehouseCode, locationCode: row.rackCode, itemCode: row.itemCode, currentQty, newQty
      }).subscribe((res: any) => {
        this.appComponent.hideLoading();
        if (!res?.success) {
          this.swal.error('Edit Failed', res?.message || 'Failed to edit the quantity.');
          return;
        }
        // Keep a ticked row in step, so the delete dialog shows the new quantity.
        const key = this.rowKey(row);
        if (this.selectedRows.has(key)) this.selectedRows.set(key, { ...row, quantity: newQty });
        Swal.fire({ title: 'Quantity Updated', text: res.message, icon: 'success', confirmButtonColor: '#3085d6' });
        this.load();
      }, (err: any) => {
        this.appComponent.hideLoading();
        this.swal.error('Edit Failed', err?.error?.message || 'Failed to edit the quantity.');
        // Stock moved since this page was loaded: show the current quantity.
        if (err?.status === 409) this.load();
      });
    });
  }

  /** Same rule as the API: greater than 0, at most 3 decimals. Returns the message to show, or null when valid. */
  private validateNewQty(value: string, currentQty: number): string | null {
    const text = String(value ?? '').trim();
    const qty = Number(text);
    if (!/^\d+(\.\d{1,3})?$/.test(text) || qty > 999999999) return 'Enter a valid quantity (at most 3 decimals).';
    if (qty === 0) return 'Quantity must be greater than 0. To remove the item, use Delete.';
    if (qty === currentQty) return 'The new quantity is the same as the current quantity.';
    return null;
  }

  // ---- Location Code based delete ----
  onSelectionToggle(evt: { rows: any[], selected: boolean }): void {
    const keys = new Set(this.selectedKeys);
    for (const row of evt.rows) {
      const key = this.rowKey(row);
      if (!key) continue;
      if (evt.selected) { keys.add(key); this.selectedRows.set(key, row); } else { keys.delete(key); this.selectedRows.delete(key); }
    }
    this.selectedKeys = keys;
  }

  clearSelection(): void {
    this.selectedKeys = new Set<string>();
    this.selectedRows.clear();
  }

  /** Distinct warehouse + location codes of the selected rows. */
  get selectedLocations(): { warehouseCode: string, locationCode: string }[] {
    const seen = new Map<string, { warehouseCode: string, locationCode: string }>();
    this.selectedRows.forEach((row) => seen.set(`${row.warehouseCode}|${row.rackCode}`, { warehouseCode: row.warehouseCode, locationCode: row.rackCode }));
    return Array.from(seen.values());
  }

  /** Deletes the selected items from their Location Code, or (checkbox) every item in those locations. */
  deleteSelected(): void {
    const rows = Array.from(this.selectedRows.values());
    if (!rows.length) return;
    const locations = this.selectedLocations;
    const locationList = locations.slice(0, 10).map((l) => `<b>${escapeHtml(l.locationCode)}</b> (${escapeHtml(l.warehouseCode)})`).join(', ')
      + (locations.length > 10 ? ` and ${locations.length - 10} more` : '');
    const itemList = rows.slice(0, 10).map((r) => `<b>${escapeHtml(r.rackCode)}</b> / ${escapeHtml(r.itemCode)} (${escapeHtml(r.quantity)})`).join('<br>')
      + (rows.length > 10 ? `<br>and ${rows.length - 10} more` : '');
    Swal.fire({
      title: `Delete ${rows.length} Item${rows.length > 1 ? 's' : ''}?`,
      html: `<div style="text-align:left;max-height:200px;overflow:auto;font-size:0.9rem">${itemList}</div><br>` +
        `The rack quantity of these items is set to 0 and their labelled pieces are released. ` +
        `Each delete is recorded as a Delete (RD) movement.<br><br>Location Code(s): ${locationList}`,
      icon: 'warning',
      input: 'checkbox',
      inputValue: 0,
      inputPlaceholder: `Delete ALL items in ${locations.length > 1 ? `these ${locations.length} locations` : 'this location'}`,
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Delete'
    }).then((result) => {
      if (!result.isConfirmed) return;
      const wholeLocation = !!result.value;
      const items = rows.map((r) => ({ warehouseCode: r.warehouseCode, locationCode: r.rackCode, itemCode: r.itemCode }));
      this.appComponent.showLoading('Deleting...');
      this.apiservice.deleteRackInventoryItems({ items, wholeLocation }).subscribe((res: any) => {
        this.appComponent.hideLoading();
        this.showDeleteResult(res, wholeLocation);
      }, (err: any) => {
        this.appComponent.hideLoading();
        this.swal.error('Delete Failed', err?.error?.message || 'Failed to delete the selected items.');
      });
    });
  }

  private showDeleteResult(res: any, wholeLocation: boolean): void {
    if (!res?.data) {
      this.swal.error('Delete Failed', res?.message || 'Failed to delete the selected items.');
      return;
    }
    const deleted: any[] = res.data.deleted || [];
    const failed: any[] = res.data.failed || [];
    // Items that failed stay selected so they can be retried; deleted ones are dropped.
    const keys = new Set(this.selectedKeys);
    const drop = (key: string) => { keys.delete(key); this.selectedRows.delete(key); };
    deleted.forEach((d) => drop(`${d.warehouseCode}|${d.locationCode}|${d.itemCode}`));
    if (wholeLocation) {
      const failedLocations = new Set(failed.map((f) => `${f.warehouseCode}|${f.locationCode}`));
      Array.from(this.selectedRows.entries()).forEach(([key, row]) => {
        if (!failedLocations.has(`${row.warehouseCode}|${row.rackCode}`)) drop(key);
      });
    }
    this.selectedKeys = keys;

    const qty = deleted.reduce((sum, d) => sum + (Number(d.qty) || 0), 0);
    const failedHtml = failed.length
      ? `<div style="text-align:left;max-height:220px;overflow:auto;margin-top:8px;font-size:0.9rem"><p class="mb-1">Not deleted:</p><ul class="mb-0 pl-3">` +
        failed.map((f) => `<li><b>${escapeHtml(f.locationCode)}</b>${f.itemCode ? ' / ' + escapeHtml(f.itemCode) : ''}: ${escapeHtml(f.message)}</li>`).join('') +
        `</ul></div>`
      : '';
    Swal.fire({
      title: failed.length ? (deleted.length ? 'Partially Deleted' : 'Delete Failed') : 'Deleted',
      html: `${deleted.length} item(s) deleted (total qty ${qty}).` + failedHtml,
      icon: failed.length ? (deleted.length ? 'warning' : 'error') : 'success',
      confirmButtonColor: '#3085d6'
    });
    if (deleted.length) this.load();
  }

  // ---- Filter sidebar ----
  openSidebar(): void {
    const sidebar = document.querySelector<HTMLElement>('.sidebar_Request');
    this.flagset = true;
    sidebar?.classList.remove('close');
  }

  closesidebar(): void {
    const sidebar = document.querySelector<HTMLElement>('.sidebar_Request');
    this.flagset = false;
    sidebar?.classList.add('close');
  }

  falseSet(): void {
    this.closesidebar();
  }
}
