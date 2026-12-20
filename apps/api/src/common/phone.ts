const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Normalises Bangladeshi mobile numbers to +8801XXXXXXXXX. Returns null when invalid. */
export function normalizeBdPhone(input: string): string | null {
  if (typeof input !== 'string') return null;
  let s = input
    .trim()
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[\s\-().]/g, '');
  if (s.startsWith('+880')) s = s.slice(4);
  else if (s.startsWith('880')) s = s.slice(3);
  else if (s.startsWith('0')) s = s.slice(1);
  return /^1[3-9]\d{8}$/.test(s) ? `+880${s}` : null;
}

export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  return phone.length <= 9 ? '***' : `${phone.slice(0, 6)}${'*'.repeat(phone.length - 9)}${phone.slice(-3)}`;
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const [name, domain] = email.split('@');
  return `${name.slice(0, 1)}***@${domain ?? ''}`;
}
