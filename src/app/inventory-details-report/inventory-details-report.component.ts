import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn } from '../components/report-table/report-table.component';
import { ReportDates } from '../components/report-table/report-dates';

@Component({
  selector: 'app-inventory-details-report',
  templateUrl: './inventory-details-report.component.html',
  styleUrls: ['./inventory-details-report.component.css']
})
export class InventoryDetailsReportComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';
  private defaultFromDate = ReportDates.daysAgo(30);
  private defaultToDate = ReportDates.daysAgo(0);

  columns: ReportColumn[] = [
    { header: 'Warehouse', data: 'warehouseCode', sortable: true },
    { header: 'Row', data: 'rowCode' },
    { header: 'Location', data: 'locationCode', sortable: true },
    { header: 'Pallet ID', data: 'palletId', sortable: true },
    { header: 'Box Number', data: 'boxNumber', sortable: true },
    { header: 'Item Code', data: 'itemCode', sortable: true },
    { header: 'Item Group', data: 'itemGroup' },
    { header: 'Quantity', data: 'quantity', sortable: true, sum: true },
    { header: 'Allocated Qty', data: 'allocatedQty', sum: true },
    { header: 'Status', data: 'status', sortable: true },
    { header: 'Item Name', data: 'itemMaster.itemName' },
    { header: 'Category', data: 'itemMaster.category' },
    { header: 'Description', data: 'itemMaster.description' },
    { header: 'Color', data: 'itemMaster.color' },
    { header: 'Size', data: 'itemMaster.size' },
    { header: 'Style', data: 'itemMaster.style' },
    { header: 'Bin Capacity', data: 'itemMaster.binCapacity' },
    { header: 'Created At', data: 'createdAt', sortable: true }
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
  warehouses: any[] = [];

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      itemCode: [''],
      itemName: [''],
      itemGroup: [''],
      warehouseCode: [''],
      locationCode: [''],
      palletId: [''],
      boxNumber: [''],
      status: [''],
      fromDate: [this.defaultFromDate],
      toDate: [this.defaultToDate]
    });
    this.loadWarehouses();
    this.load();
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
      itemCode: v.itemCode, itemName: v.itemName, itemGroup: v.itemGroup, warehouseCode: v.warehouseCode,
      locationCode: v.locationCode, palletId: v.palletId, boxNumber: v.boxNumber, status: v.status,
      fromDate: v.fromDate, toDate: v.toDate, search: this.searchTerm
    };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    let count = 0;
    if (v.itemCode) count++;
    if (v.itemName) count++;
    if (v.itemGroup) count++;
    if (v.warehouseCode) count++;
    if (v.locationCode) count++;
    if (v.palletId) count++;
    if (v.boxNumber) count++;
    if (v.status) count++;
    if (v.fromDate !== this.defaultFromDate) count++;
    if (v.toDate !== this.defaultToDate) count++;
    return count;
  }

  onSearchChange(term: string): void {
    this.searchTerm = term;
    this.page = 1;
    this.load();
  }

  load(): void {
    this.loading = true;
    this.appComponent.showLoading('Data Loading !!!');
    this.apiservice.getReportData('inventorydetails', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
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
      this.swal.error('Error', err?.error?.message || 'Failed to load the Inventory Details report.');
    });
  }

  searchData(): void {
    this.page = 1;
    this.load();
  }

  clear(): void {
    this.searchTerm = '';
    this.filterForm.reset({
      itemCode: '', itemName: '', itemGroup: '', warehouseCode: '', locationCode: '', palletId: '', boxNumber: '', status: '',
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
    this.apiservice.exportReportData('inventorydetails', this.buildFilters(), this.sortBy, this.sortDir, format, 'Inventory_Details_Report',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Inventory Details report.'));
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
