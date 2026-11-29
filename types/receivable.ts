/** Dữ liệu API Thu tiền & Công nợ (thời gian dạng chuỗi ISO, ngày dạng YYYY-MM-DD) */
export type RStatus = 'unpaid' | 'partial' | 'paid' | 'overdue';
export type PayMethod = 'transfer' | 'cash' | 'other';
export interface ReceivableDto {
  id: string; contractId: string; contractCode: string; contractTitle: string; customerId: string; customerName: string;
  seq: number; label: string; amount: number; paidAmount: number; remaining: number; dueDate: string | null; status: RStatus; overdueDays: number; lastPaidDate: string | null;
  ownerUid: string; ownerName: string; departmentId: string | null; version: number; createdAt: string; lastReminderAt: string | null; reminderCount: number;
}
export interface PaymentDto {
  id: string; receivableId: string; contractId: string; amount: number; paidDate: string; method: PayMethod; reference: string; note: string;
  voided: boolean; voidReason: string; voidedByName: string; voidedAt: string | null; recordedByName: string; createdAt: string;
}
export interface ReceivableHistoryDto { id: string; type: string; note: string; actorName: string; at: string | null }
export interface ReceivableSummary {
  planned: number; paid: number; outstanding: number; overdue: number; overdueCount: number; count: number;
  aging: { key: string; label: string; amount: number; count: number }[];
}
export interface PlanItem { label: string; amount: number; dueDate: string }
export interface PendingPlanDto { contractId: string; code: string; title: string; customerName: string; value: number; signedDate: string | null; ownerName: string }
