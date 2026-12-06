/**
 * Serverless 会话：把 OAuth token 与资料加密进 HttpOnly Cookie。
 * Vercel Functions 没有稳定的进程内存，不能用 Map 存会话。
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const VERSION = 'v1';

function key() {
  const secret = process.env.SESSION_SECRET || process.env.ZHIHU_OAUTH_APP_KEY;
  if (!secret) throw new Error('缺少 SESSION_SECRET 或 ZHIHU_OAUTH_APP_KEY');
  return createHash('sha256').update(`ktt-session:${secret}`).digest();
}

export function seal(payload) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');
}

export function open(value) {
  if (typeof value !== 'string' || !value) return null;
  const parts = value.split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) return null;
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key(),
      Buffer.from(parts[1], 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(parts[3], 'base64url')),
      decipher.final(),
    ]);
    return JSON.parse(plaintext.toString('utf8'));
  } catch {
    return null;
  }
}
