// 혼자 기록하기. 서버 없이 이 기기(브라우저)에만 저장해요. 점수 규칙은 Logic.gs를 그대로 써요.
// 고친 뒤에는 node reading-app/dev/build-demo.js 로 Solo.html을 다시 만들어요.
function soloApi(kv, clock) {
  var two = function (n) { return ('0' + n).slice(-2); }, KINDS = ['도서관', '완독', '감상'];
  clock = clock || function () { return new Date(); };
  function today() { var d = clock(); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function newId() { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function isPhoto(d) { return typeof d === 'string' && d.length < 2e6 && /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(d); }

  function open(data, change) {
    var store = memoryStore({ 학생: [{ id: '나', 이름: data['이름'], 사용: 'Y', 반: '' }], 기록: data['기록'] }, { today: today() });
    store.solo = true; store.newId = newId;
    store.now = function () { return clock().toISOString(); };
    store.savePhoto = function (d) { var id = newId(); change.set['photo:' + id] = d; return id; };
    store.removePhoto = function (id) { change.del.push('photo:' + id); };
    return store;
  }
  /** 날짜순으로 놓고 점수를 처음부터 다시 셈해요. 지난 기록을 넣거나 지워도 점수가 맞아요. */
  function rescore(store) {
    var s = getSettings(store), done = [], key = function (r) { return r['날짜'] + r['등록']; };
    store.db['기록'].sort(function (a, b) { return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0; });
    store.db['기록'].forEach(function (r) { r['상태'] = '승인'; r['점수'] = String(scoreOf(r, done, s)); done.push(r); });
  }
  /** 백업 파일에서 온 기록은 믿지 않고 모양을 하나씩 확인해요. */
  function safe(x, photos) {
    var r = {};
    if (!x || typeof x !== 'object') return null;
    TABLES['기록'].forEach(function (k) { r[k] = str(x[k], k === '글' ? 5000 : k === '책' ? 1700 : 60); });
    if (!/^[\w-]{1,40}$/.test(r.id) || KINDS.indexOf(r['종류']) < 0) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r['날짜']) || isNaN(Date.parse(r['날짜'])) || r['날짜'] > today()) return null;
    if (r['종류'] === '도서관' ? !r['도서관'] : !r['책']) return null;
    r['학생'] = '나'; r['선생님말'] = r['위치'] = r['코드'] = r['지문'] = ''; r['추천'] = r['추천'] === 'Y' ? 'Y' : '';
    r['장소'] = r['종류'] !== '도서관' ? '' : r['장소'] === '학교밖' ? '학교밖' : '교내';
    r['별점'] = r['종류'] === '감상' ? Math.max(1, Math.min(5, int(r['별점']))) : '';
    r['쪽수'] = r['종류'] === '완독' ? Math.max(1, Math.min(3000, int(r['쪽수']))) : '';
    r['권수'] = r['종류'] === '도서관' ? r['책'].split('\n').filter(String).length : '';
    if (!Object.prototype.hasOwnProperty.call(photos, r['사진']) || !/^\w{1,40}$/.test(r['사진']) || !isPhoto(photos[r['사진']])) r['사진'] = '';
    return r;
  }
  function named(v) { var n = str(v, 12); if (!n) fail('이름을 적어 주세요.'); return n; }

  var ACTS = {
    상태: function () {},
    기록하기: function (c, p) {
      STUDENT_ACTIONS['기록하기'](c.store, { id: '나' }, p);
      rescore(c.store); c.data['새기록'] = int(c.data['새기록']) + 1;
    },
    기록지우기: function (c, p) {
      var r = find(c.store, '기록', p.id);
      if (r['사진']) c.store.removePhoto(r['사진']);
      c.store.remove('기록', r.id); rescore(c.store);
    },
    목표: function (c, p) {
      if (!/^\d{1,3}$/.test(str(p['권수'], 9)) || int(p['권수']) < 1) fail('목표를 1에서 999 사이로 적어 주세요.');
      c.data['목표'] = int(p['권수']);
    },
    // 파일이 저장된 것을 확인한 뒤에 불러요.
    백업완료: function (c) { c.data['백업'] = today(); c.data['새기록'] = 0; },
    이름바꾸기: function (c, p) { c.data['이름'] = named(p['이름']); }
  };

  async function backup(data) {
    var photos = {};
    for (var r of data['기록']) if (r['사진']) { var d = await kv.get('photo:' + r['사진']); if (d) photos[r['사진']] = d; }
    return JSON.stringify({ app: 'library-passport', v: 1, 이름: data['이름'], 목표: data['목표'] || '', 기록: data['기록'], 사진: photos });
  }

  async function run(action, p) {
    var data = await kv.get('solo'), change = { set: {}, del: [] }, out = { ok: true, token: 'solo' };
    if (action === '확인') return { ok: true, 이름: data ? data['이름'] : '' };
    if (action === '모두지우기') { await kv.clear(); return { ok: false, 만료: true, error: '이 기기의 기록을 모두 지웠어요.' }; }
    if (action === '시작') { if (!data) data = { 이름: named(p['이름']), 기록: [] }; action = '상태'; change.set.solo = data; }
    if (action === '복원') {
      var file; try { file = JSON.parse(p['글']); } catch (e) { file = null; }
      if (!file || file.app !== 'library-passport' || !Array.isArray(file['기록'])) fail('도서관 여권 백업 파일이 아니에요.');
      data = data || { 이름: str(file['이름'], 12) || '나', 목표: int(file['목표']) || '', 기록: [] };
      var have = {}, photos = file['사진'] && typeof file['사진'] === 'object' ? file['사진'] : {}, n = 0;
      data['기록'].forEach(function (r) { have[r.id] = 1; });
      file['기록'].slice(0, 5000).forEach(function (x) {
        var r = safe(x, photos); if (!r || have[r.id]) return;
        have[r.id] = 1; n++; data['기록'].push(r);
        if (r['사진']) change.set['photo:' + r['사진']] = photos[r['사진']];
      });
      out['복원'] = n;
    }
    if (!data) return { ok: false, 만료: true, error: '이 기기에 저장된 기록이 없어요.' };
    if (action === '사진') {
      var pic = await kv.get('photo:' + (data['기록'].find(function (r) { return r.id === String(p.id); }) || {})['사진']);
      if (!pic) fail('사진을 찾을 수 없어요.');
      return { ok: true, 사진: pic };
    }
    if (action === '백업') return { ok: true, 파일: await backup(data) };
    var c = { data: data, store: open(data, change) };
    if (action === '복원') rescore(c.store);
    else {
      if (!Object.prototype.hasOwnProperty.call(ACTS, action)) fail('할 수 없는 일이에요.');
      ACTS[action](c, p);
    }
    if (action !== '상태' || change.set.solo) {
      data['기록'] = c.store.db['기록']; change.set.solo = data;
      try { await kv.put(change); } catch (e) { fail('이 기기에 저장하지 못했어요. 저장 공간을 비우거나 사진 없이 다시 해 주세요.'); }
    }
    c.store = open(data, change);
    var s = studentState(c.store, c.store.read('학생')[0]);
    // 여럿이 쓸 때만 필요한 것은 보내지 않아요.
    ['순위', '추천', '보상', '교환', '우리반정복', '쓸점수', '인증코드'].forEach(function (k) { delete s[k]; });
    s['역할'] = '개인'; s['목표'] = int(data['목표']); s['백업'] = data['백업'] || ''; s['새기록'] = int(data['새기록']); s['임시'] = !!kv.temporary;
    out.state = s; return out;
  }
  return async function (action, p) {
    try { return await run(action, p || {}); } catch (e) {
      if (e.user) return { ok: false, error: e.message };
      console.error(e); return { ok: false, error: '잠시 문제가 생겼어요. 다시 해 주세요.' };
    }
  };
}

/** 브라우저 저장소. 쓸 수 없는 브라우저에서는 화면을 닫을 때까지만 기억해요. */
function deviceStore() {
  var mem = new Map(), me = { temporary: false }, db = new Promise(function (ok) {
    var no = function () { me.temporary = true; ok(null); };
    try {
      var q = indexedDB.open('library-passport', 1), t = setTimeout(no, 3000);
      q.onupgradeneeded = function () { q.result.createObjectStore('kv'); };
      q.onsuccess = function () { clearTimeout(t); ok(q.result); };
      q.onerror = function () { clearTimeout(t); no(); };
    } catch (e) { no(); }
  });
  function use(mode, work) {
    return db.then(function (d) {
      return new Promise(function (ok, no) {
        var tx = d.transaction('kv', mode), r = work(tx.objectStore('kv'));
        tx.oncomplete = function () { ok(r && r.result); };
        tx.onerror = tx.onabort = function () { no(tx.error); };
      });
    });
  }
  me.get = async function (k) { return (await db) ? use('readonly', function (s) { return s.get(k); }) : structuredClone(mem.get(k)); };
  me.put = async function (c) {
    if (!(await db)) { for (var k in c.set) mem.set(k, structuredClone(c.set[k])); c.del.forEach(function (x) { mem.delete(x); }); return; }
    try { navigator.storage.persist(); } catch (e) {}
    return use('readwrite', function (s) { for (var k in c.set) s.put(c.set[k], k); c.del.forEach(function (x) { s.delete(x); }); });
  };
  me.clear = async function () { mem.clear(); if (await db) return use('readwrite', function (s) { s.clear(); }); };
  return me;
}
