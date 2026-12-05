export default function DebugPanel({ debug, onToggle, log }) {
  return (
    <>
      <label className="debug-toggle">
        <input type="checkbox" checked={debug} onChange={(e) => onToggle(e.target.checked)} />
        Debug
      </label>

      {debug && (
        <ul className="debug-log">
          {log.map((entry, i) => (
            <li key={i}>
              [{entry.time}] {entry.type}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
