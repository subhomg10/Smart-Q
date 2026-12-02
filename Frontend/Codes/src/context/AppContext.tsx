/* eslint-disable react-refresh/only-export-components -- this module exports a context hook alongside the provider. */
/* One stable provider for the full client application. */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { SmartQApi } from '@/adapters/SmartQApi';
import type { CitizenIdentityAdapter } from '@/adapters/CitizenIdentityAdapter';
import { MockSmartQApi } from '@/adapters/mock/MockSmartQApi';
import { HttpSmartQApi } from '@/adapters/http/HttpSmartQApi';
import { MockCitizenIdentityAdapter } from '@/adapters/mock/MockCitizenIdentityAdapter';
import { HttpCitizenIdentityAdapter } from '@/adapters/http/HttpCitizenIdentityAdapter';

type DataMode = 'mock' | 'api';
interface AppContextValue { api: SmartQApi; identity: CitizenIdentityAdapter; dataMode: DataMode; }
const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const dataMode: DataMode = import.meta.env.VITE_DATA_MODE === 'mock' ? 'mock' : 'api';
  const value = useMemo<AppContextValue>(() => ({
    api: dataMode === 'api' ? new HttpSmartQApi() : new MockSmartQApi(),
    identity: dataMode === 'api' ? new HttpCitizenIdentityAdapter() : new MockCitizenIdentityAdapter(),
    dataMode,
  }), [dataMode]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
