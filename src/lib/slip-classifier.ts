import type { MyAccount, ParsedSlipData, SlipClassificationResult } from './types';

const THAI_EN_HONORIFICS =
  /^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|mr\.?|mrs\.?|ms\.?|miss)\s*/i;

export function normalizeThaiName(name: string): string {
  if (!name) return '';
  let cleaned = name.trim().toLowerCase();
  cleaned = cleaned.replace(THAI_EN_HONORIFICS, '');
  // Remove common punctuation/spaces/dots/mask asterisks
  cleaned = cleaned.replace(/[.\-_,()/*]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned;
}

export function extractVisibleDigits(acct: string): string {
  if (!acct) return '';
  return acct.replace(/\D/g, '');
}

export function matchesMyAccount(
  partyName: string,
  partyAccount: string,
  myAccounts: Pick<MyAccount, 'account_name' | 'account_number'>[]
): boolean {
  if (!myAccounts || myAccounts.length === 0) return false;

  const partyDigits = extractVisibleDigits(partyAccount);
  const normPartyName = normalizeThaiName(partyName);

  for (const mine of myAccounts) {
    const myDigits = extractVisibleDigits(mine.account_number);
    if (myDigits.length >= 3 && partyDigits.length >= 3) {
      if (partyDigits.includes(myDigits) || myDigits.includes(partyDigits)) {
        return true;
      }
      if (myDigits.length >= 4 && partyDigits.length >= 4) {
        if (myDigits.slice(-4) === partyDigits.slice(-4)) {
          return true;
        }
      }
    }

    const normMyName = normalizeThaiName(mine.account_name);
    if (normMyName.length >= 3 && normPartyName.length >= 3) {
      if (normPartyName.includes(normMyName) || normMyName.includes(normPartyName)) {
        return true;
      }
      // Also check if all significant tokens (>= 3 chars) of my account name appear in partyName
      // Helps with masked last names on slips like "สมชาย ใ." or "SOMCHAI J."
      const myTokens = normMyName.split(' ').filter((t) => t.length >= 3);
      const partyTokens = normPartyName.split(' ').filter((t) => t.length >= 1);
      if (myTokens.length >= 2 && partyTokens.length >= 2) {
        const firstMatches =
          partyTokens[0] === myTokens[0] ||
          partyTokens[0].startsWith(myTokens[0]) ||
          myTokens[0].startsWith(partyTokens[0]);
        const secondInitialMatches =
          partyTokens[1].length >= 1 &&
          myTokens[1].startsWith(partyTokens[1].slice(0, 1));
        if (firstMatches && secondInitialMatches && partyTokens[0].length >= 3) {
          return true;
        }
      }
    }
  }

  return false;
}

export function classifySlip(
  slip: Pick<
    ParsedSlipData,
    'senderName' | 'senderAccount' | 'senderBank' | 'receiverName' | 'receiverAccount' | 'receiverBank'
  >,
  myAccounts: Pick<MyAccount, 'account_name' | 'account_number'>[]
): SlipClassificationResult {
  const senderIsMe = matchesMyAccount(slip.senderName, slip.senderAccount, myAccounts);
  const receiverIsMe = matchesMyAccount(slip.receiverName, slip.receiverAccount, myAccounts);

  if (senderIsMe && receiverIsMe) {
    return {
      type: 'transfer',
      counterparty: slip.receiverName || slip.receiverAccount || 'บัญชีตัวเอง',
      bankName: slip.receiverBank || slip.senderBank || '',
      confidence: 'high',
      needsReview: false,
      reason: 'ผู้โอนและผู้รับตรงกับบัญชีของคุณทั้งคู่ (โอนระหว่างบัญชีตัวเอง)',
    };
  }

  if (senderIsMe && !receiverIsMe) {
    return {
      type: 'expense',
      counterparty: slip.receiverName || slip.receiverAccount || '',
      bankName: slip.senderBank || slip.receiverBank || '',
      confidence: 'high',
      needsReview: false,
      reason: 'ผู้โอนตรงกับบัญชีของคุณ → บันทึกเป็นรายจ่าย',
    };
  }

  if (receiverIsMe && !senderIsMe) {
    return {
      type: 'income',
      counterparty: slip.senderName || slip.senderAccount || '',
      bankName: slip.receiverBank || slip.senderBank || '',
      confidence: 'high',
      needsReview: false,
      reason: 'ผู้รับตรงกับบัญชีของคุณ → บันทึกเป็นรายรับ',
    };
  }

  return {
    type: 'expense',
    counterparty: slip.receiverName || slip.senderName || '',
    bankName: slip.senderBank || slip.receiverBank || '',
    confidence: 'low',
    needsReview: true,
    reason:
      myAccounts.length === 0
        ? 'ยังไม่ได้ตั้งค่า "บัญชีของฉัน" กรุณายืนยันว่าเป็นรายรับหรือรายจ่าย'
        : 'ชื่อ/เลขบัญชีบนสลิปไม่ตรงกับบัญชีที่ตั้งไว้ กรุณายืนยันประเภท',
  };
}

const THAI_MONTH_MAP: Record<string, number> = {
  'ม.ค.': 1,
  'ม.ค': 1,
  มกราคม: 1,
  'ก.พ.': 2,
  'ก.พ': 2,
  กุมภาพันธ์: 2,
  'มี.ค.': 3,
  'มี.ค': 3,
  มีนาคม: 3,
  'เม.ย.': 4,
  'เม.ย': 4,
  เมษายน: 4,
  'พ.ค.': 5,
  'พ.ค': 5,
  พฤษภาคม: 5,
  'มิ.ย.': 6,
  'มิ.ย': 6,
  มิถุนายน: 6,
  'ก.ค.': 7,
  'ก.ค': 7,
  กรกฎาคม: 7,
  'ส.ค.': 8,
  'ส.ค': 8,
  สิงหาคม: 8,
  'ก.ย.': 9,
  'ก.ย': 9,
  กันยายน: 9,
  'ต.ค.': 10,
  'ต.ค': 10,
  ตุลาคม: 10,
  'พ.ย.': 11,
  'พ.ย': 11,
  พฤศจิกายน: 11,
  'ธ.ค.': 12,
  'ธ.ค': 12,
  ธันวาคม: 12,
};

function convertYearToCE(rawYear: number): number {
  if (rawYear >= 2400) return rawYear - 543;
  if (rawYear >= 60 && rawYear <= 99) return 2500 + rawYear - 543;
  if (rawYear < 100) return 2000 + rawYear;
  return rawYear;
}

const THAI_DATE_REGEX =
  /(\d{1,2})\s*(ม\.?ค\.?|มกราคม|ก\.?พ\.?|กุมภาพันธ์|มี\.?ค\.?|มีนาคม|เม\.?ย\.?|เมษายน|พ\.?ค\.?|พฤษภาคม|มิ\.?ย\.?|มิถุนายน|ก\.?ค\.?|กรกฎาคม|ส\.?ค\.?|สิงหาคม|ก\.?ย\.?|กันยายน|ต\.?ค\.?|ตุลาคม|พ\.?ย\.?|พฤศจิกายน|ธ\.?ค\.?|ธันวาคม)\s*(\d{2,4})/;

function validateIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function tryParseSlipDate(rawDate: string | null | undefined): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();

  let year = 0;
  let month = 0;
  let day = 0;

  const iso4Match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  const be2IsoMatch = /^(\d{2})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/.exec(trimmed);
  const thaiMatch = THAI_DATE_REGEX.exec(trimmed);

  if (thaiMatch) {
    day = Number(thaiMatch[1]);
    const monthToken = thaiMatch[2].trim();
    month =
      THAI_MONTH_MAP[monthToken] ??
      THAI_MONTH_MAP[`${monthToken.replace(/\.$/, '')}.`] ??
      0;
    year = convertYearToCE(Number(thaiMatch[3]));
  } else if (iso4Match) {
    year = convertYearToCE(Number(iso4Match[1]));
    month = Number(iso4Match[2]);
    day = Number(iso4Match[3]);
  } else if (be2IsoMatch && Number(be2IsoMatch[1]) >= 60) {
    year = convertYearToCE(Number(be2IsoMatch[1]));
    month = Number(be2IsoMatch[2]);
    day = Number(be2IsoMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = convertYearToCE(Number(dmyMatch[3]));
  } else {
    return null;
  }

  return validateIsoDate(year, month, day);
}

export function normalizeSlipDate(
  rawDate: string | null | undefined,
  fallbackDate: string
): string {
  return tryParseSlipDate(rawDate) ?? fallbackDate;
}

export function extractDateFromReferenceId(
  refId: string | null | undefined
): string | null {
  if (!refId) return null;
  const cleaned = refId.trim();
  const match = /^[A-Z]{0,4}(20[2-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:\d|$)/i.exec(
    cleaned
  );
  if (!match) return null;
  return validateIsoDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function resolveSlipDate(params: {
  rawDateText?: string | null;
  isoDate?: string | null;
  referenceId?: string | null;
  fallbackDate: string;
}): string {
  return (
    extractDateFromReferenceId(params.referenceId) ??
    tryParseSlipDate(params.rawDateText) ??
    tryParseSlipDate(params.isoDate) ??
    params.fallbackDate
  );
}

export function normalizeSlipTime(rawTime: string | null | undefined): string {
  if (!rawTime) return '';
  const match = /(\d{1,2}):(\d{2})/.exec(rawTime.trim());
  if (!match) return '';
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
