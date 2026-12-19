import { adminClient, apiCall } from '@/lib/api';
import type {
  BillImportRequest,
  BillImportResult,
  DiffDto,
  PageBillDto,
  PageDiffDto,
} from '../types';

export interface BillListParams {
  channel?: number;
  status?: number;
  page: number;
  size: number;
}

export async function fetchBills(params: BillListParams): Promise<PageBillDto> {
  const query: { channel?: number; status?: number; page: number; size: number } = {
    page: params.page,
    size: params.size,
  };
  if (params.channel !== undefined) query.channel = params.channel;
  if (params.status !== undefined) query.status = params.status;
  return apiCall<PageBillDto>(
    adminClient.GET('/api/admin/finance/bills', { params: { query } }),
  );
}

export interface DiffListParams {
  billId?: number;
  status?: number;
  page: number;
  size: number;
}

export async function fetchDiffs(params: DiffListParams): Promise<PageDiffDto> {
  const query: { billId?: number; status?: number; page: number; size: number } = {
    page: params.page,
    size: params.size,
  };
  if (params.billId !== undefined) query.billId = params.billId;
  if (params.status !== undefined) query.status = params.status;
  return apiCall<PageDiffDto>(
    adminClient.GET('/api/admin/finance/reconciliation/diffs', { params: { query } }),
  );
}

export async function importBill(body: BillImportRequest): Promise<BillImportResult> {
  return apiCall<BillImportResult>(
    adminClient.POST('/api/admin/finance/bills/import', { body }),
  );
}

export async function handleDiff(id: number, status: 1 | 2, remark: string): Promise<DiffDto> {
  return apiCall<DiffDto>(
    adminClient.POST('/api/admin/finance/reconciliation/diffs/{id}/handle', {
      params: { path: { id } },
      body: { status, remark },
    }),
  );
}
