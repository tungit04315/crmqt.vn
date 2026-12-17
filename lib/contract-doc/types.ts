// Kiểu dữ liệu dùng chung cho 3 loại hợp đồng (Web, SEO, Tích xanh Meta). Tên trường giữ nguyên như dự án hợp đồng mẫu.
export type ContractKind = 'web' | 'seo' | 'tick';

export interface PartyA {
  companyName: string; taxCode: string; address: string; representativeTitle: string; representativeName: string; representativePosition: string;
  phone: string; email: string; authorizationNumber?: string;
}
export interface PartyB {
  companyName: string; taxCode: string; address: string; representativeTitle: string; representativeName: string; representativePosition: string;
  hotline: string; email: string; bankAccount: string; bankName: string; bankHolder?: string;
}
export interface Feature { name: string; description?: string }

export interface WebContent {
  installments?: PaymentInstallment[];
  contractValue: number; vatPercent: number; demoDays: number; acceptanceDays: number;
  domainNote: string; hostingNote: string; extraServicesNote: string; effectiveDate?: string; liquidationDate?: string;
}
/** Một đợt thanh toán. Đợt cuối luôn là phần còn lại nên `percent` của đợt cuối chỉ để hiển thị. */
export interface PaymentInstallment { percent: number; condition: string }
export interface SeoContent {
  contractValue: number; vatIncluded: 'included' | 'excluded';
  /** Lịch thanh toán nhiều đợt (≥1). Hợp đồng tạo trước khi có tính năng này dùng 3 trường cũ bên dưới. */
  installments?: PaymentInstallment[];
  /** @deprecated chỉ còn để đọc hợp đồng cũ */ dot1Percent?: number; /** @deprecated */ dot2Percent?: number; /** @deprecated */ dot2Milestone?: string;
  lateInterestPercent: number; acceptanceDays: number; confidentialityYears: number; freeRevisions: number;
  keywordsScope: string; articleCount: string | number; reportFrequency: string; timeline: string; specialRequirements?: string; effectiveDate?: string;
}
export interface TickContent {
  installments?: PaymentInstallment[];
  fanpageName?: string; fanpageUrl?: string; serviceFee: number; vatPercent?: number; minCardBalance?: number; viaDays?: number;
  warrantyMonths?: number; validityMonths?: number; refundWeeks?: number; additionalAgreement?: string;
}

interface Base { contractNumber: string; signDate: string; signPlace?: string; partyA: PartyA; partyB: PartyB }
export interface WebData extends Base { kind: 'web'; content: WebContent; features?: Feature[] }
export interface SeoData extends Base { kind: 'seo'; content: SeoContent }
export interface TickData extends Base { kind: 'tick'; content: TickContent }
import type { CustomDoc } from '../contract-template/core';
export type ContractDocData = WebData | SeoData | TickData | CustomDoc;

/** Định nghĩa tài liệu pdfmake (hàm dựng thuần, không phụ thuộc pdfmake) */
export type DocDef = Record<string, unknown>;
