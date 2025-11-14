import { useEffect, useState, useRef } from "react";
import { initGuest } from "../services/authService";

export const useAuth = () => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem("user") || sessionStorage.getItem("user");
      return stored ? JSON.parse(stored) : null;
    } catch (e) {
      console.warn("⚠️ Error parsing user storage:", e);
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    return localStorage.getItem("accessToken") || sessionStorage.getItem("accessToken") || null;
  });

  const initialized = useRef(false);

  useEffect(() => {
    // chỉ chạy 1 lần khi user chưa có
    if (!user && !initialized.current) {
      initialized.current = true;
      initGuest(setUser, setToken);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      localStorage.removeItem("user");
      localStorage.removeItem("accessToken");
      sessionStorage.removeItem("user");
      sessionStorage.removeItem("accessToken");
      return;
    }

    try {
      const data = JSON.stringify(user);
      if (user.isGuest) {
        sessionStorage.setItem("user", data);
        token && sessionStorage.setItem("accessToken", token);
      } else {
        localStorage.setItem("user", data);
        token && localStorage.setItem("accessToken", token);
      }
    } catch (e) {
      console.error("⚠️ Failed to save user/token:", e);
    }
  }, [user, token]);

  return { user, setUser, token, setToken };
};
