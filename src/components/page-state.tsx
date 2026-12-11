export function PageState({ error, retry }: { error: string; retry: () => void }) {
  if (!error) {
    return <p className="state-panel" role="status">Memuat data bakery…</p>;
  }

  return (
    <div className="state-panel" role="alert">
      <p>{error}</p>
      <button className="button button--outline" type="button" onClick={retry}>Coba lagi</button>
    </div>
  );
}
