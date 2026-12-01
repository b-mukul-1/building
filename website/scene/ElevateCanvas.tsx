import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { WebGLFallback } from '../components/WebGLFallback';
import { useElevateStore } from '../store/useElevateStore';
import {
  detectWebGLSupport,
  getHardwareProfile,
  useViewportCanvasActive,
} from '../utils/deviceTier';

export { detectWebGLSupport };

const LazyElevateCanvasStage = lazy(() =>
  import('./ElevateCanvasStage').then((m) => ({ default: m.ElevateCanvasStage })),
);

export function ElevateCanvas() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const webglAvailable = useElevateStore((s) => s.webglAvailable);
  const setWebglAvailable = useElevateStore((s) => s.setWebglAvailable);
  const [contextLost, setContextLost] = useState(false);

  const hw = useMemo(() => getHardwareProfile(), []);
  const active = useViewportCanvasActive(wrapRef, hw.offscreenRootMargin, true);

  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, [setWebglAvailable]);

  if (!webglAvailable || contextLost) {
    return (
      <WebGLFallback
        contextLost={contextLost}
        onRetry={contextLost ? () => setContextLost(false) : undefined}
      />
    );
  }

  return (
    <div ref={wrapRef} style={{ width: '100%', height: '100%' }}>
      {active ? (
        <Suspense fallback={<div className="canvas-boot-veil">Loading 3D Site &amp; Skyline…</div>}>
          <LazyElevateCanvasStage onContextLost={() => setContextLost(true)} />
        </Suspense>
      ) : (
        <div className="canvas-boot-veil">3D Master Plan paused off-screen</div>
      )}
    </div>
  );
}
