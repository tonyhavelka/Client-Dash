import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export interface VerifiedSessionCaller {
  uid: string;
  username: string;
  email: string;
  name: string;
  isAdmin: boolean;
}

interface StoredAuthUser {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: string;
}

const ADMIN_IDENTIFIERS = new Set([
  'tonyhavelka@gmail.com',
  'vitoscarnecchia@gmail.com',
]);

const USERNAME_PATTERN = /^[a-zA-Z0-9._@+-]{3,64}$/;
const MIN_PASSWORD_LEN = 6;
const MAX_PASSWORD_LEN = 128;
const TOKEN_TTL_SEC = 24 * 60 * 60; // 24 hours
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_MAX_ATTEMPTS = 30;

// Use process.env.SESSION_SECRET when provided; otherwise generate an ephemeral in-memory secret
const SESSION_SIGNING_KEY: Buffer = process.env.SESSION_SECRET
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest()
  : crypto.randomBytes(32);

function sanitizeDisplayName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  return cleaned || fallback;
}

function hashPassword(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(derivedKey.toString('hex'));
    });
  });
}

async function verifyPassword(password: string, salt: string, storedHashHex: string): Promise<boolean> {
  try {
    const derivedHex = await hashPassword(password, salt);
    const a = Buffer.from(derivedHex, 'hex');
    const b = Buffer.from(storedHashHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function createLocalAuthService(dataDir: string) {
  const usersFile = path.resolve(dataDir, 'auth-users.json');
  const revokedTokens = new Map<string, number>(); // tokenHash -> expMs
  const rateBuckets = new Map<string, { count: number; resetAt: number }>();

  function loadUsers(): StoredAuthUser[] {
    try {
      if (!fs.existsSync(usersFile)) return [];
      const parsed = JSON.parse(fs.readFileSync(usersFile, 'utf8')) as { users?: StoredAuthUser[] };
      return Array.isArray(parsed.users) ? parsed.users : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users: StoredAuthUser[]) {
    fs.mkdirSync(path.dirname(usersFile), { recursive: true });
    fs.writeFileSync(usersFile, JSON.stringify({ users }, null, 2), { encoding: 'utf8', mode: 0o600 });
  }

  function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const key = ip || 'local';
    const existing = rateBuckets.get(key);
    if (!existing || now >= existing.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
      return true;
    }
    if (existing.count >= RATE_MAX_ATTEMPTS) {
      return false;
    }
    existing.count += 1;
    return true;
  }

  function pruneRevoked() {
    const now = Date.now();
    for (const [k, expMs] of revokedTokens.entries()) {
      if (now >= expMs) revokedTokens.delete(k);
    }
  }

  function issueToken(user: StoredAuthUser): { token: string; expiresInSec: number } {
    const nowSec = Math.floor(Date.now() / 1000);
    const payload = {
      sub: user.uid,
      usr: user.username,
      iat: nowSec,
      exp: nowSec + TOKEN_TTL_SEC,
      jti: crypto.randomBytes(12).toString('base64url'),
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
    return { token: `${encoded}.${sig}`, expiresInSec: TOKEN_TTL_SEC };
  }

  function toCaller(user: StoredAuthUser): VerifiedSessionCaller {
    return {
      uid: user.uid,
      username: user.username,
      email: user.username.includes('@') ? user.usernameLower : `${user.usernameLower}@local.clientdash`,
      name: user.displayName,
      isAdmin: Boolean(user.isAdmin || ADMIN_IDENTIFIERS.has(user.usernameLower)),
    };
  }

  function verifyToken(token: string): VerifiedSessionCaller | null {
    if (!token || token.length > 2048) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    try {
      const expectedSig = crypto
        .createHmac('sha256', SESSION_SIGNING_KEY)
        .update(encoded)
        .digest('base64url');
      const a = Buffer.from(sig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const revokedExp = revokedTokens.get(tokenHash);
      if (revokedExp && Date.now() < revokedExp) return null;

      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        sub?: string;
        exp?: number;
      };
      const nowSec = Math.floor(Date.now() / 1000);
      if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
        return null;
      }

      const users = loadUsers();
      const user = users.find((u) => u.uid === payload.sub);
      if (!user) return null;
      return toCaller(user);
    } catch {
      return null;
    }
  }

  function revokeToken(token: string) {
    if (!token || token.length > 2048) return;
    pruneRevoked();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    revokedTokens.set(tokenHash, Date.now() + TOKEN_TTL_SEC * 1000);
  }

  async function signup(input: {
    username: unknown;
    password: unknown;
    displayName?: unknown;
  }): Promise<{ ok: true; user: VerifiedSessionCaller; token: string; expiresInSec: number } | { ok: false; status: number; error: string }> {
    const rawUsername = typeof input.username === 'string' ? input.username.trim() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!USERNAME_PATTERN.test(rawUsername)) {
      return {
        ok: false,
        status: 400,
        error: 'Username must be 3–64 characters and use letters, numbers, or . _ @ + -',
      };
    }
    if (password.length < MIN_PASSWORD_LEN || password.length > MAX_PASSWORD_LEN) {
      return {
        ok: false,
        status: 400,
        error: `Password must be between ${MIN_PASSWORD_LEN} and ${MAX_PASSWORD_LEN} characters.`,
      };
    }

    const usernameLower = rawUsername.toLowerCase();
    const users = loadUsers();
    if (users.some((u) => u.usernameLower === usernameLower)) {
      return {
        ok: false,
        status: 409,
        error: 'An account with that username already exists. Please log in instead.',
      };
    }

    const passwordSalt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashPassword(password, passwordSalt);
    const isFirstUser = users.length === 0;
    const isAdmin = isFirstUser || ADMIN_IDENTIFIERS.has(usernameLower);
    const displayName = sanitizeDisplayName(input.displayName, rawUsername);

    const newUser: StoredAuthUser = {
      uid: `usr_${crypto.randomBytes(12).toString('hex')}`,
      username: rawUsername,
      usernameLower,
      displayName,
      passwordSalt,
      passwordHash,
      isAdmin,
      createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    saveUsers(users);

    const { token, expiresInSec } = issueToken(newUser);
    return {
      ok: true,
      user: toCaller(newUser),
      token,
      expiresInSec,
    };
  }

  async function login(input: {
    username: unknown;
    password: unknown;
  }): Promise<{ ok: true; user: VerifiedSessionCaller; token: string; expiresInSec: number } | { ok: false; status: number; error: string }> {
    const rawUsername = typeof input.username === 'string' ? input.username.trim() : '';
    const password = typeof input.password === 'string' ? input.password : '';

    if (!rawUsername || !password || password.length > MAX_PASSWORD_LEN) {
      return { ok: false, status: 400, error: 'Please enter both your username and password.' };
    }

    const usernameLower = rawUsername.toLowerCase();
    const users = loadUsers();
    const found = users.find((u) => u.usernameLower === usernameLower);

    if (!found) {
      // Perform dummy scrypt check to avoid obvious timing difference
      await hashPassword(password, '00000000000000000000000000000000');
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }

    const valid = await verifyPassword(password, found.passwordSalt, found.passwordHash);
    if (!valid) {
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }

    const { token, expiresInSec } = issueToken(found);
    return {
      ok: true,
      user: toCaller(found),
      token,
      expiresInSec,
    };
  }

  function requireCaller(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Please sign in to access this route.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const caller = verifyToken(token);
    if (!caller) {
      res.status(401).json({ error: 'Your session is invalid or expired. Please sign in again.' });
      return;
    }
    (req as Request & { sessionCaller?: VerifiedSessionCaller }).sessionCaller = caller;
    next();
  }

  function getCaller(req: Request): VerifiedSessionCaller {
    return (req as Request & { sessionCaller: VerifiedSessionCaller }).sessionCaller;
  }

  return {
    checkRateLimit,
    signup,
    login,
    verifyToken,
    revokeToken,
    requireCaller,
    getCaller,
  };
}
