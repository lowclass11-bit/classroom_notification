// ===== 도서관 여권: 규칙과 점수 계산 =====
// 시트를 직접 만지지 않아요. 저장은 store가 맡아서, 체험판과 테스트도 이 파일을 그대로 써요.

var TABLES = {
  학생: ['id', '이름', 'PIN', '사용', '반'],
  기록: ['id', '학생', '종류', '날짜', '도서관', '장소', '권수', '책', '저자', '쪽수', '별점',
    '글', '추천', '사진', '상태', '점수', '선생님말', '등록', '지역', '위치', '코드', '지문'],
  찜: ['id', '학생', '기록'],
  보상: ['id', '이름', '점수', '수량', '사용'],
  교환: ['id', '학생', '보상', '이름', '점수', '상태', '등록'],
  설정: ['id', '값', '설명']
};

var DEFAULT_SETTINGS = [
  ['학교밖방문', 30, '학교 밖 도서관에 다녀오면'],
  ['새도서관', 20, '처음 가 본 학교 밖 도서관이면 추가로'],
  ['위치인증', 10, '도서관에서 위치 인증을 하면 추가로'],
  ['교내방문', 5, '학교 도서관에 다녀오면'],
  ['대출', 5, '빌린 책 한 권마다'],
  ['대출최대권수', 5, '한 번에 점수를 주는 최대 권수'],
  ['완독', 20, '책 한 권을 다 읽으면'],
  ['한줄평', 10, '짧은 평을 쓰면'],
  ['감상문', 30, '긴 감상문을 쓰면'],
  ['감상문글자수', 400, '이 글자 수부터 감상문으로 쳐요'],
  ['추천', 5, '감상에 추천을 붙이면 추가로']
];

var DEFAULT_REWARDS = [
  ['책갈피 고르기', 50, ''],
  ['자리 하루 바꾸기', 100, ''],
  ['학급문고에 넣을 책 고르기', 200, '']
];

var LANDMARKS = [
  ['교실 책상', 70], ['교실 문', 210], ['농구 골대', 305], ['기린', 500],
  ['4층 학교 건물', 1400], ['부산타워', 12000], ['해운대 엘시티', 41160], ['롯데월드타워', 55500]
];

var SCHOOL_LIBRARY = '학교 도서관';

function fail(msg) { var e = new Error(msg); e.user = true; throw e; }
function str(v, max) { return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 100); }
function int(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }
function squash(s) { return String(s).replace(/\s+/g, '').toLowerCase(); }
function studentNo(v) { return str(v, 10).replace(/^0+(?=.)/, ''); }
function pin4(v) { return ('0000' + str(v, 4)).slice(-4); }
/** "2-3", "2학년 3반" → "2-3" */
function className(v) { var m = str(v, 20).match(/(\d)\D+(\d{1,2})/); return m ? m[1] + '-' + int(m[2]) : ''; }
/** 학번에서 반을 읽어요. 20315 → 2-3, 2315 → 2-3 */
function classOf(id) {
  var m = String(id).match(/^(\d)(\d{1,2})(\d{2})$/);
  return m ? m[1] + '-' + int(m[2]) : '';
}
function classSort(a, b) {
  var x = a.split('-'), y = b.split('-');
  return int(x[0]) - int(y[0]) || int(x[1]) - int(y[1]);
}
function groupBy(rows, key) {
  var m = {};
  rows.forEach(function (r) { (m[r[key]] = m[r[key]] || []).push(r); });
  return m;
}
function newPin() { return ('0000' + Math.floor(Math.random() * 10000)).slice(-4); }

function getSettings(store) {
  var s = {};
  DEFAULT_SETTINGS.forEach(function (d) { s[d[0]] = d[1]; });
  store.read('설정').forEach(function (r) {
    if (s[r.id] !== undefined && /^\d+$/.test(str(r['값']))) s[r.id] = int(r['값']);
  });
  return s;
}

/** 같은 이름의 도서관이 여러 곳에 있어서 지역까지 붙여 구분해요. */
function libKey(r) { return squash(r['도서관']) + '|' + squash(r['지역']); }

// ---------- 다녀온 것을 확인하는 장치 ----------
/** 학생마다 날마다 바뀌는 네 글자. 종이에 써서 사진에 함께 찍어요. 헷갈리는 글자(0, O, 1, I)는 쓰지 않아요. */
function dayCode(me, date) {
  var h = 2166136261, t = me.id + '|' + pin4(me['PIN']) + '|' + date, out = '', abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (var i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = (h ^ (h >>> 13)) >>> 0;
  for (i = 0; i < 4; i++) { out += abc[h % 32]; h = Math.floor(h / 32); }
  return out;
}
var BITS = {};
'0123456789abcdef'.split('').forEach(function (a, i) { BITS[a] = i; });
/** 사진 지문 두 개가 거의 같은지. 크기를 줄이거나 조금 잘라 낸 사진도 알아봐요(256칸 가운데 40칸까지). */
function samePhoto(a, b) {
  var diff = 0;
  for (var i = 0; i < 64; i++) {
    for (var x = BITS[a[i]] ^ BITS[b[i]]; x; x &= x - 1) diff++;
    if (diff > 40) return false;
  }
  return true;
}
function isPrint(v) { return /^[0-9a-f]{64}$/.test(v || ''); }

function isReport(r, s) { return r['글'].length >= s['감상문글자수']; }

/** 기록 한 건의 점수. others는 같은 학생의 이미 승인된 다른 기록이에요. */
function scoreOf(r, others, s) {
  if (r['종류'] === '도서관') {
    var p = Math.min(int(r['권수']), s['대출최대권수']) * s['대출'];
    if (r['장소'] !== '학교밖') return p + s['교내방문'];
    var been = others.some(function (o) {
      return o['종류'] === '도서관' && libKey(o) === libKey(r);
    });
    return p + s['학교밖방문'] + (String(r['위치'] || '') !== '' ? s['위치인증'] : 0) + (been ? 0 : s['새도서관']);
  }
  if (r['종류'] === '완독') return s['완독'];
  return (isReport(r, s) ? s['감상문'] : s['한줄평']) + (r['추천'] === 'Y' ? s['추천'] : 0);
}

function statsOf(records, s) {
  var libs = {}, regions = {}, o = { 점수: 0, 책: 0, 도서관: 0, 학교밖: 0, 지역: 0, 대출: 0, 감상: 0, 감상문: 0, 추천: 0 };
  records.forEach(function (r) {
    o['점수'] += int(r['점수']);
    if (r['종류'] === '완독') o['책']++;
    if (r['종류'] === '도서관') {
      o['대출'] += int(r['권수']);
      var k = libKey(r), g = squash(r['지역']);
      if (g && !regions[g]) { regions[g] = 1; o['지역']++; }
      if (!libs[k]) { libs[k] = 1; o['도서관']++; if (r['장소'] === '학교밖') o['학교밖']++; }
    }
    if (r['종류'] === '감상') {
      o['감상']++;
      if (isReport(r, s)) o['감상문']++;
      if (r['추천'] === 'Y') o['추천']++;
    }
  });
  return o;
}

function badgesOf(t) {
  return [
    ['첫 도장', '도서관 한 곳에 다녀오기', t['도서관'], 1],
    ['교문 밖으로', '학교 밖 도서관 한 곳 가기', t['학교밖'], 1],
    ['도서관 탐험가', '학교 밖 도서관 세 곳 가기', t['학교밖'], 3],
    ['책 나르는 사람', '책 열 권 빌리기', t['대출'], 10],
    ['첫 완독', '책 한 권 다 읽기', t['책'], 1],
    ['열 권 돌파', '책 열 권 다 읽기', t['책'], 10],
    ['글쓴이', '감상문 세 편 쓰기', t['감상문'], 3],
    ['추천왕', '책 다섯 권 추천하기', t['추천'], 5]
  ].map(function (b) { return { 이름: b[0], 설명: b[1], 지금: Math.min(b[2], b[3]), 목표: b[3] }; });
}

/** 책 두께(mm). 종이 한 장(두 쪽)을 0.1mm, 표지를 3mm로 어림해요. */
function thickness(pages) { return 3 + (int(pages) || 150) * 0.05; }

function towerOf(finished) {
  var mm = 0;
  finished.forEach(function (r) { mm += thickness(r['쪽수']); });
  var cm = Math.round(mm) / 10, next = null, passed = null;
  LANDMARKS.forEach(function (l) {
    if (cm >= l[1]) passed = l[0]; else if (!next) next = { 이름: l[0], cm: l[1] };
  });
  return {
    cm: cm, 권수: finished.length, 다음: next, 지난: passed,
    책: finished.slice(-14).map(function (r) { return { 책: r['책'], 쪽수: int(r['쪽수']) }; })
  };
}

var RANK_KEYS = ['점수', '학교밖', '책', '대출', '감상'];

function ranksOf(students, byStudent, s, meId, month) {
  var by = students.map(function (st) {
    var rows = byStudent[st.id] || [];
    if (month) rows = rows.filter(function (r) { return r['날짜'].slice(0, 7) === month; });
    return { id: st.id, 이름: st['이름'], 반: st['반'], t: statsOf(rows, s) };
  });
  var out = {};
  RANK_KEYS.forEach(function (k) {
    var rows = by.filter(function (b) { return b.t[k] > 0; })
      .sort(function (a, b) { return b.t[k] - a.t[k]; });
    var place = 0;
    // 아래 순위는 공개하지 않아요. 앞의 다섯 명과 내 자리만 보내요.
    out[k] = rows.map(function (b, i) {
      if (!i || b.t[k] < rows[i - 1].t[k]) place = i + 1;
      return { 순위: place, 이름: b['이름'], 반: b['반'], 값: b.t[k], 나: b.id === meId };
    }).filter(function (x, i) { return i < 5 || x['나']; });
  });
  return out;
}

/**
 * 반별 영토 전쟁. 학생 한 명이 도서관 한 곳을 정복하면 그 지역의 우리 반 점수가 1점 올라요.
 * 날짜순으로 다시 셈해서, 주인 반의 점수를 넘는 순간 주인이 바뀌어요. 동점이면 먼저 차지한 반이 지켜요.
 */
function warOf(students, approved, start) {
  var cls = {}, size = {}, seen = {}, regions = {}, log = [];
  students.forEach(function (x) {
    if (!x['반']) return;
    cls[x.id] = x['반']; size[x['반']] = (size[x['반']] || 0) + 1;
  });
  approved.filter(function (r) {
    return r['장소'] === '학교밖' && r['지역'] && cls[r['학생']] && (!start || r['날짜'] >= start);
  }).sort(function (a, b) {
    var x = a['날짜'] + a['등록'], y = b['날짜'] + b['등록'];
    return x < y ? -1 : x > y ? 1 : 0;
  }).forEach(function (r) {
    var once = r['학생'] + '|' + libKey(r), k = 'r:' + squash(r['지역']), c = cls[r['학생']];
    if (seen[once]) return;
    seen[once] = 1;
    var g = regions[k] = regions[k] || { 지역: r['지역'], 주인: '', 점수: {} };
    g['점수'][c] = (g['점수'][c] || 0) + 1;
    if (c !== g['주인'] && g['점수'][c] > (g['점수'][g['주인']] || 0)) {
      log.push({ 날짜: r['날짜'], 지역: g['지역'], 반: c, 전주인: g['주인'] });
      g['주인'] = c;
    }
  });
  var list = Object.keys(regions).map(function (k) { return regions[k]; });
  var table = Object.keys(size).sort(classSort).map(function (c) {
    var o = { 반: c, 명수: size[c], 영토: 0, 점수: 0 };
    list.forEach(function (g) { if (g['주인'] === c) o['영토']++; o['점수'] += g['점수'][c] || 0; });
    return o;
  });
  table.forEach(function (a) {
    a['순위'] = 1 + table.filter(function (b) {
      return b['영토'] > a['영토'] || (b['영토'] === a['영토'] && b['점수'] > a['점수']);
    }).length;
  });
  table.sort(function (a, b) { return a['순위'] - b['순위']; });
  return { 시작: start || '', 지역: list, 반: table, 전황: log.slice(-15).reverse() };
}

function seasonStart(store) {
  var r = store.read('설정').filter(function (x) { return x.id === '시즌시작'; })[0];
  return r && /^\d{4}-\d{2}-\d{2}$/.test(r['값']) ? r['값'] : '';
}

function live(exchanges) { return exchanges.filter(function (x) { return x['상태'] !== '거절'; }); }

function rewardsOf(store) {
  var used = live(store.read('교환'));
  return store.read('보상').filter(function (r) { return r['사용'] !== 'N'; }).map(function (r) {
    var n = used.filter(function (x) { return x['보상'] === r.id; }).length;
    return {
      id: r.id, 이름: r['이름'], 점수: int(r['점수']),
      남음: r['수량'] === '' ? null : Math.max(0, int(r['수량']) - n)
    };
  });
}

function byStatus(store, st) {
  return store.read('기록').filter(function (r) { return r['상태'] === st; });
}

function balanceOf(store, id) {
  var earned = 0, spent = 0;
  byStatus(store, '승인').forEach(function (r) { if (r['학생'] === id) earned += int(r['점수']); });
  live(store.read('교환')).forEach(function (x) { if (x['학생'] === id) spent += int(x['점수']); });
  return earned - spent;
}

function studentState(store, me) {
  var s = getSettings(store), today = store.today();
  var students = store.read('학생').filter(function (x) { return x['사용'] !== 'N'; });
  var active = {}, klass = {};
  students.forEach(function (x) { active[x.id] = x; if (x['반'] === me['반']) klass[x.id] = 1; });
  var classmates = students.filter(function (x) { return klass[x.id]; });
  var approved = byStatus(store, '승인').filter(function (r) { return active[r['학생']]; });
  var ours = approved.filter(function (r) { return klass[r['학생']]; }), byStudent = groupBy(approved, '학생');
  var mine = store.read('기록').filter(function (r) { return r['학생'] === me.id; });
  var stats = statsOf(mine.filter(function (r) { return r['상태'] === '승인'; }), s);
  var likes = store.read('찜'), libs = {};
  // 우리 반 지도에는 누가 갔는지 빼고 몇 명이 갔는지만 보내요.
  ours.forEach(function (r) {
    if (r['장소'] !== '학교밖') return;
    var k = libKey(r);
    if (!libs[k]) libs[k] = { 도서관: r['도서관'], 지역: r['지역'], who: {} };
    libs[k].who[r['학생']] = 1;
  });
  return {
    역할: '학생', today: today, 설정: s, 나: { id: me.id, 이름: me['이름'], 반: me['반'] },
    인증코드: dayCode(me, today),
    통계: stats, 쓸점수: Math.max(0, balanceOf(store, me.id)), 배지: badgesOf(stats),
    기록: mine.slice().reverse(),
    탑: towerOf(ours.filter(function (r) { return r['종류'] === '완독'; })),
    순위: {
      '우리 반': { 이번달: ranksOf(classmates, byStudent, s, me.id, today.slice(0, 7)), 전체: ranksOf(classmates, byStudent, s, me.id) },
      전교: { 이번달: ranksOf(students, byStudent, s, me.id, today.slice(0, 7)), 전체: ranksOf(students, byStudent, s, me.id) }
    },
    전쟁: warOf(students, approved, seasonStart(store)),
    추천: approved.filter(function (r) {
      return r['종류'] === '감상' && r['추천'] === 'Y';
    }).slice(-60).reverse().map(function (r) {
      var l = likes.filter(function (x) { return x['기록'] === r.id; });
      return {
        id: r.id, 책: r['책'], 저자: r['저자'], 별점: int(r['별점']), 글: r['글'],
        이름: active[r['학생']]['이름'], 반: active[r['학생']]['반'], 내글: r['학생'] === me.id, 찜: l.length,
        내찜: l.some(function (x) { return x['학생'] === me.id; })
      };
    }),
    보상: rewardsOf(store),
    교환: store.read('교환').filter(function (x) { return x['학생'] === me.id; }).reverse(),
    우리반정복: Object.keys(libs).map(function (k) {
      return { 도서관: libs[k]['도서관'], 지역: libs[k]['지역'], 명수: Object.keys(libs[k].who).length };
    })
  };
}

/** 반을 고르면 그 반의 학생, 기록, 신청만 보내요. '전체'면 모두 보내되 많으면 학생 목록은 빼요. */
function teacherState(store, pick) {
  var s = getSettings(store), names = {}, klass = {}, wait = {};
  var everyone = store.read('학생').slice().sort(function (a, b) { return classSort(a['반'], b['반']) || int(a.id) - int(b.id); });
  everyone.forEach(function (x) { names[x.id] = x['이름']; klass[x.id] = x['반']; });
  var classes = Object.keys(groupBy(everyone, '반')).sort(classSort);
  if (classes.indexOf(pick) < 0) pick = '전체';
  function mine(id) { return pick === '전체' || klass[id] === pick; }
  byStatus(store, '대기').forEach(function (r) { var c = klass[r['학생']] || ''; wait[c] = (wait[c] || 0) + 1; });
  var all = store.read('기록').filter(function (r) { return mine(r['학생']); });
  var approved = all.filter(function (r) { return r['상태'] === '승인'; }), byStudent = groupBy(approved, '학생');
  var active = everyone.filter(function (x) { return x['사용'] !== 'N'; }), hide = pick === '전체' && everyone.length > 60;
  var spent = {};
  live(store.read('교환')).forEach(function (x) { spent[x['학생']] = (spent[x['학생']] || 0) + int(x['점수']); });
  var students = (hide ? [] : everyone).filter(function (x) { return mine(x.id); }).map(function (x) {
    var t = statsOf(byStudent[x.id] || [], s);
    return {
      id: x.id, 이름: x['이름'], PIN: pin4(x['PIN']), 사용: x['사용'] !== 'N',
      통계: t, 반: x['반'],
      쓸점수: t['점수'] - (spent[x.id] || 0)
    };
  });
  var prints = store.read('기록').filter(function (r) { return isPrint(r['지문']); });
  function view(r) {
    var o = {};
    TABLES['기록'].forEach(function (k) { o[k] = r[k]; });
    o['이름'] = names[r['학생']] || r['학생']; o['반'] = klass[r['학생']] || '';
    if (r['상태'] === '대기') {
      o['점수'] = scoreOf(r, byStudent[r['학생']] || [], s);
      var twin = isPrint(r['지문']) && prints.filter(function (x) { return x.id !== r.id && samePhoto(x['지문'], r['지문']); })[0];
      if (twin) o['같은사진'] = { 이름: names[twin['학생']] || twin['학생'], 반: klass[twin['학생']] || '', 날짜: twin['날짜'], 도서관: twin['도서관'] };
    }
    return o;
  }
  var waiting = all.filter(function (r) { return r['상태'] === '대기'; });
  return {
    역할: '선생님', today: store.today(), 설정: s, 고른반: pick, 학생수: active.length, 학생숨김: hide,
    반목록: classes.map(function (c) { return { 반: c, 대기: wait[c] || 0 }; }), 대기수: waiting.length,
    전쟁: warOf(active, byStatus(store, '승인'), seasonStart(store)),
    설정설명: DEFAULT_SETTINGS.map(function (d) { return { id: d[0], 설명: d[2] }; }),
    대기: waiting.slice(0, 50).map(view),
    처리: all.filter(function (r) { return r['상태'] !== '대기'; }).slice(-30).reverse().map(view),
    학생: students, 보상: rewardsOf(store),
    교환: store.read('교환').filter(function (x) { return mine(x['학생']); }).slice(-200).reverse().map(function (x) {
      return { id: x.id, 이름: names[x['학생']] || x['학생'], 반: klass[x['학생']] || '', 보상: x['이름'], 점수: int(x['점수']), 상태: x['상태'] };
    })
  };
}

/** 학생이 보낸 값을 검사해서 저장할 기록으로 바꿔요. */
function cleanRecord(p, meId, store) {
  var today = store.today(), s = getSettings(store);
  var r = {};
  TABLES['기록'].forEach(function (k) { r[k] = ''; });
  r['학생'] = meId; r['종류'] = str(p['종류']); r['날짜'] = str(p['날짜'] || today);
  r['상태'] = '대기'; r['점수'] = 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r['날짜'])) fail('날짜를 골라 주세요.');
  if (r['날짜'] > today) fail('아직 오지 않은 날짜예요.');
  // 혼자 쓰기(store.solo)에서는 오래전 기록도 넣을 수 있고, 사진이 없어도 돼요.
  if (!store.solo && (Date.parse(today) - Date.parse(r['날짜'])) / 864e5 > 30) fail('30일 안에 한 일만 기록할 수 있어요.');
  var mine = store.read('기록').filter(function (x) {
    return x['학생'] === meId && x['상태'] !== '반려' && x['종류'] === r['종류'];
  });
  function sameBook(x) { return squash(x['책']) === squash(r['책']); }

  if (r['종류'] === '도서관') {
    r['장소'] = p['장소'] === '학교밖' ? '학교밖' : '교내';
    r['도서관'] = r['장소'] === '교내' ? SCHOOL_LIBRARY : str(p['도서관'], 60);
    r['지역'] = r['장소'] === '교내' ? '' : str(p['지역'], 30);
    if (!r['도서관']) fail('지도나 검색에서 도서관을 골라 주세요.');
    if (r['장소'] === '학교밖' && !p['사진'] && !store.solo) fail('학교 밖 도서관은 사진이 필요해요.');
    var books = String(p['책'] || '').split('\n').map(function (b) { return str(b, 80); })
      .filter(String).slice(0, 20);
    r['책'] = books.join('\n'); r['권수'] = books.length;
    if (r['장소'] === '학교밖' && !store.solo) {
      // 위치는 도서관에 있는 그날에만 인정해요. 좌표는 받지 않고, 도서관까지의 거리(m)만 남겨요.
      if (r['날짜'] === today && /^\d{1,3}$/.test(str(p['위치'], 9)) && int(p['위치']) <= 500) r['위치'] = int(p['위치']);
      r['코드'] = dayCode(find(store, '학생', meId), r['날짜']);
    }
    if (p['사진'] && isPrint(p['지문'])) r['지문'] = p['지문'];
    if (mine.some(function (x) {
      return x['날짜'] === r['날짜'] && libKey(x) === libKey(r);
    })) fail('그날 그 도서관은 이미 기록했어요.');
    return r;
  }
  if (r['종류'] !== '완독' && r['종류'] !== '감상') fail('알 수 없는 기록이에요.');
  r['책'] = str(p['책'], 80).replace(/\s+/g, ' ');
  r['저자'] = str(p['저자'], 60);
  if (!r['책']) fail('책 제목을 적어 주세요.');
  if (r['종류'] === '완독') {
    r['쪽수'] = int(p['쪽수']);
    if (r['쪽수'] < 1 || r['쪽수'] > 3000) fail('쪽수를 1에서 3000 사이로 적어 주세요.');
    if (mine.some(sameBook)) fail('이미 다 읽었다고 기록한 책이에요.');
    return r;
  }
  r['글'] = str(p['글'], 5000);
  r['별점'] = int(p['별점']);
  r['추천'] = p['추천'] ? 'Y' : '';
  if (r['별점'] < 1 || r['별점'] > 5) fail('별점을 골라 주세요.');
  if (r['글'].length < 10) fail('열 글자 넘게 적어 주세요.');
  if (mine.some(sameBook)) fail('이 책의 감상은 이미 썼어요.');
  return r;
}

function find(store, table, id) {
  var r = store.read(table).filter(function (x) { return x.id === String(id); })[0];
  if (!r) fail('찾을 수 없어요. 새로고침해 주세요.');
  return r;
}

var STUDENT_ACTIONS = {
  상태: function () {},
  기록하기: function (store, me, p) {
    var r = cleanRecord(p, me.id, store);
    if (p['사진']) {
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p['사진']) || p['사진'].length > 2e6) {
        fail('사진을 읽을 수 없어요. 다른 사진을 골라 주세요.');
      }
      r['사진'] = store.savePhoto(p['사진']);
    }
    r.id = store.newId(); r['등록'] = store.now();
    store.insert('기록', r);
  },
  기록지우기: function (store, me, p) {
    var r = find(store, '기록', p.id);
    if (r['학생'] !== me.id) fail('내 기록만 지울 수 있어요.');
    if (r['상태'] === '승인') fail('승인된 기록은 지울 수 없어요.');
    if (r['사진']) store.removePhoto(r['사진']);
    store.remove('기록', r.id);
  },
  찜하기: function (store, me, p) {
    var r = find(store, '기록', p.id);
    if (r['상태'] !== '승인' || r['추천'] !== 'Y') fail('추천 글이 아니에요.');
    if (r['학생'] === me.id) fail('내가 쓴 글이에요.');
    var old = store.read('찜').filter(function (x) { return x['기록'] === r.id && x['학생'] === me.id; })[0];
    if (old) store.remove('찜', old.id);
    else store.insert('찜', { id: store.newId(), 학생: me.id, 기록: r.id });
  },
  교환하기: function (store, me, p) {
    var w = rewardsOf(store).filter(function (x) { return x.id === String(p.id); })[0];
    if (!w) fail('지금은 고를 수 없는 보상이에요.');
    if (w['남음'] === 0) fail('남은 수량이 없어요.');
    if (balanceOf(store, me.id) < w['점수']) fail('점수가 아직 모자라요.');
    store.insert('교환', {
      id: store.newId(), 학생: me.id, 보상: w.id, 이름: w['이름'], 점수: w['점수'],
      상태: '신청', 등록: store.now()
    });
  }
};

function approve(store, id) {
  var r = find(store, '기록', id);
  if (r['상태'] !== '대기') return;
  var others = byStatus(store, '승인').filter(function (o) { return o['학생'] === r['학생']; });
  store.update('기록', r.id, { 상태: '승인', 점수: scoreOf(r, others, getSettings(store)), 선생님말: '' });
}

var TEACHER_ACTIONS = {
  상태: function () {},
  승인: function (store, p) {
    if (!Array.isArray(p.ids)) fail('승인할 기록이 없어요.');
    p.ids.forEach(function (id) { approve(store, id); });
  },
  반려: function (store, p) {
    var r = find(store, '기록', p.id);
    if (r['상태'] !== '대기') fail('이미 처리한 기록이에요.');
    store.update('기록', r.id, { 상태: '반려', 점수: 0, 선생님말: str(p['말'], 200) });
  },
  되돌리기: function (store, p) {
    store.update('기록', find(store, '기록', p.id).id, { 상태: '대기', 점수: 0, 선생님말: '' });
  },
  학생추가: function (store, p) {
    var have = {}, add = [], given = className(p['학년반']);
    if (str(p['학년반']) && !given) fail('반을 "2-3"처럼 적어 주세요.');
    store.read('학생').forEach(function (x) { have[x.id] = 1; });
    String(p['목록'] || '').split('\n').forEach(function (line) {
      if (!line.trim()) return;
      var m = line.trim().match(/^(\d{1,5})[\s,.]+(.+)$/), bad = '"' + line.trim().slice(0, 20) + '" 줄을 ';
      if (!m) fail(bad + '"20315 이름"처럼 적어 주세요.');
      var id = studentNo(m[1]), c = classOf(id);
      if (!c) {
        if (!given || id.length > 2) fail(bad + '학번으로 적거나, 위에 반을 적어 주세요.');
        var g = given.split('-');
        id = g[0] + ('0' + g[1]).slice(-2) + ('0' + id).slice(-2); c = given;
      }
      if (have[id]) fail(id + '번은 이미 있어요.');
      have[id] = 1;
      add.push({ id: id, 이름: str(m[2], 20), PIN: newPin(), 사용: 'Y', 반: c });
    });
    if (!add.length) fail('추가할 학생을 적어 주세요.');
    store.insertMany('학생', add);
  },
  새시즌: function (store) {
    var row = { 값: store.today(), 설명: '영토 전쟁은 이 날짜부터 셈해요' };
    if (store.read('설정').some(function (r) { return r.id === '시즌시작'; })) store.update('설정', '시즌시작', row);
    else store.insert('설정', { id: '시즌시작', 값: row['값'], 설명: row['설명'] });
  },
  PIN바꾸기: function (store, p) { store.update('학생', find(store, '학생', p.id).id, { PIN: newPin() }); },
  학생사용: function (store, p) {
    var x = find(store, '학생', p.id);
    store.update('학생', x.id, { 사용: x['사용'] === 'N' ? 'Y' : 'N' });
  },
  보상추가: function (store, p) {
    var name = str(p['이름'], 40), pt = int(p['점수']), q = str(p['수량'], 5);
    if (!name || pt < 1) fail('보상 이름과 점수를 적어 주세요.');
    if (q && !/^\d+$/.test(q)) fail('수량은 숫자로 적어 주세요.');
    store.insert('보상', { id: store.newId(), 이름: name, 점수: pt, 수량: q, 사용: 'Y' });
  },
  보상빼기: function (store, p) { store.update('보상', find(store, '보상', p.id).id, { 사용: 'N' }); },
  교환처리: function (store, p) {
    var x = find(store, '교환', p.id);
    if (x['상태'] !== '신청') fail('이미 처리한 신청이에요.');
    store.update('교환', x.id, { 상태: p['지급'] ? '지급' : '거절' });
  },
  설정저장: function (store, p) {
    var rows = store.read('설정'), vals = p['값'] || {};
    DEFAULT_SETTINGS.forEach(function (d) {
      if (vals[d[0]] === undefined) return;
      if (!/^\d{1,4}$/.test(str(vals[d[0]], 9))) fail('점수는 0에서 9999 사이 숫자로 적어 주세요.');
    });
    DEFAULT_SETTINGS.forEach(function (d) {
      if (vals[d[0]] === undefined) return;
      var v = int(vals[d[0]]);
      if (rows.some(function (r) { return r.id === d[0]; })) store.update('설정', d[0], { 값: v });
      else store.insert('설정', { id: d[0], 값: v, 설명: d[2] });
    });
  }
};

function login(store, p) {
  var teacher = p['역할'] === '선생님';
  var id = teacher ? 'T' : studentNo(p['번호']);
  var key = 'fail:' + id, fails = int(store.getCache(key));
  if (fails >= (teacher ? 10 : 5)) fail('여러 번 틀렸어요. 5분 뒤에 다시 해 주세요.');
  var ok, secret;
  if (teacher) {
    secret = store.teacherPassword();
    if (!secret) fail('Code.gs의 TEACHER_PASSWORD를 먼저 정해 주세요.');
    ok = String(p['비밀번호']) === secret;
  } else {
    var st = store.read('학생').filter(function (x) { return x.id === id && x['사용'] !== 'N'; })[0];
    secret = st && pin4(st['PIN']);
    ok = !!st && str(p['비밀번호'], 9) === secret;
  }
  if (!ok) {
    store.setCache(key, String(fails + 1), 300);
    fail(teacher ? '비밀번호가 맞지 않아요.' : '학번이나 PIN이 맞지 않아요.');
  }
  var token = store.newId() + store.newId();
  store.setCache('token:' + token, JSON.stringify({ t: teacher, id: id, k: secret }), 21600);
  return token;
}

/** 모든 요청이 들어오는 문. 항상 { ok, ... } 모양으로 답해요. */
function handle(store, action, token, p) {
  p = p || {};
  try {
    if (action === '로그인') { token = login(store, p); action = '상태'; }
    var raw = token && store.getCache('token:' + token);
    if (!raw) return { ok: false, 만료: true, error: '다시 로그인해 주세요.' };
    var who = JSON.parse(raw), me = null;
    if (who.t) {
      if (who.k !== store.teacherPassword()) return { ok: false, 만료: true, error: '다시 로그인해 주세요.' };
    } else {
      me = store.read('학생').filter(function (x) { return x.id === who.id && x['사용'] !== 'N'; })[0];
      if (!me || pin4(me['PIN']) !== who.k) return { ok: false, 만료: true, error: '다시 로그인해 주세요.' };
    }
    if (action === '사진') {
      var r = find(store, '기록', p.id);
      if (!r['사진'] || (me && r['학생'] !== me.id)) fail('볼 수 없는 사진이에요.');
      return { ok: true, 사진: store.readPhoto(r['사진']) };
    }
    var table = who.t ? TEACHER_ACTIONS : STUDENT_ACTIONS;
    if (!Object.prototype.hasOwnProperty.call(table, action)) fail('할 수 없는 일이에요.');
    if (who.t) table[action](store, p); else table[action](store, me, p);
    return { ok: true, token: token, state: who.t ? teacherState(store, str(p['반'], 10)) : studentState(store, me) };
  } catch (e) {
    if (e.user) return { ok: false, error: e.message };
    if (store.log) store.log(e);
    return { ok: false, error: '잠시 문제가 생겼어요. 다시 해 주세요.' };
  }
}
