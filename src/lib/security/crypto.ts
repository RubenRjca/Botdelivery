import crypto from 'crypto';
import { getServerEnv } from '@/lib/env';

const PREFIX = 'enc_v1:';

function getAesKey(): Buffer {
  const { encryptionKey } = getServerEnv();
  const buf = Buffer.from(encryptionKey, 'hex');
  if (buf.length !== 32) {
    return crypto.createHash('sha256').update(encryptionKey).digest();
  }
  return buf;
}

export function encryptPII(plaintext: string): string {
  if (!plaintext) return '';
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptPII(payload: string): string {
  if (!payload) return '';
  if (!payload.startsWith(PREFIX)) return payload;
  const parts = payload.slice(PREFIX.length).split(':');
  if (parts.length !== 3) return '[datos protegidos]';
  try {
    const key = getAesKey();
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '[datos cifrados]';
  }
}

export function maskPhone(phone: string): string {
  const clean = phone.replace(/\s+/g, '');
  if (clean.length <= 6) return '***' + clean.slice(-2);
  return clean.slice(0, 5) + '****' + clean.slice(-3);
}

export function maskCedula(cedula: string): string {
  const clean = cedula.trim();
  if (clean.length <= 4) return '****';
  return clean.slice(0, 2) + '****' + clean.slice(-3);
}

export function maskAddress(address: string): string {
  const clean = address.trim();
  if (clean.length <= 12) return 'Zona protegida';
  const words = clean.split(/\s+/);
  if (words.length <= 3) {
    return words[0] + ' ••• ' + words[words.length - 1];
  }
  return `${words.slice(0, 2).join(' ')} ••• (${words[words.length - 1]})`;
}

export function hmacOtp(value: string): string {
  const { otpSecret } = getServerEnv();
  return crypto.createHmac('sha256', otpSecret).update(value).digest('hex');
}

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateOrderCode(): string {
  const now = new Date();
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BOT-${yy}${mm}${dd}-${rand}`;
}
