// Standalone Google Account authentication using Google Identity Services (GIS).
// Access tokens are kept strictly in JavaScript memory (never written to localStorage or sessionStorage).

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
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

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsOauth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOauth2;
      };
    };
  }
}

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GOOGLE_AUTH_SCOPES = 'openid email profile';

let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;
let currentUser: AppUser | null = null;
let cachedClientId: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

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

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in the browser.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Failed to load Google Identity Services script.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

async function resolveGoogleClientId(): Promise<string> {
  if (cachedClientId) return cachedClientId;

  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (envId) {
    cachedClientId = envId;
    return envId;
  }

  try {
    const res = await fetch('/api/user-setup/auth-config', {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = (await res.json()) as { googleClientId?: string };
      const serverId = (json.googleClientId || '').trim();
      if (serverId) {
        cachedClientId = serverId;
        return serverId;
      }
    }
  } catch {
    // ignore fetch error and fall through to configuration error
  }

  return '';
}

function buildAppUser(profile: {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
}): AppUser {
  return {
    uid: profile.sub,
    email: profile.email ?? null,
    displayName: profile.name ?? profile.email ?? null,
    photoURL: profile.picture ?? null,
    emailVerified: Boolean(profile.email_verified),
    getIdToken: async () => {
      if (!cachedAccessToken || Date.now() >= tokenExpiresAt - 15_000) {
        throw new Error('Google session expired. Please sign in again.');
      }
      return cachedAccessToken;
    },
  };
}

export function getCurrentUser(): AppUser | null {
  return currentUser;
}

export function onAuthStateChanged(listener: AuthListener): () => void {
  listeners.add(listener);
  // Emit current in-memory auth state asynchronously to match standard subscriber semantics
  queueMicrotask(() => {
    if (listeners.has(listener)) {
      listener(currentUser);
    }
  });
  return () => {
    listeners.delete(listener);
  };
}

export async function signInWithGoogle(): Promise<AppUser> {
  const clientId = await resolveGoogleClientId();
  if (!clientId) {
    throw new Error(
      'Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID (and GOOGLE_CLIENT_ID on the server) from your Google Cloud OAuth 2.0 Web Client.',
    );
  }

  await loadGisScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services could not be initialized.');
  }

  const tokenResp = await new Promise<GoogleTokenResponse>((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_AUTH_SCOPES,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new Error(
              response.error_description ||
                response.error ||
                'Google Sign-In did not return an access token.',
            ),
          );
          return;
        }
        resolve(response);
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('Google Sign-In popup was closed before completing authentication.'));
          return;
        }
        reject(new Error(err.message || 'Google Sign-In popup could not be opened.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });

  const accessToken = tokenResp.access_token!;
  const expiresInSec = typeof tokenResp.expires_in === 'number' ? tokenResp.expires_in : 3600;

  const userInfoRes = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!userInfoRes.ok) {
    throw new Error('Unable to fetch verified Google account profile.');
  }

  const profile = (await userInfoRes.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
    email_verified?: boolean;
  };
  if (!profile.sub) {
    throw new Error('Google account profile is missing a user identifier.');
  }

  cachedAccessToken = accessToken;
  tokenExpiresAt = Date.now() + expiresInSec * 1000;
  currentUser = buildAppUser({
    sub: profile.sub,
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
    email_verified: profile.email_verified,
  });

  notifyListeners(currentUser);
  return currentUser;
}

export async function signOutGoogle(): Promise<void> {
  const tokenToRevoke = cachedAccessToken;
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  currentUser = null;
  notifyListeners(null);

  if (tokenToRevoke && typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(tokenToRevoke);
    } catch {
      // best-effort revoke
    }
  }
}
