import { FormError } from './catalog.js';

const email = 'hoquocdieu@gmail.com';
const cookie = '__Host-app-admin';
const lifetime = 12 * 60 * 60;
const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (text) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const equal = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.length === b.length &&
  crypto.subtle.timingSafeEqual(encoder.encode(a), encoder.encode(b));

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const params = { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000 };
  return hex(await crypto.subtle.deriveBits(params, key, 256));
}

export async function sessionId(request) {
  const value = request.headers
    .get('Cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((part) => part.startsWith(cookie + '='))
    ?.slice(cookie.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? digest(value) : null;
}

export function setSession(token = '') {
  return `${cookie}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${token ? lifetime : 0}`;
}

export function activeSessions(account) {
  return (account?.sessions || []).filter((s) => s.expires > Date.now());
}

// Only the digest of a randomly generated activation code is deployed.
// The code can never authenticate an already configured account.
export async function signIn(store, request, account, input, bootstrap, change) {
  const now = Date.now();
  const address = request.headers.get('CF-Connecting-IP') || 'local';
  const key = await digest(address);
  const failures = ((await store.get('attempts')) || []).filter((entry) => entry.until > now);
  if (failures.length >= 120 || failures.filter((entry) => entry.key === key).length >= 8)
    throw new FormError('Đăng nhập sai nhiều lần. Vui lòng thử lại sau 10 phút.', 429);

  const current = input.password;
  const valid =
    typeof current === 'string' &&
    current.length > 0 &&
    current.length <= 256 &&
    (change || input.email?.toLowerCase?.() === email) &&
    (account
      ? equal(account.hash, await hashPassword(current, account.salt))
      : equal(bootstrap, await digest(current)));
  if (!valid) {
    failures.push({ key, until: now + 600000 });
    await store.put('attempts', failures);
    await store.setAlarm(now + 600000);
    throw new FormError('Email hoặc thông tin đăng nhập không đúng.', 401);
  }
  if (!account || change) {
    if (
      typeof input.next !== 'string' ||
      input.next.trim().length < 14 ||
      input.next.length > 128 ||
      input.next === current
    )
      throw new FormError('Hãy chọn mật khẩu mới từ 14 đến 128 ký tự.');
    const salt = random();
    account = { salt, hash: await hashPassword(input.next, salt), sessions: [] };
  }
  const token = random();
  account.sessions = activeSessions(account).slice(-4);
  account.sessions.push({ id: await digest(token), expires: now + lifetime * 1000 });
  await store.put({ account, attempts: failures.filter((entry) => entry.key !== key) });
  return setSession(token);
}
