// Username & password authentication client backed by server-side scrypt hashing
// and HMAC-SHA256 bearer tokens held strictly in JavaScript memory (never in localStorage/sessionStorage).

export interface AppUser {
  uid: string;
  username: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  isAdmin?: boolean;
  getIdToken: () => Promise<string>;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'tonyhavelka@gmail.com';
export const ADMIN_EMAILS = [
  'tonyhavelka@gmail.com',
  'vitoscarnecchia@gmail.com',
];

export function isAdminEmail(email?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return ADMIN_EMAILS.includes(normalized);
}

export function isAdminUser(user?: AppUser | null): boolean {
  if (!user) return false;
  return Boolean(user.isAdmin || isAdminEmail(user.email) || isAdminEmail(user.username));
}

interface AuthApiResponse {
  ok?: boolean;
  error?: string;
  token?: string;
  expiresInSec?: number;
  user?: {
    uid: string;
    username: string;
    email: string;
    name: string;
    isAdmin?: boolean;
  };
}

let cachedToken: string | null = null;
let tokenExpiresAt = 0;
let currentUser: AppUser | null = null;

type AuthListener = (user: AppUser | null) => void;
const listeners = new Set<AuthListener>();

function notifyListeners(user: AppUser | null) {
  listeners.forEach((listener) => {
    try {
      listener(user);
    } catch {
      // ignore listener errors
    }
  });
}

function buildAppUser(profile: NonNullable<AuthApiResponse['user']>): AppUser {
  return {
    uid: profile.uid,
    username: profile.username,
    email: profile.email || profile.username,
    displayName: profile.name || profile.username,
    photoURL: null,
    emailVerified: true,
    isAdmin: Boolean(profile.isAdmin),
    getIdToken: async () => {
      if (!cachedToken || Date.now() >= tokenExpiresAt - 15_000) {
        throw new Error('Your session has expired. Please sign in again.');
      }
      return cachedToken;
    },
  };
}

export function getCurrentUser(): AppUser | null {
  return currentUser;
}

export function onAuthStateChanged(listener: AuthListener): () => void {
  listeners.add(listener);
  queueMicrotask(() => {
    if (listeners.has(listener)) {
      listener(currentUser);
    }
  });
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithCredentials(username: string, password: string): Promise<AppUser> {
  const res = await fetch('/api/user-setup/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username: username.trim(), password }),
  });

  const data = (await res.json().catch(() => ({}))) as AuthApiResponse;
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Invalid username or password.');
  }

  const ttlSec = typeof data.expiresInSec === 'number' ? data.expiresInSec : 86_400;
  cachedToken = data.token;
  tokenExpiresAt = Date.now() + ttlSec * 1000;
  currentUser = buildAppUser(data.user);
  notifyListeners(currentUser);
  return currentUser;
}

export async function signUpWithCredentials(
  username: string,
  password: string,
  displayName?: string,
): Promise<AppUser> {
  const res = await fetch('/api/user-setup/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      username: username.trim(),
      password,
      displayName: displayName?.trim() || undefined,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as AuthApiResponse;
  if (!res.ok || !data.ok || !data.token || !data.user) {
    throw new Error(data.error || 'Unable to create account.');
  }

  const ttlSec = typeof data.expiresInSec === 'number' ? data.expiresInSec : 86_400;
  cachedToken = data.token;
  tokenExpiresAt = Date.now() + ttlSec * 1000;
  currentUser = buildAppUser(data.user);
  notifyListeners(currentUser);
  return currentUser;
}

export async function signOutUser(): Promise<void> {
  const tokenToRevoke = cachedToken;
  cachedToken = null;
  tokenExpiresAt = 0;
  currentUser = null;
  notifyListeners(null);

  if (tokenToRevoke) {
    try {
      await fetch('/api/user-setup/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      });
    } catch {
      // best-effort server revocation
    }
  }
}
