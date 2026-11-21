// 資料維護腳本共用函式（不會部署；scripts/ 已列入 firebase.json 的 ignore）
// 安全原則：輸出只顯示訂單 ID、筆數、金額合計，不印出姓名、電話等個資。
'use strict';
const fs = require('fs');
const path = require('path');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore, Timestamp, GeoPoint, DocumentReference } = require('firebase-admin/firestore');

const PROD_PROJECT = 'festivalorder';
const REPO_ROOT = path.resolve(__dirname, '..');
const FESTIVALS = ['general', 'moon', 'spring', 'dragonboat'];

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

// p 是否位於 root 資料夾內（含 root 本身）
function isInside(p, root) {
  const rel = path.relative(root, p);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

// 連線：有 FIRESTORE_EMULATOR_HOST 就連 Emulator，否則連正式專案（必須提供金鑰）
function connect() {
  const emu = process.env.FIRESTORE_EMULATOR_HOST;
  let projectId;
  if (emu) {
    projectId = process.env.FO_PROJECT || process.env.GCLOUD_PROJECT || 'festivalorder-test';
    console.log(`目標：Emulator（${emu}），專案 ${projectId}`);
    initializeApp({ projectId });
  } else {
    const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (!keyPath) fail('未設定 GOOGLE_APPLICATION_CREDENTIALS（服務帳號金鑰的完整路徑）。');
    const abs = path.resolve(keyPath);
    if (isInside(abs, REPO_ROOT)) fail('金鑰不得放在專案資料夾內，請移到專案外再執行。');
    let key;
    try { key = JSON.parse(fs.readFileSync(abs, 'utf8')); }
    catch (e) { fail(`讀不到金鑰檔：${abs}（${e.message}）`); }
    if (key.project_id !== PROD_PROJECT) fail(`金鑰屬於專案「${key.project_id}」，不是 ${PROD_PROJECT}。`);
    projectId = PROD_PROJECT;
    console.log(`目標：⚠ 正式專案 ${projectId}`);
    initializeApp({ projectId, credential: applicationDefault() });
  }
  return { db: getFirestore(), projectId };
}

// Firestore 值 → 可存成 JSON 且能完整還原的格式
function serialize(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Timestamp) return { __type: 'timestamp', seconds: v.seconds, nanoseconds: v.nanoseconds };
  if (v instanceof GeoPoint) return { __type: 'geopoint', latitude: v.latitude, longitude: v.longitude };
  if (v instanceof DocumentReference) return { __type: 'ref', path: v.path };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { __type: 'bytes', base64: Buffer.from(v).toString('base64') };
  if (Array.isArray(v)) return v.map(serialize);
  const out = {};
  for (const k of Object.keys(v)) out[k] = serialize(v[k]);
  return out;
}

// 鍵排序後的 JSON，用來逐欄比對
function stable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
}

async function readCollection(db, name) {
  const snap = await db.collection(name).get();
  const out = {};
  for (const d of snap.docs) out[d.id] = serialize(d.data());
  return out;
}

// 核對基準：總筆數、已付款筆數、已付款金額合計、缺 festival 筆數、建立時間範圍
function summarize(orders) {
  const s = { orderCount: 0, paidCount: 0, paidTotal: 0, missingFestival: 0, festivals: {}, createdMin: null, createdMax: null };
  for (const o of Object.values(orders)) {
    s.orderCount++;
    if (o.status === 'paid') { s.paidCount++; s.paidTotal += Number(o.total) || 0; }
    if (o.festival === undefined) s.missingFestival++;
    else s.festivals[o.festival] = (s.festivals[o.festival] || 0) + 1;
    const sec = o.createdAt && o.createdAt.__type === 'timestamp' ? o.createdAt.seconds : null;
    if (sec !== null) {
      if (s.createdMin === null || sec < s.createdMin) s.createdMin = sec;
      if (s.createdMax === null || sec > s.createdMax) s.createdMax = sec;
    }
  }
  return s;
}

function fmtTaipei(sec) {
  return sec === null ? '（無）' : new Date(sec * 1000).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
}

function taipeiDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
}

function printSummary(s) {
  console.log(`  訂單總筆數　　：${s.orderCount}`);
  console.log(`  已付款筆數　　：${s.paidCount}`);
  console.log(`  已付款金額合計：${s.paidTotal}`);
  console.log(`  缺 festival　：${s.missingFestival}`);
  console.log(`  festival 分布：${JSON.stringify(s.festivals)}`);
  console.log(`  建立時間範圍　：${fmtTaipei(s.createdMin)} ～ ${fmtTaipei(s.createdMax)}`);
}

module.exports = { PROD_PROJECT, REPO_ROOT, FESTIVALS, fail, isInside, connect, serialize, stable, readCollection, summarize, fmtTaipei, taipeiDate, printSummary };
