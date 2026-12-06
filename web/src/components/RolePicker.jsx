const OPTIONS = [
  { value: 'store', label: 'Store staff' },
  { value: 'coo', label: 'COO' },
];

export default function RolePicker({ role, disabled, onChange }) {
  return (
    <div className="segmented" role="radiogroup" aria-label="Role">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={role === opt.value}
          className={role === opt.value ? 'segmented-option active' : 'segmented-option'}
          disabled={disabled}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
