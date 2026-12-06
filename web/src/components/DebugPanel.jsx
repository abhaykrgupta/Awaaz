export default function DebugPanel({ debug, onToggle, log }) {
  return (
    <>
      <button type="button" className="link-button" onClick={() => onToggle(!debug)}>
        {debug ? 'Hide debug log' : 'Debug'}
      </button>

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
