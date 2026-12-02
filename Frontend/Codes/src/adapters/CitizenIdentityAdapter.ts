/* SMART-Q identity contract.
   Mock mode provides local demo identities. API mode obtains a signed session
   from FastAPI and attaches it to later queue requests. */

export interface CitizenIdentity {
  id: string;
  label: string;
  createdAt: string;
  role?: 'citizen' | 'admin';
}

export interface CitizenSignInResult {
  identity: CitizenIdentity;
  isDemo: boolean;
}

export interface CitizenIdentityAdapter {
  readonly isDemo: boolean;
  readonly mode: 'mock' | 'api';
  /** false = standard citizen entry; true = explicit visitor entry. */
  signIn(visitorEntry: boolean): Promise<CitizenSignInResult>;
  signInAdmin(email: string, password: string): Promise<CitizenSignInResult>;
  signOut(): Promise<void>;
  getIdentity(): CitizenIdentity | null;
  onIdentityChange(handler: (identity: CitizenIdentity | null) => void): () => void;
}
