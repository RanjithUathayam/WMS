import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn } from '../components/report-table/report-table.component';
import { SearchSelectOption } from '../components/search-select/search-select.component';

/**
 * Rack Management Report — every Rack Store / Rack Picking line saved from the HHT
 * (GET /reports/racktransactions), with the rack quantity before / after each line.
 */
@Component({
  selector: 'app-rack-management-report',
  templateUrl: './rack-management-report.component.html',
  styleUrls: ['./rack-management-report.component.css']
})
export class RackManagementReportComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';
  private defaultFromDate = this.toDateInput(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
  private defaultToDate = this.toDateInput(new Date());

  columns: ReportColumn[] = [
    { header: 'Transaction No', data: 'transactionNo', sortable: true },
    { header: 'Type', data: 'transactionType', sortable: true },
    { header: 'Date', data: 'createdAt', sortable: true },
    { header: 'Warehouse', data: 'warehouseCode', sortable: true },
    { header: 'Location Code', data: 'rackCode', sortable: true },
    { header: 'Line', data: 'lineNum' },
    { header: 'Item Code', data: 'itemCode', sortable: true },
    { header: 'Item Name', data: 'itemMaster.itemName', sortable: true },
    { header: 'Item Group', data: 'itemGroup' },
    { header: 'Item Type', data: 'itemType' },
    { header: 'GRN No', data: 'grnNo', sortable: true },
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

  rows: any[] = [];
  loading: boolean = false;
  page: number = 1;
  pageSize: number = 25;
  totalRecords: number = 0;
  totalPages: number = 0;
  sortBy: string = 'createdAt';
  sortDir: string = 'DESC';
  totals: { [key: string]: number } = {};
  warehouseOptions: SearchSelectOption[] = [];

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      transactionType: [''],
      transactionNo: [''],
      warehouseCode: [''],
      rackCode: [''],
      itemCode: [''],
      itemName: [''],
      grnNo: [''],
      createdBy: [''],
      fromDate: [this.defaultFromDate],
      toDate: [this.defaultToDate]
    });
    this.loadWarehouses();
    this.load();
  }

  /** yyyy-MM-dd in local time (toISOString would shift the day for IST before 05:30). */
  private toDateInput(d: Date): string {
    const pad = (n: number) => (n < 10 ? '0' + n : '' + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
    return { ...this.filterForm.value, search: this.searchTerm };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    let count = ['transactionType', 'transactionNo', 'warehouseCode', 'rackCode', 'itemCode', 'itemName', 'grnNo', 'createdBy']
      .filter((k) => !!v[k]).length;
    if (v.fromDate !== this.defaultFromDate) count++;
    if (v.toDate !== this.defaultToDate) count++;
    return count;
  }

  /** Net movement for the filtered set (stored in − picked out − deleted from the web Rack Inventory + / − web quantity edits). */
  get netQty(): number {
    const net = (this.totals['storedQty'] || 0) - (this.totals['pickedQty'] || 0) - (this.totals['deletedQty'] || 0) + (this.totals['adjustedQty'] || 0);
    return Math.round(net * 1000) / 1000;
  }

  load(): void {
    this.loading = true;
    this.appComponent.showLoading('Data Loading !!!');
    this.apiservice.getReportData('racktransactions', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
      this.loading = false;
      this.appComponent.hideLoading();
      if (res.success) {
        // createdAt comes from the API exactly as stored in the DB — don't re-parse it with new Date() (that shifted the time).
        this.rows = res.data || [];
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
      this.swal.error('Error', err?.error?.message || 'Failed to load the Rack Management report.');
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
    this.filterForm.reset({
      transactionType: '', transactionNo: '', warehouseCode: '', rackCode: '', itemCode: '', itemName: '', grnNo: '', createdBy: '',
      fromDate: this.defaultFromDate, toDate: this.defaultToDate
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
    this.apiservice.exportReportData('racktransactions', this.buildFilters(), this.sortBy, this.sortDir, format, 'Rack_Management_Report',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Rack Management report.'));
  }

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
