// Web Push without a library: the message is encrypted for one device (RFC 8291) and signed with this site's own key (RFC 8292).
type Bytes = Uint8Array<ArrayBuffer>;
export interface Device { endpoint: string; p256dh: string; auth: string }
export interface Keys { pub: string; jwk: JsonWebKey }

const utf = (s: string) => new TextEncoder().encode(s) as Bytes;
const join = (...parts: Uint8Array[]): Bytes => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
export const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Only the push services of the browsers. The address comes from outside, so nothing else is ever called */
export const allowed = (endpoint: string) => { try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(u.hostname); } catch { return false; } };

export async function newKeys(): Promise<Keys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}
async function derive(salt: Bytes, key: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}
export async function seal(text: string, d: Device): Promise<Bytes> {
  const theirs = unb64(d.p256dh), salt = crypto.getRandomValues(new Uint8Array(16)) as Bytes;
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, pair.privateKey, 256));
  const secret = await derive(unb64(d.auth), shared, join(utf('WebPush: info\0'), theirs, mine), 32);
  const key = await crypto.subtle.importKey('raw', await derive(salt, secret, utf('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: await derive(salt, secret, utf('Content-Encoding: nonce\0'), 12) }, key, join(utf(text), new Uint8Array([2])));
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, new Uint8Array(body));
}
export async function pass(endpoint: string, keys: Keys, site: string, now = Date.now()): Promise<string> {
  const part = (o: unknown) => b64(utf(JSON.stringify(o)));
  const said = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site })}`;
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${said}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf(said)))}, k=${keys.pub}`;
}
/** true: delivered to the push service. false: the device is gone. An error: try again later */
export async function send(d: Device, message: unknown, keys: Keys, site: string, urgent = false): Promise<boolean> {
  if (!allowed(d.endpoint)) return false;
  const r = await fetch(d.endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), body: await seal(JSON.stringify(message), d),
    headers: { Authorization: await pass(d.endpoint, keys, site), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '21600', Urgency: urgent ? 'high' : 'normal' },
  });
  if (r.ok) return true;
  if (r.status === 404 || r.status === 410) return false;
  throw new Error(`push ${r.status} ${(await r.text()).slice(0, 160)}`);
}
