// 체험판 예시 데이터. 이름, 도서관, 책 제목은 모두 지어낸 것이에요.
(function () {
  var now = new Date(), day = function (n) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  };
  var kids = ['가온', '나래', '다솜', '라온', '마루', '바다', '하람', '아라', '자람', '초롱'];
  var titles = ['고래가 사는 우물', '달빛 우체국', '오늘도 지각', '비밀의 온실', '바람을 접는 아이', '모래 위의 지도',
    '할머니의 라디오', '열두 번째 계단', '로봇 친구 삐삐', '별을 세는 밤', '숲속 수리공', '거꾸로 시계', '파란 자전거', '작은 섬의 등대'];
  // 도서관은 실제 목록에서 골라요. 다녀간 기록만 예시예요.
  var regions = REGION_TEXT.split('\n'), rows = LIB_TEXT.split('\n').map(function (t) { return t.split('|'); });
  function lib(region, n) {
    var a = rows.filter(function (r) { return regions[r[4]] === region && r[1] < 2; }), r = a[(n || 0) % a.length];
    return { 도서관: r[0], 지역: region, 장소: '학교밖' };
  }
  var places = ['서울 종로구', '경기 수원시팔달구', '강원 춘천시', '충남 공주시', '전남 순천시', '경북 안동시', '전북 전주시완산구', '부산 해운대구', '제주 제주시', '대전 유성구'];
  function visit(who, back, region, n, books, photo, wait) {
    var o = lib(region, n); o['종류'] = '도서관'; o['날짜'] = day(back); o['권수'] = books.length; o['책'] = books.join('\n'); o['사진'] = photo; add(who, o, wait);
  }
  var db = { 학생: kids.map(function (n, i) { return { id: i + 1, 이름: n, PIN: i === 6 ? '1234' : 1000 + i * 731, 사용: 'Y' }; }), 기록: [], 찜: [] };
  db['보상'] = DEFAULT_REWARDS.map(function (r, i) { return { id: 'w' + i, 이름: r[0], 점수: r[1], 수량: i === 2 ? 3 : '', 사용: 'Y' }; });
  var store = memoryStore(db, { today: day(0), password: 'demo' });
  function add(who, r, wait) {
    var o = {}; TABLES['기록'].forEach(function (k) { o[k] = r[k] === undefined ? '' : r[k]; });
    o.id = store.newId(); o['학생'] = String(who); o['상태'] = '대기'; o['점수'] = 0; o['등록'] = o['날짜'];
    if (r['사진']) o['사진'] = store.savePhoto(r['사진']);
    store.insert('기록', o); if (!wait) approve(store, o.id); return o.id;
  }
  function picture() {
    var c = document.createElement('canvas'); c.width = 640; c.height = 420; var g = c.getContext('2d');
    g.fillStyle = '#57a7c7'; g.fillRect(0, 0, 640, 420); g.fillStyle = '#2b3a67'; g.fillRect(90, 110, 460, 310);
    g.fillStyle = '#ffd04a'; [130, 250, 370, 470].forEach(function (x) { g.fillRect(x, 200, 50, 90); });
    g.fillStyle = '#fff'; g.font = '700 36px sans-serif'; g.textAlign = 'center'; g.fillText('도서관', 320, 165);
    g.font = '20px sans-serif'; g.fillText('예시 사진', 320, 390); return c.toDataURL('image/jpeg', .8);
  }
  kids.forEach(function (_, i) {
    for (var b = 0; b < [3, 5, 2, 4, 1, 3, 6, 2, 4, 1][i]; b++) {
      add(i + 1, { 종류: '완독', 날짜: day(20 - b * 3), 책: titles[(i * 3 + b) % 14], 쪽수: 96 + ((i * 53 + b * 87) % 330) });
    }
    if (i !== 6) for (var v = 0; v < 1 + i % 3; v++) visit(i + 1, 12 - i + v, places[(i + v * 3) % 10], i, titles.slice(i, i + 1 + i % 3));
  });
  add(7, { 종류: '도서관', 날짜: day(9), 도서관: '학교 도서관', 장소: '교내', 권수: 2, 책: '달빛 우체국\n오늘도 지각' });
  visit(7, 24, '서울 종로구', 1, ['고래가 사는 우물']); visit(7, 20, '경기 파주시', 0, ['달빛 우체국']); visit(7, 16, '전북 전주시완산구', 2, []);
  visit(7, 11, '부산 해운대구', 0, ['모래 위의 지도']); visit(7, 6, '제주 서귀포시', 1, []); visit(7, 1, '강원 강릉시', 0, ['비밀의 온실', '작은 섬의 등대']);
  var f = [[2, '달빛 우체국', 5, '편지가 하루 늦게 도착하는 이유를 알고 나서 앞부분을 다시 읽었어요. 두 번 읽으면 더 재미있어요.'],
    [4, '숲속 수리공', 4, '고장 난 물건마다 사연이 있어요. 짧은 이야기로 나뉘어서 자기 전에 하나씩 읽기 좋아요.'],
    [7, '비밀의 온실', 5, '주인공이 거짓말을 털어놓는 장면에서 저도 두근거렸어요. 식물을 좋아하면 꼭 읽어 보세요.'],
    [9, '오늘도 지각', 4, '웃긴데 마지막은 조금 찡해요. 책이 얇아서 금방 읽어요.']].map(function (x) {
    return add(x[0], { 종류: '감상', 날짜: day(2), 책: x[1], 별점: x[2], 글: x[3], 추천: 'Y' });
  });
  [[1, 0], [3, 0], [7, 0], [5, 1], [2, 2], [8, 2]].forEach(function (x) { store.insert('찜', { id: store.newId(), 학생: x[0], 기록: f[x[1]] }); });
  visit(3, 0, '경북 경주시', 0, ['파란 자전거', '거꾸로 시계'], picture(), true);
  add(8, { 종류: '감상', 날짜: day(0), 책: '별을 세는 밤', 별점: 4, 글: '밤하늘 그림이 정말 예뻐요. 동생에게도 읽어 줬어요.', 추천: 'Y' }, true);
  add(7, { 종류: '완독', 날짜: day(0), 책: '작은 섬의 등대', 쪽수: 212 }, true);
  store.insert('교환', { id: store.newId(), 학생: 2, 보상: 'w0', 이름: '책갈피 고르기', 점수: 50, 상태: '신청', 등록: day(0) });
  window.DEMO_API = function (a, t, p) { return Promise.resolve(JSON.parse(JSON.stringify(handle(store, a, t, p)))); };
})();
