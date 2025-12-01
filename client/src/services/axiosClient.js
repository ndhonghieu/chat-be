import axios from "axios";
import Cookies from 'js-cookie';

const axiosClient = axios.create({
  baseURL: process.env.API_BASE || "http://localhost:4000/api",
  withCredentials: true,
});

// attach access token
axiosClient.interceptors.request.use((config) => {
  const token = Cookies.get("accessToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// handle response
axiosClient.interceptors.response.use(
  (res) => res.data,
  (err) => {
    if (err.response?.status === 401) {
      console.warn("⚠️ Unauthorized — fallback to guest mode");
      Cookies.remove("accessToken");
      Cookies.remove("user");
      Cookies.remove("refreshToken");
    }
    return Promise.reject(err);
  }
);

export default axiosClient;
