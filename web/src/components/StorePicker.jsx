export default function StorePicker({ stores, storeId, disabled, onChange }) {
  return (
    <select className="store-select" value={storeId} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {stores.map((s) => (
        <option key={s.storeId} value={s.storeId}>
          {s.name} — {s.city} (ID {s.storeId})
        </option>
      ))}
    </select>
  );
}
