import { useEffect, useState, useRef } from "react";
import { initGuest } from "../services/authService";
import Cookies from "js-cookie";
import { jwtDecode } from "jwt-decode";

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
  const [refreshToken, setRefreshToken] = useState(() => Cookies.get("refreshToken") || null);

  const initialized = useRef(false);

  // khởi tạo guest khi chưa có user
  useEffect(() => {
    if (!accessToken && !user && !initialized.current) {
      initialized.current = true;
      initGuest(setUser, setAccessToken, setRefreshToken);
    }
  }, [user, accessToken]);

  // lưu cookies
  const setAuthCookies = (user, accessToken, refreshToken) => {
    try {
      const accessExp = accessToken ? jwtDecode(accessToken).exp : null;
      const refreshExp = refreshToken ? jwtDecode(refreshToken).exp : null;

      Cookies.set("user", JSON.stringify(user), {
        expires: refreshExp ? new Date(refreshExp * 1000) : 7,
      });

      accessToken &&
        Cookies.set("accessToken", accessToken, {
          expires: accessExp ? new Date(accessExp * 1000) : 0.25,
        });

      refreshToken &&
        Cookies.set("refreshToken", refreshToken, {
          expires: refreshExp ? new Date(refreshExp * 1000) : 7,
        });
    } catch (err) {
      console.error("Failed to set cookies:", err);
    }
  };

  useEffect(() => {
    setAuthCookies(user, accessToken, refreshToken);
  }, [user, accessToken, refreshToken]);

  const logout = () => {
    setUser(null);
    setAccessToken(null);
    Cookies.remove("user");
    Cookies.remove("accessToken");
    Cookies.remove("refreshToken");
  };

  return { user, accessToken, refreshToken, logout };
};
