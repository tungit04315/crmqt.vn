// Bổ sung `departmentId` cho khách hàng VÀ Lead cũ (theo phòng ban của người phụ trách) để Trưởng phòng thấy được khách của phòng mình.
// Dùng: node scripts/backfill-customer-department.mjs [--apply]   (không có --apply: chỉ in ra, không ghi)
import { readFileSync } from 'node:fs';
import admin from 'firebase-admin';
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(readFileSync('./service-account.json', 'utf8'))) });
const db = admin.firestore(), apply = process.argv.includes('--apply');
const users = new Map((await db.collection('users').get()).docs.map(d => [d.id, d.data().departmentId ?? null]));
let total = 0;
for (const colName of ['customers', 'leads']) {
  const snap = await db.collection(colName).get();
  let todo = 0, batch = db.batch(), n = 0;
  for (const d of snap.docs) {
    const c = d.data(), dep = users.get(c.ownerUid) ?? null;
    if (c.departmentId === dep || (c.departmentId == null && dep == null)) continue;
    todo++; console.log(`${colName}/${d.id} ${c.code ?? ''}: ${c.departmentId ?? '∅'} → ${dep ?? '∅'}`);
    if (apply) { batch.update(d.ref, { departmentId: dep }); if (++n % 400 === 0) { await batch.commit(); batch = db.batch(); } }
  }
  if (apply) await batch.commit();
  console.log(`[${colName}] ${apply ? 'Đã cập nhật' : 'Sẽ cập nhật (chạy lại với --apply để ghi)'}: ${todo}/${snap.size}.`); total += todo;
}
process.exit(0);
