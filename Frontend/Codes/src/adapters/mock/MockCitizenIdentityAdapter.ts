/* SMART-Q mock identity adapter. All identities in this adapter are demo-only. */

import type { CitizenIdentityAdapter, CitizenSignInResult, CitizenIdentity } from '../CitizenIdentityAdapter';
import { clearDemoIdentity, clearDemoTicketRefs, getDemoIdentity, saveDemoIdentity } from '@/lib/storage';

export class MockCitizenIdentityAdapter implements CitizenIdentityAdapter {
  readonly isDemo = true;
  readonly mode = 'mock' as const;
  private identity: CitizenIdentity | null = null;
  private handlers = new Set<(identity: CitizenIdentity | null) => void>();

  constructor() {
    const stored = getDemoIdentity();
    this.identity = stored ? { ...stored, role: stored.role ?? 'citizen' } : null;
  }

  async signIn(visitorEntry: boolean): Promise<CitizenSignInResult> {
    const existing = this.identity;
    const identity: CitizenIdentity = existing?.role === 'citizen'
      ? { ...existing, role: 'citizen' }
      : {
          id: `demo-citizen-${crypto.randomUUID()}`,
          label: visitorEntry ? 'Visitor' : 'Citizen',
          createdAt: new Date().toISOString(),
          role: 'citizen',
        };
    this.persist(identity);
    return { identity, isDemo: true };
  }



  async signInAdmin(_email: string, _password: string): Promise<CitizenSignInResult> {
    const identity: CitizenIdentity = {
      id: `demo-admin-${crypto.randomUUID()}`,
      label: 'SMC Operator (Demo)',
      createdAt: new Date().toISOString(),
      role: 'admin',
    };
    this.persist(identity);
    return { identity, isDemo: true };
  }

  async signOut(): Promise<void> {
    this.identity = null;
    clearDemoIdentity();
    clearDemoTicketRefs();
    this.notify(null);
  }

  getIdentity(): CitizenIdentity | null {
    return this.identity;
  }

  onIdentityChange(handler: (identity: CitizenIdentity | null) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private persist(identity: CitizenIdentity): void {
    if (this.identity?.id !== identity.id) clearDemoTicketRefs();
    this.identity = identity;
    saveDemoIdentity({
      id: identity.id,
      label: identity.label,
      createdAt: identity.createdAt,
      role: identity.role,
    });
    this.notify(identity);
  }

  private notify(identity: CitizenIdentity | null): void {
    this.handlers.forEach((handler) => handler(identity));
  }
}
