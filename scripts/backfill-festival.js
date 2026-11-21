// 補欄位：只對「沒有 festival 的訂單」加上 festival: 'moon'，不動其他欄位
// 用法：node scripts/backfill-festival.js          試跑（只顯示、不寫入）
//       node scripts/backfill-festival.js --write  實際寫入（settings/config.paused 必須為 true）
// 可重複執行：已有 festival 的訂單會跳過。
'use strict';
const { FESTIVALS, fail, connect, fmtTaipei } = require('./_common');

const FESTIVAL = 'moon';
const WRITE = process.argv.includes('--write');

async function main() {
  const { db } = connect();

  const cfg = await db.doc('settings/config').get();
  const paused = cfg.exists && cfg.get('paused') === true;
  console.log(`暫停接單：${paused ? '是' : '否'}`);

  const snap = await db.collection('orders').get();
  const targets = snap.docs.filter(d => d.get('festival') === undefined);
  const invalid = snap.docs.filter(d => d.get('festival') !== undefined && !FESTIVALS.includes(d.get('festival')));

  const secs = targets.map(d => d.get('createdAt')).filter(t => t && typeof t.seconds === 'number').map(t => t.seconds);
  console.log(`訂單總筆數：${snap.size}`);
  console.log(`需要補 festival: '${FESTIVAL}'：${targets.length} 筆`);
  if (targets.length) {
    console.log(`  建立時間範圍：${fmtTaipei(secs.length ? Math.min(...secs) : null)} ～ ${fmtTaipei(secs.length ? Math.max(...secs) : null)}`);
    console.log(`  訂單 ID：${targets.map(d => d.id).join(', ')}`);
  }
  if (invalid.length) console.log(`⚠ festival 值不在允許清單（不會處理）：${invalid.map(d => d.id).join(', ')}`);

  if (!WRITE) {
    console.log('試跑模式：沒有寫入任何資料。確認無誤後加上 --write 執行。');
    return;
  }
  if (!paused) fail('settings/config.paused 不是 true。為避免補到一半有新訂單進來，拒絕寫入。');

  let ok = 0;
  const skipped = [];
  for (const d of targets) {
    try {
      // lastUpdateTime：讀取後若這筆被改過就不寫，避免蓋掉別人的修改
      await d.ref.update({ festival: FESTIVAL }, { lastUpdateTime: d.updateTime });
      ok++;
    } catch (e) {
      skipped.push(`${d.id}（${e.code || e.message}）`);
    }
  }
  console.log(`寫入完成：${ok} 筆`);
  if (skipped.length) console.log(`⚠ 跳過 ${skipped.length} 筆（讀取後被修改或寫入失敗，請重新執行）：${skipped.join(', ')}`);

  const after = await db.collection('orders').get();
  const remain = after.docs.filter(d => d.get('festival') === undefined).length;
  console.log(`寫入後仍缺 festival：${remain} 筆`);
  if (remain) process.exitCode = 1;
}

main().catch(e => fail(e.stack || e.message));
