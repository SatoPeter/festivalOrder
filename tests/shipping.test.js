// 春節禮盒裝箱運費測試：npm test
// 檢查 catalog.js 的箱數公式與運費設定，是否符合 2026-11-23 確認的規格：
//
//   7-11 箱數 ＝〔9 入盒數 ÷ 2（無條件進位）＋ 4 入盒數 ÷ 4（無條件進位）〕÷ 2（無條件進位）
//   黑貓箱數 ＝ 以下兩者取較大值：
//     ① 9 入盒數 ÷ 6（無條件進位）
//     ②〔4 入盒數 ＋ 4 ×（9 入盒數 ÷ 3，無條件進位）〕÷ 16（無條件進位）
//   運費 ＝ 箱數 × 每箱運費（7-11 $120、黑貓 $180）；黑貓商品金額滿 $5000 免運
//
// 換到其他檔期（catalog.js 不是春節）時，本檔會自動略過。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 在獨立環境載入 catalog.js（它會設定 window.CATALOG）
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8'), sandbox);
const C = sandbox.window.CATALOG;
const isSpring = C.festival === 'spring';
const ship = (id) => C.shippings.find((s) => s.id === id);

// 規格公式（獨立寫一份，用來和 catalog.js 的公式比對）
const ceil = Math.ceil;
const spec711 = (n9, n4) => ceil((ceil(n9 / 2) + ceil(n4 / 4)) / 2);
const specCat = (n9, n4) => Math.max(ceil(n9 / 6), ceil((n4 + 4 * ceil(n9 / 3)) / 16));

// 運費（與 index.html 的 shipFee 相同規則）
function fee(s, n9, n4, itemTotal) {
  if (n9 + n4 === 0) return 0;
  if (s.freeOver && itemTotal >= s.freeOver) return 0;
  return s.fee * s.boxes({ n9, n4 });
}

const opts = { skip: isSpring ? false : `目前檔期是 ${C.festivalName}，略過春節運費測試` };

test('運費設定：7-11 每箱 $120、黑貓每箱 $180、黑貓滿 $5000 免運', opts, () => {
  assert.strictEqual(ship('711').fee, 120);
  assert.strictEqual(ship('cat').fee, 180);
  assert.strictEqual(ship('cat').freeOver, 5000);
  assert.ok(!ship('711').freeOver, '7-11 不應有免運門檻');
  assert.strictEqual(typeof ship('711').boxes, 'function');
  assert.strictEqual(typeof ship('cat').boxes, 'function');
});

test('商品顆數：9 入 A、B 為 9 顆，4 入 C、D 為 4 顆', opts, () => {
  const pieces = Object.fromEntries(C.products.map((p) => [p.id, p.pieces]));
  assert.deepStrictEqual(pieces, { 'spring-A': 9, 'spring-B': 9, 'spring-C': 4, 'spring-D': 4 });
});

// 手算範例：[9 入盒數, 4 入盒數, 預期箱數, 說明]
const cases711 = [
  [1, 0, 1, '⌈(1+0)/2⌉ = 1'],
  [4, 0, 1, '⌈(2+0)/2⌉ = 1'],
  [5, 0, 2, '⌈(3+0)/2⌉ = 2'],
  [0, 4, 1, '⌈(0+1)/2⌉ = 1'],
  [0, 8, 1, '⌈(0+2)/2⌉ = 1'],
  [0, 9, 2, '⌈(0+3)/2⌉ = 2'],
  [2, 4, 1, '⌈(1+1)/2⌉ = 1'],
  [3, 5, 2, '⌈(2+2)/2⌉ = 2'],
  [10, 10, 4, '⌈(5+3)/2⌉ = 4'],
  [15, 15, 6, '⌈(8+4)/2⌉ = 6'],
];
test('7-11 箱數：手算範例', opts, () => {
  for (const [n9, n4, want, why] of cases711) {
    assert.strictEqual(ship('711').boxes({ n9, n4 }), want, `9入 ${n9}、4入 ${n4}：${why}`);
  }
});

const casesCat = [
  [1, 0, 1, 'max(⌈1/6⌉, ⌈(0+4×1)/16⌉) = max(1, 1)'],
  [6, 0, 1, 'max(⌈6/6⌉, ⌈(0+4×2)/16⌉) = max(1, 1)'],
  [7, 0, 2, 'max(⌈7/6⌉, ⌈(0+4×3)/16⌉) = max(2, 1)'],
  [12, 0, 2, 'max(⌈12/6⌉, ⌈(0+4×4)/16⌉) = max(2, 1)'],
  [13, 0, 3, 'max(⌈13/6⌉, ⌈(0+4×5)/16⌉) = max(3, 2)'],
  [0, 16, 1, 'max(0, ⌈16/16⌉) = 1'],
  [0, 17, 2, 'max(0, ⌈17/16⌉) = 2'],
  [3, 12, 1, 'max(⌈3/6⌉, ⌈(12+4×1)/16⌉) = max(1, 1)'],
  [3, 13, 2, 'max(⌈3/6⌉, ⌈(13+4×1)/16⌉) = max(1, 2)'],
  [6, 9, 2, 'max(⌈6/6⌉, ⌈(9+4×2)/16⌉) = max(1, 2)'],
];
test('黑貓箱數：手算範例', opts, () => {
  for (const [n9, n4, want, why] of casesCat) {
    assert.strictEqual(ship('cat').boxes({ n9, n4 }), want, `9入 ${n9}、4入 ${n4}：${why}`);
  }
});

test('箱數公式：9 入、4 入各 0–50 盒的所有組合都與規格一致', opts, () => {
  for (let n9 = 0; n9 <= 50; n9++) {
    for (let n4 = 0; n4 <= 50; n4++) {
      assert.strictEqual(ship('711').boxes({ n9, n4 }), spec711(n9, n4), `7-11 9入 ${n9}、4入 ${n4}`);
      assert.strictEqual(ship('cat').boxes({ n9, n4 }), specCat(n9, n4), `黑貓 9入 ${n9}、4入 ${n4}`);
    }
  }
});

test('箱數公式：有買禮盒至少 1 箱；盒數增加時箱數不會變少', opts, () => {
  for (const id of ['711', 'cat']) {
    const b = ship(id).boxes;
    for (let n9 = 0; n9 <= 50; n9++) {
      for (let n4 = 0; n4 <= 50; n4++) {
        if (n9 + n4 > 0) assert.ok(b({ n9, n4 }) >= 1, `${id} 9入 ${n9}、4入 ${n4} 應至少 1 箱`);
        assert.ok(b({ n9: n9 + 1, n4 }) >= b({ n9, n4 }), `${id} 多 1 盒 9 入箱數變少（9入 ${n9}、4入 ${n4}）`);
        assert.ok(b({ n9, n4: n4 + 1 }) >= b({ n9, n4 }), `${id} 多 1 盒 4 入箱數變少（9入 ${n9}、4入 ${n4}）`);
      }
    }
  }
});

test('運費：箱數 × 每箱運費，黑貓滿 $5000 免運', opts, () => {
  // [取貨方式, 9入, 4入, 商品金額, 預期運費]
  const rows = [
    ['711', 3, 5, 6430, 240],    // 2 箱 × 120（7-11 沒有免運）
    ['711', 1, 0, 1060, 120],    // 1 箱
    ['711', 10, 10, 17100, 480], // 4 箱 × 120
    ['cat', 2, 0, 2120, 180],    // 1 箱 × 180
    ['cat', 7, 0, 4999, 360],    // 2 箱 × 180，差 1 元未達免運
    ['cat', 7, 0, 5000, 0],      // 剛好 5000 免運
    ['cat', 13, 0, 13780, 0],    // 3 箱，但已滿額免運
    ['711', 0, 0, 0, 0],         // 沒買禮盒不收運費
  ];
  for (const [id, n9, n4, total, want] of rows) {
    assert.strictEqual(fee(ship(id), n9, n4, total), want, `${id} 9入 ${n9}、4入 ${n4}、商品 $${total}`);
  }
});
