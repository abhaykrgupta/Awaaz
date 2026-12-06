export default function MicButton({ isConnected, onClick, ringRef }) {
  return (
    <div className="mic-area">
      <div className="mic-wrap">
        <div className="mic-ring" ref={ringRef} />
        <button
          type="button"
          className={isConnected ? 'mic-button mic-button--active' : 'mic-button'}
          onClick={onClick}
          aria-label={isConnected ? 'Stop talking' : 'Start talking'}
        >
          {isConnected ? (
            'Stop'
          ) : (
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" aria-hidden="true">
              <path
                d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <line x1="12" y1="18" x2="12" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <line x1="8" y1="22" x2="16" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>
      <p className="mic-label">{isConnected ? 'Tap to stop' : 'Tap to talk'}</p>
    </div>
  );
}
