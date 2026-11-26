import { projectData } from '../store/useElevateStore';

export function SiteFooter() {
  return (
    <footer className="studio-footer">
      <span>
        Independent visualization concept. Not commissioned by, affiliated with or endorsed by
        Conscient or Hines. No live pricing, availability or booking.
      </span>
      <a href={projectData.sources.developer} target="_blank" rel="noopener noreferrer">
        Developer information ↗
      </a>
    </footer>
  );
}
