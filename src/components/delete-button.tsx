import "./delete-button.css";

/** A bin with a smile. Its lid opens while someone points at the button around it. */
export function TrashCan() {
  return (
    <svg className="trash-can" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
      <path className="trash-can__shape" d="M7.5 12h17l-1 12.3a4.6 4.6 0 0 1-4.6 4.2h-5.8a4.6 4.6 0 0 1-4.6-4.2Z" />
      <path className="trash-can__cheeks" d="M11.3 21.4h.1M20.6 21.4h.1" />
      <path className="trash-can__eyes" d="M12.7 17.7v.1M19.3 17.7v.1" />
      <path d="M14 20.8c1 1.4 3 1.4 4 0" />
      <path className="trash-can__shape trash-can__lid"
        d="M13.2 7V5.6c0-1 .8-1.8 1.8-1.8h2c1 0 1.8.8 1.8 1.8V7M6.6 7h18.8a2.3 2.3 0 0 1 0 4.7H6.6a2.3 2.3 0 0 1 0-4.7Z" />
    </svg>
  );
}

/** Deletes the row or card it stands in. Only the bin shows, so the label names that row, also when the pointer rests on it. */
export function DeleteButton({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
  return <button className="delete-button" type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}><TrashCan /></button>;
}
