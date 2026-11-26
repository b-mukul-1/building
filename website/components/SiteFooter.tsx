import { projectData } from '../store/useElevateStore';
import { usePlatformStore } from '../store/usePlatformStore';

export function SiteFooter() {
  const setAdminMode = usePlatformStore((s) => s.setAdminMode);

  return (
    <footer className="studio-footer">
      <span>
        Independent visualization concept. Not commissioned by, affiliated with or endorsed by
        Conscient or Hines. No live pricing, availability or booking.
      </span>
      <div className="footer-links">
        <a href={projectData.sources.developer} target="_blank" rel="noopener noreferrer">
          Developer information ↗
        </a>
        <button type="button" className="adv-link-btn" onClick={() => setAdminMode(true)}>
          Sales Admin Console ↗
        </button>
      </div>
    </footer>
  );
}
