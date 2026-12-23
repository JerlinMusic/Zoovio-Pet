import assert from 'node:assert/strict';
import test from 'node:test';
import { getBookingCancellationDeadline } from './bookingCancellation';

test('owner deadline is exactly four hours in Bogotá even when their device is elsewhere', () => {
  assert.deepEqual(getBookingCancellationDeadline('2026-12-08', '02:15', new Date('2026-12-08T00:00:00-03:00')), {
    date: '2026-12-07',
    time: '22:15',
    dateTime: '2026-12-07T22:15:00-05:00',
    isOpen: true,
  });
  assert.equal(getBookingCancellationDeadline('2026-12-08', '02:15', new Date('2026-12-08T03:15:00Z'))?.isOpen, true);
  assert.equal(getBookingCancellationDeadline('2026-12-08', '02:15', new Date('2026-12-08T03:15:00.001Z'))?.isOpen, false);
});

test('invalid dates and time are not shown as valid cancellation deadlines', () => {
  for (const [date, time] of [['2027-02-29', '09:00'], ['2026-12-08', '24:00'], ['2026-1-03', '08:00'], ['2026-12-08', '']]) {
    assert.equal(getBookingCancellationDeadline(date, time), null);
  }
});
