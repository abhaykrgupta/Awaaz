export default function MicButton({ isConnected, onClick }) {
  return (
    <button className="mic-button" onClick={onClick}>
      {isConnected ? 'Stop' : 'Start talking'}
    </button>
  );
}
