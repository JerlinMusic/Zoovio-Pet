import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeMonthlyWeightStats,
  computeWeightDistributionSummary,
} from './weightEvolutionStats';

test('computeMonthlyWeightStats returns empty array for empty or invalid points', () => {
  assert.deepEqual(computeMonthlyWeightStats([]), []);
  assert.deepEqual(
    computeMonthlyWeightStats([
      { key: 'bad-date', date: 'sin-fecha', label: 'A', weightKg: 10 },
      { key: 'bad-weight', date: '2026-01-10', label: 'B', weightKg: 0 },
    ]),
    [],
  );
});

test('single month yields 100% share and baseline variation', () => {
  const stats = computeMonthlyWeightStats([
    { key: 'p1', date: '2026-03-04', label: 'Control 1', weightKg: 10 },
    { key: 'p2', date: '2026-03-20', label: 'Control 2', weightKg: 12 },
  ]);

  assert.equal(stats.length, 1);
  assert.equal(stats[0].monthKey, '2026-03');
  assert.equal(stats[0].count, 2);
  assert.equal(stats[0].sharePercent, 100);
  assert.equal(stats[0].avgWeightKg, 11);
  assert.equal(stats[0].minWeightKg, 10);
  assert.equal(stats[0].maxWeightKg, 12);
  assert.equal(stats[0].lastWeightKg, 12);
  assert.equal(stats[0].changeFromPrevKg, null);
  assert.equal(stats[0].changeFromPrevPercent, null);
  assert.equal(stats[0].vsBaselinePercent, 0);
  assert.equal(stats[0].latestPointKey, 'p2');
});

test('multiple months distribute percentages cleanly summing to 100.0% and track variations', () => {
  const stats = computeMonthlyWeightStats([
    { key: 'p1', date: '2026-01-05', label: 'Ene', weightKg: 10 },
    { key: 'p2', date: '2026-02-02', label: 'Feb 1', weightKg: 11 },
    { key: 'p3', date: '2026-02-18', label: 'Feb 2', weightKg: 11 },
    { key: 'p4', date: '2026-03-10', label: 'Mar', weightKg: 9.9 },
  ]);

  assert.equal(stats.length, 3);
  const sumShares = Math.round(stats.reduce((sum, s) => sum + s.sharePercent, 0) * 10) / 10;
  assert.equal(sumShares, 100);
  assert.deepEqual(
    stats.map((s) => s.sharePercent),
    [25, 50, 25],
  );

  // Month-over-month deltas
  assert.equal(stats[0].changeFromPrevPercent, null);
  assert.equal(stats[1].changeFromPrevKg, 1);
  assert.equal(stats[1].changeFromPrevPercent, 10);
  assert.equal(stats[2].changeFromPrevKg, -1.1);
  assert.equal(stats[2].changeFromPrevPercent, -10);
  assert.equal(stats[2].vsBaselinePercent, -1);

  const summary = computeWeightDistributionSummary(stats);
  assert.equal(summary.totalRecords, 4);
  assert.equal(summary.monthsCount, 3);
  assert.equal(summary.peakMonth?.monthKey, '2026-02');
  assert.equal(summary.minMonthlyAvgKg, 9.9);
  assert.equal(summary.maxMonthlyAvgKg, 11);
  assert.equal(summary.overallChangePercent, -1);
});

test('largest-remainder rounding keeps repeating thirds summing to 100.0%', () => {
  const stats = computeMonthlyWeightStats([
    { key: 'a', date: '2026-01-10', label: '1', weightKg: 5 },
    { key: 'b', date: '2026-02-10', label: '2', weightKg: 5.5 },
    { key: 'c', date: '2026-03-10', label: '3', weightKg: 6 },
  ]);

  const sumShares = Math.round(stats.reduce((sum, s) => sum + s.sharePercent, 0) * 10) / 10;
  assert.equal(sumShares, 100);
});
