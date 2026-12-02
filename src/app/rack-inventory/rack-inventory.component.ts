import { Component, HostListener, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn } from '../components/report-table/report-table.component';
import { SearchSelectOption } from '../components/search-select/search-select.component';

/**
 * Rack Inventory — current loose-item stock held in racks (Rack Store / Rack Picking on the HHT),
 * one row per warehouse + rack + item (GET /reports/rackinventory). Rack stock is a separate ledger
 * from the pallet / box inventory, so it is shown on its own screen.
 * Clicking a row opens the Store / Pick movements behind that rack + item (GET /reports/racktransactions).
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
    { header: 'Rack', data: 'rackCode', sortable: true, link: true },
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
    { header: 'Rack Qty Before', data: 'qtyBefore', sortable: true },
    { header: 'Rack Qty After', data: 'qtyAfter', sortable: true },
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
    this.searchTerm = term;
    this.page = 1;
    this.load();
  }

  searchData(): void {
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
    const fileName = `Rack_Movements_${this.selectedRow?.rackCode}_${this.selectedRow?.itemCode}`;
    this.apiservice.exportReportData('racktransactions', this.buildDetailFilters(), this.detailSortBy, this.detailSortDir, format, fileName,
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the rack movements.'));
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
