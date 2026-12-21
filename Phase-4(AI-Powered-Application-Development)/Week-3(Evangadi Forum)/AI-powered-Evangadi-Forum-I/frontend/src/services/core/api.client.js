import axios from "axios";

/**
 * Configured axios instance for API communication.
 */
const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3777",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Request interceptor to attach the JWT token to headers.
 */
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

/**
 * Response interceptor to handle global 401 unauthorized errors.
 */
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Skip global 401 redirect for auth endpoints so components can handle login/register errors
    // Ending a session may fail with 401 when it has already ended: that is fine.
    const isAuthEndpoint =
      error.config?.url?.includes("/api/auth/login") ||
      error.config?.url?.includes("/api/auth/register") ||
      error.config?.url === "/api/auth/logout";

    // Rate limits answer 429 with a message; supply one if it is missing.
    if (error.response?.status === 429 && !error.response.data?.msg) {
      error.response.data = {
        msg: "Too many requests. Please try again later.",
      };
    }

    if (error.response?.status === 401 && !isAuthEndpoint) {
      // Clear authentication data
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      // Redirect to login page
      window.location.href = "/auth";
    }
    return Promise.reject(error);
  },
);

export { apiClient };
