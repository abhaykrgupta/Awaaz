import { formatSeconds } from '../lib/format';
import ActionCard from './ActionCard';

export default function ConversationView({ messages, containerRef }) {
  return (
    <div className="conversation" ref={containerRef}>
      {messages.map((m) => (
        <div key={m.id} className={`bubble ${m.role}`}>
          <p>
            {m.placeholder ? (
              <span className="typing-dots" aria-label="Listening">
                <span>.</span>
                <span>.</span>
                <span>.</span>
              </span>
            ) : (
              m.text
            )}
          </p>
          {m.role === 'agent' && m.latencyMs !== undefined && (
            <span className="bubble-latency">{formatSeconds(m.latencyMs)}</span>
          )}
          {m.role === 'agent' && m.sources?.length > 0 && (
            <div className="bubble-sources">
              {m.sources.map((s, i) => (
                <span key={i} className="source-chip">
                  {s.title}
                  {s.page ? `, page ${s.page}` : ''}
                </span>
              ))}
            </div>
          )}
          {m.role === 'agent' && m.actions?.length > 0 && (
            <div className="bubble-actions">
              {m.actions.map((a, i) => (
                <ActionCard key={i} action={a} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
