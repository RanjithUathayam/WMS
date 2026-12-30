import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SearchSelectOption } from '../components/search-select/search-select.component';
import {
  BlockingTransfer, StDocument, STATUS_LABELS, StockTransferError, TransferListRow, TransferStatus
} from './stock-transfer.models';
import { StockTransferService } from './stock-transfer.service';

type Tab = 'documents' | 'transfers';

/** Stock Transfer: pick From / To Warehouse and an ST document, or open a running transfer. */
@Component({
  selector: 'app-stock-transfer',
  templateUrl: './stock-transfer.component.html',
  styleUrls: ['../pick-list/pick-list.shared.css', './stock-transfer.component.css']
})
export class StockTransferComponent implements OnInit {
  readonly statusLabels = STATUS_LABELS;
  readonly statusOptions: SearchSelectOption[] = [
    { value: '', label: 'All statuses' },
    ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))
  ];

  activeTab: Tab = 'documents';
  error = '';

  warehouseOptions: SearchSelectOption[] = [];
  documents: StDocument[] = [];
  blockedBy: BlockingTransfer[] = [];
  documentsLoaded = false;
  isLoadingDocuments = false;
  search = '';
  expanded = new Set<number>();
  startingDocEntry: number | null = null;

  transfers: TransferListRow[] = [];
  isLoadingTransfers = false;
  statusFilter: TransferStatus | '' = '';
  transferSearch = '';

  /** Drops the answer of an older request when the selection changed meanwhile. */
  private requestNo = 0;

  constructor(public service: StockTransferService, private router: Router, private route: ActivatedRoute) {}

  ngOnInit(): void {
    this.loadWarehouses();
    this.setTab(this.route.snapshot.queryParamMap.get('tab') === 'transfers' ? 'transfers' : 'documents');
  }

  setTab(tab: Tab) {
    this.activeTab = tab;
    this.refresh();
  }

  refresh() {
    this.error = '';
    if (this.activeTab === 'transfers') {
      this.loadTransfers();
      return;
    }
    if (!this.warehouseOptions.length) {
      this.loadWarehouses();
    }
    this.loadDocuments();
  }

  loadWarehouses() {
    this.service.getWarehouses().subscribe({
      next: rows => this.warehouseOptions = rows.map(w => ({ value: w.whsCode, label: `${w.whsCode} – ${w.whsName}` })),
      error: (err: StockTransferError) => this.error = err.message
    });
  }

  get sameWarehouse(): boolean {
    return !!this.service.fromWarehouse && this.service.fromWarehouse === this.service.toWarehouse;
  }

  loadDocuments() {
    const { fromWarehouse, toWarehouse } = this.service;
    const requestNo = ++this.requestNo;
    this.documents = [];
    this.blockedBy = [];
    this.documentsLoaded = false;
    this.isLoadingDocuments = false;
    this.error = '';
    if (!fromWarehouse || !toWarehouse || this.sameWarehouse) {
      return;
    }
    this.isLoadingDocuments = true;
    this.service.getDocuments(fromWarehouse, toWarehouse).subscribe({
      next: result => {
        if (requestNo !== this.requestNo) {
          return;
        }
        this.isLoadingDocuments = false;
        this.documentsLoaded = true;
        this.documents = result.documents;
        this.blockedBy = result.blockedBy;
      },
      error: (err: StockTransferError) => {
        if (requestNo !== this.requestNo) {
          return;
        }
        this.isLoadingDocuments = false;
        this.error = err.message;
      }
    });
  }

  get filteredDocuments(): StDocument[] {
    const term = this.search.trim().toLowerCase();
    return !term ? this.documents : this.documents.filter(d =>
      String(d.docNum).includes(term) || d.requestNos.some(r => String(r).includes(term))
      || d.lines.some(l => l.itemCode.toLowerCase().includes(term) || (l.itemName || '').toLowerCase().includes(term)));
  }

  toggle(doc: StDocument) {
    if (!this.expanded.delete(doc.docEntry)) {
      this.expanded.add(doc.docEntry);
    }
  }

  /** Selects the document; one that was already started is opened where it was left. */
  select(doc: StDocument) {
    if (doc.transferId) {
      this.open(doc.transferId);
      return;
    }
    if (this.startingDocEntry !== null || this.blockedBy.length) {
      return;
    }
    this.startingDocEntry = doc.docEntry;
    this.error = '';
    this.service.startTransfer(doc.docEntry, this.service.fromWarehouse, this.service.toWarehouse).subscribe({
      next: result => {
        this.startingDocEntry = null;
        this.open(result.transferId);
      },
      error: (err: StockTransferError) => {
        this.startingDocEntry = null;
        this.error = err.message;
        if (err.code === 'ST_BLOCKED') {
          this.blockedBy = err.data?.blockedBy || [];
        }
      }
    });
  }

  loadTransfers() {
    this.isLoadingTransfers = true;
    this.error = '';
    this.service.getTransfers(this.statusFilter).subscribe({
      next: rows => {
        this.isLoadingTransfers = false;
        this.transfers = rows;
      },
      error: (err: StockTransferError) => {
        this.isLoadingTransfers = false;
        this.transfers = [];
        this.error = err.message;
      }
    });
  }

  get filteredTransfers(): TransferListRow[] {
    const term = this.transferSearch.trim().toLowerCase();
    return !term ? this.transfers : this.transfers.filter(t =>
      [t.transferNumber, t.docNum, t.requestNos, t.dcNumber, t.sapTransferDocNum].some(v => String(v ?? '').toLowerCase().includes(term)));
  }

  open(transferId: number) {
    this.router.navigate(['/mainpage/stock_transfer', transferId]);
  }

  trackByDoc(_: number, doc: StDocument) {
    return doc.docEntry;
  }
}
