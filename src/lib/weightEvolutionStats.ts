import type { WeightChartPoint } from '../components/PetWeightChart';

export interface MonthlyWeightStat {
  monthKey: string;
  label: string;
  fullLabel: string;
  count: number;
  sharePercent: number;
  avgWeightKg: number;
  minWeightKg: number;
  maxWeightKg: number;
  lastWeightKg: number;
  changeFromPrevKg: number | null;
  changeFromPrevPercent: number | null;
  vsBaselinePercent: number | null;
  latestPointKey: string;
}

export interface WeightDistributionSummary {
  totalRecords: number;
  monthsCount: number;
  peakMonth: MonthlyWeightStat | null;
  minMonthlyAvgKg: number | null;
  maxMonthlyAvgKg: number | null;
  overallChangePercent: number | null;
}

const SHORT_MONTH_FMT = new Intl.DateTimeFormat('es-CO', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});

const FULL_MONTH_FMT = new Intl.DateTimeFormat('es-CO', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatMonthLabels(monthKey: string): { label: string; fullLabel: string } {
  const [yRaw, mRaw] = monthKey.split('-');
  const year = Number(yRaw);
  const month = Number(mRaw);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return { label: monthKey, fullLabel: monthKey };
  }
  const date = new Date(Date.UTC(year, month - 1, 15));
  const rawShort = SHORT_MONTH_FMT.format(date).replace(/\./g, '').trim();
  const rawFull = FULL_MONTH_FMT.format(date).trim();
  return {
    label: rawShort.charAt(0).toUpperCase() + rawShort.slice(1),
    fullLabel: rawFull.charAt(0).toUpperCase() + rawFull.slice(1),
  };
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/**
 * Largest-remainder rounding so percentages across months sum cleanly to 100.0%.
 */
function distributePercentages(counts: number[]): number[] {
  const total = counts.reduce((sum, c) => sum + c, 0);
  if (total <= 0 || counts.length === 0) return counts.map(() => 0);

  const scaled = counts.map((count) => {
    const exact = (count / total) * 1000;
    const floored = Math.floor(exact);
    return { floored, remainder: exact - floored };
  });

  let remaining = 1000 - scaled.reduce((sum, item) => sum + item.floored, 0);
  const order = scaled
    .map((item, idx) => ({ idx, remainder: item.remainder }))
    .sort((a, b) => b.remainder - a.remainder || a.idx - b.idx);

  for (let i = 0; i < remaining && i < order.length; i += 1) {
    scaled[order[i].idx].floored += 1;
  }

  return scaled.map((item) => item.floored / 10);
}

export function computeMonthlyWeightStats(points: WeightChartPoint[]): MonthlyWeightStat[] {
  const buckets = new Map<string, WeightChartPoint[]>();

  for (const point of points) {
    if (!point || typeof point.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(point.date)) {
      continue;
    }
    if (!Number.isFinite(point.weightKg) || point.weightKg <= 0) {
      continue;
    }
    const monthKey = point.date.slice(0, 7);
    const list = buckets.get(monthKey);
    if (list) list.push(point);
    else buckets.set(monthKey, [point]);
  }

  const sortedEntries = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
  if (sortedEntries.length === 0) return [];

  const sharePercentages = distributePercentages(sortedEntries.map(([, list]) => list.length));

  let prevAvg: number | null = null;
  let baselineAvg: number | null = null;

  return sortedEntries.map(([monthKey, monthPoints], idx) => {
    const sortedMonthPoints = [...monthPoints].sort((a, b) => a.date.localeCompare(b.date));
    const weights = sortedMonthPoints.map((p) => p.weightKg);
    const avgWeightKg = roundTo(weights.reduce((sum, w) => sum + w, 0) / weights.length, 2);
    const minWeightKg = roundTo(Math.min(...weights), 2);
    const maxWeightKg = roundTo(Math.max(...weights), 2);
    const latestPoint = sortedMonthPoints[sortedMonthPoints.length - 1];
    const lastWeightKg = roundTo(latestPoint.weightKg, 2);

    if (baselineAvg === null) baselineAvg = avgWeightKg;

    const changeFromPrevKg =
      prevAvg !== null ? roundTo(avgWeightKg - prevAvg, 2) : null;
    const changeFromPrevPercent =
      prevAvg !== null && prevAvg > 0
        ? roundTo(((avgWeightKg - prevAvg) / prevAvg) * 100, 1)
        : null;
    const vsBaselinePercent =
      idx > 0 && baselineAvg > 0
        ? roundTo(((avgWeightKg - baselineAvg) / baselineAvg) * 100, 1)
        : idx === 0
        ? 0
        : null;

    prevAvg = avgWeightKg;
    const { label, fullLabel } = formatMonthLabels(monthKey);

    return {
      monthKey,
      label,
      fullLabel,
      count: sortedMonthPoints.length,
      sharePercent: sharePercentages[idx],
      avgWeightKg,
      minWeightKg,
      maxWeightKg,
      lastWeightKg,
      changeFromPrevKg,
      changeFromPrevPercent,
      vsBaselinePercent,
      latestPointKey: latestPoint.key,
    };
  });
}

export function computeWeightDistributionSummary(
  monthlyStats: MonthlyWeightStat[],
): WeightDistributionSummary {
  if (monthlyStats.length === 0) {
    return {
      totalRecords: 0,
      monthsCount: 0,
      peakMonth: null,
      minMonthlyAvgKg: null,
      maxMonthlyAvgKg: null,
      overallChangePercent: null,
    };
  }

  const totalRecords = monthlyStats.reduce((sum, item) => sum + item.count, 0);
  const peakMonth = monthlyStats.reduce((best, current) =>
    current.sharePercent > best.sharePercent ? current : best,
  );
  const avgs = monthlyStats.map((item) => item.avgWeightKg);
  const firstAvg = monthlyStats[0].avgWeightKg;
  const lastAvg = monthlyStats[monthlyStats.length - 1].avgWeightKg;
  const overallChangePercent =
    monthlyStats.length >= 2 && firstAvg > 0
      ? roundTo(((lastAvg - firstAvg) / firstAvg) * 100, 1)
      : null;

  return {
    totalRecords,
    monthsCount: monthlyStats.length,
    peakMonth,
    minMonthlyAvgKg: Math.min(...avgs),
    maxMonthlyAvgKg: Math.max(...avgs),
    overallChangePercent,
  };
}
