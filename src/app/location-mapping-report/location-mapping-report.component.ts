import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn } from '../components/report-table/report-table.component';
import { ReportDates } from '../components/report-table/report-dates';

@Component({
  selector: 'app-location-mapping-report',
  templateUrl: './location-mapping-report.component.html',
  styleUrls: ['./location-mapping-report.component.css']
})
export class LocationMappingReportComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';
  private defaultFromDate = ReportDates.daysAgo(30);
  private defaultToDate = ReportDates.daysAgo(0);

  columns: ReportColumn[] = [
    { header: 'Location Code', data: 'locationCode', sortable: true },
    { header: 'Warehouse', data: 'warehouseCode', sortable: true },
    { header: 'Row', data: 'rowCode', sortable: true },
    { header: 'Position No', data: 'positionNo', sortable: true },
    { header: 'Pallet ID', data: 'palletId', sortable: true },
    { header: 'Pallet Mapping ID', data: 'palletMappingId' },
    { header: 'Action', data: 'action' },
    { header: 'Mapping Status', data: 'mappingStatus', sortable: true },
    { header: 'Current Location Status', data: 'currentLocationStatus' },
    { header: 'Currently Occupying Pallet', data: 'currentOccupyingPalletId' },
    { header: 'Mapped By', data: 'mappedBy' },
    { header: 'Mapped At', data: 'mappedAt', sortable: true }
  ];

  rows: any[] = [];
  loading: boolean = false;
  page: number = 1;
  pageSize: number = 25;
  totalRecords: number = 0;
  totalPages: number = 0;
  sortBy: string = 'mappedAt';
  sortDir: string = 'DESC';
  totals: { [key: string]: number } = {};
  warehouses: any[] = [];
  rowOptions: any[] = [];

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      warehouseCode: [''],
      rowCode: [''],
      locationCode: [''],
      palletId: [''],
      status: [''],
      itemCode: [''],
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

  onWarehouseChange(): void {
    this.filterForm.patchValue({ rowCode: '' });
    this.rowOptions = [];
    const warehouseCode = this.filterForm.value.warehouseCode;
    if (!warehouseCode) return;
    this.apiservice.getRowList(warehouseCode, true).subscribe((res: any) => {
      this.rowOptions = res.success ? res.data : [];
    }, () => {
      this.rowOptions = [];
    });
  }

  private buildFilters(): any {
    const v = this.filterForm.value;
    return {
      warehouseCode: v.warehouseCode, rowCode: v.rowCode, locationCode: v.locationCode, palletId: v.palletId,
      status: v.status, itemCode: v.itemCode, fromDate: v.fromDate, toDate: v.toDate,
      search: this.searchTerm
    };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    let count = 0;
    if (v.warehouseCode) count++;
    if (v.rowCode) count++;
    if (v.locationCode) count++;
    if (v.palletId) count++;
    if (v.status) count++;
    if (v.itemCode) count++;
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
    this.apiservice.getReportData('locationmapping', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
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
      this.swal.error('Error', err?.error?.message || 'Failed to load the Location Mapping report.');
    });
  }

  searchData(): void {
    this.page = 1;
    this.load();
  }

  clear(): void {
    this.searchTerm = '';
    this.rowOptions = [];
    this.filterForm.reset({
      warehouseCode: '', rowCode: '', locationCode: '', palletId: '', status: '', itemCode: '',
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
    this.apiservice.exportReportData('locationmapping', this.buildFilters(), this.sortBy, this.sortDir, format, 'Location_Mapping_Report',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Location Mapping report.'));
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
