export function sanitizeText(input: string, maxLength = 500): string {
  if (!input) return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>?/gm, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLength);
}

export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) {
    return /^\+[1-9]\d{7,14}$/.test(cleaned) ? cleaned : null;
  }
  // Venezuelan local format e.g. 04121234567 -> +584121234567
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    return `+58${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('58') && cleaned.length === 12) {
    return `+${cleaned}`;
  }
  if (/^[1-9]\d{9,14}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

export function isValidHttpOrMapUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
