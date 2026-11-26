import { useEffect } from 'react';
import { StudioHeader } from './components/StudioHeader';
import { ExploreStage } from './components/ExploreStage';
import { BlueprintSection } from './components/BlueprintSection';
import { Interior3CStage } from './components/Interior3CStage';
import { SiteFooter } from './components/SiteFooter';
import { useElevateStore } from './store/useElevateStore';

export function App() {
  const hydrateFromSearch = useElevateStore((s) => s.hydrateFromSearch);
  const setReducedMotion = useElevateStore((s) => s.setReducedMotion);

  useEffect(() => {
    hydrateFromSearch(window.location.search);

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
  }, [hydrateFromSearch, setReducedMotion]);

  return (
    <>
      <StudioHeader />
      <main id="start">
        <ExploreStage />
        <BlueprintSection />
        <Interior3CStage />
      </main>
      <SiteFooter />
    </>
  );
}
