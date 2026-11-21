// 核對：比對備份與目前資料庫（CLAUDE.md 第 6 節的核對項目）
// 用法：node scripts/verify-backfill.js <備份檔.json>
// 逐筆比對全部訂單（比規範的「抽 5 筆」更嚴格）；不一致時只列出訂單 ID 與欄位名稱，不印出內容。
'use strict';
const fs = require('fs');
const path = require('path');
const { FESTIVALS, fail, connect, readCollection, summarize, stable, printSummary } = require('./_common');

const FESTIVAL = 'moon';

async function main() {
  const file = process.argv[2];
  if (!file) fail('用法：node scripts/verify-backfill.js <備份檔.json>');
  let backup;
  try { backup = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')); }
  catch (e) { fail(`讀不到備份檔：${e.message}`); }
  if (backup.format !== 'festivalorder-backup-v1') fail('不是 backup.js 產生的備份檔。');

  const { db, projectId } = connect();
  if (backup.projectId !== projectId) fail(`備份來自專案 ${backup.projectId}，目前連線的是 ${projectId}。`);

  const now = await readCollection(db, 'orders');
  const nowSettings = await readCollection(db, 'settings');
  const before = backup.orders;
  const a = summarize(before);
  const b = summarize(now);
  let allOk = true;
  const report = (ok, msg) => { console.log(`${ok ? '✅' : '❌'} ${msg}`); if (!ok) allOk = false; };

  // 1. 筆數相同，且訂單 ID 完全一致
  const missing = Object.keys(before).filter(id => !(id in now));
  const extra = Object.keys(now).filter(id => !(id in before));
  report(a.orderCount === b.orderCount && !missing.length && !extra.length,
    `訂單筆數：備份 ${a.orderCount}／目前 ${b.orderCount}` +
    (missing.length ? `；備份有但目前沒有：${missing.join(', ')}` : '') +
    (extra.length ? `；目前多出：${extra.join(', ')}` : ''));

  // 2. 已付款筆數、金額合計相同
  report(a.paidCount === b.paidCount && a.paidTotal === b.paidTotal,
    `已付款：備份 ${a.paidCount} 筆／${a.paidTotal} 元；目前 ${b.paidCount} 筆／${b.paidTotal} 元`);

  // 3. 每筆都有合法的 festival；原本沒有的必須補成 moon
  const badFestival = Object.keys(now).filter(id => {
    const f = now[id].festival;
    if (!FESTIVALS.includes(f)) return true;
    return id in before && before[id].festival === undefined && f !== FESTIVAL;
  });
  report(!badFestival.length, `每筆都有 festival` + (badFestival.length ? `；有問題：${badFestival.join(', ')}` : ''));

  // 4. 逐筆比對：除了新補的 festival 之外，所有欄位與備份一致
  const diffs = [];
  for (const id of Object.keys(before)) {
    if (!(id in now)) continue;
    const old = before[id];
    const cur = { ...now[id] };
    if (old.festival === undefined) delete cur.festival;
    if (stable(old) === stable(cur)) continue;
    const keys = new Set([...Object.keys(old), ...Object.keys(cur)]);
    const fields = [...keys].filter(k => stable(old[k]) !== stable(cur[k]));
    diffs.push(`${id}（${fields.join('、')}）`);
  }
  report(!diffs.length, `逐筆比對其他欄位（共 ${Object.keys(before).length} 筆）` + (diffs.length ? `；不一致：${diffs.join(', ')}` : ''));

  // 5. 營運設定沒有被動到
  report(stable(backup.settings) === stable(nowSettings), 'settings 與備份一致');

  console.log('目前資料庫：');
  printSummary(b);
  if (!allOk) { console.log('❌ 核對未通過，請勿進行下一步，把以上輸出貼給 Claude。'); process.exitCode = 1; }
  else console.log('✅ 全部核對通過。');
}

main().catch(e => fail(e.stack || e.message));
