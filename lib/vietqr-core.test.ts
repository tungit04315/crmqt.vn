import test from 'node:test';
import assert from 'node:assert/strict';
import { crc16, resolveBank, vietQrPayload, cleanAccount } from './vietqr-core';
import { signQrToken, verifyQrToken } from './vietqr-token';

test('crc16 CCITT-FALSE', () => { assert.equal(crc16('123456789'), '29B1'); });
test('resolveBank', () => {
  assert.equal(resolveBank('TP Bank')?.bin, '970423'); assert.equal(resolveBank('TPBank - CN HCM')?.bin, '970423');
  assert.equal(resolveBank('Ngân hàng Vietcombank')?.bin, '970436'); assert.equal(resolveBank('Techcombank')?.bin, '970407');
  assert.equal(resolveBank('MB')?.bin, '970422'); assert.equal(resolveBank('Ngân hàng Quân đội')?.bin, '970422');
  assert.equal(resolveBank(''), null); assert.equal(resolveBank('Ngân hàng lạ'), null);
});
test('payload', () => {
  const p = vietQrPayload({ bin: '970423', account: '88811115555', amount: 75000000 });
  assert.ok(p.startsWith('000201010212') && p.includes('0010A000000727') && p.includes('QRIBFTTA') && p.includes('540875000000') && p.includes('5802VN') && !p.includes('62'));
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
  assert.ok(vietQrPayload({ bin: '970423', account: '1' }).startsWith('000201010211'));
  assert.throws(() => vietQrPayload({ bin: '1', account: '1' })); assert.throws(() => vietQrPayload({ bin: '970423', account: 'a b' }));
  assert.equal(cleanAccount('8881 1115-555'), '888111155' + '55');
});
test('token', () => {
  const t = signQrToken('s', { bin: '970423', account: '123', amount: 5 });
  assert.deepEqual(verifyQrToken('s', t), { bin: '970423', account: '123', amount: 5 });
  assert.equal(verifyQrToken('x', t), null); assert.equal(verifyQrToken('s', t.replace('.', 'a.')), null); assert.equal(verifyQrToken('s', 'abc'), null);
});
