import { ResearchError } from './validation.js';

const weekdays = ['hai', 'ba', 'tu', 'nam', 'sau', 'bay', 'chu nhat'];
const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
const pad = value => String(value).padStart(2, '0');

export function calendarToday(timezone, now = new Date()) {
  try {
    if (typeof timezone !== 'string' || timezone.length > 100) throw Error();
    return new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch { throw new ResearchError('CALENDAR_ZONE', 'Múi giờ tài khoản không hợp lệ.'); }
}

function dateAfter(date, days) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function readDate(phrase, today) {
  if (/\bngay mai\b/.test(phrase)) return { date: dateAfter(today, 1) };
  if (/\bngay kia\b/.test(phrase)) return { date: dateAfter(today, 2) };
  if (/\bhom nay\b/.test(phrase)) return { date: today };
  const weekday = phrase.match(/\b(?:thu (hai|ba|tu|nam|sau|bay|[2-7])|(chu nhat)) tuan (sau|nay)\b/);
  if (weekday) {
    const name = weekday[1] || weekday[2];
    const index = /^[2-7]$/.test(name) ? Number(name) - 2 : weekdays.indexOf(name);
    const fromMonday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
    return { date: dateAfter(today, index - fromMonday + (weekday[3] === 'sau' ? 7 : 0)) };
  }
  const absolute = phrase.match(/\b(\d{1,2})\s+thang\s+(\d{1,2})(?:\s+nam\s+(\d{4}))?\b/) ||
    phrase.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?\b/);
  if (!absolute) return {};
  const [, day, month, year] = absolute;
  const date = `${year || today.slice(0, 4)}-${pad(month)}-${pad(day)}`;
  const value = new Date(`${date}T12:00:00Z`);
  if (!Number.isFinite(+value) || value.toISOString().slice(0, 10) !== date) return {};
  return { date, inferredPast: !year && date < today };
}

function readTime(phrase) {
  const match = phrase.match(/\b(\d{1,2})(?::(\d{2})|\s*(?:gio|h)(?:\s*(\d{1,2})\s*(?:phut)?|\s*(ruoi))?)(?:\s*(sang|trua|chieu|toi|dem))?\b/);
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = Number(match[2] || match[3] || (match[4] ? 30 : 0));
  const period = match[5];
  if (hour > 23 || minute > 59) return '';
  if (period) {
    if (hour > 12 || hour === 0) return '';
    if (period === 'sang' || (period === 'dem' && hour === 12)) hour %= 12;
    else if (period === 'trua' && hour !== 12) return '';
    else hour = hour % 12 + 12;
  } else if (!match[2] && hour >= 1 && hour <= 12 && match[1].length !== 2) return '';
  return `${pad(hour)}:${pad(minute)}`;
}

export const calendarFormat = { name: 'spoken_calendar_event', type: 'json_schema', strict: true, schema: {
  type: 'object', additionalProperties: false,
  required: ['title', 'datePhrase', 'timePhrase', 'location', 'note', 'multiple', 'ambiguous'],
  properties: {
    title: { type: 'string' }, datePhrase: { type: 'string' }, timePhrase: { type: 'string' },
    location: { type: 'string' }, note: { type: 'string' }, multiple: { type: 'boolean' }, ambiguous: { type: 'boolean' },
  },
} };

export function interpretCalendar(result, original, timezone, today) {
  if (!result || typeof result.multiple !== 'boolean' || typeof result.ambiguous !== 'boolean' ||
    ['title', 'datePhrase', 'timePhrase', 'location', 'note'].some(key => typeof result[key] !== 'string'))
    throw new ResearchError('CALENDAR_RESPONSE', 'Chưa đọc được kết quả phân tích lịch.', 502);
  const source = normalize(original);
  const evidence = (value, limit = 180) => {
    const text = normalize(value);
    return text.length <= limit && source.includes(text) ? text : '';
  };
  const datePhrase = evidence(result.datePhrase);
  // If the transcript names a year for this date, do not accept a span that cuts it off.
  const dateSpan = datePhrase && source.match(new RegExp(`${datePhrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+nam\\s+\\d{4}|[/.]\\d{4})?`, 'i'))?.[0];
  const { date = '', inferredPast } = readDate(dateSpan || '', today);
  const time = readTime(evidence(result.timePhrase));
  const candidate = result.title.trim().replace(/\s+/g, ' ');
  const comparable = value => normalize(value).replace(/[.!?]+$/, '');
  const title = comparable(candidate) === comparable(original) ? '' : candidate.slice(0, 120);
  const location = evidence(result.location, 300) ? result.location.trim().slice(0, 300) : '';
  const note = evidence(result.note, 5000) ? result.note.trim().slice(0, 5000) : '';
  const issue = result.multiple ? 'multiple' : inferredPast ? 'past_year' : result.ambiguous ? 'ambiguous' :
    !title || !date || !time ? 'missing' : '';
  return { purpose: 'calendar_event', status: issue ? 'review' : 'ready', issue,
    event: { title, date, time, timezone, location, note } };
}
