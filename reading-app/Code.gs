// ===== 도서관 여권: 시트와 드라이브 연결 =====

// 꼭 바꿔 주세요. 비워 두면 선생님 화면에 들어갈 수 없어요.
const TEACHER_PASSWORD = '';

const PHOTO_FOLDER = '도서관 여권 사진';

function doGet() {
  // 혼자 기록하기(Solo) 파일이 없으면 학교용으로만 열려요.
  const solo = () => { try { return part('Solo'); } catch (e) { return ''; } };
  const part = name => HtmlService.createHtmlOutputFromFile(name).getContent();
  // 화면에 그림(Art)과 도서관 지도(Libraries)를 끼워 넣어요.
  return HtmlService.createHtmlOutput(part('Index').replace('<!--DATA-->', () => part('Art') + part('Libraries') + solo()))
    .setTitle('도서관 여권')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// 화면에서 부르는 함수는 이것 하나예요.
// 저장할 때만 한 명씩 처리하고, 보기만 할 때는 기다리지 않아요. 전교생이 함께 써도 덜 막혀요.
function api(action, token, payload) {
  const store = makeStore_();
  const viewOnly = ['상태', '로그인', '사진'].includes(action) && store.ready();
  const lock = viewOnly ? null : LockService.getScriptLock();
  if (lock && !lock.tryLock(25000)) return { ok: false, error: '지금 많이 몰렸어요. 잠시 뒤 다시 해 주세요.' };
  try {
    const result = handle(store, action, token, payload);
    if (lock) SpreadsheetApp.flush();
    return result;
  } catch (e) {
    console.error(e);
    return { ok: false, error: '시트를 여는 데 문제가 생겼어요. 선생님께 알려 주세요.' };
  } finally {
    if (lock) lock.releaseLock();
  }
}

function makeStore_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cache = CacheService.getScriptCache();
  const tz = 'Asia/Seoul';
  const loaded = {};

  // 학생이 쓴 글이 수식으로 실행되지 않게 앞에 빈칸을 넣어요.
  const cell = v => {
    const t = String(v === undefined || v === null ? '' : v);
    return /^[=+@-]/.test(t) ? ' ' + t : t;
  };

  function sheetOf(name) {
    let sh = ss.getSheetByName(name);
    if (sh) return sh;
    sh = ss.insertSheet(name);
    const cols = TABLES[name];
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    let rows = [cols];
    if (name === '설정') rows = rows.concat(DEFAULT_SETTINGS);
    if (name === '보상') {
      rows = rows.concat(DEFAULT_REWARDS.map(r => [Utilities.getUuid(), r[0], r[1], r[2], 'Y']));
    }
    sh.getRange(1, 1, rows.length, cols.length).setValues(rows.map(r => r.map(cell)));
    sh.setFrozenRows(1);
    return sh;
  }

  function read(name) {
    if (loaded[name]) return loaded[name];
    const cols = TABLES[name], sh = sheetOf(name), last = sh.getLastRow();
    const rows = last < 2 ? [] : sh.getRange(2, 1, last - 1, cols.length).getDisplayValues();
    loaded[name] = rows.map((row, i) => {
      const o = { _row: i + 2 };
      cols.forEach((c, j) => { o[c] = row[j].trim(); });
      return o;
    }).filter(o => o.id);
    return loaded[name];
  }

  function write(name, row, obj) {
    const cols = TABLES[name], range = sheetOf(name).getRange(row, 1, 1, cols.length);
    range.setNumberFormat('@').setValues([cols.map(c => cell(obj[c]))]);
  }

  const store = {
    read,
    // 시트가 모두 있고, 예전 시트라면 새로 생긴 칸의 제목도 채워져 있는지 확인해요.
    ready: () => Object.keys(TABLES).every(name => {
      const sh = ss.getSheetByName(name), n = TABLES[name].length;
      if (!sh) return false;
      if (sh.getRange(1, n, 1, 1).getDisplayValues()[0][0] !== TABLES[name][n - 1]) sh.getRange(1, 1, 1, n).setValues([TABLES[name]]);
      return true;
    }),
    insertMany(name, list) {
      if (!list.length) return;
      read(name);
      const sh = sheetOf(name), cols = TABLES[name], row = sh.getLastRow() + 1, need = row + list.length - 1 - sh.getMaxRows();
      if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need + 100);
      sh.getRange(row, 1, list.length, cols.length).setNumberFormat('@').setValues(list.map(o => cols.map(c => cell(o[c]))));
      delete loaded[name];
    },
    insert(name, obj) {
      read(name);
      const sh = sheetOf(name), row = sh.getLastRow() + 1;
      if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100);
      write(name, row, obj);
      delete loaded[name];
    },
    update(name, id, patch) {
      const o = read(name).find(x => x.id === id);
      Object.assign(o, patch);
      TABLES[name].forEach(c => { o[c] = String(o[c]); });
      write(name, o._row, o);
    },
    remove(name, id) {
      sheetOf(name).deleteRow(read(name).find(x => x.id === id)._row);
      delete loaded[name];
    },
    getCache: k => cache.get(k),
    setCache: (k, v, sec) => cache.put(k, v, sec),
    newId: () => Utilities.getUuid(),
    today: () => Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'),
    now: () => Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm'),
    teacherPassword: () => TEACHER_PASSWORD,
    savePhoto(dataUrl) {
      const it = DriveApp.getFoldersByName(PHOTO_FOLDER);
      const folder = it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER);
      const bytes = Utilities.base64Decode(dataUrl.split(',')[1]);
      return folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', store.now() + '.jpg')).getId();
    },
    readPhoto(id) {
      const blob = DriveApp.getFileById(id).getBlob();
      return 'data:image/jpeg;base64,' + Utilities.base64Encode(blob.getBytes());
    },
    removePhoto(id) {
      try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn(e); }
    },
    log: e => console.error(e)
  };
  return store;
}
