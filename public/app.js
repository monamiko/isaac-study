import { statuses, blank, stateKey, catalogKey, youtubeId, normalizeState, combineLessons, studyRecord, stats } from './model.js';

const main = document.querySelector('#main');
const notice = document.querySelector('#notice');
const channel = 'https://www.youtube.com/@pinklab_studio';
const source = 'https://pinklab.art/academy/isaac-sim-course/';
const sections = ['home', 'courses', 'progress', 'notes', 'settings'];
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const standalone = matchMedia('(display-mode: standalone)');
const filter = { search: '', category: '', status: '', sort: 'course', favorite: false, playable: false };
const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' });
let state;
let catalog;
let lessons = [];
let installEvent;
let registration;
let pendingUpdate = false;
let notificationTimer;
let startupWarning = '';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const day = value => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '미확인';
const link = (url, label, className = '') => {
  try {
    if (new URL(url).protocol !== 'https:') return '';
    return '<a class="' + esc(className) + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + ' ↗</a>';
  } catch { return ''; }
};
const record = lesson => studyRecord(state, lesson);
const watch = lesson => 'https://www.youtube.com/watch?v=' + lesson.videoId;
const number = lesson => lesson.label || (lesson.number ? lesson.number + '강' : '');
const duration = value => {
  if (!value) return '';
  const fields = [Math.floor(value / 60) % 60, value % 60].map(n => String(n).padStart(2, '0'));
  if (value >= 3600) fields.unshift(Math.floor(value / 3600));
  return fields.join(':');
};
const isNew = value => value && Date.now() - Date.parse(value) < 14 * 86400000 && Date.parse(value) <= Date.now();
const categories = () => [...new Set(lessons.map(lesson => lesson.category))];
const opts = (items, selected) => items.map(([value, label]) =>
  '<option value="' + esc(value) + '"' + (selected === value ? ' selected' : '') + '>' + esc(label) + '</option>').join('');

function notify(message) {
  clearTimeout(notificationTimer);
  notice.textContent = message;
  notice.hidden = false;
  notificationTimer = setTimeout(() => { notice.hidden = true; }, 4900);
}

function save(next) {
  try {
    localStorage.setItem(stateKey, JSON.stringify(next));
    state = next;
    return true;
  } catch {
    notify('브라우저에 저장할 수 없습니다. 저장 공간과 사이트 데이터 설정을 확인하세요.');
    return false;
  }
}

function patchRecord(lesson, update, touch = true) {
  const current = record(lesson);
  return save({ ...state, records: { ...state.records,
    [lesson.id]: { ...current, ...update, saved: touch ? new Date().toISOString() : current.saved }
  } });
}

async function getCatalog(refresh = false) {
  const response = await fetch('./catalog.json' + (refresh ? '?refresh=1' : ''),
    { cache: refresh ? 'no-store' : 'default', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('카탈로그를 불러올 수 없습니다.');
  const data = await response.json();
  if (data.version !== 1 || !data.lessons?.length || !data.updated) throw new Error('카탈로그 형식을 확인하세요.');
  return data;
}

function loadLessons() {
  lessons = combineLessons(catalog.lessons, state.custom);
}

function theme() {
  const dark = state.theme === 'dark' || (state.theme === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('#theme').textContent = dark ? '☼' : '◐';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#101723' : '#f6f7fa';
}

function connection() {
  const el = document.querySelector('#connection');
  el.textContent = navigator.onLine ? '온라인' : '오프라인';
  el.dataset.online = navigator.onLine;
}

function currentRoute() {
  const [view, id] = location.hash.slice(1).split('/');
  return { view: sections.includes(view) ? view : 'home', id };
}

function render(visit = false) {
  const { view, id } = currentRoute();
  const lesson = view === 'courses' && id ? lessons.find(item => item.id === id) : undefined;
  if (visit && lesson) {
    const current = record(lesson);
    const status = current.status === 'new' && lesson.videoId ? 'active' : current.status;
    patchRecord(lesson, { visited: new Date().toISOString(), status }, status !== current.status);
  }
  document.querySelectorAll('[data-nav]').forEach(item => {
    if (item.dataset.nav === view) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });
  if (view === 'home') main.innerHTML = home();
  if (view === 'courses') main.innerHTML = lesson ? detail(lesson) : coursePage();
  if (view === 'progress') main.innerHTML = progressPage();
  if (view === 'notes') main.innerHTML = notesPage();
  if (view === 'settings') main.innerHTML = settingsPage();
  if (lesson) {
    const saved = record(lesson);
    main.querySelector('[name="note"]').value = saved.note;
    main.querySelector('[name="errors"]').value = saved.errors;
  }
  if (visit) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function heading(title, description, action = '') {
  return '<div class="page-heading"><div><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div>' + action + '</div>';
}

function progressBar(percent) {
  return '<progress max="100" value="' + percent + '" aria-label="학습 완료율 ' + percent + '%"></progress>';
}

function metricsStanza(summary) {
  return '<div class="metrics"><article><span>전체 강의</span><strong>' + summary.total + '<small> 강</small></strong></article>' +
    '<article><span>학습 완료</span><strong>' + summary.done + '<small> 강</small></strong></article>' +
    '<article><span>전체 진행률</span><strong>' + summary.percent + '<small> %</small></strong></article></div>';
}

function cards(items, message) {
  return items.length ? '<div class="cards">' + items.map(card).join('') + '</div>' : '<p class="empty">' + esc(message) + '</p>';
}

function card(lesson) {
  const saved = record(lesson);
  const thumb = lesson.videoId ? '<img src="https://i.ytimg.com/vi/' + esc(lesson.videoId) +
    '/mqdefault.jpg" loading="lazy" alt="" width="320" height="180">' : '';
  const label = number(lesson);
  const metadata = [label, lesson.published ? day(lesson.published) : lesson.videoId ? '등록일 미확인' : '영상 링크 확인 대기'].filter(Boolean).join(' · ');
  return '<article class="lesson-card"><a class="lesson-link" href="#courses/' + esc(lesson.id) + '">' +
    '<div class="thumb"><span class="thumb-mark" aria-hidden="true">' + (lesson.videoId ? '▷' : '◇') + '</span>' + thumb +
    (lesson.duration ? '<span class="length">' + duration(lesson.duration) + '</span>' : '') + '</div>' +
    '<div class="card-copy"><div class="tags"><span>' + esc(lesson.category) + '</span>' +
    (isNew(lesson.published || lesson.added) ? '<span class="new-tag">신규</span>' : '') + '</div>' +
    '<h3>' + esc(lesson.topic || lesson.title) + '</h3><p>' + esc(metadata) + '</p><span class="status ' + saved.status + '">' +
    statuses[saved.status] + '</span></div></a><button class="star ' + (saved.favorite ? 'selected' : '') +
    '" data-action="favorite" data-id="' + esc(lesson.id) + '" aria-pressed="' + saved.favorite +
    '" aria-label="' + esc(lesson.title) + ' 즐겨찾기">' + (saved.favorite ? '★' : '☆') + '</button></article>';
}

function categoryProgress() {
  return '<div class="category-grid">' + categories().map(category => {
    const group = stats(lessons.filter(item => item.category === category), state);
    return '<button class="category-card" data-action="category" data-value="' + esc(category) +
      '"><span>' + esc(category) + '</span><strong>' + group.done + '/' + group.total + '</strong>' +
      progressBar(group.percent) + '</button>';
  }).join('') + '</div>';
}

function ubuntuIntro() {
  const prep = lessons.filter(item => item.prep);
  if (!prep.length) return '';
  const commandLine = prep.find(item => item.order === 2) || prep[0];
  const done = prep.filter(item => record(item).status === 'done').length;
  return '<section class="panel ubuntu"><div><h2>Ubuntu가 처음이라면</h2>' +
    '<p>한빛미디어 · Ubuntu 24.04 기초 · ' + done + '/' + prep.length + ' 완료</p></div>' +
    '<div class="row"><a class="btn secondary" href="#courses/' + esc(commandLine.id) +
    '">기본 명령어부터 시작하기</a><button class="text-link" data-action="category" data-value="Ubuntu 기초">' +
    '기초 ' + prep.length + '강 보기 →</button></div></section>';
}

function home() {
  const summary = stats(lessons, state);
  const recent = lessons.filter(item => record(item).visited)
    .sort((a, b) => record(b).visited.localeCompare(record(a).visited));
  const resume = recent.find(item => record(item).status === 'active') ||
    lessons.find(item => !item.prep && item.videoId && record(item).status === 'new') ||
    lessons.find(item => item.prep && record(item).status === 'new') || recent[0];
  const latest = lessons.filter(item => item.videoId).sort(latestFirst).slice(0, 3);
  const favorites = lessons.filter(item => record(item).favorite).slice(0, 3);
  return '<section class="hero"><div class="orb" aria-hidden="true"><i></i><b></b></div><div class="hero-copy">' +
    '<p class="eyebrow"><span></span> NVIDIA ISAAC SIM &amp; ISAAC LAB</p><h1>나의 로보틱스<br>학습 대시보드<span>.</span></h1>' +
    '<p>핑크랩 강의를 따라 로봇을 만들고, 실습과 배움을 기록하세요.</p><div class="row">' +
    (resume ? '<a class="btn primary" href="#courses/' + esc(resume.id) + '">' + (recent.length ? '이어서 학습하기' : '첫 강의 시작하기') + ' <span aria-hidden="true">→</span></a>' : '') +
    '<a class="btn secondary" href="#courses">강의 둘러보기</a></div></div></section>' + ubuntuIntro() + metricsStanza(summary) +
    '<section class="panel resume"><div><h2>학습 이어가기</h2>' +
    (resume ? '<p>' + esc([number(resume), resume.title].filter(Boolean).join(' · ')) + '</p>' : '<p>강의를 열면 여기에 표시됩니다.</p>') +
    '</div>' + (resume ? '<a class="text-link" href="#courses/' + esc(resume.id) + '">강의 열기 →</a>' : '') + '</section>' +
    '<section class="section"><div class="section-head"><h2>새로 추가된 영상</h2><button class="text-link" data-action="latest">최신 영상순 →</button></div>' +
    cards(latest, '연결된 영상이 없습니다.') + '</section>' +
    '<section class="section"><div class="section-head"><h2>카테고리별 학습</h2><a class="text-link" href="#progress">학습 현황 →</a></div>' + categoryProgress() + '</section>' +
    '<section class="section"><h2>최근 학습한 강의</h2>' + cards(recent.slice(0, 3), '강의를 열면 최근 학습 기록이 표시됩니다.') + '</section>' +
    '<section class="section"><h2>즐겨찾기</h2>' + cards(favorites, '강의의 별 버튼을 눌러 즐겨찾기에 추가하세요.') + '</section>';
}

function latestFirst(a, b) {
  return (Date.parse(b.published || b.added) || 0) - (Date.parse(a.published || a.added) || 0) ||
    (a.number || 999) - (b.number || 999);
}

function courseResults() {
  const words = filter.search.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const compact = value => value.replace(/[^\p{L}\p{N}]/gu, '');
  const items = lessons.filter(item => {
    const saved = record(item);
    const text = [item.title, item.author, item.topic, item.category, number(item), item.summary, ...(item.tags || []),
      ...Object.keys(item.terms || {})].join(' ').toLowerCase();
    const normalized = compact(text);
    return words.every(word => text.includes(word) || (compact(word) && normalized.includes(compact(word)))) &&
      (!filter.category || filter.category === item.category) &&
      (!filter.status || filter.status === saved.status) && (!filter.favorite || saved.favorite) &&
      (!filter.playable || item.videoId);
  });
  if (filter.sort === 'latest') items.sort(latestFirst);
  return '<p class="result-count">강의 ' + items.length + '개</p>' + cards(items, '조건에 맞는 강의가 없습니다.');
}

function coursePage() {
  const playable = lessons.filter(item => item.videoId).length;
  return heading('강의 라이브러리', '핑크랩 실습 과정 · 한빛미디어 Ubuntu 기초 · 재생 가능 ' + playable + '개',
    '<a class="btn secondary" href="#settings">영상 직접 추가</a>') +
    '<section class="panel filters" aria-label="강의 필터">' +
    '<label class="search"><span>검색</span><input type="search" name="search" placeholder="강의 제목, URDF, 센서 등" value="' + esc(filter.search) + '"></label>' +
    '<div class="filter-grid"><label>카테고리<select name="category">' + opts([['', '전체 카테고리'], ...categories().map(c => [c, c])], filter.category) +
    '</select></label><label>학습 상태<select name="status">' + opts([['', '전체 상태'], ...Object.entries(statuses)], filter.status) +
    '</select></label><label>정렬<select name="sort">' + opts([['course', '강의 순서'], ['latest', '최신 영상순']], filter.sort) + '</select></label></div>' +
    '<div class="row"><label class="check"><input name="favorite" type="checkbox"' + (filter.favorite ? ' checked' : '') + '> 즐겨찾기만</label>' +
    '<label class="check"><input name="playable" type="checkbox"' + (filter.playable ? ' checked' : '') + '> 영상 있는 강의만</label></div></section>' +
    '<section id="results" aria-label="검색 결과">' + courseResults() + '</section>';
}

function detail(lesson) {
  const saved = record(lesson);
  const index = lessons.indexOf(lesson);
  const neighboring = (item, label) => item ? '<a class="btn secondary" href="#courses/' + esc(item.id) + '">' + label + '</a>' : '<span></span>';
  const metadata = [number(lesson), lesson.category, lesson.author, lesson.duration ? duration(lesson.duration) : '',
    lesson.published ? day(lesson.published) : lesson.videoId ? '등록일 미확인' : '영상 링크 확인 대기'].filter(Boolean);
  const detailList = (label, list) => list?.length ? '<h3>' + label + '</h3><ol>' +
    list.map(text => '<li>' + esc(text) + '</li>').join('') + '</ol>' : '';
  const blocks = (label, list) => list?.length ? '<h3>' + label + '</h3>' +
    list.map(text => '<pre><code>' + esc(text) + '</code></pre>').join('') : '';
  return (lesson.prep ? '<button class="text-link back" data-action="category" data-value="Ubuntu 기초">← Ubuntu 기초 목록</button>' :
    '<a class="text-link back" href="#courses">← 강의 목록</a>') +
    heading(lesson.title, metadata.join(' · '),
      '<button class="btn secondary" data-action="favorite" data-id="' + esc(lesson.id) + '" aria-pressed="' + saved.favorite + '">' +
      (saved.favorite ? '★ 즐겨찾기' : '☆ 즐겨찾기') + '</button>') +
    '<div class="detail-grid"><div><section class="panel player-panel">' +
    (lesson.videoId ? '<div class="player" id="player"><button class="play" data-action="play" data-id="' + esc(lesson.id) +
      '"><span aria-hidden="true">▶</span> 앱에서 재생</button></div><div class="row player-links">' +
      link(watch(lesson), 'YouTube에서 열기', 'btn secondary') + '<small>앱 내 재생이 제한되면 원본 영상으로 열 수 있습니다.</small></div>'
      : '<p class="empty">아래 자료로 먼저 실습할 수 있습니다. 핑크랩 영상이 공개되고 강의 번호가 확인되면 자동으로 연결됩니다.</p><div class="row">' +
      link(channel, '핑크랩 채널', 'btn secondary') + '<button class="btn secondary" data-action="link" data-id="' + esc(lesson.id) + '">영상 연결</button></div>') +
    '</section><div class="between neighbors">' + neighboring(lessons[index - 1], '← 이전 강의') +
    neighboring(lessons[index + 1], '다음 강의 →') + '</div>' +
    '<section class="panel materials"><h2>학습 자료</h2>' +
    (lesson.summary ? '<p><small>' + esc(lesson.summarySource || '공개 커리큘럼 기준') + '</small></p><p>' + esc(lesson.summary) + '</p>' :
      '<p>확인된 강의 요약이 없습니다.</p>') +
    (Object.keys(lesson.terms || {}).length ? '<h3>주요 개념과 용어</h3><dl>' +
      Object.entries(lesson.terms).map(([k, v]) => '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>' : '') +
    (lesson.practiceNote ? '<p class="practice-note">' + esc(lesson.practiceNote) + '</p>' : '') +
    detailList('참고 실습 순서', lesson.steps) + blocks('예제 코드', lesson.code) + blocks('터미널 명령어', lesson.commands) +
    '<h3>출처와 참고 문서</h3><ul>' + [...(lesson.links || []),
      ...(lesson.prep ? [] : [['핑크랩 커리큘럼', source]])].map(([label, url]) => '<li>' + link(url, label) + '</li>').join('') +
    '</ul></section></div><div><section class="panel study-controls"><h2>학습 관리</h2>' +
    '<label>학습 상태<select name="lessonStatus">' + opts(Object.entries(statuses), saved.status) + '</select></label>' +
    '<label class="check"><input name="practiced" type="checkbox"' + (saved.practiced ? ' checked' : '') + '> 실습 완료</label></section>' +
    '<section class="panel notes-panel"><h2>나의 학습 노트</h2><p>이 기기에 자동으로 저장됩니다.</p>' +
    '<label>강의 메모<textarea name="note" maxlength="20000" rows="6" placeholder="기억할 내용이나 복습 질문을 적어보세요."></textarea></label>' +
    '<label>오류 및 해결 방법<textarea name="errors" maxlength="20000" rows="5" placeholder="오류 메시지, 환경, 해결 방법을 적어보세요."></textarea></label>' +
    '<span class="save-state" role="status"></span></section></div></div>';
}

function progressPage() {
  const summary = stats(lessons, state);
  return heading('학습 현황', '전체 커리큘럼과 추가 강의의 상태를 확인하세요.') + metricsStanza(summary) +
    '<section class="panel section"><h2>상태별 강의</h2>' + progressBar(summary.percent) +
    '<div class="state-grid">' + Object.entries(statuses).map(([id, label]) =>
      '<button class="category-card" data-action="status" data-value="' + id + '"><span>' + label +
      '</span><strong>' + summary[id] + '</strong></button>').join('') + '</div></section>' +
    '<section class="section"><h2>카테고리별 진행률</h2>' + categoryProgress() + '</section>';
}

function notesPage() {
  const items = lessons.filter(item => record(item).note || record(item).errors || record(item).practiced)
    .sort((a, b) => record(b).saved.localeCompare(record(a).saved));
  return heading('학습 노트', '강의별 메모, 실습 기록, 오류 해결 방법을 다시 확인하세요.') +
    (items.length ? '<div class="note-grid">' + items.map(item => {
      const saved = record(item);
      return '<article class="panel"><p class="eyebrow">' + esc(item.category) + '</p><h2><a href="#courses/' +
        esc(item.id) + '">' + esc(item.title) + '</a></h2>' +
        (saved.practiced ? '<p class="status done">실습 완료</p>' : '') +
        (saved.note ? '<h3>강의 메모</h3><p class="prewrap">' + esc(saved.note) + '</p>' : '') +
        (saved.errors ? '<h3>오류 및 해결 방법</h3><p class="prewrap">' + esc(saved.errors) + '</p>' : '') +
        '<small>' + day(saved.saved) + '</small></article>';
    }).join('') + '</div>' : '<p class="empty">강의에 메모를 남기거나 실습 완료를 체크하면 이곳에서 확인할 수 있습니다.</p>');
}

function settingsPage() {
  return heading('설정', '앱 설치, 콘텐츠 업데이트, 학습 데이터 백업') +
    '<div class="settings-grid"><section class="panel"><h2>앱 환경</h2><label>테마<select name="theme">' +
    opts([['system', '시스템 설정'], ['dark', '다크 모드'], ['light', '라이트 모드']], state.theme) +
    '</select></label><div class="row"><button class="btn secondary" data-action="install">' +
    (standalone.matches ? '설치 안내' : '앱 설치') + '</button><button class="btn secondary" data-action="app-update">앱 업데이트 확인</button>' +
    (pendingUpdate ? '<button class="btn primary" data-action="apply">새 버전 적용</button>' : '') + '</div></section>' +
    '<section class="panel"><h2>강의 목록</h2><p>카탈로그 변경일 ' + day(catalog.updated) +
    '<br>마지막 수동 확인 ' + day(state.checked) + '</p>' +
    '<button class="btn primary" data-action="refresh">강의 목록 업데이트</button><ul>' +
    '<li>' + link('https://www.youtube.com/playlist?list=PLF7gKbmQxJ10', 'Isaac Sim 재생목록') + '</li>' +
    '<li>' + link('https://www.youtube.com/playlist?list=PLTOIVjwmRGRs', '펜듈럼 Sim-to-Real 재생목록') + '</li>' +
    '<li>' + link('https://www.youtube.com/playlist?list=PLVsNizTWUw7HAcyW6bma7trGJfiTSDA44', '한빛미디어 Ubuntu 기초') + '</li></ul></section>' +
    '<section class="panel"><h2>영상 직접 추가</h2><form id="add-video">' +
    '<label>YouTube 주소 또는 영상 ID<input name="video" required maxlength="500" placeholder="https://youtu.be/…"></label>' +
    '<label>기존 커리큘럼 강의에 연결<select name="lessonLink">' +
    opts([['', '새 강의로 추가'], ...lessons.filter(item => item.number && !item.videoId).map(item => [item.id, number(item) + ' ' + item.title])],
      main.dataset.link || '') + '</select></label>' +
    '<label>새 강의 제목<input name="title" maxlength="200" placeholder="새 강의 추가 시 입력"></label>' +
    '<label>새 강의 카테고리<input name="categoryName" list="category-options" maxlength="50" placeholder="직접 추가">' +
    '<datalist id="category-options">' + opts(categories().map(c => [c, c]), '') + '</datalist></label>' +
    '<div class="filter-grid"><label>등록일<input type="date" name="published"></label>' +
    '<label>재생 시간(초)<input name="duration" type="number" min="1" max="86400"></label></div>' +
    '<button class="btn primary">영상 추가</button></form></section>' +
    '<section class="panel"><h2>학습 데이터</h2><p>백업에는 진도, 즐겨찾기, 노트, 추가 영상이 들어갑니다. 백업을 불러오면 현재 데이터가 교체됩니다.</p>' +
    '<div class="row"><button class="btn secondary" data-action="backup">JSON 백업</button>' +
    '<label class="btn secondary upload">백업 불러오기<input type="file" name="restore" accept="application/json,.json"></label></div>' +
    '<h3>콘텐츠 출처</h3><p>Isaac Study는 비상업적 개인 학습 앱입니다. 로봇 강의는 핑크랩, Ubuntu 기초는 한빛미디어의 YouTube 원본 영상으로 연결됩니다.</p>' +
    link(channel, '핑크랩 YouTube') + ' · ' + link('https://pinklab.art/', '핑크랩 홈페이지') + '</section></div>' +
    '<dialog id="install-help"><h2>홈 화면에 설치</h2><p>Android Chrome에서 앱 주소를 열고 ⋮ 메뉴의 <b>홈 화면에 추가 → 설치</b>를 선택하세요.</p>' +
    '<p>Windows Chrome 또는 Edge에서는 주소창의 설치 아이콘이나 브라우저의 앱 메뉴를 이용하세요.</p><form method="dialog"><button class="btn primary">닫기</button></form></dialog>';
}

function openCourses(key, value) {
  Object.assign(filter, { search: '', category: '', status: '', sort: 'course', favorite: false, playable: false, [key]: value });
  if (location.hash === '#courses') render();
  else location.hash = 'courses';
}

function refreshResults() {
  const results = main.querySelector('#results');
  if (results) results.innerHTML = courseResults();
}

// Refresh the lesson catalog independently of the study record and app shell.
let lastCheck = 0;
let checking = false;
async function checkPublishedLessons() {
  if (checking || !navigator.onLine || document.hidden || Date.now() - lastCheck < 3600000) return;
  checking = true;
  try {
    const data = await getCatalog(true);
    lastCheck = Date.now();
    if (!(Date.parse(data.updated) > Date.parse(catalog.updated))) return;
    const { view, id } = currentRoute();
    const wasWaiting = id && lessons.some(item => item.id === id && !item.videoId);
    localStorage.setItem(catalogKey, JSON.stringify(data));
    catalog = data;
    loadLessons();
    // Avoid interrupting playback, text input and the manual add form.
    if (view === 'courses' && !id) refreshResults();
    else if (view === 'home' || view === 'progress' || view === 'notes') render();
    else if (wasWaiting && lessons.some(item => item.id === id && item.videoId)) {
      if (main.querySelector('textarea:focus, select:focus')) notify('영상이 연결됐습니다. 강의를 다시 열면 볼 수 있습니다.');
      else render();
    }
  } catch { /* Keep using the last working offline copy. */ }
  finally { checking = false; }
}

async function refreshCatalog() {
  try {
    const data = await getCatalog(true);
    if (Date.parse(data.updated) < Date.parse(catalog.updated)) return notify('기기에 더 최신 강의 목록이 있습니다.');
    lastCheck = Date.now();
    const oldVideos = new Set(lessons.map(item => item.videoId).filter(Boolean));
    localStorage.setItem(catalogKey, JSON.stringify(data));
    catalog = data;
    loadLessons();
    save({ ...state, checked: new Date().toISOString() });
    render();
    const count = lessons.filter(item => item.videoId && !oldVideos.has(item.videoId)).length;
    notify(count ? '새 영상 ' + count + '개를 반영했습니다.' : '강의 목록이 최신 상태입니다.');
  } catch {
    notify('강의 목록을 업데이트할 수 없습니다. 연결과 저장 공간을 확인하세요.');
  }
}

function backup() {
  const blob = new Blob([JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'isaac-study-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restore(file) {
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('백업 파일은 20MB까지 불러올 수 있습니다.');
    const next = normalizeState(JSON.parse(await file.text()));
    if (!confirm('현재 학습 데이터를 이 백업으로 교체할까요?')) return;
    if (!save(next)) return;
    loadLessons();
    theme();
    render();
    notify('학습 데이터를 복원했습니다.');
  } catch (error) {
    notify(error instanceof SyntaxError ? '올바른 JSON 백업 파일을 선택하세요.' : error.message);
  }
}

main.addEventListener('submit', event => {
  if (event.target.id !== 'add-video') return;
  event.preventDefault();
  const data = new FormData(event.target);
  const videoId = youtubeId(data.get('video'));
  if (!videoId) return notify('올바른 YouTube 영상 주소 또는 ID를 입력하세요.');
  if (lessons.some(item => item.videoId === videoId)) return notify('이미 등록된 영상입니다.');
  const target = lessons.find(item => item.id === data.get('lessonLink') && item.number && !item.videoId);
  const title = target?.title || data.get('title').trim();
  if (!title) return notify('새 강의 제목을 입력하세요.');
  const item = { id: target?.id || 'yt-' + videoId, kind: target ? 'link' : 'custom',
    title, videoId, category: data.get('categoryName').trim() || '직접 추가',
    published: data.get('published'), duration: Number(data.get('duration')) || null, added: new Date().toISOString() };
  if (!save({ ...state, custom: [...state.custom.filter(other => other.id !== item.id), item] })) return;
  delete main.dataset.link;
  loadLessons();
  location.hash = 'courses/' + item.id;
  notify('영상을 저장했습니다.');
});

main.addEventListener('input', ({ target }) => {
  if (target.name === 'search') {
    filter.search = target.value;
    refreshResults();
  }
  if (['note', 'errors'].includes(target.name)) {
    const item = lessons.find(lesson => lesson.id === currentRoute().id);
    if (item && patchRecord(item, { [target.name]: target.value })) {
      main.querySelector('.save-state').textContent = '저장됨';
    }
  }
});

main.addEventListener('change', ({ target }) => {
  if (['category', 'status', 'sort', 'playable', 'favorite'].includes(target.name)) {
    filter[target.name] = target.type === 'checkbox' ? target.checked : target.value;
    refreshResults();
  }
  if (target.name === 'theme' && save({ ...state, theme: target.value })) theme();
  if (target.name === 'restore') {
    restore(target.files[0]);
    target.value = '';
  }
  const item = lessons.find(lesson => lesson.id === currentRoute().id);
  if (item && target.name === 'lessonStatus') patchRecord(item, { status: target.value });
  if (item && target.name === 'practiced') patchRecord(item, { practiced: target.checked });
});

main.addEventListener('error', ({ target }) => {
  if (target.matches('.thumb img')) target.hidden = true;
}, true);

main.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, value } = button.dataset;
  const item = lessons.find(lesson => lesson.id === id);
  if (action === 'favorite' && item) {
    const favorite = !record(item).favorite;
    if (!patchRecord(item, { favorite })) return;
    if (filter.favorite && currentRoute().view === 'courses' && !currentRoute().id) refreshResults();
    else {
      button.setAttribute('aria-pressed', favorite);
      button.classList.toggle('selected', favorite);
      button.textContent = (favorite ? '★' : '☆') + (button.classList.contains('star') ? '' : ' 즐겨찾기');
      if (currentRoute().view === 'home') render();
    }
  }
  if (action === 'latest') openCourses('sort', 'latest');
  if (action === 'category' || action === 'status') openCourses(action, value);
  if (action === 'link' && item) {
    main.dataset.link = item.id;
    location.hash = 'settings';
  }
  if (action === 'backup') backup();
  if (action === 'refresh') {
    button.disabled = true;
    await refreshCatalog();
    button.disabled = false;
  }
  if (action === 'play' && item?.videoId) {
    if (!navigator.onLine) return notify('영상을 재생하려면 인터넷에 연결하세요.');
    const frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + item.videoId + '?autoplay=1&playsinline=1&rel=0';
    frame.title = item.title;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    button.parentElement.replaceChildren(frame);
  }
  if (action === 'install') {
    if (installEvent) {
      await installEvent.prompt();
      installEvent = undefined;
    } else main.querySelector('#install-help').showModal();
  }
  if (action === 'apply' && registration?.waiting) registration.waiting.postMessage('APPLY_UPDATE');
  if (action === 'app-update') {
    if (!registration) return notify('HTTPS 또는 localhost에서 앱을 열면 업데이트를 확인할 수 있습니다.');
    try {
      await registration.update();
      if (registration.waiting) showUpdate();
      else notify('현재 새 앱 버전이 없습니다.');
    } catch { notify('앱 업데이트를 확인할 수 없습니다.'); }
  }
});

function showUpdate() {
  pendingUpdate = true;
  if (currentRoute().view === 'settings') render();
  notify('새 앱 버전을 사용할 수 있습니다. 설정에서 적용하세요.');
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installEvent = event;
});

async function boot() {
  const initial = { version: 1, records: {}, custom: [], theme: 'system', checked: '' };
  try { state = normalizeState(JSON.parse(localStorage.getItem(stateKey) || 'null') ?? initial); }
  catch { state = initial; startupWarning = '저장된 학습 데이터를 읽을 수 없습니다.'; }
  theme();
  connection();
  try {
    let cached;
    try { cached = JSON.parse(localStorage.getItem(catalogKey)); } catch { /* Browser cache remains available. */ }
    const bundled = await getCatalog().catch(() => null);
    catalog = cached?.version === 1 && cached.lessons?.length && (!bundled || cached.updated > bundled.updated) ? cached : bundled;
    if (!catalog) throw new Error('강의 목록을 불러올 수 없습니다. 먼저 인터넷에 연결한 상태에서 앱을 다시 여세요.');
  } catch (error) {
    main.textContent = error.message;
    return;
  }
  loadLessons();
  render(Boolean(location.hash));
  if (startupWarning) notify(startupWarning);
  window.addEventListener('hashchange', () => render(true));
  window.addEventListener('online', () => {
    connection();
    lastCheck = 0;
    checkPublishedLessons();
  });
  document.addEventListener('visibilitychange', checkPublishedLessons);
  setInterval(checkPublishedLessons, 3600000);
  checkPublishedLessons();
  window.addEventListener('offline', connection);
  systemTheme.addEventListener('change', theme);
  document.querySelector('#theme').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    if (save({ ...state, theme: next })) {
      theme();
      const select = main.querySelector('[name="theme"]');
      if (select) select.value = next;
    }
  });
  if ('serviceWorker' in navigator) {
    try {
      let controlled = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (controlled) location.reload();
        controlled = true;
      });
      registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      if (registration.waiting) showUpdate();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
        });
      });
    } catch { /* Online features remain available if registration fails. */ }
  }
}

boot();

