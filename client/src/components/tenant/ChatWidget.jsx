import React, { useState } from "react";
import { MessageSquare, TextAlignJustify, X } from "lucide-react";
import ChatWindow from "../shared/ChatWindow";
import TenantChatSidebar from "./TenantChatSidebar";
import { useChatStore } from "../../store/chatStore";

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const { fetchMessages } = useChatStore();

  const handleSelectRoom = async (roomCode) => {
    // fetch messages của room mới
    await fetchMessages(roomCode);
    setShowSidebar(false); // chuyển sang chat window
  };

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 bg-green-500 text-white rounded-full p-4 shadow-lg hover:bg-green-600 transition"
        >
          <MessageSquare size={24} />
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 w-96 h-[36rem] bg-white rounded-2xl shadow-xl flex flex-col overflow-hidden">
          <div className="flex justify-between items-center bg-green-500 text-white p-3">
            <button onClick={() => setShowSidebar((prev) => !prev)}>
              <TextAlignJustify size={20} />
            </button>
            <button onClick={() => setOpen(false)}>
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-hidden">
            {showSidebar ? (
              <TenantChatSidebar
                onClose={() => setShowSidebar(false)}
                onSelectRoom={handleSelectRoom}
              />
            ) : (
              <ChatWindow onLeaveRoom={() => setShowSidebar(true)} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
