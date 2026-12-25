// 실행: node --test reading-app/dev/
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = ['../Logic.gs', 'memory-store.js'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const { handle, memoryStore, towerOf } = new Function(src + ';return {handle, memoryStore, towerOf}')();
const JPG = 'data:image/jpeg;base64,AAAA';

function setup() {
  const store = memoryStore({
    학생: [{ id: '1', 이름: '가온', PIN: '0123', 사용: 'Y' }, { id: '2', 이름: '나래', PIN: '2222', 사용: 'Y' }],
    보상: [{ id: 'w', 이름: '책갈피', 점수: 50, 수량: '1', 사용: 'Y' }]
  }, { today: '2026-12-25', password: 'secret' });
  const go = (tok) => (a, p) => handle(store, a, tok, p);
  const kid = (no, pin) => go(handle(store, '로그인', null, { 번호: no, 비밀번호: pin }).token);
  return { store, a: kid('01', '0123'), b: kid('2', '2222'), t: go(handle(store, '로그인', null, { 역할: '선생님', 비밀번호: 'secret' }).token) };
}
const visit = (o) => ({ 종류: '도서관', 장소: '학교밖', 도서관: '시립 도서관', 사진: JPG, 책: '책1\n책2', ...o });
const okay = r => { assert.equal(r.ok, true, r.error); return r.state; };
const approveAll = t => okay(t('승인', { ids: okay(t('상태')).대기.map(r => r.id) }));

test('학교 밖 방문: 승인 뒤에만 점수, 새 도서관 보너스는 한 번', () => {
  const { a, t } = setup();
  assert.equal(okay(a('기록하기', visit())).통계.점수, 0);
  okay(a('기록하기', visit({ 날짜: '2026-12-24', 도서관: '시립도서관', 책: '' })));
  approveAll(t);
  const s = okay(a('상태'));
  assert.equal(s.통계.점수, (30 + 20 + 10) + 30);
  assert.equal(s.통계.도서관, 1);
  assert.equal(s.통계.대출, 2);
});
test('이름이 같아도 지역이 다르면 다른 도서관', () => {
  const { a, b, t } = setup();
  okay(a('기록하기', visit({ 도서관: '중앙도서관', 지역: '서울 종로구', 책: '' })));
  okay(a('기록하기', visit({ 도서관: '중앙도서관', 지역: '강원 강릉시', 책: '' })));
  okay(b('기록하기', visit({ 도서관: '중앙도서관', 지역: '강원 강릉시', 책: '' })));
  approveAll(t);
  const s = okay(a('상태'));
  assert.equal(s.통계.점수, 100); assert.equal(s.통계.학교밖, 2); assert.equal(s.통계.지역, 2);
  assert.deepEqual(s.우리반정복.map(x => x.명수), [1, 2]);
  assert.ok(!JSON.stringify(s.우리반정복).includes('나래'));
});
test('사진, 날짜, 중복 검사', () => {
  const { a } = setup();
  assert.match(a('기록하기', visit({ 사진: '' })).error, /사진/);
  assert.match(a('기록하기', visit({ 날짜: '2026-12-26' })).error, /날짜/);
  assert.match(a('기록하기', visit({ 날짜: '2026-10-01' })).error, /30일/);
  okay(a('기록하기', visit()));
  assert.match(a('기록하기', visit()).error, /이미/);
  okay(a('기록하기', { 종류: '완독', 책: '어린 왕자', 쪽수: 120 }));
  assert.match(a('기록하기', { 종류: '완독', 책: '어린왕자', 쪽수: 120 }).error, /이미/);
});
test('감상: 길이로 한줄평과 감상문 구분, 추천 책장과 찜', () => {
  const { a, b, t } = setup();
  okay(a('기록하기', { 종류: '감상', 책: 'A', 별점: 5, 글: '가'.repeat(200), 추천: true }));
  okay(a('기록하기', { 종류: '감상', 책: 'B', 별점: 3, 글: '가'.repeat(199) }));
  assert.equal(okay(b('상태')).추천.length, 0);
  approveAll(t);
  assert.equal(okay(a('상태')).통계.점수, 35 + 10);
  const f = okay(b('상태')).추천;
  assert.equal(f.length, 1);
  assert.equal(okay(b('찜하기', { id: f[0].id })).추천[0].찜, 1);
  assert.equal(okay(b('찜하기', { id: f[0].id })).추천[0].찜, 0);
  assert.equal(a('찜하기', { id: f[0].id }).ok, false);
});
test('보상: 잔액과 수량을 지키고, 거절하면 점수가 돌아옴', () => {
  const { a, b, t } = setup();
  assert.match(a('교환하기', { id: 'w' }).error, /모자라/);
  okay(a('기록하기', visit())); okay(b('기록하기', visit())); approveAll(t);
  assert.equal(okay(a('교환하기', { id: 'w' })).쓸점수, 10);
  assert.match(b('교환하기', { id: 'w' }).error, /수량/);
  okay(t('교환처리', { id: okay(t('상태')).교환[0].id, 지급: false }));
  const s = okay(a('상태'));
  assert.equal(s.쓸점수, 60); assert.equal(s.보상[0].남음, 1); assert.equal(s.통계.점수, 60);
});
test('권한: 학생은 선생님 일을 못 하고, 남의 기록과 사진을 못 봄', () => {
  const { a, b, t, store } = setup();
  const id = okay(a('기록하기', visit())).기록[0].id;
  assert.equal(a('승인', { ids: [id] }).ok, false);
  assert.equal(a('constructor', {}).ok, false);
  assert.equal(b('사진', { id }).ok, false);
  assert.equal(b('기록지우기', { id }).ok, false);
  assert.equal(a('사진', { id }).사진, JPG);
  assert.equal(handle(store, '상태', 'x', {}).만료, true);
  assert.ok(!JSON.stringify(b('상태')).includes('0123'));
  okay(t('PIN바꾸기', { id: '1' })); store.update('학생', '1', { PIN: '9999' });
  assert.equal(a('상태').만료, true);
});
test('PIN을 다섯 번 틀리면 잠김', () => {
  const { store } = setup();
  const go = pin => handle(store, '로그인', null, { 번호: '1', 비밀번호: pin });
  for (let i = 0; i < 5; i++) assert.match(go('9999').error, /맞지 않/);
  assert.match(go('0123').error, /여러 번/);
});
test('반려와 되돌리기', () => {
  const { a, t } = setup();
  const id = okay(a('기록하기', visit())).기록[0].id;
  okay(t('반려', { id, 말: '사진이 흐려요' }));
  assert.equal(okay(a('상태')).기록[0].선생님말, '사진이 흐려요');
  okay(a('기록하기', visit()));
  okay(t('되돌리기', { id })); approveAll(t);
  okay(t('되돌리기', { id }));
  assert.equal(okay(a('상태')).기록.length, 2);
});
test('학생 추가는 한 줄이라도 틀리면 아무도 넣지 않음', () => {
  const { t } = setup();
  assert.equal(t('학생추가', { 목록: '3 다솜\n엉뚱' }).ok, false);
  assert.equal(okay(t('상태')).학생.length, 2);
  const s = okay(t('학생추가', { 목록: '03 다솜\n4, 라온' })).학생;
  assert.deepEqual(s.slice(2).map(x => [x.id, x.이름]), [['3', '다솜'], ['4', '라온']]);
});
test('순위: 다섯 명과 나만, 동점은 같은 순위', () => {
  const { a, t } = setup();
  okay(t('학생추가', { 목록: '3 다\n4 라\n5 마\n6 바\n7 사' }));
  okay(a('기록하기', { 종류: '완독', 책: 'X', 쪽수: 100 }));
  approveAll(t);
  const r = okay(a('상태')).순위.전체.책;
  assert.deepEqual(r, [{ 순위: 1, 이름: '가온', 값: 1, 나: true }]);
});
test('책탑 높이', () => {
  const w = towerOf([{ 책: 'a', 쪽수: '200' }, { 책: 'b', 쪽수: '' }]);
  assert.equal(w.cm, 2.4); assert.equal(w.다음.이름, '교실 책상');
});
