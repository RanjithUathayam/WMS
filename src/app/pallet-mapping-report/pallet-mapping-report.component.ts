import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { ApiService } from '../service/api.service';
import { SwalService } from '../service/swal.service';
import { AppComponent } from '../app.component';
import { ReportColumn, ReportRowAction } from '../components/report-table/report-table.component';
import Swal from 'sweetalert2';
import { ReportDates } from '../components/report-table/report-dates';

@Component({
  selector: 'app-pallet-mapping-report',
  templateUrl: './pallet-mapping-report.component.html',
  styleUrls: ['./pallet-mapping-report.component.css']
})
export class PalletMappingReportComponent implements OnInit {
  flagset: boolean = false;
  filterForm!: FormGroup;
  searchTerm: string = '';
  private defaultFromDate = ReportDates.daysAgo(30);
  private defaultToDate = ReportDates.daysAgo(0);

  columns: ReportColumn[] = [
    { header: 'Pallet ID', data: 'palletId', sortable: true },
    { header: 'Pallet Status', data: 'palletStatus', sortable: true },
    { header: 'Box Number', data: 'boxNumber', sortable: true },
    { header: 'Warehouse', data: 'warehouseCode', sortable: true },
    { header: 'Box Total Qty', data: 'boxTotalQty', sortable: true },
    { header: 'Item Code', data: 'itemCode', sortable: true },
    { header: 'Item Qty', data: 'itemQty', sortable: true, sum: true },
    { header: 'Item Name', data: 'itemMaster.itemName' },
    { header: 'Item Group', data: 'itemMaster.itemGroup' },
    { header: 'Category', data: 'itemMaster.category' },
    { header: 'Color', data: 'itemMaster.color' },
    { header: 'Size', data: 'itemMaster.size' },
    { header: 'Style', data: 'itemMaster.style' },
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
  rowActions: ReportRowAction[] = [];

  constructor(private apiservice: ApiService, private swal: SwalService, private appComponent: AppComponent, private fb: FormBuilder) { }

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      palletId: [''],
      boxNumber: [''],
      itemCode: [''],
      itemName: [''],
      warehouseCode: [''],
      status: [''],
      fromDate: [this.defaultFromDate],
      toDate: [this.defaultToDate]
    });
    this.rowActions = this.buildRowActions();
    this.loadWarehouses();
    this.load();
  }

  /** Change Pallet needs palletMapping_modifies, Delete needs palletMapping_deletes (Admin gets both — same as the API). */
  private buildRowActions(): ReportRowAction[] {
    let rights: string[] = [];
    try { rights = JSON.parse(localStorage.getItem('WMS-Rights') || '[]') || []; } catch { rights = []; }
    const isAdmin = (localStorage.getItem('UserGroup') || '').toLowerCase() === 'admin'
      || (localStorage.getItem('UserName') || '').toLowerCase() === 'admin';
    const has = (pattern: string) => isAdmin || rights.some((r: any) => String(r).trim().toLowerCase() === pattern.toLowerCase());

    const actions: ReportRowAction[] = [];
    if (has('palletMapping_modifies')) {
      actions.push({ key: 'change', label: 'Change Pallet', icon: 'fa-exchange' });
    }
    if (has('palletMapping_deletes')) {
      actions.push({ key: 'delete', label: 'Delete', icon: 'fa-trash', cssClass: 'danger' });
    }
    return actions;
  }

  onRowAction(evt: { action: string, row: any }): void {
    if (evt.action === 'change') this.changePallet(evt.row);
    if (evt.action === 'delete') this.deleteBoxMapping(evt.row);
  }

  deleteBoxMapping(row: any): void {
    const boxNumber = row?.boxNumber;
    const palletId = row?.palletId;
    if (!boxNumber) return;
    Swal.fire({
      title: 'Delete Box Mapping?',
      html: `Box <b>${this.escape(boxNumber)}</b> will be removed from pallet <b>${this.escape(palletId)}</b>.<br>` +
        `Its stock on this pallet's location (if any) is removed too, and the box can be mapped again.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Delete'
    }).then((result) => {
      if (!result.isConfirmed) return;
      this.appComponent.showLoading('Deleting...');
      this.apiservice.deletePalletBoxMapping({ boxNumber }).subscribe((res: any) => {
        this.appComponent.hideLoading();
        if (res?.success) {
          this.swal.success_ok('Deleted', res.message || `Box ${boxNumber} removed from pallet ${palletId}.`, true);
          this.load();
        } else {
          this.swal.error('Delete Failed', res?.message || 'Failed to delete the box mapping.');
        }
      }, (err: any) => {
        this.appComponent.hideLoading();
        this.swal.error('Delete Failed', err?.error?.message || 'Failed to delete the box mapping.');
      });
    });
  }

  changePallet(row: any): void {
    const boxNumber = row?.boxNumber;
    const palletId = row?.palletId;
    if (!boxNumber) return;
    Swal.fire({
      title: 'Change Pallet',
      html: `Move box <b>${this.escape(boxNumber)}</b> from pallet <b>${this.escape(palletId)}</b> to:`,
      input: 'text',
      inputPlaceholder: 'Enter / scan new Pallet ID',
      inputAttributes: { autocapitalize: 'off', autocomplete: 'off' },
      showCancelButton: true,
      confirmButtonColor: '#3085d6',
      cancelButtonColor: '#6c757d',
      confirmButtonText: 'Move',
      inputValidator: (value: string) => {
        const v = (value || '').trim();
        if (!v) return 'Pallet ID is required.';
        if (v === palletId) return 'Box is already on this pallet.';
        return null;
      }
    }).then((result) => {
      if (!result.isConfirmed) return;
      const newPalletId = String(result.value || '').trim();
      this.appComponent.showLoading('Moving box...');
      this.apiservice.changePalletBoxMapping({ boxNumber, newPalletId }).subscribe((res: any) => {
        this.appComponent.hideLoading();
        if (res?.success) {
          const location = res.data?.targetLocationCode ? ` (location ${res.data.targetLocationCode})` : '';
          this.swal.success_ok('Pallet Changed', (res.message || `Box ${boxNumber} moved to pallet ${newPalletId}.`) + location, true);
          this.load();
        } else {
          this.swal.error('Change Failed', res?.message || 'Failed to change the pallet.');
        }
      }, (err: any) => {
        this.appComponent.hideLoading();
        this.swal.error('Change Failed', err?.error?.message || 'Failed to change the pallet.');
      });
    });
  }

  private escape(value: any): string {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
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
      palletId: v.palletId, boxNumber: v.boxNumber, itemCode: v.itemCode, itemName: v.itemName,
      warehouseCode: v.warehouseCode, status: v.status, fromDate: v.fromDate, toDate: v.toDate,
      search: this.searchTerm
    };
  }

  get activeFilterCount(): number {
    const v = this.filterForm?.value || {};
    let count = 0;
    if (v.palletId) count++;
    if (v.boxNumber) count++;
    if (v.itemCode) count++;
    if (v.itemName) count++;
    if (v.warehouseCode) count++;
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
    this.apiservice.getReportData('palletmapping', this.buildFilters(), this.page, this.pageSize, this.sortBy, this.sortDir).subscribe((res: any) => {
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
      this.swal.error('Error', err?.error?.message || 'Failed to load the Pallet Mapping report.');
    });
  }

  searchData(): void {
    this.page = 1;
    this.load();
  }

  clear(): void {
    this.searchTerm = '';
    this.filterForm.reset({
      palletId: '', boxNumber: '', itemCode: '', itemName: '', warehouseCode: '', status: '',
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
    this.apiservice.exportReportData('palletmapping', this.buildFilters(), this.sortBy, this.sortDir, format, 'Pallet_Mapping_Report',
      (err: any) => this.swal.error('Export Failed', err?.error?.message || 'Failed to export the Pallet Mapping report.'));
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
