import './StatCard.css';

function StatCard({ label, value, subtext, tone = 'default', mono = true }) {
  const toneClass =
    tone === 'warning'
      ? 'stat-card-value-warning'
      : tone === 'accent'
        ? 'stat-card-value-accent'
        : '';

  return (
    <article className="stat-card">
      <div className="stat-card-top">
        <span className="stat-card-label">{label}</span>
      </div>
      <div className={`stat-card-value ${mono ? 'mono-num' : ''} ${toneClass}`}>
        {value}
      </div>
      {subtext && <p className="stat-card-subtext">{subtext}</p>}
    </article>
  );
}

export default StatCard;
