import { Languages, Moon, Sun } from 'lucide-react';
import { usePreferences, type Language } from '@/context/PreferencesContext';

export function SitePreferences({ className = '' }: { className?: string }) {
  const { theme, language, setLanguage, toggleTheme, t } = usePreferences();
  return (
    <div className={`site-preferences ${className}`.trim()}>
      <label className="site-preferences__language" aria-label={t('Language')}>
        <Languages aria-hidden="true" size={16} />
        <select value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t('Language')}>
          <option value="en">English</option>
          <option value="bn">বাংলা</option>
          <option value="hi">हिन्दी</option>
        </select>
      </label>
      <button
        type="button"
        className="site-preferences__theme"
        onClick={toggleTheme}
        aria-label={t(theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme')}
        title={t(theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme')}
      >
        {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
      </button>
    </div>
  );
}

export default SitePreferences;
