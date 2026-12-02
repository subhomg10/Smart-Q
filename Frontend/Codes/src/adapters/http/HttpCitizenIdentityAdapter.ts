/**
 * Real identity adapter for the SMART-Q FastAPI backend.
 * Authentication tokens are verified and issued by the backend; the page
 * components only pass provider credentials through this adapter.
 */

import type {
  CitizenIdentity,
  CitizenIdentityAdapter,
  CitizenSignInResult,
} from '@/adapters/CitizenIdentityAdapter';
import { createHttpClient } from '@/services/apiClient';
import { clearDemoTicketRefs } from '@/lib/storage';
import { disableQueueNotifications } from '@/services/pushNotifications';
import {
  clearAuthSession,
  getAuthSession,
  saveAuthSession,
  type AuthSession,
} from '@/services/authSession';

interface SessionDto {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  identity: {
    id: string;
    label: string;
    created_at: string;
    role: 'citizen' | 'admin';
  };
}

function toSession(dto: SessionDto): AuthSession {
  return {
    accessToken: dto.access_token,
    tokenType: dto.token_type,
    expiresIn: dto.expires_in,
    identity: {
      id: dto.identity.id,
      label: dto.identity.label,
      createdAt: dto.identity.created_at,
      role: dto.identity.role,
    },
  };
}

function toIdentity(session: AuthSession): CitizenIdentity {
  return {
    id: session.identity.id,
    label: session.identity.label,
    createdAt: session.identity.createdAt,
    role: session.identity.role,
  };
}

export class HttpCitizenIdentityAdapter implements CitizenIdentityAdapter {
  readonly isDemo = false;
  readonly mode = 'api' as const;
  private readonly http = createHttpClient(import.meta.env.VITE_API_BASE_URL?.trim() ?? '');
  private readonly handlers = new Set<(identity: CitizenIdentity | null) => void>();

  async signIn(visitorEntry: boolean): Promise<CitizenSignInResult> {
    try {
      const { data } = await this.http.post<SessionDto>('/api/auth/visitor', {
        entry_mode: visitorEntry ? 'visitor' : 'citizen',
      });
      return this.completeSignIn(data);
    } catch (error) {
      throw new Error(this.readError(error, 'Unable to create a citizen session.'));
    }
  }



  async signInAdmin(email: string, password: string): Promise<CitizenSignInResult> {
    if (!email.trim() || !password) {
      throw new Error('Enter your official email and password.');
    }
    try {
      const { data } = await this.http.post<SessionDto>('/api/auth/admin', {
        admin_email: email.trim(),
        admin_pwd: password,
      });
      return this.completeSignIn(data);
    } catch (error) {
      throw new Error(this.readError(error, 'Operator sign-in failed.'));
    }
  }

  async signOut(): Promise<void> {
    await disableQueueNotifications();
    clearDemoTicketRefs();
    clearAuthSession();
    this.notify(null);
  }

  getIdentity(): CitizenIdentity | null {
    const session = getAuthSession();
    return session ? toIdentity(session) : null;
  }

  onIdentityChange(handler: (identity: CitizenIdentity | null) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private async completeSignIn(dto: SessionDto): Promise<CitizenSignInResult> {
    const session = toSession(dto);
    const previous = getAuthSession();
    const sameCitizen = previous?.identity.role === 'citizen'
      && session.identity.role === 'citizen'
      && previous.identity.id === session.identity.id;

    // Keep the device subscription when the citizen simply signs in again.
    // When switching identities, unlink the previous account before replacing its token.
    if (!sameCitizen) {
      await disableQueueNotifications();
      clearDemoTicketRefs();
    }
    saveAuthSession(session);
    const identity = toIdentity(session);
    this.notify(identity);
    return { identity, isDemo: false };
  }

  private notify(identity: CitizenIdentity | null): void {
    this.handlers.forEach((handler) => handler(identity));
  }

  private readError(error: unknown, fallback: string): string {
    if (error && typeof error === 'object' && 'response' in error) {
      const response = (error as { response?: { data?: { detail?: unknown } } }).response;
      const detail = response?.data?.detail;
      if (typeof detail === 'string') return detail;
      if (Array.isArray(detail)) {
        return detail.map((item) => String((item as { msg?: unknown }).msg ?? item)).join(', ');
      }
    }
    return error instanceof Error ? error.message : fallback;
  }
}
