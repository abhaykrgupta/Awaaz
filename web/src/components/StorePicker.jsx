export default function StorePicker({ stores, storeId, disabled, onChange }) {
  return (
    <label className="field">
      <span className="field-label">Store</span>
      <span className="select-wrap">
        <select className="select" value={storeId} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          {stores.map((s) => (
            <option key={s.storeId} value={s.storeId}>
              {s.name} — {s.city} (ID {s.storeId})
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}
