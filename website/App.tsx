import { useEffect } from 'react';
import { StudioHeader } from './components/StudioHeader';
import { ExploreStage } from './components/ExploreStage';
import { BlueprintSection } from './components/BlueprintSection';
import { Interior3CStage } from './components/Interior3CStage';
import { WalkthroughStage } from './components/WalkthroughStage';
import { AdvisoryPlatformSection } from './components/AdvisoryPlatformSection';
import { CinemaTransitionOverlay } from './components/CinemaTransitionOverlay';
import { SalesGalleryOverlay } from './components/SalesGalleryOverlay';
import { AdminConsole } from './components/AdminConsole';
import { SiteFooter } from './components/SiteFooter';
import { useElevateStore } from './store/useElevateStore';
import { useWalkthroughStore } from './store/useWalkthroughStore';
import { useInteriorCustomizerStore } from './store/useInteriorCustomizerStore';
import { usePlatformStore } from './store/usePlatformStore';

export function App() {
  const hydrateFromSearch = useElevateStore((s) => s.hydrateFromSearch);
  const hydrateTourFromSearch = useInteriorCustomizerStore((s) => s.hydrateTourFromSearch);
  const setReducedMotion = useElevateStore((s) => s.setReducedMotion);
  const tower = useElevateStore((s) => s.tower);
  const floor = useElevateStore((s) => s.floor);
  const adminMode = usePlatformStore((s) => s.adminMode);

  useEffect(() => {
    useWalkthroughStore.getState().setBalconyTower(tower);
    if (floor >= 1) {
      useWalkthroughStore.getState().setBalconyFloor(floor);
    }
  }, [tower, floor]);

  useEffect(() => {
    hydrateFromSearch(window.location.search);
    hydrateTourFromSearch(window.location.search);

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mediaQuery.matches);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
  }, [hydrateFromSearch, hydrateTourFromSearch, setReducedMotion]);

  if (adminMode) {
    return <AdminConsole />;
  }

  return (
    <>
      <StudioHeader />
      <main id="start">
        <ExploreStage />
        <BlueprintSection />
        <Interior3CStage />
        <WalkthroughStage />
        <AdvisoryPlatformSection />
      </main>
      <CinemaTransitionOverlay />
      <SalesGalleryOverlay />
      <SiteFooter />
    </>
  );
}
