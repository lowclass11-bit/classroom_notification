// 체험판 예시 데이터. 이름, 도서관, 책 제목은 모두 지어낸 것이에요.
(function () {
  var now = new Date(), day = function (n) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  };
  var kids = ['가온', '나래', '다솜', '라온', '마루', '바다', '하람', '아라', '자람', '초롱'];
  var titles = ['고래를 기다리는 계절', '달빛 우체국', '오늘도 지각', '비밀의 온실', '바람을 접는 사람', '모래 위의 지도',
    '심야 라디오', '열두 번째 계단', '기계의 마음', '별을 세는 밤', '숲속 수리공', '거꾸로 시계', '푸른 행성의 기록', '작은 섬의 등대'];
  // 도서관은 실제 목록에서 골라요. 다녀간 기록만 예시예요.
  var regions = REGION_TEXT.split('\n'), rows = LIB_TEXT.split('\n').map(function (t) { return t.split('|'); });
  function lib(region, n) {
    var a = rows.filter(function (r) { return regions[r[4]] === region; }).sort(function (x, y) { return (x[1] > 1) - (y[1] > 1); }), r = a[(n || 0) % a.length];
    return { 도서관: r[0], 지역: region, 장소: '학교밖' };
  }
  var places = ['경남 창원시의창구', '부산 해운대구', '울산 남구', '경남 진주시', '부산 금정구', '경남 김해시', '울산 중구', '경남 통영시', '부산 사하구', '경남 창원시마산합포구'];
  function visit(who, back, region, n, books, photo, wait, proof) {
    var o = lib(region, n); o['종류'] = '도서관'; o['날짜'] = day(back); o['권수'] = books.length; o['책'] = books.join('\n'); o['사진'] = photo; Object.assign(o, proof); add(who, o, wait);
  }
  // 2-3반은 자세히, 다른 네 반은 영토 전쟁에 필요한 만큼만 만들어요. [반, 이름들, [지역, 정복한 사람 수]]
  var rivals = [['1-2', ['이든', '한결', '누리', '다온'], [['경남 김해시', 3], ['경남 창원시의창구', 4], ['경남 함안군', 2], ['경남 창녕군', 1], ['경남 창원시마산회원구', 2], ['경남 거제시', 1], ['경남 창원시성산구', 2]]],
    ['2-1', ['새론', '슬기', '지온', '가람'], [['부산 해운대구', 4], ['부산 수영구', 2], ['부산 남구', 2], ['부산 기장군', 1], ['부산 금정구', 3], ['부산 사하구', 2], ['부산 북구', 1]]],
    ['2-5', ['보람', '찬솔', '로운', '노을'], [['울산 남구', 4], ['울산 동구', 2], ['울산 북구', 1], ['경남 양산시', 2], ['울산 중구', 3], ['경남 밀양시', 1]]],
    ['3-4', ['해솔', '예솔', '아람', '단비'], [['경남 진주시', 4], ['경남 사천시', 2], ['경남 남해군', 1], ['경남 하동군', 1], ['부산 부산진구', 2], ['부산 영도구', 1], ['경남 통영시', 2]]]];
  function ID(n) { return n > 99 ? n : 20300 + n; }
  var db = { 학생: kids.map(function (n, i) { return { id: ID(i + 1), 이름: n, PIN: i === 6 ? '1234' : 1000 + i * 731, 사용: 'Y', 반: '2-3' }; }), 기록: [], 찜: [] };
  rivals.forEach(function (c) { c[1].forEach(function (n, i) { db['학생'].push({ id: rid(c[0], i), 이름: n, PIN: 3000 + i * 417, 사용: 'Y', 반: c[0] }); }); });
  function rid(c, i) { return +(c[0] + '0' + c[2] + '0' + (i + 1)); }
  db['보상'] = DEFAULT_REWARDS.map(function (r, i) { return { id: 'w' + i, 이름: r[0], 점수: r[1], 수량: i === 2 ? 3 : '', 사용: 'Y' }; });
  var store = memoryStore(db, { today: day(0), password: 'demo' });
  function add(who, r, wait) {
    var o = {}; TABLES['기록'].forEach(function (k) { o[k] = r[k] === undefined ? '' : r[k]; });
    o.id = store.newId(); o['학생'] = String(ID(who)); o['상태'] = '대기'; o['점수'] = 0; o['등록'] = o['날짜'];
    if (r['사진']) o['사진'] = store.savePhoto(r['사진']);
    store.insert('기록', o); if (!wait) approve(store, o.id); return o.id;
  }
  function picture(code) {
    var c = document.createElement('canvas'); c.width = 640; c.height = 420; var g = c.getContext('2d');
    g.fillStyle = '#57a7c7'; g.fillRect(0, 0, 640, 420); g.fillStyle = '#2b3a67'; g.fillRect(90, 110, 460, 310);
    g.fillStyle = '#ffd04a'; [130, 250, 370, 470].forEach(function (x) { g.fillRect(x, 200, 50, 90); });
    g.fillStyle = '#fff'; g.font = '700 36px sans-serif'; g.textAlign = 'center'; g.fillText('도서관', 320, 165);
    g.font = '20px sans-serif'; g.fillText('예시 사진', 320, 390); if (code) { g.fillStyle = '#fff'; g.fillRect(400, 300, 190, 90); g.fillStyle = '#17333a'; g.font = '700 48px sans-serif'; g.fillText(code, 495, 362); } return c.toDataURL('image/jpeg', .8);
  }
  kids.forEach(function (_, i) {
    for (var b = 0; b < [3, 5, 2, 4, 1, 3, 6, 2, 4, 1][i]; b++) {
      add(i + 1, { 종류: '완독', 날짜: day(20 - b * 3), 책: titles[(i * 3 + b) % 14], 쪽수: 96 + ((i * 53 + b * 87) % 330) });
    }
    if (i !== 6) for (var v = 0; v < 1 + i % 3; v++) visit(i + 1, 12 - i + v, places[(i + v * 3) % 10], i, titles.slice(i, i + 1 + i % 3));
  });
  add(7, { 종류: '도서관', 날짜: day(9), 도서관: '학교 도서관', 장소: '교내', 권수: 2, 책: '달빛 우체국\n오늘도 지각' });
  visit(7, 24, '경남 창원시성산구', 0, ['고래를 기다리는 계절']); visit(7, 20, '경남 창원시진해구', 0, ['달빛 우체국']); visit(7, 16, '부산 수영구', 0, []);
  visit(7, 11, '울산 울주군', 0, ['모래 위의 지도']); visit(7, 6, '경남 거제시', 0, []); visit(7, 1, '부산 영도구', 0, ['비밀의 온실', '작은 섬의 등대']);
  rivals.forEach(function (c, ci) { c[2].forEach(function (g, gi) { for (var i = 0; i < g[1]; i++) visit(rid(c[0], i), 14 - gi * 2 - i + ci % 2, g[0], i, titles.slice(gi, gi + 1 + i % 2)); });
    c[1].forEach(function (n, i) { add(rid(c[0], i), { 종류: '완독', 날짜: day(i + 1), 책: titles[(ci * 4 + i) % 14], 쪽수: 180 + i * 40 }); }); });
  var f = [[2, '달빛 우체국', 5, '편지가 하루 늦게 도착하는 이유를 알고 나서 앞부분을 다시 읽었어요. 두 번 읽으면 더 재미있어요.'],
    [4, '숲속 수리공', 4, '고장 난 물건마다 사연이 있는 연작 소설이에요. 한 편이 짧아서 시험 기간에도 하나씩 읽기 좋아요.'],
    [7, '비밀의 온실', 5, '누구를 위해 거짓말을 했는지가 마지막에 뒤집혀요. 선의의 거짓말이 괜찮은지 계속 생각하게 돼요.'],
    [9, '오늘도 지각', 4, '가볍게 웃다가 끝에서 멈칫하게 돼요. 얇아서 책을 오랜만에 읽는 친구에게 권하고 싶어요.']].map(function (x) {
    return add(x[0], { 종류: '감상', 날짜: day(2), 책: x[1], 별점: x[2], 글: x[3], 추천: 'Y' });
  });
  [[1, 0], [3, 0], [7, 0], [5, 1], [2, 2], [8, 2]].forEach(function (x) { store.insert('찜', { id: store.newId(), 학생: ID(x[0]), 기록: f[x[1]] }); });
  // 인증 예시: 다솜은 위치와 코드로 인증했고, 마루는 다솜의 사진을 다시 냈어요.
  var code = function (n) { return dayCode(find(store, '학생', ID(n)), day(0)); }, same = '3c5a'.repeat(16), shot = picture(code(3));
  visit(3, 0, '경남 밀양시', 0, ['푸른 행성의 기록', '거꾸로 시계'], shot, true, { 위치: 35, 코드: code(3), 지문: same });
  visit(5, 0, '경남 밀양시', 0, [], shot, true, { 코드: code(5), 지문: same });
  add(8, { 종류: '감상', 날짜: day(0), 책: '별을 세는 밤', 별점: 4, 글: '천문학자의 하루가 이렇게 지루하고 또 멋진 줄 몰랐어요. 진로를 고민하는 친구에게 추천해요.', 추천: 'Y' }, true);
  add(7, { 종류: '완독', 날짜: day(0), 책: '작은 섬의 등대', 쪽수: 212 }, true);
  store.insert('교환', { id: store.newId(), 학생: ID(2), 보상: 'w0', 이름: '책갈피 고르기', 점수: 50, 상태: '신청', 등록: day(0) });
  window.DEMO_API = function (a, t, p) { return Promise.resolve(JSON.parse(JSON.stringify(handle(store, a, t, p)))); };
})();
