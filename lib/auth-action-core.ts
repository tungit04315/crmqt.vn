// Trang xử lý liên kết email của Firebase (đặt/đặt lại mật khẩu, xác minh email) — hàm thuần.
export type ActionMode = 'resetPassword' | 'verifyEmail' | 'recoverEmail';
export interface ActionParams { mode: ActionMode | null; code: string }
export function parseActionParams(search: string): ActionParams {
  const p = new URLSearchParams(search), m = p.get('mode'), code = p.get('oobCode') ?? '';
  return { mode: m === 'resetPassword' || m === 'verifyEmail' || m === 'recoverEmail' ? m : null, code: code.length > 5000 ? '' : code };
}
export interface PwCheck { ok: boolean; error: string | null; score: 0 | 1 | 2 | 3 | 4 }
/** Tối thiểu 8 ký tự, có chữ và số. `score` chỉ để hiển thị thanh độ mạnh. */
export function checkPassword(pw: string, confirm: string): PwCheck {
  const score = (Math.min(4, (pw.length >= 8 ? 1 : 0) + (/[a-zA-Z]/.test(pw) && /\d/.test(pw) ? 1 : 0) + (pw.length >= 12 ? 1 : 0) + (/[^a-zA-Z0-9]/.test(pw) && /[A-Z]/.test(pw) ? 1 : 0))) as PwCheck['score'];
  if (pw.length < 8) return { ok: false, error: 'Mật khẩu phải có ít nhất 8 ký tự.', score };
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return { ok: false, error: 'Mật khẩu cần có cả chữ và số.', score };
  if (pw !== confirm) return { ok: false, error: 'Mật khẩu nhập lại không khớp.', score };
  return { ok: true, error: null, score };
}
export function actionError(code: string | undefined): string {
  switch (code) {
    case 'auth/expired-action-code': return 'Liên kết đã hết hạn. Hãy yêu cầu quản trị viên gửi lại liên kết mới, hoặc dùng "Quên mật khẩu" ở trang đăng nhập.';
    case 'auth/invalid-action-code': return 'Liên kết không hợp lệ hoặc đã được sử dụng. Hãy yêu cầu liên kết mới.';
    case 'auth/user-disabled': return 'Tài khoản này đã bị khóa. Vui lòng liên hệ quản trị viên.';
    case 'auth/user-not-found': return 'Không tìm thấy tài khoản tương ứng với liên kết này.';
    case 'auth/weak-password': return 'Mật khẩu quá yếu. Hãy chọn mật khẩu dài hơn.';
    case 'auth/network-request-failed': return 'Kết nối mạng không ổn định. Vui lòng thử lại.';
    default: return 'Không thể xử lý liên kết. Vui lòng thử lại hoặc yêu cầu liên kết mới.';
  }
}

/** Đổi liên kết do Firebase tạo (…firebaseapp.com/__/auth/action?mode=…&oobCode=…) thành liên kết trỏ về trang của chính hệ thống.
 *  Mã `oobCode` không gắn với tên miền nên dùng được ở bất kỳ trang nào gọi confirmPasswordReset. Không hợp lệ → trả nguyên liên kết gốc. */
export function rewriteActionLink(link: string, base: string | null | undefined): string {
  if (!base || !/^https?:\/\/[^\s/]+$/i.test(base.replace(/\/+$/, ''))) return link;
  try {
    const u = new URL(link), mode = u.searchParams.get('mode'), code = u.searchParams.get('oobCode');
    if (!mode || !code) return link;
    const out = new URL('/auth/action', base.replace(/\/+$/, '')); out.searchParams.set('mode', mode); out.searchParams.set('oobCode', code);
    const lang = u.searchParams.get('lang'); if (lang) out.searchParams.set('lang', lang);
    return out.toString();
  } catch { return link; }
}
