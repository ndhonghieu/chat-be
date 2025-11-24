export default function TypingIndicator() {
  return (
    <div className="flex items-center space-x-2">
      <div className="flex items-center space-x-1 bg-gray-200 px-3 py-2 rounded-xl shadow-sm">
        <span className="typing-dot"></span>
        <span className="typing-dot"></span>
        <span className="typing-dot"></span>
      </div>
    </div>
  );
}
