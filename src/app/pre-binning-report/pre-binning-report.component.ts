import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn } from '../components/report-table/report-table.component';
import { ReportDates } from '../components/report-table/report-dates';
import { boxListHtml, failuresHtml, hasReportRight } from '../components/report-table/report-bulk';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-pre-binning-report',
  templateUrl: './pre-binning-report.component.html',
  styleUrls: ['./pre-binning-report.component.css']
})
export class PreBinningReportComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';
  private defaultFromDate = ReportDates.daysAgo(30);
  private defaultToDate = ReportDates.daysAgo(0);

  columns: ReportColumn[] = [
    { header: 'GRN No', data: 'grnNo', sortable: true },
    { header: 'Warehouse', data: 'whsCode', sortable: true },
    { header: 'GRN Type', data: 'grnType' },
    { header: 'Bin ID', data: 'binId', sortable: true },
    { header: 'Item Code', data: 'itemCode', sortable: true },
    { header: 'Item Name', data: 'itemName', sortable: true },
    { header: 'Item Group', data: 'itemGroup', sortable: true },
    { header: 'Binned Qty', data: 'binnedQty', sortable: true, sum: true },
    { header: 'Requested Qty', data: 'requestedQty', sortable: true, sum: true },
    { header: 'Scanned Units', data: 'scannedUnits' },
    { header: 'Box Status', data: 'binningStatus', sortable: true },
    { header: 'Category', data: 'itemMaster.category' },
    { header: 'Description', data: 'itemMaster.description' },
    { header: 'Color', data: 'itemMaster.color' },
    { header: 'Size', data: 'itemMaster.size' },
    { header: 'Style', data: 'itemMaster.style' },
    { header: 'Bin Capacity', data: 'itemMaster.binCapacity' },
    { header: 'Completed By', data: 'createdBy', sortable: true },
    { header: 'Completed Date', data: 'createdDate', sortable: true }
  ];

  rows: any[] = [];
  loading: boolean = false;
  page: number = 1;
  pageSize: number = 25;
  totalRecords: number = 0;
  totalPages: number = 0;
  sortBy: string = 'createdDate';
  sortDir: string = 'DESC';
  totals: { [key: string]: number } = {};
  warehouses: any[] = [];

  // Multi-select delete (needs preBinning_deletes). Rows are box lines, so the key is the box
  // (warehouse + box number): every line of a box selects together and the whole box is deleted.
  canBulkDelete: boolean = false;
  selectedKeys: Set<string> = new Set<string>();
  private selectedBoxes = new Map<string, { boxNumber: string, whsCode: string }>();
  readonly rowKey = (row: any): string => (row?.binId ? `${row.whsCode || ''}|${row.binId}` : '');

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      grnNo: [''],
      whsCode: [''],
      itemCode: [''],
      itemName: [''],
      binId: [''],
      status: [''],
      fromDate: [this.defaultFromDate],
      toDate: [this.defaultToDate]
    });
    this.canBulkDelete = hasReportRight('preBinning_deletes');
    this.loadWarehouses();
    this.load();
  }

  onSelectionToggle(evt: { rows: any[], selected: boolean }): void {
    const next = new Set(this.selectedKeys);
    for (const row of evt.rows) {
      const key = this.rowKey(row);
      if (!key) continue;
      if (evt.selected) {
        next.add(key);
        this.selectedBoxes.set(key, { boxNumber: String(row.binId), whsCode: row.whsCode || '' });
      } else {
        next.delete(key);
        this.selectedBoxes.delete(key);
      }
    }
    this.selectedKeys = next;
  }

  clearSelection(): void {
    this.selectedKeys = new Set<string>();
    this.selectedBoxes.clear();
  }

  /** Deletes the whole selected boxes (all their items). Boxes already mapped to a pallet are refused by the API. */
  bulkDelete(): void {
    const boxes = Array.from(this.selectedBoxes.values());
    if (!boxes.length) return;
    Swal.fire({
      title: `Delete ${boxes.length} Box${boxes.length > 1 ? 'es' : ''}?`,
      html: `${boxListHtml(boxes.map((b) => b.boxNumber))}<br><br>` +
        `The whole box is deleted (every item scanned into it) and its binned qty is taken off the GRN. ` +
        `Boxes already mapped to a pallet are skipped — delete those from the Pallet Mapping Report.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Delete'
    }).then((result) => {
      if (!result.isConfirmed) return;
      this.appComponent.showLoading('Deleting...');
      this.apiservice.bulkDeletePreBinningBoxes({ boxes }).subscribe((res: any) => {
        this.appComponent.hideLoading();
        this.showBulkResult(res);
      }, (err: any) => {
        this.appComponent.hideLoading();
        this.swal.error('Delete Failed', err?.error?.message || 'Failed to delete the selected boxes.');
      });
    });
  }

  private showBulkResult(res: any): void {
    const deleted: any[] = res?.data?.deleted || [];
    const failed: any[] = res?.data?.failed || [];
    const requested = res?.data?.requested ?? (deleted.length + failed.length);
    // Failed boxes stay selected; deleted ones are dropped.
    const next = new Set(this.selectedKeys);
    deleted.forEach((d) => {
      const key = `${d.whsCode || ''}|${d.boxNumber}`;
      next.delete(key);
      this.selectedBoxes.delete(key);
    });
    this.selectedKeys = next;
    Swal.fire({
      title: failed.length ? (deleted.length ? 'Partially Deleted' : 'Delete Failed') : 'Deleted',
      html: `${deleted.length} of ${requested} box(es) deleted.` + failuresHtml(failed),
      icon: failed.length ? (deleted.length ? 'warning' : 'error') : 'success',
      confirmButtonColor: '#3085d6'
    });
    if (deleted.length) this.load();
  }

  loadWarehouses(): void {
    this.apiservice.getWarehouseList().subscribe((res: any) => {
      this.warehouses = res.success ? res.data : [];
    }, () => {
      this.warehouses = [];
    });
  }

  private buildFilters(): any {
    const v = this.filterForm.value;
    return {
      grnNo: v.grnNo, whsCode: v.whsCode, itemCode: v.itemCode, itemName: v.itemName, binId: v.binId,
      status: v.status, fromDate: v.fromDate, toDate: v.toDate,
      search: this.searchTerm
    };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    let count = 0;
    if (v.grnNo) count++;
    if (v.whsCode) count++;
    if (v.itemCode) count++;
    if (v.itemName) count++;
    if (v.binId) count++;
    if (v.status) count++;
    if (v.fromDate !== this.defaultFromDate) count++;
    if (v.toDate !== this.defaultToDate) count++;
    return count;
  }

  onSearchChange(term: string): void {
    this.clearSelection();
    this.searchTerm = term;
    this.page = 1;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.appComponent.showLoading('Data Loading !!!');
    this.apiservice.getReportData('prebinning', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
      this.loading = false;
      this.appComponent.hideLoading();
      if (res.success) {
        this.rows = res.data;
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
      this.swal.error('Error', err?.error?.message || 'Failed to load the Pre-Binning report.');
    });
  }

  searchData(): void {
    this.clearSelection();
    this.page = 1;
    this.load();
  }

  clear(): void {
    this.searchTerm = '';
    this.filterForm.reset({
      grnNo: '', whsCode: '', itemCode: '', itemName: '', binId: '', status: '',
      fromDate: this.defaultFromDate,
      toDate: this.defaultToDate
    });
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
    this.apiservice.exportReportData('prebinning', this.buildFilters(), this.sortBy, this.sortDir, format, 'Pre_Binning_Report',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Pre-Binning report.'));
  }

  openSidebar(): void {
    const sidebar = document.querySelector<HTMLElement>('.sidebar_Request');
    this.flagset = true;
    sidebar?.classList.toggle('close');
  }

  closesidebar(): void {
    const sidebar = document.querySelector<HTMLElement>('.sidebar_Request');
    this.flagset = false;
    sidebar?.classList.toggle('close');
  }

  falseSet(): void {
    this.closesidebar();
  }
}
