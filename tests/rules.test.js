// Firestore 安全規則測試：npm test（會自動啟動 Firestore Emulator）
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, addDoc, getDocs, serverTimestamp } = require('firebase/firestore');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const ADMIN = { email: 'jiuhohouse@gmail.com' };
let env;

const validOrder = () => ({
  festival: 'moon', name: '測試客人', phone: '0912345678',
  items: [{ id: 'A', name: '測試禮盒', price: 950, qty: 1 }],
  total: 950, status: 'pending', createdAt: serverTimestamp(),
});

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
  await assertSucceeds(addDoc(collection(anon(), 'orders'), validOrder()));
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
  await assertFails(addDoc(collection(anon(), 'orders'), { ...validOrder(), status: 'paid' }));
  await assertFails(addDoc(collection(anon(), 'orders'), { ...validOrder(), name: '' }));
  await assertFails(addDoc(collection(anon(), 'orders'), { ...validOrder(), createdAt: new Date('2020-01-01') }));
});
test('festival 缺漏或不在允許清單的訂單會被擋下', async () => {
  const noFest = validOrder(); delete noFest.festival;
  await assertFails(addDoc(collection(anon(), 'orders'), noFest));
  await assertFails(addDoc(collection(anon(), 'orders'), { ...validOrder(), festival: 'xmas' }));
  await assertFails(addDoc(collection(anon(), 'orders'), { ...validOrder(), festival: 1 }));
});
test('四種節慶代碼都可以建立訂單', async () => {
  for (const f of ['general', 'moon', 'spring', 'dragonboat']) {
    await assertSucceeds(addDoc(collection(anon(), 'orders'), { ...validOrder(), festival: f }));
  }
});
