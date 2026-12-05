export default function RolePicker({ role, disabled, onChange }) {
  return (
    <select className="store-select" value={role} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="store">Store staff</option>
      <option value="coo">COO</option>
    </select>
  );
}
