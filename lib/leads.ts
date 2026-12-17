import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { Lead, LeadInput, LeadStatus } from '@/types/lead';
import type { UserProfile } from '@/types/user';
import { leadScopePlan } from '@/lib/customer-scope';
import { api } from '@/lib/api';
import type { TimelineItem } from '@/components/ui/HistoryTimeline';
import type { CareType } from '@/lib/lead-core';
import type { Customer } from '@/types/customer';

export async function listLeads(p: UserProfile): Promise<Lead[]> {
  const seen = new Map<string, Lead>();
  for (const q of leadScopePlan(p)) {
    const cons = [where('organizationId', '==', p.organizationId), ...(q.ownerUid ? [where('ownerUid', '==', q.ownerUid)] : []), ...(q.departmentId ? [where('departmentId', '==', q.departmentId)] : [])];
    (await getDocs(query(collection(db, 'leads'), ...cons))).docs.forEach(d => seen.set(d.id, { id: d.id, ...d.data() } as Lead));
  }
  return [...seen.values()].filter(l => !l.deletedAt).sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
}
export async function getLead(id: string, org: string): Promise<Lead | null> {
  const s = await getDoc(doc(db, 'leads', id));
  if (!s.exists()) return null;
  const l = { id: s.id, ...s.data() } as Lead;
  return l.organizationId === org && !l.deletedAt ? l : null;
}
// Mọi thao tác ghi đi qua API máy chủ (lib/server/leads.ts)
type Flags = { requestId?: string; allowDuplicate?: boolean; expectedUpdatedAt?: number };
const url = (id: string, action = '') => `/api/leads/${encodeURIComponent(id)}${action && `/${action}`}`;

export const createLead = async (v: LeadInput, flags: Flags) => (await api<{ id: string }>('/api/leads', { method: 'POST', json: { ...v, ...flags } })).id;
export const updateLead = (id: string, v: LeadInput, flags: Flags) => api(url(id), { method: 'PATCH', json: { ...v, ...flags } });
export const setLeadStatus = (id: string, status: LeadStatus) => api(url(id, 'status'), { method: 'POST', json: { status } });
export const deleteLead = (id: string) => api(url(id), { method: 'DELETE' });
export const listAssignees = async () => (await api<{ users: { uid: string; name: string }[] }>('/api/leads/assignees')).users;
export const assignLead = (id: string, ownerUid: string, note: string) => api(url(id, 'assign'), { method: 'POST', json: { ownerUid, note } });
export const addCare = (id: string, type: CareType, content: string, requestId: string) => api(url(id, 'care'), { method: 'POST', json: { type, content, requestId } });
export const listHistory = async (id: string) => (await api<{ items: TimelineItem[] }>(url(id, 'history'))).items;
export const convertLead = (id: string, existingId?: string) => api<{ customerId?: string; duplicate?: Pick<Customer, 'id' | 'code' | 'name'> }>(url(id, 'convert'), { method: 'POST', json: { existingId } });
