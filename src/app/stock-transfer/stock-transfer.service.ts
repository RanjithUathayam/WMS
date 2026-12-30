import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { ApiService } from '../service/api.service';
import {
  BoxReceipt, ItemScanResult, StDocuments, StockTransferError, TransferDetail, TransferListRow, TransferStatus, Warehouse
} from './stock-transfer.models';

/**
 * Stock Transfer API client — Uathayam_api routes/stockTransferRoutes.js, mounted at /api/stock-transfer.
 * Every business rule is enforced by the backend; this service only transports and normalises errors.
 * Rights: stockTransfer_creates for everything, stockTransfer_approve for the mismatch decision.
 */
@Injectable({
  providedIn: 'root'
})
export class StockTransferService {
  private readonly baseURL = environment.baseURL + 'stock-transfer';

  /** Last warehouse selection, kept while moving between the list and a transfer. */
  fromWarehouse = '';
  toWarehouse = '';

  constructor(private http: HttpClient, private apiService: ApiService) {}

  getWarehouses(): Observable<Warehouse[]> {
    return this.request('GET', '/st-warehouses');
  }

  getDocuments(fromWarehouse: string, toWarehouse: string): Observable<StDocuments> {
    return this.request('GET', '/st-documents', { fromWarehouse, toWarehouse });
  }

  startTransfer(docEntry: number, fromWarehouse: string, toWarehouse: string): Observable<{ transferId: number; resumed: boolean }> {
    return this.request('POST', '/st-transfers', { docEntry, fromWarehouse, toWarehouse });
  }

  getTransfers(status: TransferStatus | ''): Observable<TransferListRow[]> {
    return this.request('GET', '/st-transfers', status ? { status } : {});
  }

  getTransfer(id: number): Observable<TransferDetail> {
    return this.request('GET', `/st-transfers/${id}`);
  }

  scanBox(id: number, boxNumber: string): Observable<{ boxNumber: string; resumed: boolean }> {
    return this.action(id, 'box', { boxNumber });
  }

  scanItem(id: number, boxNumber: string, itemQr: string): Observable<ItemScanResult> {
    return this.action(id, 'item', { boxNumber, itemQr });
  }

  completeBox(id: number, boxNumber: string): Observable<{ boxNumber: string; totalQty: number }> {
    return this.action(id, 'box-complete', { boxNumber });
  }

  removeBox(id: number, boxNumber: string): Observable<any> {
    return this.action(id, 'box-remove', { boxNumber });
  }

  checkQuantity(id: number): Observable<{ matched: boolean }> {
    return this.action(id, 'check');
  }

  resumeScanning(id: number): Observable<any> {
    return this.action(id, 'resume');
  }

  requestApproval(id: number, reasonCode: string, remarks: string): Observable<any> {
    return this.action(id, 'approval-request', { reasonCode, remarks });
  }

  decide(id: number, decision: 'APPROVED' | 'REJECTED', remarks: string): Observable<any> {
    return this.request('POST', `/st-approvals/${id}`, { decision, remarks });
  }

  generateDocuments(id: number, dispatchWarehouse: string): Observable<{ dcNumber: string; sapTransferDocNum: number }> {
    return this.action(id, 'documents', { dispatchWarehouse });
  }

  dispatch(id: number): Observable<{ dispatchedBoxCount: number }> {
    return this.action(id, 'dispatch');
  }

  receiveBox(id: number, boxNumber: string): Observable<BoxReceipt> {
    return this.action(id, 'receive-box', { boxNumber });
  }

  completeReceipt(id: number): Observable<any> {
    return this.action(id, 'receipt-complete');
  }

  putaway(id: number, palletId: string, locationCode: string, boxNumbers: string[]): Observable<{ boxCount: number; closed: boolean }> {
    return this.action(id, 'putaway', { palletId, locationCode, boxNumbers });
  }

  /** The backend also lets the Admin user group through without the right. */
  canApprove(): boolean {
    if ((localStorage.getItem('UserGroup') || '').toLowerCase() === 'admin') {
      return true;
    }
    try {
      return (JSON.parse(localStorage.getItem('WMS-Rights') || '[]') || []).includes('stockTransfer_approve');
    } catch {
      return false;
    }
  }

  private action(id: number, name: string, body: any = {}): Observable<any> {
    return this.request('POST', `/st-transfers/${id}/${name}`, body);
  }

  private request(method: 'GET' | 'POST', path: string, payload: any = {}): Observable<any> {
    const headers = this.apiService.getauthenticateToken();
    const call = method === 'GET'
      ? this.http.get(this.baseURL + path, { headers, params: payload })
      : this.http.post(this.baseURL + path, payload, { headers });
    return call.pipe(
      map((res: any) => {
        // Missing rights are answered with HTTP 202 { status: 0 }.
        if (!res || res.success !== true) {
          throw { code: res?.errorCode || 'REFUSED', message: res?.message || 'The request was refused.', data: res?.data ?? null };
        }
        return res.data;
      }),
      catchError(err => throwError(() => this.toError(err)))
    );
  }

  private toError(error: any): StockTransferError {
    if (!(error instanceof HttpErrorResponse)) {
      return { code: error?.code || 'UNKNOWN', message: error?.message || 'Something went wrong.', data: error?.data ?? null };
    }
    if (error.status === 0) {
      return { code: 'NETWORK_ERROR', message: 'Unable to reach the server. Check the network connection and try again.', data: null };
    }
    return {
      code: error.error?.errorCode || 'UNKNOWN',
      message: error.error?.message || 'Something went wrong. Please try again.',
      data: error.error?.data ?? null
    };
  }
}
