import { CompareScreen } from './screens/CompareScreen';
import { DecryptScreen } from './screens/DecryptScreen';
import { EncryptScreen } from './screens/EncryptScreen';
import { LearnScreen } from './screens/LearnScreen';
import { useTheme } from './lib/theme';
import { LabProvider, useLab, type Screen } from './state/LabContext';

const TABS: { id: Screen; label: string; shortLabel: string }[] = [
  { id: 'compare', label: 'Compare', shortLabel: 'Compare' },
  { id: 'encrypt', label: 'Encrypt', shortLabel: 'Encrypt' },
  { id: 'decrypt', label: 'Decrypt', shortLabel: 'Decrypt' },
  { id: 'learn', label: 'How it works', shortLabel: 'Learn' }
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
      <header className="sticky top-0 z-10 -mx-4 flex items-center justify-between gap-4 border-b border-line bg-paper/95 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:px-6">
        <span className="font-semibold tracking-tight">AES Image Lab</span>

        {/* Wide screens: tabs in the header. Phones use the bottom bar below. */}
        <nav className="hidden gap-1 sm:flex" aria-label="Sections">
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
        </nav>

        <button
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink hover:border-ink"
        >
          <ThemeIcon dark={theme === 'dark'} />
        </button>
      </header>

      <main className="flex-1 py-8 pb-28 sm:pb-8">
        {/* All screens stay mounted and are only hidden, so nothing typed or computed is lost when switching tabs. */}
        <div hidden={screen !== 'compare'}>
          <CompareScreen />
        </div>
        <div hidden={screen !== 'encrypt'}>
          <EncryptScreen />
        </div>
        <div hidden={screen !== 'decrypt'}>
          <DecryptScreen />
        </div>
        <div hidden={screen !== 'learn'}>
          <LearnScreen />
        </div>
      </main>

      <footer className="mb-20 border-t border-line py-5 text-sm text-muted sm:mb-0">
        SCE 422e course project. Everything runs in your browser: no image, key or passphrase leaves this device.
      </footer>

      <nav
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
        aria-label="Sections"
      >
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => goTo(tab.id)}
            aria-current={screen === tab.id ? 'page' : undefined}
            className="border-t-2 border-transparent py-3.5 text-sm font-medium text-muted aria-[current]:border-cobalt aria-[current]:text-cobalt"
          >
            {tab.shortLabel}
          </button>
        ))}
      </nav>
    </div>
  );
}

/** Shows the theme you would switch TO: a moon in light mode, a sun in dark mode. */
function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden
    >
      {dark ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      )}
    </svg>
  );
}
