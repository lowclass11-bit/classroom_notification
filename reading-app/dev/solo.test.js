// 혼자 기록하기. 실행: node --test reading-app/dev/*.test.js
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const src = ['../Logic.gs', 'memory-store.js', 'solo.js'].map(read).join('\n');
const { soloApi } = new Function(src + ';return { soloApi }')();
const JPG = 'data:image/jpeg;base64,AAAA', okay = r => { assert.equal(r.ok, true, r.error); return r; };
function device() {
  const m = new Map(), kv = {
    m, get: async k => structuredClone(m.get(k)), clear: async () => m.clear(),
    put: async c => { if (kv.full) throw new Error('quota'); for (const k in c.set) m.set(k, structuredClone(c.set[k])); c.del.forEach(k => m.delete(k)); }
  };
  return { kv, api: soloApi(kv, () => new Date(2026, 11, 27, 9)) };
}
const trip = o => ({ 종류: '도서관', 장소: '학교밖', 도서관: '창원도서관', 지역: '경남 창원시 성산구', 날짜: '2026-12-20', ...o });

test('이름만으로 시작하고, 승인 없이 바로 점수가 들어감', async () => {
  const { api } = device();
  assert.equal((await api('상태')).만료, true); assert.equal((await api('시작', { 이름: ' ' })).ok, false);
  okay(await api('시작', { 이름: '하늘' }));
  const s = okay(await api('기록하기', trip())).state;
  assert.equal(s.역할, '개인'); assert.equal(s.기록[0].상태, '승인'); assert.equal(s.통계.점수, 50);
  assert.equal(s.순위, undefined); assert.equal(okay(await api('확인')).이름, '하늘');
});
test('오래전 기록을 나중에 넣거나 지워도 첫 방문 점수가 한 번만', async () => {
  const { api } = device(); okay(await api('시작', { 이름: '하늘' }));
  okay(await api('기록하기', trip()));
  let s = okay(await api('기록하기', trip({ 날짜: '2020-01-05' }))).state;
  assert.deepEqual(s.기록.map(r => [r.날짜, r.점수]), [['2026-12-20', '30'], ['2020-01-05', '50']]);
  s = okay(await api('기록지우기', { id: s.기록[1].id })).state;
  assert.equal(s.통계.점수, 50); assert.equal((await api('기록하기', trip({ 날짜: '2027-01-01' }))).ok, false);
});
test('사진은 지울 때 함께 지워지고, 저장에 실패하면 아무것도 바뀌지 않음', async () => {
  const { api, kv } = device(); okay(await api('시작', { 이름: '하늘' }));
  const s = okay(await api('기록하기', trip({ 사진: JPG }))).state;
  assert.equal(kv.m.size, 2); assert.equal(okay(await api('사진', { id: s.기록[0].id })).사진, JPG);
  kv.full = true; assert.match((await api('기록지우기', { id: s.기록[0].id })).error, /저장하지 못/); kv.full = false;
  assert.equal(okay(await api('상태')).state.기록.length, 1);
  okay(await api('기록지우기', { id: s.기록[0].id })); assert.equal(kv.m.size, 1);
});
test('백업을 다른 기기로 옮기고, 두 번 불러와도 겹치지 않음', async () => {
  const a = device(), b = device(); okay(await a.api('시작', { 이름: '하늘' })); okay(await a.api('목표', { 권수: 30 }));
  okay(await a.api('기록하기', trip({ 사진: JPG }))); okay(await a.api('기록하기', { 종류: '완독', 책: '책', 쪽수: 200, 날짜: '2026-12-01' }));
  const r = okay(await a.api('백업')); assert.equal(okay(await a.api('상태')).state.새기록, 2);
  r.state = okay(await a.api('백업완료')).state; assert.equal(r.state.새기록, 0); assert.equal(r.state.백업, '2026-12-27');
  let c = okay(await b.api('복원', { 글: r.파일 })); assert.equal(c.복원, 2); assert.equal(c.state.목표, 30); assert.equal(c.state.나.이름, '하늘');
  assert.equal(c.state.통계.점수, r.state.통계.점수); assert.equal(okay(await b.api('사진', { id: c.state.기록.find(x => x.사진).id })).사진, JPG);
  c = okay(await b.api('복원', { 글: r.파일 })); assert.equal(c.복원, 0); assert.equal(c.state.기록.length, 2);
});
test('망가지거나 꾸며 낸 백업 파일은 걸러 냄', async () => {
  const { api } = device();
  for (const 글 of ['', '{}', '[]', 'null', '{"app":"library-passport"}']) assert.equal((await api('복원', { 글 })).ok, false);
  const bad = [null, 5, { id: 'a"><b', 종류: '완독', 책: 'x', 날짜: '2026-01-01' }, { id: 'b', 종류: '완독', 책: 'x', 날짜: '<img>' }, { id: 'c', 종류: '감상', 책: 'x', 날짜: '2026-01-01', 별점: '1e9', 상태: 'x"', 점수: 99999, 사진: '__proto__' }];
  const s = okay(await api('복원', { 글: JSON.stringify({ app: 'library-passport', 이름: 'x', 기록: bad, 사진: {} }) })).state;
  assert.equal(s.기록.length, 1); assert.equal(s.기록[0].별점, '1'); assert.equal(s.기록[0].상태, '승인'); assert.equal(s.기록[0].사진, ''); assert.ok(s.통계.점수 < 100);
});
test('모두 지우기, 그리고 Solo.html이 최신인지', async () => {
  const { api, kv } = device(); okay(await api('시작', { 이름: '하늘' })); await api('모두지우기'); assert.equal(kv.m.size, 0);
  assert.ok(read('../Solo.html').includes(src), 'node reading-app/dev/build-demo.js 를 다시 실행하세요');
});
