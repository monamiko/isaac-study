export const statuses = { new: '미학습', active: '학습 중', done: '학습 완료', review: '복습 필요' };
export const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;
export const lessonIdPattern = /^(?:course-\d{2}|yt-[A-Za-z0-9_-]{11})$/;
export const stateKey = 'isaac-study:study:v1';
export const catalogKey = 'isaac-study:catalog:v1';
export const blank = { status: 'new', note: '', errors: '', favorite: false, practiced: false, visited: '', saved: '' };

export function youtubeId(input) {
  const value = input.trim();
  if (videoIdPattern.test(value)) return value;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
    const [, path, segment] = url.pathname.split('/');
    const id = host === 'youtu.be' ? path
      : host !== 'youtube.com' ? ''
      : path === 'watch' ? url.searchParams.get('v')
      : ['shorts', 'live', 'embed'].includes(path) ? segment : '';
    return videoIdPattern.test(id || '') ? id : '';
  } catch {
    return '';
  }
}

const date = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : '';
const string = (value, limit) => typeof value === 'string' ? value.slice(0, limit) : '';

export function normalizeState(raw) {
  if (raw?.version !== 1 || !raw.records || typeof raw.records !== 'object'
    || Array.isArray(raw.records) || !Array.isArray(raw.custom)) throw new Error('지원하지 않는 백업 형식입니다.');
  const records = {};
  for (const [id, value] of Object.entries(raw.records)) {
    if (!lessonIdPattern.test(id) || !value || typeof value !== 'object') continue;
    records[id] = {
      status: Object.hasOwn(statuses, value.status) ? value.status : 'new',
      note: string(value.note, 20000), errors: string(value.errors, 20000),
      favorite: value.favorite === true, practiced: value.practiced === true,
      visited: date(value.visited), saved: date(value.saved)
    };
  }
  const custom = new Map();
  for (const item of raw.custom) {
    if (!item || typeof item.videoId !== 'string' || !videoIdPattern.test(item.videoId)) continue;
    const title = string(item.title, 200).trim();
    if (!title) continue;
    const linked = /^course-\d{2}$/.test(item.id) && item.kind === 'link';
    const id = linked ? item.id : 'yt-' + item.videoId;
    custom.set(id, {
      id, title, videoId: item.videoId, kind: linked ? 'link' : 'custom',
      category: string(item.category, 50) || '직접 추가', added: date(item.added),
      published: date(item.published), duration: Number.isInteger(item.duration) && item.duration > 0 ? item.duration : null
    });
  }
  return {
    version: 1, records, custom: [...custom.values()],
    theme: ['system', 'dark', 'light'].includes(raw.theme) ? raw.theme : 'system',
    checked: date(raw.checked)
  };
}

export function combineLessons(official, custom) {
  const lessons = new Map(official.map(item => [item.id, item]));
  const byVideo = new Map(official.filter(item => item.videoId).map(item => [item.videoId, item.id]));
  for (const item of custom.filter(item => item.kind === 'link')) {
    const target = lessons.get(item.id);
    const previousId = byVideo.get(item.videoId);
    if (!target || target.videoId || (previousId && !previousId.startsWith('yt-'))) continue;
    const previous = lessons.get(previousId);
    if (previous) lessons.delete(previousId);
    lessons.set(item.id, { ...target, videoId: item.videoId, published: item.published || previous?.published,
      duration: item.duration || previous?.duration, added: item.added || previous?.added });
    byVideo.set(item.videoId, item.id);
  }
  for (const item of custom.filter(item => item.kind === 'custom')) {
    if (!byVideo.has(item.videoId)) {
      lessons.set(item.id, item);
      byVideo.set(item.videoId, item.id);
    }
  }
  return [...lessons.values()].sort((a, b) => (a.order ?? 10000) - (b.order ?? 10000));
}

export function studyRecord(state, lesson) {
  const aliases = [lesson.id, ...(lesson.videoId && lesson.id !== 'yt-' + lesson.videoId ? ['yt-' + lesson.videoId] : [])];
  const records = aliases.map(id => state.records[id]).filter(Boolean);
  const result = records.reduce((latest, record) => record.saved > latest.saved ? record : latest, records[0] ?? blank);
  return { ...result, visited: records.reduce((latest, record) => record.visited > latest ? record.visited : latest, '') };
}

export function stats(lessons, state) {
  const counts = { new: 0, active: 0, done: 0, review: 0 };
  for (const lesson of lessons) counts[studyRecord(state, lesson).status]++;
  return { ...counts, total: lessons.length, percent: lessons.length ? Math.round(counts.done / lessons.length * 100) : 0 };
}
