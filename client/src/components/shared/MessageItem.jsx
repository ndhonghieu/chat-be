import React from "react";
import { formatTime } from "../../utils/formatTime";
import { useAuth } from "../../hooks/useAuth";

/**
 * Bubble ôm sát text nhưng vẫn giữ layout:
 * - Wrapper message: giới hạn max-width của VÙNG chứa (90/80/70%) và canh items theo hướng gửi.
 * - Bubble: inline-block + w-fit + max-w-full => ôm text, không vượt giới hạn vùng chứa.
 * - Time/Seen: đặt dưới bubble, canh theo phía người gửi.
 * - whitespace-pre-wrap + break-words: giữ xuống dòng người dùng nhập, xử lý chuỗi dài.
 */
export default function MessageItem({ message }) {
  const { user } = useAuth();

  const senderId =
    message?.senderId?._id ||
    message?.senderId?.id ||
    message?.senderId ||
    null;

  const isMine = senderId && user?.userId && String(senderId) === String(user.userId);

  const senderName =
    message?.sender?.name ||
    message?.senderId?.name ||
    "Unknown";

  const isSeen = Boolean(message?.isSeen);

  return (
    <div className={`px-2 py-1 flex ${isMine ? "justify-end" : "justify-start"}`}>
      {/* VÙNG CHỨA MỖI TIN: hạn chế bề ngang tổng, đảm bảo không phá layout cột */}
      <div
        className={[
          "flex flex-col",
          isMine ? "items-end" : "items-start",
          // Giới hạn vùng chứa theo viewport, bubble bên trong sẽ max-w-full theo vùng này
          "max-w-[90%] sm:max-w-[80%] md:max-w-[70%]",
        ].join(" ")}
      >
        {!isMine && (
          <div className="text-xs font-semibold text-gray-500 mb-1">
            {senderName}
          </div>
        )}

        {/* BUBBLE: ôm sát text nhưng không vượt vùng chứa */}
        <div
          className={[
            "inline-block w-fit max-w-full",
            "rounded-2xl px-3 py-2",
            "whitespace-pre-wrap break-words",
            isMine ? "bg-green-500 text-white" : "bg-gray-100 text-gray-900",
          ].join(" ")}
        >
          {message.type === "image" ? (
            <img
              src={message.imageUrl}
              alt="attachment"
              className="rounded-xl max-w-full max-h-60 object-cover"
            />
          ) : (
            <div>{message?.content}</div>
          )}
        </div>

        {/* TIME + SEEN: luôn bám theo phía gửi, không đẩy lệch bubble */}
        <div
          className={[
            "mt-1 flex items-center gap-2 text-[11px]",
            isMine ? "self-end opacity-90" : "self-start opacity-70",
          ].join(" ")}
        >
          <span className="whitespace-nowrap">{formatTime(message?.createdAt)}</span>

          {isMine && (
            <span
              className={`whitespace-nowrap ${
                // hiển thị nhạt/đậm theo trạng thái
                isSeen ? (isMine ? "text-black/90" : "text-black/80")
                  : (isMine ? "text-black/70" : "text-black/60")
                }`}
              title={isSeen ? "Tin nhắn đã được đọc" : "Chưa có đủ người đọc"}
            >
              {isSeen ? "Đã xem" : "Chưa xem"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
