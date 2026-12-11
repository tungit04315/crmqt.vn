import type { Change } from '@/lib/opportunity-core';
import type { Phase, PStatus } from '@/lib/project-core';

export interface PersonRef { uid: string; name: string }
export interface ProjectStats { total: number; done: number; overdue: number; progress: number }
export interface ProjectDto {
  id: string; code: string; name: string; description: string; status: PStatus;
  customerId: string; customerCode: string; customerName: string; contractId: string; contractCode: string; contractValue: number;
  managerUid: string; managerName: string; members: PersonRef[]; ownerUid: string; ownerName: string; departmentId: string | null;
  startDate: string | null; endDate: string | null; actualStartDate: string | null; actualEndDate: string | null;
  phases: Phase[]; overdue: boolean; overdueDays: number; stats: ProjectStats; version: number; createdAt: string; updatedAt: string;
}
export interface ProjectHistoryDto { id: string; type: string; changes: Change[]; note: string; actorName: string; at: string }
export interface ProjectFlags { edit: boolean; manage: boolean; status: PStatus[]; addTask: boolean; remove: boolean }
export interface ProjectDetail { project: ProjectDto; history: ProjectHistoryDto[]; can: ProjectFlags }
export interface ProjectListData { items: ProjectDto[]; truncated: boolean; counts: Record<string, number>; can: { create: boolean } }
export interface StaffRef { uid: string; displayName: string; role: string }
export interface EligibleContract { docKind: 'web' | 'seo' | 'tick' | null; id: string; code: string; title: string; customerName: string; value: number; signedDate: string | null; endDate: string | null; ownerName: string }
export interface ProjectMeta { staff: StaffRef[]; contracts: EligibleContract[]; canTemplate: boolean; can: { create: boolean } }
