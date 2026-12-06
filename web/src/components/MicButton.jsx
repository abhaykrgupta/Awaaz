export default function MicButton({ isConnected, onClick, ringRef }) {
  return (
    <div className="mic-wrap">
      <div className="mic-ring" ref={ringRef} />
      <button className="mic-button" onClick={onClick}>
        {isConnected ? 'Stop' : 'Start talking'}
      </button>
    </div>
  );
}
