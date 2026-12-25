// 체험판과 테스트에서 시트 대신 쓰는 저장소예요. 실제 앱에는 넣지 않아요.
function memoryStore(db, opt) {
  var cache = {}, photos = {}, n = 0;
  var text = function (o) { var r = {}; for (var k in o) r[k] = String(o[k]); return r; };
  for (var t in TABLES) db[t] = (db[t] || []).map(text);
  return {
    db: db,
    read: function (t) { return db[t]; },
    insert: function (t, o) { db[t].push(text(o)); },
    insertMany: function (t, l) { l.forEach(function (o) { db[t].push(text(o)); }); },
    update: function (t, id, p) { Object.assign(db[t].find(function (x) { return x.id === id; }), text(p)); },
    remove: function (t, id) { db[t] = db[t].filter(function (x) { return x.id !== id; }); },
    getCache: function (k) { return cache[k]; },
    setCache: function (k, v) { cache[k] = v; },
    newId: function () { return 'n' + (++n); },
    today: function () { return opt.today; },
    now: function () { return opt.today + ' 09:00'; },
    teacherPassword: function () { return opt.password; },
    savePhoto: function (d) { var id = 'p' + (++n); photos[id] = d; return id; },
    readPhoto: function (id) { return photos[id]; },
    removePhoto: function (id) { delete photos[id]; },
    log: function (e) { console.error(e); }
  };
}
