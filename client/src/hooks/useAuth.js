import { useEffect, useState, useRef } from "react";
import { initGuest, refreshTokenAPI } from "../services/authService";
import Cookies from "js-cookie";

export const useAuth = () => {
  const [user, setUser] = useState(() => {
    try {
      const stored = Cookies.get("user");
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      console.warn("⚠️ Error parsing user storage:", e);
      return null;
    }
  });

  const [accessToken, setAccessToken] = useState(() => Cookies.get("accessToken") || null);

  const initialized = useRef(false);

  // khởi tạo guest khi chưa có user
  useEffect(() => {
    if (!accessToken && !user && !initialized.current) {
      initialized.current = true;
      initGuest(setUser, setAccessToken);
    }
  }, [user, accessToken]);

  // lưu cookies
  useEffect(() => {
    try {
      const data = JSON.stringify(user);
      Cookies.set("user", data, { expires: 7 });
      accessToken && Cookies.set("accessToken", accessToken);
    } catch (e) {
      console.error("⚠️ Failed to save user/token:", e);
    }
  }, [user, accessToken]);

  // refresh wrapper
  const refresh = async () => {
    try {
      const result = await refreshTokenAPI();
      setAccessToken(result.accessToken);
      Cookies.set("accessToken", result.accessToken);
      return result.accessToken;
    } catch (err) {
      logout();
      return null;
    }
  };

  // 4) API wrapper có auto-refresh
  const authFetch = async (url, options = {}) => {
    let token = accessToken;

    if (isExpired(token)) {
      token = await refresh();
      if (!token) throw new Error("Unauthorized");
    }

    return fetch(url, {
      ...options,
      credentials: "include", // ❗ Bắt buộc để cookie refreshToken gửi lên server
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
  };

  const isExpired = (token) => {
    if (!token) return true;
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      return payload.exp * 1000 < Date.now();
    } catch {
      return true;
    }
  };

  const logout = () => {
    setUser(null);
    setAccessToken(null);
    Cookies.remove("user");
    Cookies.remove("accessToken");
  };

  return { user, accessToken, authFetch, refresh, logout };
};
