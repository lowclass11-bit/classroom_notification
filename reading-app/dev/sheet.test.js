// 가짜 스프레드시트로 Code.gs를 돌려 봐요. 실행: node --test reading-app/dev/*.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function world(password) {
  const tabs = {}, cache = {}, files = {}; let n = 0;
  function sheet() {
    const g = [];
    return {
      g, getMaxRows: () => 1000, getLastRow: () => g.length, setFrozenRows() {}, insertRowsAfter() {},
      deleteRow: r => g.splice(r - 1, 1),
      getRange: (r, c, h, w) => ({
        setNumberFormat() { return this; },
        setValues(v) {
          assert.equal(v.length, h); assert.equal(v[0].length, w);
          v.forEach((row, i) => { row.forEach(x => { assert.equal(typeof x, 'string'); assert.ok(!x.startsWith('='), '수식'); }); g[r - 1 + i] = row.slice(); });
        },
        getDisplayValues: () => g.slice(r - 1, r - 1 + h).map(x => x.slice(0, w))
      })
    };
  }
  const env = {
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: k => tabs[k] || null, insertSheet: k => tabs[k] = sheet() }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { getUuid: () => 'u' + (++n), formatDate: (d, z, f) => f.length > 10 ? '2026-12-25 09:00' : '2026-12-25', base64Decode: s => s, base64Encode: s => s, newBlob: b => b },
    DriveApp: {
      getFoldersByName: () => ({ hasNext: () => false }),
      createFolder: () => ({ createFile: b => { files.f1 = b; return { getId: () => 'f1' }; } }),
      getFileById: id => ({ getBlob: () => ({ getBytes: () => files[id] }), setTrashed: () => delete files[id] })
    }
  };
  const code = read('Logic.gs') + read('Code.gs').replace("TEACHER_PASSWORD = ''", `TEACHER_PASSWORD = '${password}'`) + ';return api';
  return { api: new Function(...Object.keys(env), code)(...Object.values(env)), tabs, files };
}
const okay = r => { assert.equal(r.ok, true, r.error); return r; };

test('비밀번호를 안 정하면 선생님도 못 들어감', () => {
  assert.match(world('').api('로그인', null, { 역할: '선생님', 비밀번호: '' }).error, /TEACHER_PASSWORD/);
});
test('학생 추가부터 승인, 삭제까지 시트에 저장됨', () => {
  const { api, tabs, files } = world('pw');
  const t = okay(api('로그인', null, { 역할: '선생님', 비밀번호: 'pw' })).token;
  const kids = okay(api('학생추가', t, { 목록: '1 가온\n2 나래' })).state.학생;
  assert.equal(tabs.학생.g.length, 3);
  const k = okay(api('로그인', null, { 번호: '1', 비밀번호: kids[0].PIN })).token;
  okay(api('기록하기', k, { 종류: '도서관', 장소: '학교밖', 도서관: '=HYPERLINK("x")', 사진: 'data:image/jpeg;base64,AAAA' }));
  let s = okay(api('기록하기', k, { 종류: '완독', 책: '책', 쪽수: 100 })).state;
  assert.equal(s.기록[1].도서관, '=HYPERLINK("x")');
  assert.match(okay(api('사진', k, { id: s.기록[1].id })).사진, /AAAA$/);
  s = okay(api('기록지우기', k, { id: s.기록[1].id })).state;
  assert.equal(s.기록.length, 1); assert.deepEqual(files, {});
  okay(api('승인', t, { ids: [s.기록[0].id] }));
  assert.equal(okay(api('상태', k)).state.통계.점수, 20);
  okay(api('설정저장', t, { 값: { 완독: '33' } }));
  assert.equal(okay(api('상태', k)).state.설정.완독, 33);
  assert.equal(okay(api('상태', k)).state.보상.length, 3);
});
