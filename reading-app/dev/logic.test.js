// 실행: node --test reading-app/dev/
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const src = ['../Logic.gs', 'memory-store.js'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const { handle, memoryStore, towerOf } = new Function(src + ';return {handle, memoryStore, towerOf}')();
const JPG = 'data:image/jpeg;base64,AAAA';

function setup() {
  const store = memoryStore({
    학생: [{ id: '1', 이름: '가온', PIN: '0123', 사용: 'Y', 반: '2-3' }, { id: '2', 이름: '나래', PIN: '2222', 사용: 'Y', 반: '2-3' }],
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
  okay(a('기록하기', { 종류: '감상', 책: 'A', 별점: 5, 글: '가'.repeat(400), 추천: true }));
  okay(a('기록하기', { 종류: '감상', 책: 'B', 별점: 3, 글: '가'.repeat(399) }));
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
  assert.equal(t('학생추가', { 학년반: '2-3', 목록: '3 다솜\n엉뚱' }).ok, false);
  assert.equal(okay(t('상태')).학생.length, 2);
  assert.match(t('학생추가', { 목록: '3 다솜' }).error, /반/);
  const s = okay(t('학생추가', { 학년반: '2학년 3반', 목록: '03 다솜\n4, 라온\n11207\t마루' })).학생;
  assert.deepEqual(s.map(x => [x.id, x.이름, x.반]), [['11207', '마루', '1-12'], ['1', '가온', '2-3'], ['2', '나래', '2-3'], ['20303', '다솜', '2-3'], ['20304', '라온', '2-3']]);
});
test('순위: 다섯 명과 나만, 동점은 같은 순위', () => {
  const { a, t } = setup();
  okay(t('학생추가', { 학년반: '2-3', 목록: '3 다\n4 라\n5 마\n6 바\n7 사' }));
  okay(a('기록하기', { 종류: '완독', 책: 'X', 쪽수: 100 }));
  approveAll(t);
  const r = okay(a('상태')).순위['우리 반'].전체.책;
  assert.deepEqual(r, [{ 순위: 1, 이름: '가온', 반: '2-3', 값: 1, 나: true }]);
});
test('책탑 높이', () => {
  const w = towerOf([{ 책: 'a', 쪽수: '200' }, { 책: 'b', 쪽수: '' }]);
  assert.equal(w.cm, 2.4); assert.equal(w.다음.이름, '교실 책상');
});

function school() {
  const w = setup();
  w.store.db.학생.push({ id: '10101', 이름: '적1', PIN: '1111', 사용: 'Y', 반: '1-1' }, { id: '10102', 이름: '적2', PIN: '1112', 사용: 'Y', 반: '1-1' });
  const kid = (no, pin) => { const tok = handle(w.store, '로그인', null, { 번호: no, 비밀번호: pin }).token; return (a, p) => handle(w.store, a, tok, p); };
  return { ...w, x: kid('10101', '1111'), y: kid('10102', '1112') };
}
const go = (who, day, lib, area = '울산 남구') => okay(who('기록하기', visit({ 날짜: '2026-12-' + day, 도서관: lib, 지역: area, 책: '' })));
test('영토 전쟁: 동점이면 지키고, 넘으면 빼앗음', () => {
  const { a, b, x, y, t } = school();
  go(a, 10, 'L1'); go(x, 11, 'L1'); approveAll(t);
  let w = okay(a('상태')).전쟁;
  assert.equal(w.지역[0].주인, '2-3'); assert.deepEqual(w.지역[0].점수, { '2-3': 1, '1-1': 1 });
  go(x, 12, 'L1'); approveAll(t);
  assert.equal(okay(a('상태')).전쟁.지역[0].주인, '2-3', '같은 도서관을 또 가도 점수가 안 오름');
  go(y, 13, 'L1'); go(b, 14, 'L9', '__proto__'); approveAll(t);
  w = okay(a('상태')).전쟁;
  assert.equal(w.지역[0].주인, '1-1');
  assert.deepEqual(w.전황.find(l => l.전주인), { 날짜: '2026-12-13', 지역: '울산 남구', 반: '1-1', 전주인: '2-3' });
  assert.deepEqual(w.반.map(c => [c.반, c.영토, c.점수, c.순위]), [['1-1', 1, 2, 1], ['2-3', 1, 2, 1]]);
});
test('영토 전쟁: 새 시즌은 영토만 비우고 개인 점수는 그대로', () => {
  const { a, x, t, store } = school();
  go(a, 10, 'L1'); go(x, 25, 'L2', '부산 중구'); approveAll(t);
  okay(t('새시즌', {}));
  const s = okay(a('상태'));
  assert.equal(s.전쟁.시작, '2026-12-25'); assert.deepEqual(s.전쟁.지역.map(r => r.지역), ['부산 중구']);
  assert.equal(s.통계.점수, 50); assert.equal(a('새시즌', {}).ok, false);
  okay(t('새시즌', {})); assert.equal(store.db.설정.length, 1);
});
test('다른 반: 반 지도와 반 순위에는 안 섞이고, 전교 순위에는 나옴', () => {
  const { a, x, t } = school();
  go(x, 20, 'L5'); approveAll(t);
  const s = okay(a('상태'));
  assert.equal(s.우리반정복.length, 0); assert.equal(s.순위['우리 반'].전체.점수.length, 0);
  assert.equal(s.순위.전교.전체.점수[0].반, '1-1');
});
test('선생님이 반을 고르면 그 반 기록만 보임', () => {
  const { a, x, t } = school();
  go(a, 20, 'L1'); go(x, 20, 'L1');
  const s = okay(t('상태', { 반: '1-1' }));
  assert.deepEqual(s.대기.map(r => r.이름), ['적1']); assert.equal(s.학생.length, 2);
  assert.deepEqual(s.반목록, [{ 반: '1-1', 대기: 1 }, { 반: '2-3', 대기: 1 }]);
});
test('전교생 900명, 기록 1만 2천 건도 빠르게 계산', () => {
  const { store, a, t } = setup(), R = [];
  for (let i = 0; i < 900; i++) store.db.학생.push({ id: 'z' + i, 이름: 'n' + i, PIN: '1', 사용: 'Y', 반: (1 + i % 3) + '-' + (1 + i % 10) });
  for (let i = 0; i < 12000; i++) R.push({ id: 'r' + i, 학생: 'z' + i % 900, 종류: i % 3 ? '완독' : '도서관', 날짜: '2026-12-' + (10 + i % 15), 도서관: 'L' + i % 300, 지역: 'R' + i % 43, 장소: i % 3 ? '' : '학교밖', 권수: '1', 책: 'b' + i, 쪽수: '200', 상태: '승인', 점수: '20', 글: '', 등록: '', 지문: i % 3 ? '' : (i * 2654435761 % 4294967296).toString(16).padStart(8, '0').repeat(8) });
  for (let i = 0; i < 60; i++) R.push({ ...R[i * 3], id: 'w' + i, 상태: '대기', 날짜: '2026-12-25', 지문: (i * 40503 + 7).toString(16).padStart(8, 'a').repeat(8) });
  store.db.기록 = R;
  const t0 = Date.now(); const s = okay(a('상태')), t1 = Date.now(); const u = okay(t('상태')), t2 = Date.now();
  console.log(`학생 ${t1 - t0}ms ${JSON.stringify(s).length}자, 선생님 ${t2 - t1}ms ${JSON.stringify(u).length}자`);
  assert.ok(t2 - t0 < 3000); assert.equal(u.학생숨김, true);
});

const P1 = '3c5a'.repeat(16), P2 = '3c5b' + '3c5a'.repeat(15), P3 = 'c3a5'.repeat(16);
test('위치 인증: 오늘 가까이 있을 때만 인정하고 추가 점수', () => {
  const { a, t } = setup();
  const send = o => okay(a('기록하기', visit(o))).기록[0].위치;
  assert.equal(send({ 도서관: 'A', 위치: 42 }), '42'); assert.equal(send({ 도서관: 'B', 위치: 501 }), ''); assert.equal(send({ 도서관: 'C', 위치: '-1' }), '');
  assert.equal(send({ 도서관: 'D', 위치: 42, 날짜: '2026-12-24' }), ''); assert.equal(send({ 도서관: 'E' }), '');
  const pts = Object.fromEntries(okay(t('상태')).대기.map(r => [r.도서관, r.점수])); assert.equal(pts.A - pts.E, 10);
});
test('오늘의 코드: 사람과 날짜마다 다르고, 선생님 화면에 그날 코드가 나옴', () => {
  const { a, b, t } = setup(), c = okay(a('상태')).인증코드;
  assert.match(c, /^[A-HJ-NP-Z2-9]{4}$/); assert.notEqual(c, okay(b('상태')).인증코드);
  okay(a('기록하기', visit({ 코드: 'ZZZZ' }))); okay(a('기록하기', visit({ 날짜: '2026-12-24' })));
  const w = okay(t('상태')).대기; assert.equal(w[0].코드, c); assert.notEqual(w[1].코드, c);
});
test('같은 사진: 다른 반 친구 사진을 다시 내면 알려 줌', () => {
  const { a, b, t } = setup();
  okay(a('기록하기', visit({ 지문: P1 }))); okay(b('기록하기', visit({ 지문: P2 }))); okay(b('기록하기', visit({ 도서관: 'Z', 지문: P3 }))); okay(b('기록하기', visit({ 도서관: 'Y', 지문: '<b>' })));
  const w = okay(t('상태')).대기; assert.equal(w[1].같은사진.이름, '가온'); assert.equal(w[2].같은사진, undefined); assert.equal(w[3].지문, '');
});
