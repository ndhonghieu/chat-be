import React from "react";
import { Send } from "lucide-react";

export default function MessageInput({ value, onChange, onSend }) {
  return (
    <div className="flex items-center bg-gray-100 rounded-full px-3 py-2">
      <input
        className="flex-1 bg-transparent outline-none px-2"
        placeholder="Nhập tin nhắn..."
        value={value}
        onChange={onChange}
        onKeyDown={(e) => e.key === "Enter" && onSend()}
      />
      <button
        onClick={onSend}
        className="bg-blue-500 text-white rounded-full p-2 hover:bg-blue-600 transition"
      >
        <Send size={18} />
      </button>
    </div>
  );
}
