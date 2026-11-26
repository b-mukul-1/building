import { projectData } from '../store/useElevateStore';

export function HeroIntro() {
  return (
    <section className="intro" aria-labelledby="hero-heading">
      <div className="eyebrow">SECTOR 59 / GURUGRAM / INDEPENDENT CONCEPT</div>
      <h1 id="hero-heading">
        From the city
        <br />
        to your sanctuary.
      </h1>
      <p>
        Five towers. One continuous architectural journey — built on primary-source HRERA and
        brochure records with zero invented unit allocations or unverified geometry.
      </p>
      <div className="cta-row">
        <a className="cta" href="#explore">
          Begin exploration ↗
        </a>
        <a className="ghost" href="#plans" style={{ padding: '10px 16px', border: '1px solid #cbb68e44' }}>
          Historical typical areas
        </a>
      </div>
      <div className="stats">
        <span>
          <b>{projectData.towers.length}</b> towers
        </span>
        <span>
          <b>{projectData.residences}</b> residences
        </span>
        <span>
          <b>{projectData.marketedAcres}</b> acres (marketed)
        </span>
      </div>
    </section>
  );
}
