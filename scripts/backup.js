// 備份：把 orders 與 settings 全部匯出成 JSON（保留時間戳記等原始型別）
// 用法：node scripts/backup.js <備份資料夾>
// 備份檔含客人個資：資料夾必須在專案外，完成核對後加密壓縮（WinRAR RAR5 或 7-Zip，含加密檔名）並刪除原檔（見 CLAUDE.md 第 6 節）。
'use strict';
const fs = require('fs');
const path = require('path');
const { REPO_ROOT, fail, isInside, connect, readCollection, summarize, taipeiDate, printSummary } = require('./_common');

async function main() {
  const outArg = process.argv[2];
  if (!outArg) fail('用法：node scripts/backup.js <備份資料夾>');
  const outDir = path.resolve(outArg);
  if (isInside(outDir, REPO_ROOT)) fail('備份含客人個資，不得存在專案資料夾內。');
  if (!fs.existsSync(outDir) || !fs.statSync(outDir).isDirectory()) fail(`資料夾不存在：${outDir}`);

  const { db, projectId } = connect();
  const orders = await readCollection(db, 'orders');
  const settings = await readCollection(db, 'settings');
  const summary = summarize(orders);

  const backup = { format: 'festivalorder-backup-v1', projectId, exportedAt: new Date().toISOString(), summary, orders, settings };

  // 不覆蓋既有備份：同一天第二次備份會加上 -2、-3…
  const base = `festivalorder-backup-${taipeiDate()}`;
  let file = path.join(outDir, `${base}.json`);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(outDir, `${base}-${i}.json`);
  fs.writeFileSync(file, JSON.stringify(backup, null, 2), { flag: 'wx' });

  // 讀回檢查，確認檔案完整
  const check = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Object.keys(check.orders).length !== summary.orderCount) fail('讀回的備份筆數不符，請重新備份。');

  console.log(`✅ 備份完成：${file}`);
  console.log(`  settings 文件數：${Object.keys(settings).length}`);
  printSummary(summary);
  console.log('請記下以上數字，作為補欄位後的核對基準。');
}

main().catch(e => fail(e.stack || e.message));
