export function getBangkokToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getBangkokCurrentMonth(): string {
  return getBangkokToday().slice(0, 7);
}

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_MONTHS_FULL = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

export function formatThaiMonthShort(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr) + 543;
  const m = Number(mStr);
  if (!Number.isFinite(y) || m < 1 || m > 12) return month;
  return `${THAI_MONTHS_SHORT[m - 1]} ${String(y).slice(-2)}`;
}

export function formatThaiMonthLong(month: string): string {
  const [yStr, mStr] = month.split('-');
  const y = Number(yStr) + 543;
  const m = Number(mStr);
  if (!Number.isFinite(y) || m < 1 || m > 12) return month;
  return `${THAI_MONTHS_FULL[m - 1]} ${y}`;
}

export function formatThaiDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [yStr, mStr, dStr] = parts;
  const y = Number(yStr) + 543;
  const m = Number(mStr);
  const d = Number(dStr);
  if (m < 1 || m > 12 || !Number.isFinite(d)) return dateStr;
  return `${d} ${THAI_MONTHS_SHORT[m - 1]} ${String(y).slice(-2)}`;
}

export function formatBaht(amount: number, options?: { showSign?: boolean }): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);

  if (amount < 0) return `-฿${formatted}`;
  if (options?.showSign && amount > 0) return `+฿${formatted}`;
  return `฿${formatted}`;
}
