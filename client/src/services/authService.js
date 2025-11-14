import { authApi } from "../services/api";

export const initGuest = async (setUser, setToken) => {
  try {
    const res = await authApi.guestInit();
    if (res?.success) {
      const { guestUser, accessToken } = res.data;
      setUser(guestUser);
      setToken(accessToken);
      return guestUser;
    }
  } catch (e) {
    console.error("❌ Failed to init guest:", e);
    throw e;
  }
};
