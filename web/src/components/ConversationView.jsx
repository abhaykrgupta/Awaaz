import { formatSeconds } from '../lib/format';
import ActionCard from './ActionCard';

function SourceIcon() {
  return (
    <svg className="chip-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 2.5h6l2 2v8.5a.5.5 0 0 1-.5.5h-7.5a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M6 7h4M6 9.5h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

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
            <span
              className="bubble-latency"
              title="Detected end of speech to first audio chunk of this reply"
            >
              {formatSeconds(m.latencyMs)}
            </span>
          )}
          {m.role === 'agent' && m.sources?.length > 0 && (
            <div className="bubble-sources">
              {m.sources.map((s, i) => (
                <span key={i} className="chip" title={`${s.title}${s.page ? `, page ${s.page}` : ''}`}>
                  <SourceIcon />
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
