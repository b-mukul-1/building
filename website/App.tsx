import { useEffect } from 'react';
import { StudioHeader } from './components/StudioHeader';
import { HeroIntro } from './components/HeroIntro';
import { ExploreStage } from './components/ExploreStage';
import { BlueprintSection } from './components/BlueprintSection';
import { SiteFooter } from './components/SiteFooter';
import { useElevateStore } from './store/useElevateStore';

export function App() {
  const hydrateFromSearch = useElevateStore((s) => s.hydrateFromSearch);
  const setReducedMotion = useElevateStore((s) => s.setReducedMotion);

  useEffect(() => {
    hydrateFromSearch(window.location.search);

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [hydrateFromSearch, setReducedMotion]);

  return (
    <>
      <StudioHeader />
      <main id="start">
        <HeroIntro />
        <ExploreStage />
        <BlueprintSection />
      </main>
      <SiteFooter />
    </>
  );
}

export default App;
