/** T_ST_TRANSFER.Status — see Uathayam_api sql/StockTransfer_Schema.sql. */
export type TransferStatus = 'SCANNING' | 'MISMATCH' | 'PENDING_APPROVAL' | 'VERIFIED' | 'DC_CREATED' | 'READY'
  | 'DISPATCHED' | 'RECEIVED' | 'CLOSED';

export const STATUS_LABELS: { [status in TransferStatus]: string } = {
  SCANNING: 'Scanning',
  MISMATCH: 'Qty mismatch',
  PENDING_APPROVAL: 'Awaiting approval',
  VERIFIED: 'Qty verified',
  DC_CREATED: 'DC created, SAP pending',
  READY: 'Ready to dispatch',
  DISPATCHED: 'Dispatched',
  RECEIVED: 'Received, putaway pending',
  CLOSED: 'Closed'
};

export interface Warehouse {
  whsCode: string;
  whsName: string;
}

export interface DocumentLine {
  lineNum: number;
  requestNo: number | null;
  itemCode: string;
  itemName: string | null;
  unit: string | null;
  requestedQty: number;
  transferredQty: number;
  pendingQty: number;
}

export interface StDocument {
  docEntry: number;
  docNum: number;
  docDate: string;
  requestNos: number[];
  totalRequestedQty: number;
  /** Set when scanning of this document was already started. */
  transferId: number | null;
  transferNumber: string | null;
  transferStatus: TransferStatus | null;
  lines: DocumentLine[];
}

export interface BlockingTransfer {
  transferId: number;
  transferNumber: string;
  docNum: number;
  status: TransferStatus;
}

export interface StDocuments {
  documents: StDocument[];
  /** Transfers with an unapproved mismatch: no new document may be started from this warehouse. */
  blockedBy: BlockingTransfer[];
}

export interface TransferHeader {
  transferId: number;
  transferNumber: string;
  status: TransferStatus;
  docEntry: number;
  docNum: number;
  requestNos: string;
  fromWarehouse: string;
  toWarehouse: string;
  mismatchBlock: boolean;
  dispatchWarehouse: string | null;
  dcNumber: string | null;
  dcDate: string | null;
  sapTransferDocNum: number | null;
  lastError: string | null;
  dispatchedBoxCount: number | null;
  dispatchedBy: string | null;
  dispatchedAt: string | null;
  receivedBoxCount: number | null;
  receivedBy: string | null;
  receivedAt: string | null;
  closedAt: string | null;
  createdBy: string;
  createdAt: string;
}

export interface TransferListRow extends TransferHeader {
  requestedQty: number;
  scannedQty: number;
  boxCount: number;
  scannedReceiptCount: number;
}

export interface TransferItem {
  itemCode: string;
  itemName: string | null;
  unit: string | null;
  requestedQty: number;
  scannedQty: number;
  /** scanned − requested */
  differenceQty: number;
}

export interface TransferBox {
  boxId: number;
  boxNumber: string;
  status: 'OPEN' | 'COMPLETED';
  totalQty: number;
  items: { itemCode: string; qty: number; scanCount: number }[];
  completedBy: string | null;
  completedAt: string | null;
  receivedBy: string | null;
  receivedAt: string | null;
  palletId: string | null;
  locationCode: string | null;
  putawayAt: string | null;
}

export interface TransferApproval {
  approvalId: number;
  reason: string;
  remarks: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedBy: string;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionRemarks: string | null;
}

export interface TransferDetail extends TransferHeader {
  reasons: { code: string; label: string }[];
  items: TransferItem[];
  lines: DocumentLine[];
  boxes: TransferBox[];
  approvals: TransferApproval[];
  log: { action: string; message: string; createdBy: string; createdAt: string }[];
}

export interface ItemScanResult extends TransferItem {
  boxNumber: string;
  /** Quantity carried by the scanned label. */
  qty: number;
}

export interface BoxReceipt {
  boxNumber: string;
  items: { itemCode: string; qty: number }[];
  totalQty: number;
  receivedBoxCount: number;
  dispatchedBoxCount: number;
}

export interface StockTransferError {
  code: string;
  message: string;
  data: any;
}
