/**
 * 资源贡献的起止日期（`YYYY-MM-DD`，上海日历日）。
 *
 * 两个字段都可为 `null`：`periodStart` 为 `null` 表示开始日期未知（只知截至某月），
 * `periodEnd` 为 `null` 表示仍在进行中。Hub 用开始日期判断是否落在版本时间窗口内，
 * 因此只有结束日期、没有开始日期的记录不参与自动匹配。
 */
export interface ResourcePeriod {
  periodStart: string | null;
  periodEnd: string | null;
}

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDate(value: string): CalendarDate {
  const match = DATE_PATTERN.exec(value);
  if (!match) throw new Error(`Invalid sponsor period date: ${value}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/** 该月最后一天（UTC 计算，避免本地时区影响）。 */
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** 开始日期：整月起始（1 日）只写到月，否则保留到日。 */
function formatStart(date: CalendarDate): string {
  return date.day === 1
    ? `${date.year}.${date.month}`
    : `${date.year}.${date.month}.${date.day}`;
}

/**
 * 结束日期：月末按「到该月底」省略到月（如 2025-08-31 → 2025.8）；
 * 12 月 31 日按年末约定俗成的写法保留到日（12.31）。
 */
function formatEnd(start: CalendarDate | null, end: CalendarDate): string {
  const monthEnd = end.day === daysInMonth(end.year, end.month);
  if (monthEnd && end.month !== 12) return `${end.year}.${end.month}`;
  return start && start.year === end.year
    ? `${end.month}.${end.day}`
    : `${end.year}.${end.month}.${end.day}`;
}

/**
 * 由结构化的起止日期生成支持页上的展示文案，与拆分前的 `period` 文本保持一致：
 * `2024.10 ~ 2025.8`、`2025.8 至今`、`~ 2025.8`、`2026.11`。
 */
export function formatResourcePeriod({ periodStart, periodEnd }: ResourcePeriod): string {
  const start = periodStart ? parseDate(periodStart) : null;
  const end = periodEnd ? parseDate(periodEnd) : null;

  if (!start) return end ? `~ ${formatEnd(null, end)}` : '';

  const startText = formatStart(start);
  if (!end) return `${startText} 至今`;

  // 整月支持（当月 1 日至月末）只展示一个月份，如 `2026.11`。
  if (
    start.day === 1 &&
    start.year === end.year &&
    start.month === end.month &&
    end.day === daysInMonth(end.year, end.month)
  ) {
    return startText;
  }

  return `${startText} ~ ${formatEnd(start, end)}`;
}
