// 체험판(demo.html) 만들기: node reading-app/dev/build-demo.js
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), read = f => fs.readFileSync(at(f), 'utf8');
const js = ['../Logic.gs', 'memory-store.js', 'demo-data.js'].map(read).join('\n');
const meta = '<meta name="claude:search" content="학생이 도서관 방문, 읽은 책, 감상을 기록하고 점수와 보상을 받는 독서 앱 체험판. 학생 화면과 선생님 화면을 눌러 볼 수 있어요. 파란 여권 표지, 빨간 도장, 책등이 꽂히는 책장으로 보여요. 독서 기록장, 독서 마라톤과 비슷해요.">';
fs.writeFileSync(at('../demo.html'), read('../Index.html')
  .replace('<title>도서관 여권</title>', '<title>도서관 여권 체험판</title>')
  .replace('<!--DEMO-META-->', () => meta)
  .replace('<!--DEMO-SCRIPT-->', () => '<script>\n' + js + '\n</script>'));
