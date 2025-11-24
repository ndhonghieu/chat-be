import { authApi } from "../services/api";

export const initGuest = async (setUser, setAccessToken) => {
  try {
    const res = await authApi.guestInit();
    if (res?.success) {
      const { guestUser, accessToken } = res.data;
      setUser(guestUser);
      setAccessToken(accessToken);
      return guestUser;
    }
  } catch (e) {
    console.error("❌ Failed to init guest:", e);
    throw e;
  }
};

export const refreshTokenAPI = async () => {
  try {
    const res = await authApi.refresh(null, {
      withCredentials: true
    });
    if (res?.success) {
      return res.data;
    }
  } catch (error) {
    console.error('Refresh token error:', error);
    throw error;
  }
}
