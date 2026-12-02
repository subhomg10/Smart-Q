import { AppProvider } from '@/context/AppContext';
import { PreferencesProvider } from '@/context/PreferencesContext';
import Router from './router';
import { QueueNotificationBridge } from '@/components/QueueNotificationBridge';

export default function App() {
  return (
    <PreferencesProvider>
      <AppProvider>
        <QueueNotificationBridge />
        <Router />
      </AppProvider>
    </PreferencesProvider>
  );
}
