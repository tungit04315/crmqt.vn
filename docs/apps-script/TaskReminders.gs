// ════════════════════════════════════════════════════════════════
//  NHẮC DEADLINE CÔNG VIỆC — Google Apps Script, ĐỌC THẲNG FIRESTORE
//  Không cần chạy app / localhost / Vercel. Chạy 24/7 trên máy chủ Google.
//  Mỗi N phút: đọc collection `tasks` → việc sắp/đã quá hạn → gửi Gmail cho người phụ trách
//  → ghi dấu "đã nhắc" vào chính công việc (reminderLog) để không gửi trùng.
//
//  THIẾT LẬP (1 lần):
//   1) Cài đặt dự án (bánh răng) → Thuộc tính tập lệnh → thêm  SERVICE_ACCOUNT = toàn bộ nội dung file service-account.json
//   2) Điền ORG_ID bên dưới (= trường organizationId trong collection `users`)
//   3) Chạy runTest → dryRun → sendTestEmail → setupTrigger
// ════════════════════════════════════════════════════════════════
const CONFIG = {
  ORG_ID : 'org_1',                       // = trường organizationId của người dùng trong Firestore

  SENDER_NAME      : 'CRM – Nhắc việc',
  APP_URL          : 'https://crmqt-vn.vercel.app', // địa chỉ app: thư có nút "Mở công việc" và để gọi nhắc Zalo
  REMIND_BEFORE_MIN: [1440, 120],         // nhắc trước hạn 24 giờ và 2 giờ; thêm 1 lần khi quá hạn
  OVERDUE_GRACE_DAYS: 3,                  // việc quá hạn quá số ngày này thì không gửi (tránh dồn thư khi mới bật)
  TRIGGER_MINUTES  : 10,
  TEST_EMAIL       : 'tungto753@gmail.com',                  // email nhận thư thử (sendTestEmail)
};

const DB_ = 'https://firestore.googleapis.com/v1/projects/';

// ════════════════════ HÀM CHÍNH ════════════════════
function checkDeadlines() {
  run_(false);
  zalo_(); // nhắc qua Zalo do máy chủ CRM gửi (cần APP_URL và thuộc tính SECRET)
}
/** Gọi máy chủ CRM để gửi nhắc Zalo cho các việc chọn “Nhắc qua Zalo”. Lỗi ở đây không ảnh hưởng nhắc mail. */
function zalo_() {
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!CONFIG.APP_URL || !secret) { Logger.log('Bỏ qua Zalo: chưa điền CONFIG.APP_URL hoặc thuộc tính SECRET.'); return; }
  try {
    const res = UrlFetchApp.fetch(CONFIG.APP_URL.replace(/\/+$/, '') + '/api/tasks/reminders/zalo?orgId=' + encodeURIComponent(CONFIG.ORG_ID),
      { headers: { Authorization: 'Bearer ' + secret }, muteHttpExceptions: true });
    Logger.log('Zalo: ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 200));
  } catch (e) { Logger.log('❌ Zalo: ' + e.message); }
}
/** Chạy thử: chỉ ghi nhật ký thư SẼ gửi, không gửi, không ghi dấu */
function dryRun() { run_(true); }

function run_(dry) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { Logger.log('Lần chạy trước chưa xong, bỏ qua.'); return; }
  try {
    const now = Date.now(), due = findDue_(now);
    if (!due.length) { Logger.log('Không có việc cần nhắc.'); return; }
    const users = loadUsers_(due.map(function (x) { return x.t.ownerUid; }));
    let sent = 0, noEmail = 0;
    due.forEach(function (x) {
      const u = users[x.t.ownerUid];
      if (!u) { noEmail++; Logger.log('⚠️ Bỏ qua (người phụ trách không có email / không hoạt động): ' + x.t.code + ' – ' + x.t.title); return; }
      const subject = (x.send === 'overdue' ? '⚠️ QUÁ HẠN: ' : '⏰ Nhắc deadline: ') + x.t.code + ' – ' + String(x.t.title).replace(/[\r\n]+/g, ' ');
      if (dry) { Logger.log('[DRY] ' + u.email + ' ← ' + subject + ' (' + when_(x) + ')'); return; }
      if (MailApp.getRemainingDailyQuota() < 1) { Logger.log('Hết hạn mức email trong ngày, phần còn lại gửi lần sau.'); return; }
      try {
        MailApp.sendEmail({ to: u.email, subject: subject, htmlBody: html_(u.name, x), name: CONFIG.SENDER_NAME });
        markSent_(x, now); sent++;
        Logger.log('✅ ' + u.email + ' | ' + x.t.code + ' | ' + x.send);
      } catch (e) { Logger.log('❌ ' + u.email + ': ' + e.message); }
    });
    Logger.log('Xong — gửi: ' + sent + ' | thiếu email: ' + noEmail + (dry ? ' (CHẠY THỬ, chưa gửi)' : ''));
  } finally { lock.releaseLock(); }
}

// ════════════════════ TÌM VIỆC CẦN NHẮC ════════════════════
function findDue_(now) {
  const maxAhead = Math.max.apply(null, CONFIG.REMIND_BEFORE_MIN) * 60000, grace = CONFIG.OVERDUE_GRACE_DAYS * 86400000;
  const rows = query_({
    from: [{ collectionId: 'tasks' }],
    where: { compositeFilter: { op: 'AND', filters: [
      f_('organizationId', 'EQUAL', { stringValue: CONFIG.ORG_ID }),
      f_('deadlineAt', 'GREATER_THAN_OR_EQUAL', { timestampValue: new Date(now - grace).toISOString() }),
      f_('deadlineAt', 'LESS_THAN_OR_EQUAL', { timestampValue: new Date(now + maxAhead).toISOString() }) ] } },
    orderBy: [{ field: { fieldPath: 'deadlineAt' }, direction: 'ASCENDING' }],
    limit: 500,
  });
  const out = [];
  rows.forEach(function (r) {
    if (!r.document) return;
    const t = parseDoc_(r.document.fields); t.id = r.document.name.split('/').pop();
    const g = t.statusGroup;
    // Người tạo việc chọn “Không nhắc việc” hoặc chỉ nhắc qua Zalo → không gửi mail (việc cũ chưa có trường này vẫn nhắc mail như trước)
    if (t.remind && (t.remind.on === false || t.remind.email === false)) return;
    if (t.deletedAt || g === 'done' || g === 'cancelled' || !t.ownerUid || !(t.deadlineAt instanceof Date)) return;
    const d = dueKey_(t.deadlineAt.getTime(), now, t.reminderLog || {}, grace);
    if (d.send) out.push({ t: t, send: d.send, mark: d.mark, minutesLeft: Math.round((t.deadlineAt.getTime() - now) / 60000) });
  });
  return out;
}

/** Cùng luật với máy chủ: mỗi mốc (m1440, m120, overdue) chỉ gửi một lần */
function dueKey_(deadline, now, log, grace) {
  const mins = CONFIG.REMIND_BEFORE_MIN;
  if (now >= deadline) {
    if (log.overdue) return { send: null, mark: [] };
    return { send: now - deadline <= grace ? 'overdue' : null, mark: ['overdue'].concat(mins.map(function (m) { return 'm' + m; }).filter(function (k) { return !log[k]; })) };
  }
  const passed = mins.slice().sort(function (a, b) { return a - b; }).filter(function (m) { return now >= deadline - m * 60000 && !log['m' + m]; });
  if (!passed.length) return { send: null, mark: [] };
  return { send: 'm' + passed[0], mark: passed.map(function (m) { return 'm' + m; }) };
}

/** Ghi dấu đã nhắc vào công việc (cùng định dạng với app: reminderLog.<mốc> = thời điểm) */
function markSent_(x, now) {
  const keys = {}, stamp = { timestampValue: new Date(now).toISOString() };
  [x.send].concat(x.mark).forEach(function (k) { keys[k] = stamp; });
  const mask = Object.keys(keys).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent('reminderLog.' + k); }).join('&');
  api_('patch', projectId_() + '/databases/(default)/documents/tasks/' + x.t.id + '?currentDocument.exists=true&' + mask, { fields: { reminderLog: { mapValue: { fields: keys } } } });
}

/** Lấy email người phụ trách từ collection users */
function loadUsers_(uids) {
  const list = Array.from(new Set(uids)), out = {};
  if (!list.length) return out;
  const base = 'projects/' + projectId_() + '/databases/(default)/documents/users/';
  const res = api_('post', projectId_() + '/databases/(default)/documents:batchGet', { documents: list.map(function (u) { return base + u; }) });
  res.forEach(function (r) {
    if (!r.found) return;
    const u = parseDoc_(r.found.fields), id = r.found.name.split('/').pop();
    if (u.organizationId === CONFIG.ORG_ID && u.status === 'active' && typeof u.email === 'string' && u.email.indexOf('@') > 0) out[id] = { email: u.email, name: u.displayName || u.email };
  });
  return out;
}

// ════════════════════ FIRESTORE REST (tài khoản dịch vụ) ════════════════════
function f_(field, op, value) { return { fieldFilter: { field: { fieldPath: field }, op: op, value: value } }; }
function query_(q) { return api_('post', projectId_() + '/databases/(default)/documents:runQuery', { structuredQuery: q }); }

function api_(method, path, payload) {
  const res = UrlFetchApp.fetch(DB_ + path, {
    method: method, headers: { Authorization: 'Bearer ' + token_() }, contentType: 'application/json',
    payload: payload ? JSON.stringify(payload) : undefined, muteHttpExceptions: true,
  });
  const code = res.getResponseCode(), text = res.getContentText();
  if (code < 200 || code >= 300) throw new Error('Firestore ' + code + ': ' + text.slice(0, 400));
  return JSON.parse(text);
}

function sa_() {
  const P = PropertiesService.getScriptProperties(), raw = P.getProperty('SERVICE_ACCOUNT');
  // Cách 1: một thuộc tính SERVICE_ACCOUNT chứa cả file JSON. Cách 2: từng trường riêng (client_email, private_key, project_id)
  const sa = raw ? JSON.parse(raw) : { client_email: P.getProperty('client_email'), private_key: P.getProperty('private_key'), project_id: P.getProperty('project_id') };
  if (!sa.client_email || !sa.private_key || !sa.project_id) throw new Error('Thiếu thông tin tài khoản dịch vụ: cần SERVICE_ACCOUNT, hoặc 3 thuộc tính client_email, private_key, project_id.');
  sa.private_key = String(sa.private_key).replace(/\\n/g, '\n'); // khóa lưu dạng chữ "\n" thì đổi lại thành xuống dòng
  return sa;
}
function projectId_() { return sa_().project_id; }

/** Đổi khóa tài khoản dịch vụ lấy access token (JWT RS256), lưu tạm 50 phút */
function token_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fs_token');
  if (hit) return hit;
  const sa = sa_(), iat = Math.floor(Date.now() / 1000);
  const b64 = function (s) { return Utilities.base64EncodeWebSafe(s).replace(/=+$/, ''); };
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: iat, exp: iat + 3600 }));
  const sig = Utilities.base64EncodeWebSafe(Utilities.computeRsaSha256Signature(head + '.' + claim, sa.private_key)).replace(/=+$/, '');
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Không lấy được token: ' + res.getContentText().slice(0, 300));
  const t = JSON.parse(res.getContentText()).access_token;
  cache.put('fs_token', t, 3000);
  return t;
}

function parseDoc_(fields) { const o = {}; Object.keys(fields || {}).forEach(function (k) { o[k] = parseVal_(fields[k]); }); return o; }
function parseVal_(v) {
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
  if (v.doubleValue !== undefined) return v.doubleValue;
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.timestampValue !== undefined) return new Date(v.timestampValue);
  if (v.arrayValue) return (v.arrayValue.values || []).map(parseVal_);
  if (v.mapValue) return parseDoc_(v.mapValue.fields);
  return null;
}

// ════════════════════ EMAIL ════════════════════
function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function when_(x) {
  if (x.send === 'overdue') return 'ĐÃ QUÁ HẠN';
  return x.minutesLeft >= 120 ? 'CÒN ' + Math.round(x.minutesLeft / 60) + ' GIỜ' : 'CÒN ' + Math.max(x.minutesLeft, 0) + ' PHÚT';
}
function fmt_(d) { return Utilities.formatDate(d, 'Asia/Ho_Chi_Minh', 'HH:mm · dd/MM/yyyy'); }
/** 135 → "2 giờ 15 phút" */
function human_(min) {
  min = Math.abs(Math.round(min));
  if (min >= 1440) { const d = Math.floor(min / 1440), h = Math.round((min % 1440) / 60); return d + ' ngày' + (h ? ' ' + h + ' giờ' : ''); }
  if (min >= 60) { const h = Math.floor(min / 60), m = min % 60; return h + ' giờ' + (m ? ' ' + m + ' phút' : ''); }
  return Math.max(min, 1) + ' phút';
}
const PRIORITY_ = { urgent: ['Khẩn cấp', '#B91C1C', '#FEE2E2'], high: ['Cao', '#C2410C', '#FFEDD5'], medium: ['Trung bình', '#1D4ED8', '#DBEAFE'], low: ['Thấp', '#475569', '#E2E8F0'] };

/** Giao diện email: bố cục bảng + style nội tuyến để hiển thị ổn định trên Gmail / Outlook / điện thoại */
function html_(name, x) {
  const t = x.t, over = x.send === 'overdue', soon = !over && x.minutesLeft <= 120;
  const c = over ? { main: '#DC2626', tint: '#FEF2F2', dark: '#991B1B' } : soon ? { main: '#D97706', tint: '#FFFBEB', dark: '#92400E' } : { main: '#2563EB', tint: '#EFF6FF', dark: '#1E40AF' };
  const headline = over ? 'Đã quá hạn ' + human_(x.minutesLeft) : 'Còn ' + human_(x.minutesLeft) + ' đến hạn';
  const lead = over ? 'Công việc dưới đây đã quá hạn. Vui lòng cập nhật tiến độ hoặc liên hệ người giao việc.' : 'Công việc dưới đây sắp đến hạn. Hãy sắp xếp để hoàn thành đúng thời gian.';
  const pr = PRIORITY_[t.priority], prog = Math.max(0, Math.min(100, Number(t.progress) || 0));
  const link = CONFIG.APP_URL ? CONFIG.APP_URL.replace(/\/+$/, '') + '/tasks/' + t.id : '';
  const desc = t.description ? esc_(String(t.description).replace(/\s+/g, ' ').slice(0, 180)) + (String(t.description).length > 180 ? '…' : '') : '';
  const F = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const chip = function (txt, fg, bg) { return '<span style="display:inline-block;background:' + bg + ';color:' + fg + ';font-size:11px;font-weight:700;letter-spacing:.4px;padding:4px 10px;border-radius:999px;' + F + '">' + esc_(txt) + '</span>'; };
  const meta = function (label, val) { return '<td valign="top" width="50%" style="padding:0 8px 0 0;' + F + '"><div style="font-size:11px;color:#64748B;font-weight:600;letter-spacing:.6px;text-transform:uppercase;margin-bottom:4px">' + label + '</div><div style="font-size:14px;color:#0F172A;font-weight:600;line-height:1.4">' + val + '</div></td>'; };
  return '<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>'
    + '<body style="margin:0;padding:0;background:#EEF2F7;' + F + '">'
    + '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">' + esc_(t.code + ' – ' + t.title + ' · ' + headline) + '</div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7"><tr><td align="center" style="padding:28px 12px">'
    + '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0">'
    // Thanh thương hiệu
    + '<tr><td style="background:#0F172A;padding:18px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    + '<td style="' + F + 'color:#FFFFFF;font-size:18px;font-weight:800;letter-spacing:.5px">CRM</td>'
    + '<td align="right" style="' + F + 'color:#94A3B8;font-size:12px;letter-spacing:.8px;text-transform:uppercase">Nhắc việc</td></tr></table></td></tr>'
    // Dải trạng thái
    + '<tr><td style="background:' + c.tint + ';border-left:5px solid ' + c.main + ';padding:20px 28px">'
    + '<div style="' + F + 'font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:' + c.dark + '">' + (over ? 'Quá hạn' : 'Sắp đến hạn') + '</div>'
    + '<div style="' + F + 'font-size:24px;font-weight:800;color:' + c.main + ';margin-top:4px;line-height:1.25">' + headline + '</div></td></tr>'
    // Lời chào
    + '<tr><td style="padding:26px 28px 6px"><div style="' + F + 'font-size:15px;line-height:1.65;color:#334155">Xin chào <strong style="color:#0F172A">' + esc_(name) + '</strong>,<br>' + lead + '</div></td></tr>'
    // Thẻ công việc
    + '<tr><td style="padding:18px 28px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:12px"><tr><td style="padding:20px 22px">'
    + '<div style="margin-bottom:12px">' + chip(t.code, '#334155', '#F1F5F9') + (pr ? ' ' + chip('Ưu tiên: ' + pr[0], pr[1], pr[2]) : '') + '</div>'
    + '<div style="' + F + 'font-size:19px;font-weight:700;color:#0F172A;line-height:1.35">' + esc_(t.title) + '</div>'
    + (desc ? '<div style="' + F + 'font-size:13px;color:#64748B;line-height:1.6;margin-top:8px">' + desc + '</div>' : '')
    + '<div style="height:1px;background:#E2E8F0;margin:18px 0"></div>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    + meta('Deadline', '<span style="color:' + c.main + '">' + fmt_(t.deadlineAt) + '</span>') + meta('Giao bởi', esc_(t.assignerName || '—')) + '</tr></table>'
    + '<div style="margin-top:18px;' + F + '"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
    + '<td style="font-size:11px;color:#64748B;font-weight:600;letter-spacing:.6px;text-transform:uppercase">Tiến độ</td><td align="right" style="font-size:12px;color:#0F172A;font-weight:700">' + prog + '%</td></tr></table>'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px"><tr><td style="background:#E2E8F0;border-radius:999px;height:8px;font-size:0;line-height:0">'
    + '<table role="presentation" cellpadding="0" cellspacing="0" width="' + Math.max(prog, 2) + '%"><tr><td style="background:' + c.main + ';border-radius:999px;height:8px;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr></table></div>'
    + '</td></tr></table></td></tr>'
    // Nút
    + (link ? '<tr><td align="center" style="padding:22px 28px 6px"><a href="' + esc_(link) + '" style="' + F + 'display:inline-block;background:' + c.main + ';color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:13px 32px;border-radius:10px">Mở công việc</a></td></tr>' : '')
    // Chân thư
    + '<tr><td style="padding:26px 28px 28px"><div style="height:1px;background:#E2E8F0;margin-bottom:16px"></div>'
    + '<div style="' + F + 'font-size:12px;line-height:1.6;color:#94A3B8">Email tự động từ hệ thống CRM, gửi đến người phụ trách công việc. Vui lòng không trả lời thư này.</div></td></tr>'
    + '</table></td></tr></table></body></html>';
}

// ════════════════════ TRIGGER & TIỆN ÍCH ════════════════════
/** Chạy MỘT LẦN để bật lịch tự động (chạy lại sẽ thay trigger cũ) */
function setupTrigger() { removeTrigger(); ScriptApp.newTrigger('checkDeadlines').timeBased().everyMinutes(CONFIG.TRIGGER_MINUTES).create(); Logger.log('✅ Đã bật checkDeadlines mỗi ' + CONFIG.TRIGGER_MINUTES + ' phút.'); }
function removeTrigger() { ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'checkDeadlines') ScriptApp.deleteTrigger(t); }); }

/** Kiểm tra kết nối Firestore và liệt kê các việc có deadline gần (không gửi gì) */
function runTest() {
  const rows = query_({ from: [{ collectionId: 'tasks' }], where: f_('organizationId', 'EQUAL', { stringValue: CONFIG.ORG_ID }), limit: 20 });
  const docs = rows.filter(function (r) { return r.document; });
  Logger.log('Kết nối Firestore OK. Tìm thấy ' + docs.length + ' công việc (tối đa 20) của ORG_ID=' + CONFIG.ORG_ID);
  const users = loadUsers_(docs.map(function (r) { return parseDoc_(r.document.fields).ownerUid; }));
  docs.forEach(function (r) {
    const t = parseDoc_(r.document.fields), u = users[t.ownerUid];
    Logger.log(t.code + ' | ' + t.title + ' | ' + t.statusGroup + ' | hạn: ' + (t.deadlineAt ? fmt_(t.deadlineAt) : '(trống)') + ' | email: ' + (u ? u.email : '❌ không có'));
  });
}
/** Gửi 1 thư mẫu để xem giao diện (điền CONFIG.TEST_EMAIL trước) */
function sendTestEmail() {
  if (!CONFIG.TEST_EMAIL) throw new Error('Điền CONFIG.TEST_EMAIL trước.');
  const x = { send: 'm120', minutesLeft: 45, t: { id: 'demo', code: 'CV00001', title: 'Thiết kế UI trang chủ', description: 'Hoàn thiện bản thiết kế giao diện trang chủ và gửi khách hàng duyệt.', priority: 'high', progress: 60, assignerName: 'Nguyễn Văn B', deadlineAt: new Date(Date.now() + 45 * 60000) } };
  MailApp.sendEmail({ to: CONFIG.TEST_EMAIL, subject: '⏰ Nhắc deadline: CV00001 – Thiết kế UI trang chủ', htmlBody: html_('Nguyễn Văn A', x), name: CONFIG.SENDER_NAME });
  Logger.log('📧 Đã gửi thư thử đến ' + CONFIG.TEST_EMAIL);
}