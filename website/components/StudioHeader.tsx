export function StudioHeader() {
  return (
    <header className="studio-header">
      <a href="#start" className="wordmark">
        elevate<span> / spatial study</span>
      </a>
      <nav className="header-nav" aria-label="Primary sections">
        <span className="concept-pill">Independent Concept · Schematic Only</span>
        <a href="#explore">Explore towers ↓</a>
        <a href="#plans">Layouts</a>
      </nav>
    </header>
  );
}
