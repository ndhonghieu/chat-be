import { authApi } from "../services/api";
import Cookies from 'js-cookie';

export const initGuest = async (setUser, setAccessToken, setRefreshToken) => {
  try {
    const res = await authApi.guestInit();
    if (res?.success) {
      const { guestUser, accessToken, refreshToken } = res.data;
      setUser(guestUser);
      setAccessToken(accessToken);
      setRefreshToken(refreshToken);
      return guestUser;
    }
  } catch (e) {
    console.error("❌ Failed to init guest:", e);
    throw e;
  }
};

export const refreshTokenAPI = async () => {
  try {
    const res = await authApi.refresh();
    if (res?.success) {
      const { accessToken, refreshToken: newRefreshToken, user } = res.data;

      Cookies.set("accessToken", accessToken);
      Cookies.set("refreshToken", newRefreshToken);
      Cookies.set("user", JSON.stringify(user));
      return res.data;
    }
  } catch (error) {
    console.error('Refresh token error:', error);
    throw error;
  }
}
