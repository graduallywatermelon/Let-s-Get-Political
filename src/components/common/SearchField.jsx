export default function SearchField({ value, onChange, placeholder, label }) {
  return (
    <label className="tb-search">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="M20 20l-4.3-4.3" />
      </svg>
      <input className="searchbox" type="search" placeholder={placeholder} data-cursor="Type"
        value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </label>
  );
}
