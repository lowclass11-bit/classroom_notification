// 체험판(demo.html) 만들기: node reading-app/dev/build-demo.js
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), read = f => fs.readFileSync(at(f), 'utf8');
// 혼자 기록하기: 규칙(Logic.gs)과 저장 코드를 한 파일로 묶어요.
const solo = '<!-- dev/build-demo.js가 만든 파일이에요. 직접 고치지 마세요. -->\n<script>\nwindow.SOLO = (function () {\n' + ['../Logic.gs', 'memory-store.js', 'solo.js'].map(read).join('\n') + '\nreturn soloApi(deviceStore());\n})();\n</script>\n';
fs.writeFileSync(at('../Solo.html'), solo);
const js = ['../Logic.gs', 'memory-store.js', 'demo-data.js'].map(read).join('\n');
const meta = '<meta name="claude:search" content="경남, 창원, 부산, 울산에서 시작하는 전국 도서관 지도에서, 다녀온 도서관을 정복하며 깃발과 건물을 세우고, 반별 영토 전쟁으로 땅을 차지하는 중고등학생 독서 앱 체험판. 로그인 없이 혼자 기록하기도 돼요. 책장, 책탑, 배지, 순위, 추천, 보상과 선생님 확인 화면이 있어요. 종이로 만든 팝업북 같은 그림이에요. 독서 기록장, 독서 마라톤.">';
fs.writeFileSync(at('../demo.html'), read('../Index.html')
  .replace('<title>도서관 여권</title>', '<title>도서관 여권 체험판</title>')
  .replace('<!--DATA-->', () => read('../Art.html') + read('../Libraries.html') + solo)
  .replace('<!--DEMO-META-->', () => meta)
  .replace('<!--DEMO-SCRIPT-->', () => '<script>\n' + js + '\n</script>'));
