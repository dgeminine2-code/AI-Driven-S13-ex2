import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

const valid = {roomId: 1, owner: 'Nam', title: 'Họp thử', date: '2030-05-06', startTime: '09:00', endTime: '10:00'};

describe('Booking API safety', () => {
  let server;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.stop();
  });

  const post = (body) => server.api('/api/bookings', {method: 'POST', body});

  it('answers 400 with Vietnamese error and stays alive on malformed, empty, or null JSON across booking routes', async () => {
    const badRequests = [
      ['/api/bookings', {method: 'POST', body: '{bad'}],
      ['/api/bookings', {method: 'POST', body: ''}],
      ['/api/bookings', {method: 'POST', body: 'null'}],
      ['/api/bookings', {method: 'POST', body: '[]'}],
      ['/api/bookings', {method: 'POST', body: '{}'}],
      ['/api/bookings/1/cancel', {method: 'PATCH', body: '{bad'}],
      ['/api/bookings/1/cancel', {method: 'PATCH', body: 'null'}],
      ['/api/bookings/1/reschedule', {method: 'PATCH', body: '{bad'}],
      ['/api/bookings/1/reschedule', {method: 'PATCH', body: 'null'}],
    ];

    for (const [path, options] of badRequests) {
      const res = await server.api(path, options);
      assert.equal(res.status, 400, `Expected 400 for ${options.method} ${path} with body=${options.body}`);
      assert.equal(typeof res.body.error, 'string');
      assert.ok(res.body.error.length > 0);
    }

    const health = await server.api('/api/health');
    assert.equal(health.status, 200);
    assert.deepEqual(health.body, {ok: true});
  });

  it('rejects a title made of spaces only', async () => {
    assert.equal((await post(JSON.stringify({...valid, title: '   '}))).status, 400);
  });

  it('rejects a date that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-02-31'}))).status, 400);
  });

  it('rejects a room that does not exist', async () => {
    assert.equal((await post(JSON.stringify({...valid, roomId: 9999}))).status, 400);
  });

  it('moves a booking to a free time', async () => {
    assert.equal((await post(JSON.stringify({...valid, date: '2030-05-07'}))).status, 201);
    const list = (await server.api('/api/bookings')).body;
    const target = list.find((booking) => booking.date === '2030-05-07');
    const moved = await server.api(`/api/bookings/${target.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 200);
  });

  it('refuses to move a booking onto another one', async () => {
    await post(JSON.stringify({...valid, date: '2030-05-08'}));
    await post(JSON.stringify({...valid, date: '2030-05-08', startTime: '11:00', endTime: '12:00'}));
    const list = (await server.api('/api/bookings')).body;
    const second = list.find((booking) => booking.date === '2030-05-08' && booking.startTime === '11:00');
    const moved = await server.api(`/api/bookings/${second.id}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({startTime: '09:30', endTime: '10:30'}),
    });
    assert.equal(moved.status, 409);
  });
});
