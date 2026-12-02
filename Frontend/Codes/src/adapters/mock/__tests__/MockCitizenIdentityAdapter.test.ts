import { beforeEach, describe, expect, it } from 'vitest';
import { MockCitizenIdentityAdapter } from '@/adapters/mock/MockCitizenIdentityAdapter';
import { getDemoTicketRefs, saveDemoTicketRefs } from '@/lib/storage';

beforeEach(() => {
  localStorage.clear();
});

describe('MockCitizenIdentityAdapter', () => {
  it('creates a visitor identity and restores it after reload', async () => {
    const firstAdapter = new MockCitizenIdentityAdapter();
    const signedIn = await firstAdapter.signIn(true);

    expect(signedIn.isDemo).toBe(true);
    expect(signedIn.identity.role).toBe('citizen');
    expect(signedIn.identity.label).toBe('Visitor');

    const restoredAdapter = new MockCitizenIdentityAdapter();
    expect(restoredAdapter.getIdentity()?.role).toBe('citizen');
    expect(restoredAdapter.getIdentity()?.id).toBe(signedIn.identity.id);
  });

  it('clears ticket references when the active identity changes', async () => {
    const adapter = new MockCitizenIdentityAdapter();
    await adapter.signIn(true);
    saveDemoTicketRefs(['previous-citizen-ticket']);

    await adapter.signOut();
    await adapter.signIn(false);

    expect(getDemoTicketRefs()).toEqual([]);
  });

  it('clears persisted identity and ticket references on sign-out', async () => {
    const adapter = new MockCitizenIdentityAdapter();
    await adapter.signIn(true);
    saveDemoTicketRefs(['previous-citizen-ticket']);
    await adapter.signOut();

    expect(getDemoTicketRefs()).toEqual([]);
    expect(adapter.getIdentity()).toBeNull();
    expect(new MockCitizenIdentityAdapter().getIdentity()).toBeNull();
  });
});
