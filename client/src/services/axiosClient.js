import axios from "axios";

const axiosClient = axios.create({
  baseURL: process.env.API_BASE || "http://localhost:4000/api",
  withCredentials: true,
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken") || sessionStorage.getItem("accessToken");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

axiosClient.interceptors.response.use(
  (res) => res.data,
  (err) => {
    if (err.response?.status === 401) {
      console.warn("⚠️ Unauthorized — fallback to guest mode");
      localStorage.removeItem("accessToken");
    }
    return Promise.reject(err);
  }
);

export default axiosClient;
