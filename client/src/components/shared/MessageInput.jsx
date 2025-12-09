import React, { useState, useEffect, useRef } from "react";
import { ImagePlus, X, SendHorizonal } from "lucide-react";
import { uploadImage } from "../../services/api";
import { useChatStore } from "../../store/chatStore";

export default function MessageInput({ value, onChange, onSend }) {
  const { currentRoom } = useChatStore();
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const textareaRef = useRef(null);
  const MAX_HEIGHT = 96; // px

  // resize textarea height
  const adjustTextareaHeight = (el) => {
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight <= MAX_HEIGHT) {
      el.style.overflowY = "hidden";
      el.style.height = `${el.scrollHeight}px`;
    } else {
      el.style.overflowY = "auto";
      el.style.height = `${MAX_HEIGHT}px`;
    }
  };

  // auto resize when value change
  useEffect(() => {
    adjustTextareaHeight(textareaRef.current);
  }, [value]);

  const handleImageSelect = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;

    const validImageTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!validImageTypes.includes(selected.type)) {
      alert("Chỉ được phép tải lên file ảnh (jpg, png, gif, webp)");
      e.target.value = "";
      return;
    }

    setPreview(URL.createObjectURL(selected));
    setFile(selected);
  };

  const handleUploadImage = async () => {
    if (!file) return;

    setUploading(true);
    try {
      const res = await uploadImage(file, currentRoom);
      const imageUrl = res.data;
      console.log(res.data);

      // if (imageUrl) {
      //   onSend({ type: "image", url: imageUrl });
      //   setPreview(null);
      //   setFile(null);
      // }
    } catch (err) {
      console.error("Upload image failed:", err);
      alert("Tải ảnh lên thất bại!");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        {/* input text message */}
        <div className="flex flex-1 items-end bg-gray-100 rounded-3xl px-2 py-1">
          <textarea
            ref={textareaRef}
            className="flex-1 bg-transparent outline-none m-2 resize-none overflow-hidden"
            placeholder="Nhập tin nhắn..."
            value={value}
            onChange={(e) => {
              onChange(e);
              adjustTextareaHeight(textareaRef.current);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            rows={1}
          />

          {/* upload image */}
          <label
            htmlFor="imageUpload"
            className={`cursor-pointer p-2 rounded-full hover:bg-gray-200 transition ${uploading ? "opacity-50 cursor-not-allowed" : ""
              }`}
          >
            <ImagePlus size={20} />
            <input
              id="imageUpload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageSelect}
              disabled={uploading}
            />
          </label>
        </div>

        {/* button send */}
        <div className="py-1">
          <button
            onClick={() => (preview ? handleUploadImage() : onSend())}
            disabled={uploading}
            className={`text-gray-700 rounded-full p-2 hover:bg-gray-200 transition ${uploading ? "opacity-50 cursor-not-allowed" : ""
              }`}
          >
            <SendHorizonal size={20} />
          </button>
        </div>
      </div>

      {/* preview image */}
      {preview && (
        <div className="relative w-16 h-16">
          <img
            src={preview}
            alt="preview"
            className="w-full h-full object-cover rounded-xl border"
          />
          <button
            onClick={() => {
              setPreview(null);
              setFile(null);
            }}
            className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 hover:bg-black/70 transition"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );
}
