import React from "react";
import { formatTime } from "../../utils/formatTime";
import { useAuth } from "../../hooks/useAuth";

/**
 * Hiển thị một message.
 * - Giữ nguyên layout cũ (bong bóng trái/phải).
 * - Bổ sung hiển thị trạng thái "Đã xem/Chưa xem" cho tin nhắn do chính mình gửi.
 */
export default function MessageItem({ message }) {
  const { user } = useAuth();

  // Tương thích nhiều dạng dữ liệu: senderId có thể là ObjectId string hoặc object { _id, name }
  const senderId =
    message?.senderId?._id ||
    message?.senderId?.id ||
    message?.senderId ||
    null;

  const isMine = senderId && user?.userId && String(senderId) === String(user.userId);

  // Lấy tên người gửi để hiển thị cho message không phải của mình
  const senderName =
    message?.sender?.name ||
    message?.senderId?.name ||
    "Unknown";

  // Data trạng thái Seen
  const isSeen = Boolean(message?.isSeen); // BE set true khi tất cả participants đã xem
  // Nếu cần hiển thị 'đã ai xem chưa' khi chưa full-seen:
  // const seenCount = Array.isArray(message?.seenBy) ? message.seenBy.length : 0;

  return (
    <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
      <div className="flex flex-col">
        {!isMine && (
          <div className="text-xs font-semibold text-gray-500 mb-1">
            {senderName}
          </div>
        )}

        <div
          className={`rounded-2xl px-3 py-2 max-w-[70%] break-words ${
            isMine ? "bg-blue-500 text-white" : "bg-gray-100 text-gray-900"
          }`}
        >
          {/* Nội dung message: ảnh hoặc text */}
          {message?.imageUrl ? (
            <img
              src={message.imageUrl}
              alt="attachment"
              className="rounded-xl max-w-full max-h-60 object-cover"
            />
          ) : (
            <div>{message?.content}</div>
          )}

          {/* Thời gian + Trạng thái Seen/Unseen cho tin nhắn của mình */}
          <div
            className={`mt-1 flex items-center gap-2 text-[11px] ${
              isMine ? "justify-end" : "justify-start"
            } ${isMine ? "opacity-90" : "opacity-70"}`}
          >
            <span className="whitespace-nowrap">{formatTime(message?.createdAt)}</span>

            {isMine && (
              <span
                className={`whitespace-nowrap ${
                  isSeen ? "text-white/90" : "text-white/70"
                }`}
                title={isSeen ? "Tin nhắn đã được đọc" : "Chưa có đủ người đọc"}
              >
                {isSeen ? "Đã xem" : "Chưa xem"}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
