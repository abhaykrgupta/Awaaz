// Shared loading/error/empty handling so every dashboard panel behaves the same way.
export default function Panel({ title, loading, error, isEmpty, emptyText, children }) {
  return (
    <section className="panel">
      <h2 className="panel-title">{title}</h2>
      {error && <p className="panel-state panel-error">Couldn't load: {error}</p>}
      {!error && loading && <p className="panel-state">Loading…</p>}
      {!error && !loading && isEmpty && <p className="panel-state">{emptyText ?? 'Nothing here yet.'}</p>}
      {!error && !loading && !isEmpty && children}
    </section>
  );
}
