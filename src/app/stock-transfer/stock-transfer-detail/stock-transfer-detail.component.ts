import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { SearchSelectOption } from '../../components/search-select/search-select.component';
import { STATUS_LABELS, StockTransferError, TransferBox, TransferDetail, TransferItem, TransferStatus } from '../stock-transfer.models';
import { StockTransferService } from '../stock-transfer.service';

const STEPS: { label: string; statuses: TransferStatus[] }[] = [
  { label: 'Scan boxes', statuses: ['SCANNING'] },
  { label: 'Quantity check', statuses: ['MISMATCH', 'PENDING_APPROVAL'] },
  { label: 'DC & Stock Transfer', statuses: ['VERIFIED', 'DC_CREATED'] },
  { label: 'Dispatch', statuses: ['READY'] },
  { label: 'Box receipt', statuses: ['DISPATCHED'] },
  { label: 'Putaway', statuses: ['RECEIVED'] }
];

/** One stock transfer from box scanning to putaway. The status decides which step panel is shown. */
@Component({
  selector: 'app-stock-transfer-detail',
  templateUrl: './stock-transfer-detail.component.html',
  styleUrls: ['../../pick-list/pick-list.shared.css', '../stock-transfer.component.css', './stock-transfer-detail.component.css']
})
export class StockTransferDetailComponent implements OnInit, OnDestroy {
  @ViewChild('scanInput') scanInput?: ElementRef<HTMLInputElement>;
  @ViewChild('locationInput') locationInput?: ElementRef<HTMLInputElement>;

  readonly steps = STEPS;
  readonly statusLabels = STATUS_LABELS;
  readonly canApprove = this.service.canApprove();

  transferId = 0;
  detail: TransferDetail | null = null;
  isLoading = false;
  loadError = '';
  /** A step action (not a scan) is running. */
  isBusy = false;
  actionError = '';

  // ---- Scanning. A scanner can fire faster than the server answers, so scans are queued and sent one by one.
  scanValue = '';
  queue: string[] = [];
  isScanning = false;
  scanErrors: string[] = [];
  scanMessage = '';

  // ---- Step inputs
  reasonCode = '';
  remarks = '';
  decisionRemarks = '';
  dispatchWarehouse = '';
  warehouseOptions: SearchSelectOption[] = [];
  palletId = '';
  locationCode = '';
  /** Boxes left out of the next pallet; by default every remaining box goes on it. */
  excludedBoxes = new Set<string>();

  private subscription = new Subscription();

  constructor(private service: StockTransferService, private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    this.subscription.add(this.route.paramMap.subscribe(params => {
      this.transferId = Number(params.get('id')) || 0;
      this.detail = null;
      this.queue = [];
      this.clearScanMessages();
      this.load();
    }));
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  // ================================================================ loading

  load(after?: () => void) {
    this.isLoading = true;
    this.loadError = '';
    this.subscription.add(this.service.getTransfer(this.transferId).subscribe({
      next: detail => {
        this.isLoading = false;
        if (this.detail && this.detail.status !== detail.status) {
          this.clearScanMessages();
          this.actionError = '';
        }
        this.detail = detail;
        if (detail.status === 'VERIFIED' && !this.warehouseOptions.length) {
          this.loadWarehouses();
        }
        after?.();
        this.focusScan();
      },
      error: (err: StockTransferError) => {
        this.isLoading = false;
        this.loadError = err.message;
        after?.();
      }
    }));
  }

  loadWarehouses() {
    this.subscription.add(this.service.getWarehouses().subscribe({
      next: rows => this.warehouseOptions = rows.map(w => ({ value: w.whsCode, label: `${w.whsCode} – ${w.whsName}` })),
      error: (err: StockTransferError) => this.actionError = err.message
    }));
  }

  back() {
    this.router.navigate(['/mainpage/stock_transfer'], { queryParams: { tab: 'transfers' } });
  }

  // ================================================================ derived state

  get stepIndex(): number {
    return this.detail?.status === 'CLOSED' ? STEPS.length : STEPS.findIndex(s => s.statuses.includes(this.detail!.status));
  }

  get openBox(): TransferBox | undefined {
    return this.detail?.boxes.find(b => b.status === 'OPEN');
  }

  get requestedTotal(): number {
    return this.sum((this.detail?.items || []).map(i => i.requestedQty));
  }

  get scannedTotal(): number {
    return this.sum((this.detail?.items || []).map(i => i.scannedQty));
  }

  get mismatches(): TransferItem[] {
    return (this.detail?.items || []).filter(i => i.differenceQty !== 0);
  }

  get receivedBoxes(): number {
    return (this.detail?.boxes || []).filter(b => b.receivedAt).length;
  }

  get missingBoxes(): TransferBox[] {
    return (this.detail?.boxes || []).filter(b => !b.receivedAt);
  }

  get pendingPutaway(): TransferBox[] {
    return (this.detail?.boxes || []).filter(b => !b.putawayAt);
  }

  get selectedForPallet(): string[] {
    return this.pendingPutaway.map(b => b.boxNumber).filter(n => !this.excludedBoxes.has(n));
  }

  get lastRejection() {
    const latest = this.detail?.approvals[0];
    return this.detail?.status === 'SCANNING' && latest?.status === 'REJECTED' ? latest : null;
  }

  get isWorking(): boolean {
    return this.isBusy || this.isScanning || this.queue.length > 0;
  }

  /** Received quantity of one item, tallied from the boxes scanned at the Dispatch Warehouse. */
  receivedQty(itemCode: string): number {
    return this.sum((this.detail?.boxes || []).filter(b => b.receivedAt)
      .map(b => b.items.find(i => i.itemCode.toUpperCase() === itemCode.toUpperCase())?.qty || 0));
  }

  boxContents(box: TransferBox): string {
    return box.items.map(i => `${i.itemCode}: ${i.qty}`).join(', ') || 'Empty';
  }

  // ================================================================ scanning (box / item at the ASRS, box at receipt)

  onScan() {
    const value = this.scanValue.trim();
    this.scanValue = '';
    if (value && !this.isBusy) {
      this.queue.push(value);
      this.processQueue();
    }
  }

  private processQueue() {
    if (this.isScanning || !this.queue.length || !this.detail) {
      return;
    }
    const value = this.queue.shift()!;
    this.isScanning = true;
    const done = () => {
      this.isScanning = false;
      this.processQueue();
      this.focusScan();
    };
    const failed = (err: StockTransferError) => {
      this.scanErrors = [`${value}: ${err.message}`, ...this.scanErrors].slice(0, 5);
      this.scanMessage = '';
      done();
    };

    if (this.detail.status === 'DISPATCHED') {
      this.service.receiveBox(this.transferId, value).subscribe({
        next: r => {
          this.scanMessage = `Box ${r.boxNumber} received: ${r.items.map(i => `${i.itemCode} × ${i.qty}`).join(', ')}.`;
          this.load(done);
        },
        error: failed
      });
      return;
    }
    if (this.detail.status !== 'SCANNING') {
      this.queue = [];
      this.isScanning = false;
      return;
    }
    const box = this.openBox;
    if (!box) {
      this.service.scanBox(this.transferId, value).subscribe({
        next: r => {
          this.scanErrors = [];
          this.scanMessage = `Box ${r.boxNumber} is open. Scan the items you place in it.`;
          this.load(done);
        },
        error: failed
      });
      return;
    }
    this.service.scanItem(this.transferId, box.boxNumber, value).subscribe({
      next: r => {
        const item = this.detail?.items.find(i => i.itemCode === r.itemCode);
        if (item) {
          item.scannedQty = r.scannedQty;
          item.differenceQty = r.differenceQty;
        }
        const content = box.items.find(i => i.itemCode === r.itemCode);
        if (content) {
          content.qty = this.sum([content.qty, r.qty]);
          content.scanCount++;
        } else {
          box.items.push({ itemCode: r.itemCode, qty: r.qty, scanCount: 1 });
        }
        box.totalQty = this.sum([box.totalQty, r.qty]);
        this.scanMessage = `${r.itemCode} × ${r.qty} added. Scanned ${r.scannedQty} of ${r.requestedQty}.`;
        done();
      },
      error: failed
    });
  }

  completeBox() {
    const box = this.openBox;
    if (box) {
      this.run(this.service.completeBox(this.transferId, box.boxNumber), r => {
        this.scanErrors = [];
        this.scanMessage = `Box ${r.boxNumber} completed with ${r.totalQty}. Scan the next box, or check the quantity.`;
      });
    }
  }

  removeBox(box: TransferBox) {
    this.confirm(`Remove box ${box.boxNumber}?`, `Its scans (${this.boxContents(box)}) are deleted and the items must be scanned again.`, 'Remove box')
      .then(ok => ok && this.run(this.service.removeBox(this.transferId, box.boxNumber)));
  }

  dismissErrors() {
    this.scanErrors = [];
    this.focusScan();
  }

  // ================================================================ quantity check and approval

  checkQuantity() {
    if (!this.mismatches.length) {
      this.run(this.service.checkQuantity(this.transferId));
      return;
    }
    this.confirm('Quantities do not match',
      `Requested ${this.requestedTotal}, scanned ${this.scannedTotal}. Continuing blocks the next ST request until a manager approves the mismatch.`,
      'Continue with mismatch').then(ok => ok && this.run(this.service.checkQuantity(this.transferId)));
  }

  resumeScanning() {
    this.run(this.service.resumeScanning(this.transferId));
  }

  requestApproval() {
    this.run(this.service.requestApproval(this.transferId, this.reasonCode, this.remarks.trim()), () => {
      this.reasonCode = '';
      this.remarks = '';
    });
  }

  decide(decision: 'APPROVED' | 'REJECTED') {
    this.run(this.service.decide(this.transferId, decision, this.decisionRemarks.trim()), () => this.decisionRemarks = '');
  }

  // ================================================================ DC + SAP Stock Transfer, dispatch

  /** Runs as soon as the Dispatch Warehouse is selected; the DC cannot be undone, so the choice is confirmed. */
  onDispatchWarehouseSelected() {
    const warehouse = this.dispatchWarehouse;
    if (!warehouse) {
      return;
    }
    this.confirm(`Dispatch to ${warehouse}?`, `The DC is generated and SAP moves the scanned quantity (${this.scannedTotal}) to ${warehouse}.`, 'Generate')
      .then(ok => {
        if (ok) {
          this.run(this.service.generateDocuments(this.transferId, warehouse));
        }
        this.dispatchWarehouse = '';
      });
  }

  retryDocuments() {
    this.run(this.service.generateDocuments(this.transferId, this.detail?.dispatchWarehouse || ''));
  }

  dispatch() {
    this.run(this.service.dispatch(this.transferId));
  }

  // ================================================================ receipt and putaway

  completeReceipt() {
    this.run(this.service.completeReceipt(this.transferId));
  }

  toggleBox(boxNumber: string) {
    if (!this.excludedBoxes.delete(boxNumber)) {
      this.excludedBoxes.add(boxNumber);
    }
    this.focusScan();
  }

  onPalletScanned() {
    this.locationInput?.nativeElement.focus();
  }

  putaway() {
    const palletId = this.palletId.trim();
    const locationCode = this.locationCode.trim();
    if (!palletId || !locationCode || !this.selectedForPallet.length || this.isWorking) {
      return;
    }
    this.run(this.service.putaway(this.transferId, palletId, locationCode, this.selectedForPallet), r => {
      this.scanMessage = `Pallet ${palletId} with ${r.boxCount} box(es) mapped to ${locationCode}.`;
      this.palletId = '';
      this.locationCode = '';
      this.excludedBoxes.clear();
    });
  }

  // ================================================================ helpers

  /** Runs one step action, then reloads: after a failure too, because the server state may have moved on. */
  private run(action: Observable<any>, onSuccess?: (result: any) => void) {
    if (this.isWorking) {
      return;
    }
    this.isBusy = true;
    this.actionError = '';
    action.subscribe({
      next: result => {
        this.load(() => {
          this.isBusy = false;
          onSuccess?.(result);
        });
      },
      error: (err: StockTransferError) => {
        this.load(() => {
          this.isBusy = false;
          this.actionError = err.message;
        });
      }
    });
  }

  private confirm(title: string, text: string, confirmButtonText: string): Promise<boolean> {
    return Swal.fire({
      title, text, icon: 'question', showCancelButton: true, confirmButtonText,
      confirmButtonColor: '#016DB0', cancelButtonColor: '#64748b', returnFocus: false
    }).then(result => {
      this.focusScan();
      return result.isConfirmed;
    });
  }

  private clearScanMessages() {
    this.scanErrors = [];
    this.scanMessage = '';
  }

  private focusScan() {
    setTimeout(() => this.scanInput?.nativeElement.focus());
  }

  /** Quantities have up to 3 decimals; adding in thousandths avoids float drift. */
  private sum(values: number[]): number {
    return values.reduce((total, v) => total + Math.round(v * 1000), 0) / 1000;
  }
}
