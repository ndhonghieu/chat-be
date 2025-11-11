import { useEffect, useState } from "react";

export const useAuth = () => {
  const [user, setUser] = useState(null);

  const generateObjectId = () => {
    const timestamp = Math.floor(Date.now() / 1000).toString(16);
    const random = 'xxxxxxxxxxxxxxxx'.replace(/[x]/g, () =>
      ((Math.random() * 16) | 0).toString(16)
    );
    return timestamp + random;
  };

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (stored) {
      setUser(JSON.parse(stored));
    }
    else {
      const guestUser = {
        userId: generateObjectId(),
        username: `guest_${Math.random().toString(36).substring(2, 8)}`,
        role: "tenant",
        isGuest: true,
      };
      setUser(guestUser);
      localStorage.setItem("user", JSON.stringify(guestUser));
    }
  }, []);

  useEffect(() => {
    if (user) localStorage.setItem("user", JSON.stringify(user));
  }, [user]);

  return { user, setUser };
};
