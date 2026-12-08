// Návod pro iPhone v Safari: notifikace jdou zapnout až v aplikaci přidané na plochu.
const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style={{ verticalAlign: '-4px' }}>
    <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v7A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export default function InstallGuide({ compact = false }) {
  return (
    <div className={`install-guide${compact ? ' compact' : ''}`}>
      {!compact && <p>Na iPhonu notifikace fungují, jen když máš Kopec na ploše. Zabere to půl minuty:</p>}
      <ol>
        <li>Dole v Safari klepni na <ShareIcon /> <strong>Sdílet</strong></li>
        <li>Vyber <strong>Přidat na plochu</strong></li>
        <li>Otevři Kopec z plochy, jednou se přihlas přes Stravu a zapni notifikace</li>
      </ol>
    </div>
  );
}
