import config from '../firebase-applet-config.json';

export class ApiError extends Error {
  constructor(public code: string, message: string, public status = 400, public details?: unknown) { super(message); }
}
export class RestError extends Error {
  constructor(public status: number, public code: string) { super(`Firebase REST ${code}`); }
}
export interface BackendConfig {
  projectId: string; databaseId: string; apiKey: string;
  email: string; password: string; uid: string;
  authOrigin: string; firestoreOrigin: string;
}
export function backendConfig(): BackendConfig {
  const emulated = process.env.SALONBOOK_USE_EMULATORS === 'true';
  if (emulated && (process.env.NODE_ENV === 'production' || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)) {
    throw Error('Emulator mode requires both emulator hosts and a non-production environment.');
  }
  const projectId = emulated ? (process.env.GCLOUD_PROJECT ?? 'demo-salonbook-security') : config.projectId;
  if (emulated && !projectId.startsWith('demo-')) throw Error('Emulator project must start with demo-.');
  return {
    projectId, databaseId: config.firestoreDatabaseId, apiKey: emulated ? 'fake-key' : config.apiKey,
    email: process.env.BOOKING_BACKEND_EMAIL ?? '', password: process.env.BOOKING_BACKEND_PASSWORD ?? '', uid: process.env.BOOKING_BACKEND_UID ?? '',
    authOrigin: emulated ? `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com',
    firestoreOrigin: emulated ? `http://${process.env.FIRESTORE_EMULATOR_HOST}` : 'https://firestore.googleapis.com',
  };
}
export async function jsonRequest(url: string, init: RequestInit): Promise<unknown> {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  const data = await r.json() as { error?: { status?: string; message?: string } };
  if (!r.ok) throw new RestError(r.status, data.error?.status ?? (r.status === 409 ? 'ABORTED' : 'REQUEST_FAILED'));
  return data;
}
export class BackendIdentity {
  private cached?: { token: string; expires: number };
  private pending?: Promise<string>;
  constructor(readonly config: BackendConfig) {}
  configured() { return Boolean(this.config.email && this.config.password && this.config.uid); }
  async token(): Promise<string> {
    if (!this.configured()) throw new ApiError('unavailable', 'Rezervasiya serverinin giriş məlumatları hələ qurulmayıb.', 503);
    if (this.cached && this.cached.expires > Date.now()) return this.cached.token;
    if (!this.pending) this.pending = this.signIn().finally(() => { this.pending = undefined; });
    return this.pending;
  }
  private async signIn() {
    const d = await jsonRequest(`${this.config.authOrigin}/v1/accounts:signInWithPassword?key=${encodeURIComponent(this.config.apiKey)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: this.config.email, password: this.config.password, returnSecureToken: true }),
    }) as { idToken: string; localId: string; expiresIn: string };
    if (!d.idToken || d.localId !== this.config.uid) throw new ApiError('unavailable', 'Backend hesabının konfiqurasiyası uyğun deyil.', 503);
    this.cached = { token: d.idToken, expires: Date.now() + (Number(d.expiresIn) - 300) * 1000 };
    return d.idToken;
  }
  async verifyUser(header?: string): Promise<string> {
    if (!header?.startsWith('Bearer ') || header.length > 16_384) throw new ApiError('unauthenticated', 'Hesabınıza daxil olun.', 401);
    const token = header.slice(7);
    try {
      const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()) as { aud?: string; iss?: string; sub?: string; auth_time?: number; exp?: number };
      if (claims.aud !== this.config.projectId || claims.iss !== `https://securetoken.google.com/${this.config.projectId}` || !claims.sub || !claims.exp || claims.exp <= Date.now() / 1000) throw Error('Wrong project or expired token');
      // Firebase validates the token; parsing its claims alone never authorizes a request.
      const d = await jsonRequest(`${this.config.authOrigin}/v1/accounts:lookup?key=${encodeURIComponent(this.config.apiKey)}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }),
      }) as { users?: Array<{ localId: string; emailVerified?: boolean; disabled?: boolean; validSince?: string }> };
      const u = d.users?.[0];
      if (!u || u.localId !== claims.sub || u.disabled || Number(u.validSince ?? 0) > Number(claims.auth_time ?? 0)) throw Error('Invalid user');
      if (u.localId === this.config.uid || u.emailVerified !== true) throw new ApiError('permission-denied', 'E-poçt təsdiqlənməlidir.', 403);
      return u.localId;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      if (e instanceof RestError && e.status >= 500) throw new ApiError('unavailable', 'Giriş xidməti müvəqqəti əlçatan deyil.', 503);
      throw new ApiError('unauthenticated', 'Giriş etibarsızdır. Yenidən daxil olun.', 401);
    }
  }
}
export const SERVER_TIME = Symbol('server timestamp');
// Kept for the read-only setup probe. Booking commits use Firestore's SDK.
export type DocData = Record<string, unknown>;
export interface Snapshot { exists: boolean; data?: DocData }
export class RestDatabase {
  readonly name: string;
  readonly url: string;
  constructor(readonly identity: BackendIdentity) {
    const c = identity.config;
    this.name = `projects/${c.projectId}/databases/${c.databaseId}/documents`;
    this.url = `${c.firestoreOrigin}/v1/${this.name}`;
  }
  async request(suffix: string, body: unknown) {
    return jsonRequest(this.url + suffix, { method: 'POST', headers: { authorization: `Bearer ${await this.identity.token()}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  }
  async checkAccess() {
    const response = await this.request(':batchGet', { documents: [this.name + '/salons/booking-backend-access-check'] });
    if (!Array.isArray(response)) throw Error('Unexpected Firestore response');
  }
}
