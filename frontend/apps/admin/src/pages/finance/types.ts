import type { components } from '@sylvie/api-client';

export type PaymentAdminDto = components['schemas']['PaymentAdminDto'];
export type PagePaymentAdminDto = components['schemas']['PagePaymentAdminDto'];
export type RefundAdminDto = components['schemas']['RefundAdminDto'];
export type PageRefundAdminDto = components['schemas']['PageRefundAdminDto'];

export type BillDto = components['schemas']['BillDto'];
export type PageBillDto = components['schemas']['PageBillDto'];
export type BillImportRequest = components['schemas']['BillImportRequest'];
export type BillImportResult = components['schemas']['BillImportResult'];

export type DiffDto = components['schemas']['DiffDto'];
export type PageDiffDto = components['schemas']['PageDiffDto'];
export type DiffHandleRequest = components['schemas']['DiffHandleRequest'];

export type InvoiceDto = components['schemas']['InvoiceDto'];
export type PageInvoiceDto = components['schemas']['PageInvoiceDto'];
export type InvoiceCreateRequest = components['schemas']['InvoiceCreateRequest'];
export type InvoiceRemarkRequest = components['schemas']['InvoiceRemarkRequest'];

export type FinanceSummaryDto = components['schemas']['FinanceSummaryDto'];
export type FinanceSummaryTotalsDto = components['schemas']['FinanceSummaryTotalsDto'];
export type FinanceSummaryRowDto = components['schemas']['FinanceSummaryRowDto'];
