// 資料維護腳本測試：npm test（在 Firestore Emulator 中用假資料執行，不連正式專案）
// 使用獨立的 Emulator 專案 ID，避免和規則測試互相清空資料。
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');

const PROJECT = 'festivalorder-scripts-test';
const HOST = process.env.FIRESTORE_EMULATOR_HOST;
const SCRIPTS = path.join(__dirname, '..', 'scripts');
const SECRET_NAME = '測試客人甲';   // 假個資：任何腳本輸出都不應出現

let db;
let tmp;

// 執行腳本，回傳 { code, out }
function run(script, args = []) {
  const env = { ...process.env, FIRESTORE_EMULATOR_HOST: HOST, FO_PROJECT: PROJECT };
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  try {
    const out = execFileSync(process.execPath, [path.join(SCRIPTS, script), ...args], { env, encoding: 'utf8', stdio: 'pipe' });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status, out: `${e.stdout || ''}${e.stderr || ''}` };
  }
}

async function missingCount() {
  const snap = await db.collection('orders').get();
  return snap.docs.filter(d => d.get('festival') === undefined).length;
}

test.before(async () => {
  assert.ok(HOST, '必須在 Emulator 中執行（npm test）');
  initializeApp({ projectId: PROJECT });
  db = getFirestore();
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fo-backup-'));

  const t = (s) => Timestamp.fromDate(new Date(s));
  await db.doc('orders/o1').set({ name: SECRET_NAME, phone: '0912000001', status: 'paid', total: 1900,
    items: [{ id: 'A', name: '禮盒A', price: 950, qty: 2 }], createdAt: t('2026-09-01T10:00:00+08:00'), adminNote: '' });
  await db.doc('orders/o2').set({ name: '測試客人乙', phone: '0912000002', status: 'pending', total: 950,
    items: [{ id: 'B', name: '禮盒B', price: 950, qty: 1 }], createdAt: t('2026-09-05T10:00:00+08:00') });
  await db.doc('orders/o3').set({ name: '測試客人丙', phone: '0912000003', status: 'paid', total: 1200,
    items: [{ id: 'C', name: '禮盒C', price: 1200, qty: 1 }], createdAt: t('2026-09-10T10:00:00+08:00') });
  await db.doc('orders/o4').set({ name: '已補過', phone: '0912000004', status: 'pending', total: 950, festival: 'moon',
    items: [{ id: 'D', name: '禮盒D', price: 950, qty: 1 }], createdAt: t('2026-09-12T10:00:00+08:00') });
  await db.doc('settings/config').set({ paused: false, enabled: { A: true, B: false } });
});

test.after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

test('備份不得存在專案資料夾內', () => {
  const r = run('backup.js', [path.join(__dirname, '..')]);
  assert.notStrictEqual(r.code, 0);
});

test('完整流程：備份 → 試跑 → 未暫停時拒絕寫入 → 寫入 → 核對', async () => {
  const outputs = [];

  // 未暫停接單時，--write 必須拒絕
  let r = run('backfill-festival.js', ['--write']);
  outputs.push(r.out);
  assert.notStrictEqual(r.code, 0, r.out);
  assert.strictEqual(await missingCount(), 3);

  await db.doc('settings/config').set({ paused: true }, { merge: true });

  // 備份
  r = run('backup.js', [tmp]);
  outputs.push(r.out);
  assert.strictEqual(r.code, 0, r.out);
  const files = fs.readdirSync(tmp).filter(f => f.startsWith('festivalorder-backup-'));
  assert.strictEqual(files.length, 1);
  const backupFile = path.join(tmp, files[0]);
  const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  assert.strictEqual(backup.summary.orderCount, 4);
  assert.strictEqual(backup.summary.paidCount, 2);
  assert.strictEqual(backup.summary.paidTotal, 3100);
  assert.strictEqual(backup.summary.missingFestival, 3);
  assert.strictEqual(backup.orders.o1.createdAt.__type, 'timestamp');

  // 第二次備份不覆蓋第一份
  r = run('backup.js', [tmp]);
  assert.strictEqual(r.code, 0, r.out);
  assert.strictEqual(fs.readdirSync(tmp).length, 2);

  // 試跑：不寫入
  r = run('backfill-festival.js');
  outputs.push(r.out);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /需要補 festival: 'moon'：3 筆/);
  assert.strictEqual(await missingCount(), 3);

  // 寫入
  r = run('backfill-festival.js', ['--write']);
  outputs.push(r.out);
  assert.strictEqual(r.code, 0, r.out);
  assert.strictEqual(await missingCount(), 0);
  assert.strictEqual((await db.doc('orders/o1').get()).get('festival'), 'moon');

  // 核對通過
  r = run('verify-backfill.js', [backupFile]);
  outputs.push(r.out);
  assert.strictEqual(r.code, 0, r.out);

  // 再跑一次：0 筆需要補（可重複執行）
  r = run('backfill-festival.js', ['--write']);
  assert.strictEqual(r.code, 0, r.out);
  assert.match(r.out, /需要補 festival: 'moon'：0 筆/);

  // 竄改一個欄位後，核對必須失敗，且只列出欄位名稱、不印出內容
  await db.doc('orders/o2').update({ phone: '0999999999' });
  r = run('verify-backfill.js', [backupFile]);
  outputs.push(r.out);
  assert.notStrictEqual(r.code, 0, r.out);
  assert.match(r.out, /o2（phone）/);
  assert.ok(!r.out.includes('0999999999'));

  // 所有輸出都不應出現客人姓名
  for (const o of outputs) assert.ok(!o.includes(SECRET_NAME), '腳本輸出含有個資');
});
