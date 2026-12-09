// Firestore 安全規則測試：npm test（會自動啟動 Firestore Emulator）
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, serverTimestamp, writeBatch } = require('firebase/firestore');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ADMIN = { email: 'jiuhohouse@gmail.com' };
const WEEK = '2027-01-07';   // 週四
let env;

// 合法訂單：1 盒 9 入 = 9 顆
const validOrder = () => ({
  festival: 'moon', name: '測試客人', phone: '0912345678',
  items: [{ id: 'A', name: '測試禮盒', price: 950, qty: 1, pieces: 9 }],
  pieces: 9, capWeek: WEEK, shipBoxes: 1,
  total: 950, status: 'pending', createdAt: serverTimestamp(),
});

// 下單：訂單與該週計數器在同一批寫入（與訂購頁相同）
// cap 可覆寫計數器內容，用來模擬竄改；skipCap 表示不寫計數器
async function placeOrder(db, order = validOrder(), { cap, skipCap = false, used = 0 } = {}) {
  const ref = doc(collection(db, 'orders'));
  const b = writeBatch(db);
  b.set(ref, order);
  if (!skipCap) b.set(doc(db, 'capacity', order.capWeek || WEEK), cap || { count: used + (order.pieces || 0), lastOrder: ref.id });
  return b.commit();
}

// 預先放入該週已使用的顆數
async function seedCapacity(count, week = WEEK) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'capacity', week), { count, lastOrder: 'seed' });
  });
}

test.before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'festivalorder-test',
    firestore: { rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8') },
  });
});
test.after(async () => { await env.cleanup(); });
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'orders/existing'), { name: '既有訂單', status: 'pending' });
    await setDoc(doc(ctx.firestore(), 'settings/config'), { paused: false });
  });
});

const anon = () => env.unauthenticatedContext().firestore();
const stranger = () => env.authenticatedContext('stranger', { email: 'someone@example.com' }).firestore();
const admin = () => env.authenticatedContext('admin', ADMIN).firestore();

test('匿名客人可以送出合法訂單', async () => {
  await assertSucceeds(placeOrder(anon()));
});
test('匿名客人不能讀取訂單', async () => {
  await assertFails(getDoc(doc(anon(), 'orders/existing')));
  await assertFails(getDocs(collection(anon(), 'orders')));
});
test('自行註冊的非管理員帳號不能讀取或修改訂單', async () => {
  await assertFails(getDoc(doc(stranger(), 'orders/existing')));
  await assertFails(getDocs(collection(stranger(), 'orders')));
  await assertFails(updateDoc(doc(stranger(), 'orders/existing'), { status: 'paid' }));
});
test('非管理員不能修改營運設定', async () => {
  await assertFails(setDoc(doc(stranger(), 'settings/config'), { paused: true }));
});
test('管理員可以讀取、更新訂單與修改設定', async () => {
  await assertSucceeds(getDocs(collection(admin(), 'orders')));
  await assertSucceeds(updateDoc(doc(admin(), 'orders/existing'), { status: 'paid' }));
  await assertSucceeds(setDoc(doc(admin(), 'settings/config'), { paused: true }, { merge: true }));
});
test('任何人（含管理員）都不能刪除訂單', async () => {
  await assertFails(deleteDoc(doc(admin(), 'orders/existing')));
});
test('任何人都能讀營運設定（訂購頁需要）', async () => {
  await assertSucceeds(getDoc(doc(anon(), 'settings/config')));
});
test('欄位不合法的訂單會被擋下', async () => {
  await assertFails(placeOrder(anon(), { ...validOrder(), status: 'paid' }));
  await assertFails(placeOrder(anon(), { ...validOrder(), name: '' }));
  await assertFails(placeOrder(anon(), { ...validOrder(), createdAt: new Date('2020-01-01') }));
});
test('每項盒數必須是 1–50 的整數（安全上限）', async () => {
  const item = (qty) => ({ ...validOrder(), items: [{ id: 'A', name: '9入', price: 950, qty, pieces: 9 }], pieces: qty * 9 });
  await assertSucceeds(placeOrder(anon(), item(25)));                 // 目前訂購頁上限
  await assertSucceeds(placeOrder(anon(), item(50), { used: 225 }));  // 規則上限
  await assertFails(placeOrder(anon(), item(51), { used: 675 }));
  await assertFails(placeOrder(anon(), item(0)));
});
test('箱數必須是 0–100 的整數', async () => {
  await assertFails(placeOrder(anon(), { ...validOrder(), shipBoxes: -1 }));
  await assertFails(placeOrder(anon(), { ...validOrder(), shipBoxes: 1.5 }));
  await assertFails(placeOrder(anon(), { ...validOrder(), shipBoxes: '2' }));
});
test('festival 缺漏或不在允許清單的訂單會被擋下', async () => {
  const noFest = validOrder(); delete noFest.festival;
  await assertFails(placeOrder(anon(), noFest));
  await assertFails(placeOrder(anon(), { ...validOrder(), festival: 'xmas' }));
  await assertFails(placeOrder(anon(), { ...validOrder(), festival: 1 }));
});
test('四種節慶代碼都可以建立訂單', async () => {
  let used = 0;
  for (const f of ['general', 'moon', 'spring', 'dragonboat']) {
    await assertSucceeds(placeOrder(anon(), { ...validOrder(), festival: f }, { used }));
    used += 9;
  }
});

// ── 每週出貨上限 ──
test('每週上限：計數器會累加，訂單沒寫計數器就失敗', async () => {
  await assertFails(placeOrder(anon(), validOrder(), { skipCap: true }));
  await assertSucceeds(placeOrder(anon(), validOrder(), { used: 0 }));
  await assertSucceeds(placeOrder(anon(), validOrder(), { used: 9 }));
  const snap = await getDoc(doc(anon(), 'capacity', WEEK));
  if (snap.data().count !== 18) throw new Error(`count 應為 18，實際 ${snap.data().count}`);
});
test('每週上限：剛好 1000 顆可以，超過就失敗', async () => {
  await seedCapacity(991);
  await assertSucceeds(placeOrder(anon(), validOrder(), { used: 991 }));        // 991 + 9 = 1000
  await assertFails(placeOrder(anon(), validOrder(), { used: 1000 }));          // 1009
});
test('每週上限：計數器的數字不對（少算、用舊值）就失敗', async () => {
  await seedCapacity(500);
  await assertFails(placeOrder(anon(), validOrder(), { used: 0 }));             // 用舊值 0 → 9，實際應為 509
  await assertFails(placeOrder(anon(), validOrder(), { cap: { count: 505, lastOrder: 'x' } }));
});
test('每週上限：訂單顆數必須等於品項盒數 × 每盒顆數', async () => {
  await assertFails(placeOrder(anon(), { ...validOrder(), pieces: 4 }));
  const o = validOrder(); o.items = [{ id: 'A', name: '9入', price: 950, qty: 2, pieces: 9 }, { id: 'C', name: '4入', price: 520, qty: 3, pieces: 4 }];
  o.pieces = 30;
  await assertSucceeds(placeOrder(anon(), o));
  await assertFails(placeOrder(anon(), { ...validOrder(), items: [{ id: 'A', name: '9入', price: 950, qty: 1 }] }));   // 缺 pieces
});
test('每週上限：capWeek 格式錯誤或計數器寫到別週就失敗', async () => {
  await assertFails(placeOrder(anon(), { ...validOrder(), capWeek: 'week-1' }));
  const db = anon();
  const ref = doc(collection(db, 'orders'));
  const b = writeBatch(db);
  b.set(ref, validOrder());
  b.set(doc(db, 'capacity', '2027-01-14'), { count: 9, lastOrder: ref.id });
  await assertFails(b.commit());
});
test('每週上限：客人不能單獨修改或刪除計數器', async () => {
  await seedCapacity(800);
  await assertFails(setDoc(doc(anon(), 'capacity', WEEK), { count: 0, lastOrder: 'existing' }));
  await assertFails(setDoc(doc(anon(), 'capacity', WEEK), { count: 0, lastOrder: 'nope' }));
  await assertFails(deleteDoc(doc(anon(), 'capacity', WEEK)));
  await assertSucceeds(getDoc(doc(anon(), 'capacity', WEEK)));                  // 公開可讀
});
test('每週上限：管理員可以調整計數器（釋放／補回名額）', async () => {
  await seedCapacity(800);
  await assertSucceeds(updateDoc(doc(admin(), 'capacity', WEEK), { count: 791 }));
  await assertSucceeds(updateDoc(doc(admin(), 'capacity', WEEK), { count: 1005 }));   // 逾期後才付款補回，可超過上限
});
test('每週上限：依 settings/config.weeklyCap 設定', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'settings/config'), { paused: false, weeklyCap: 10 });
  });
  await assertSucceeds(placeOrder(anon(), validOrder(), { used: 0 }));          // 9
  await assertFails(placeOrder(anon(), validOrder(), { used: 9 }));             // 18 > 10
});
