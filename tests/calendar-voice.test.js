import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { calendarToday, interpretCalendar } from '../server/calendar-voice.js';
import { createVoiceService } from '../server/voice.js';
import { createResearchServer } from '../server/index.js';

const zone = 'Asia/Ho_Chi_Minh';
const base = { title: 'Cuộc hẹn đi ăn tối', location: '', note: '', multiple: false, ambiguous: false };
const run = (datePhrase, timePhrase, extra = {}, today = '2026-11-30') => {
  const original = `${timePhrase} ${datePhrase} có cuộc hẹn đi ăn tối.`;
  return interpretCalendar({ ...base, datePhrase, timePhrase, ...extra }, original, zone, today);
};

test('calendar resolves Vietnamese hours, explicit or inferred years and relative weekdays', () => {
  const event = { title: base.title, date: '2026-12-03', time: '19:00', timezone: zone, location: '', note: '' };
  assert.deepEqual(run('ngày mùng 3 tháng 12 năm 2026','19 giờ'), { purpose:'calendar_event', status:'ready', issue:'', event });
  assert.deepEqual(run('ngày mùng 3 tháng 12','7 giờ tối').event, event);
  assert.equal(run('ngày mai','7 giờ sáng').event.time, '07:00');
  assert.equal(run('ngày kia','12 giờ trưa').event.date, '2026-12-02');
  assert.equal(run('thứ Hai tuần sau','12 giờ trưa').event.date, '2026-12-07');
  assert.equal(calendarToday(zone, new Date('2026-11-29T18:00:00Z')), '2026-11-30');
  assert.equal(calendarToday('America/New_York', new Date('2026-11-29T18:00:00Z')), '2026-11-29');
});

test('calendar review prevents guessing missing, multiple, invalid or past inferred dates', () => {
  assert.equal(run('ngày mai','7 giờ').issue, 'missing');
  assert.equal(run('ngày 31 tháng 11','19 giờ').status, 'review');
  assert.equal(run('ngày mùng 3 tháng 2','19 giờ').issue, 'past_year');
  assert.equal(run('ngày mùng 3 tháng 2 năm 2025','19 giờ').event.date, '2025-02-03');
  assert.equal(run('ngày mai','19 giờ',{ multiple: true }).issue, 'multiple');
  assert.equal(run('cuối tuần này','19 giờ',{ ambiguous: true }).issue, 'ambiguous');
  assert.equal(run('ngày mai','19 giờ',{ location: 'Địa điểm không được nói' }).event.location, '');
  const original = '19 giờ ngày mùng 3 tháng 12 năm 2028 có cuộc hẹn đi ăn tối.';
  assert.equal(interpretCalendar({ ...base, datePhrase: 'ngày mùng 3 tháng 12', timePhrase: '19 giờ' }, original, zone, '2026-11-30').event.date, '2028-12-03');
});

test('calendar analysis uses the existing private structured-response provider', async () => {
  const original = '19 giờ ngày 3 tháng 12 năm 2026 có cuộc hẹn đi ăn tối.';
  const service = createVoiceService({ key: 'test-only', fetcher: async (url, request) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(request.body);
    assert.equal(body.input, original);
    assert.equal(body.store, false);
    assert.equal(body.text.format.name, 'spoken_calendar_event');
    return new Response(JSON.stringify({ status:'completed', output:[{ content:[{ type:'output_text', text:JSON.stringify({
      ...base, datePhrase:'ngày 3 tháng 12 năm 2026', timePhrase:'19 giờ',
    }) }] }] }));
  } });
  assert.equal((await service.extractCalendar(original, zone)).event.time, '19:00');
});

test('the new route needs an allowed origin and a verified bearer before invoking calendar analysis', async t => {
  let calls = 0;
  const server = createResearchServer({
    allowedOrigins: ['https://app.example'], authenticate: async token => token === 'fixture' ? { id: 'owner' } : null,
    voice: { extractCalendar: async (original, timezone) => { calls++; assert.equal(timezone, zone); return { original }; } },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}/api/voice/calendar_event`;
  const post = (origin, authorization) => fetch(url, { method:'POST', headers:{ origin, authorization, 'Content-Type':'application/json' },
    body:JSON.stringify({ original:'Ngày mai lúc 19 giờ', timezone:zone }) });
  assert.equal((await post('https://wrong.example','Bearer fixture')).status, 403);
  assert.equal((await post('https://app.example','Bearer rejected')).status, 401);
  assert.equal(calls, 0);
  const accepted = await post('https://app.example','Bearer fixture');
  assert.equal(accepted.status, 200);
  assert.equal(calls, 1);
});
