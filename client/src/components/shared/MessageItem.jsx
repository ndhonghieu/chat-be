import React from "react";
import { formatTime } from "../../utils/formatTime";
import { useAuth } from "../../hooks/useAuth";

export default function MessageItem({ message }) {
  const { user } = useAuth();

  const isMine = message.senderId._id === user?.userId;

  return (
    <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
      <div className="flex flex-col">
        {!isMine && (
          <div className="text-xs font-semibold text-gray-500 mb-1">
            {message.sender?.name || message.senderId?.name || "Unknown"}
          </div>
        )}
        <div
          className={`px-3 py-2 rounded-2xl break-words max-w-md ${isMine ? "bg-green-500 text-white" : "bg-gray-200 text-gray-900"
            }`}
        >
          {message.type === "image" ? (
            <img
              src={message.url}
              alt="img"
              className="rounded-xl max-w-full max-h-60"
            />
          ) : (
            <div>{message.content}</div>
          )}
          <div className="text-xs opacity-70 mt-1 text-right">
            {formatTime(message.createdAt)}
          </div>
        </div>
      </div>

    </div>
  );
}
