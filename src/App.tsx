import { CompareScreen } from './screens/CompareScreen';
import { DecryptScreen } from './screens/DecryptScreen';
import { EncryptScreen } from './screens/EncryptScreen';
import { LearnScreen } from './screens/LearnScreen';
import { useTheme } from './lib/theme';
import { LabProvider, useLab, type Screen } from './state/LabContext';

const TABS: { id: Screen; label: string }[] = [
  { id: 'compare', label: 'Compare' },
  { id: 'encrypt', label: 'Encrypt' },
  { id: 'decrypt', label: 'Decrypt' },
  { id: 'learn', label: 'How it works' }
];

export function App() {
  return (
    <LabProvider>
      <Layout />
    </LabProvider>
  );
}

function Layout() {
  const { screen, goTo } = useLab();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
      <header className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <span className="font-semibold tracking-tight">AES Image Lab</span>
        <nav className="flex gap-1" aria-label="Sections">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => goTo(tab.id)}
              aria-current={screen === tab.id ? 'page' : undefined}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-muted hover:text-ink aria-[current]:bg-ink aria-[current]:text-paper"
            >
              {tab.label}
            </button>
          ))}
          <button
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="ml-1 rounded-md px-2.5 py-1.5 text-sm text-muted hover:text-ink"
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </nav>
      </header>

      <main className="flex-1 py-8">
        {screen === 'compare' && <CompareScreen />}
        {screen === 'encrypt' && <EncryptScreen />}
        {screen === 'decrypt' && <DecryptScreen />}
        {screen === 'learn' && <LearnScreen />}
      </main>

      <footer className="border-t border-line py-5 text-sm text-muted">
        SCE 422e course project. Everything runs in your browser: no image, key or passphrase leaves this device.
      </footer>
    </div>
  );
}
