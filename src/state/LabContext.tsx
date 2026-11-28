import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadImageFromUrl, type LoadedImage } from '../lib/image';

/** State shared by all screens: the picture being worked on and the last package made. */

export interface PackageFile {
  fileName: string;
  json: string;
  /** Set only when coming straight from the Encrypt screen, to save retyping. */
  passphrase?: string;
}

export type Screen = 'compare' | 'encrypt' | 'decrypt' | 'learn';

interface Lab {
  image: LoadedImage | null;
  setImage: (image: LoadedImage) => void;
  packageFile: PackageFile | null;
  setPackageFile: (file: PackageFile | null) => void;
  screen: Screen;
  goTo: (screen: Screen) => void;
}

export const SAMPLES = [
  { name: 'tux-penguin.png', label: 'Tux', url: '/samples/tux-penguin.png' },
  { name: 'alice.png', label: 'Alice', url: '/samples/alice.png' }
];

const SCREENS: Screen[] = ['compare', 'encrypt', 'decrypt', 'learn'];
const LabContext = createContext<Lab | null>(null);

function screenFromHash(): Screen {
  const hash = window.location.hash.slice(1) as Screen;
  return SCREENS.includes(hash) ? hash : 'compare';
}

export function LabProvider({ children }: { children: ReactNode }) {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [packageFile, setPackageFile] = useState<PackageFile | null>(null);
  const [screen, setScreen] = useState<Screen>(screenFromHash);

  // Start with the assignment's penguin so no screen is ever empty.
  useEffect(() => {
    loadImageFromUrl(SAMPLES[0].url, SAMPLES[0].name).then(setImage, () => undefined);
  }, []);

  // The current screen lives in the URL hash, so the back button and links work.
  useEffect(() => {
    const onHashChange = () => setScreen(screenFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const goTo = (next: Screen) => {
    window.location.hash = next;
    window.scrollTo({ top: 0 });
  };

  return (
    <LabContext.Provider value={{ image, setImage, packageFile, setPackageFile, screen, goTo }}>
      {children}
    </LabContext.Provider>
  );
}

export function useLab(): Lab {
  const lab = useContext(LabContext);
  if (!lab) throw new Error('useLab must be used inside <LabProvider>.');
  return lab;
}
