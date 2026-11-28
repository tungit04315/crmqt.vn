import { confirmDelete, notify } from '@/components/ui/notify';
import { useAuth } from '@/contexts/AuthContext';
import { deleteActivity } from '@/lib/activities';
import type { Activity } from '@/types/activity';

/** Sales chỉ sửa/xóa tương tác do mình tạo; quản lý trở lên sửa được tất cả (Firestore Rules cũng kiểm tra điều này). */
export function useActivityActions(reload: () => void) {
  const { profile } = useAuth();
  const canEdit = (a: Activity) => !!profile && (a.createdBy === profile.uid || ['super_admin', 'director', 'manager'].includes(profile.role));
  const remove = async (a: Activity) => {
    if (!(await confirmDelete(`tương tác “${a.title}”`))) return;
    try { await deleteActivity(a.id); notify.success(`Đã xóa tương tác “${a.title}”.`); reload(); } catch { notify.error('Không xóa được tương tác.', 'Xóa thất bại'); }
  };
  return { canEdit, remove };
}
