import assert from 'node:assert/strict';
import test from 'node:test';
import { getBookingClock, isFutureBookingSlot } from './bookingClock';

test('booking follows Bogotá across midnight regardless of the device timezone', () => {
  assert.deepEqual(getBookingClock(new Date('2026-12-06T03:00:00Z')), { date: '2026-12-05', time: '22:00' });
  assert.deepEqual(getBookingClock(new Date('2026-12-06T05:00:00Z')), { date: '2026-12-06', time: '00:00' });
});

test('only strictly future slots may be selected or submitted', () => {
  const clock = getBookingClock(new Date('2026-12-06T13:00:15Z'));
  assert.equal(isFutureBookingSlot('2026-12-05', '18:00', clock), false);
  assert.equal(isFutureBookingSlot('2026-12-06', '07:30', clock), false);
  assert.equal(isFutureBookingSlot('2026-12-06', '08:00', clock), false);
  assert.equal(isFutureBookingSlot('2026-12-06', '08:30', clock), true);
  assert.equal(isFutureBookingSlot('2026-12-07', '08:00', clock), true);
  assert.equal(isFutureBookingSlot('2026-12-07', '99:00', clock), false);
  assert.equal(isFutureBookingSlot('', '08:00', clock), false);
});
