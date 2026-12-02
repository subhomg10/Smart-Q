/**
 * Minimal browser session storage used by the HTTP adapters.
 * The server signs and verifies the access token; the frontend only stores it
 * and attaches it to API requests. Never put the signing secret in this file.
 */

export interface StoredIdentity {
  id: string;
  label: string;
  createdAt: string;
  role: 'citizen' | 'admin';
}

export interface AuthSession {
  accessToken: string;
  tokenType: 'bearer';
  expiresIn: number;
  identity: StoredIdentity;
}

const AUTH_SESSION_KEY = 'smartq:auth:session:v1';

export function getAuthSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (!session.accessToken || !session.identity?.id || !session.identity?.role) return null;
    return session;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return getAuthSession()?.accessToken ?? null;
}

export function saveAuthSession(session: AuthSession): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent('smartq:identity-changed'));
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AUTH_SESSION_KEY);
  window.dispatchEvent(new CustomEvent('smartq:identity-changed'));
}
