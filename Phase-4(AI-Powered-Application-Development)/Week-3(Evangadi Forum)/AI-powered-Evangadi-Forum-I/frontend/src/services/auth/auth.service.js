import { apiClient } from "../core/api.client.js";

/**
 * Registers a new user.
 * @param {Object} userData - User details for registration.
 */
async function register(userData) {
  try {
    const response = await apiClient.post("/api/auth/register", userData);
    return { user: response.data.user };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs in an existing user and stores their session in localStorage.
 * @param {Object} credentials - User login credentials.
 */
async function login(credentials) {
  try {
    const response = await apiClient.post("/api/auth/login", credentials);
    const { user, token } = response.data;

    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(user));

    return { user, token };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs out the current user by clearing localStorage.
 */
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
}

/**
 * The signed-in user as the server sees them now: role and status included.
 * @returns {Promise<Object>}
 */
async function getCurrentUser() {
  const response = await apiClient.get("/api/auth/me");
  return response.data.user;
}

/**
 * Saves the user the server returned, so a reload shows the same role.
 */
function saveUser(user) {
  localStorage.setItem("user", JSON.stringify(user));
}

/**
 * Ends one session on the server. The token is passed in because the saved
 * one may already be cleared by the time the request is sent.
 */
async function endSession(token) {
  if (!token) return;
  await apiClient.post("/api/auth/logout", null, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/**
 * Ends every session of the signed-in user on the server, then clears this
 * device. If the server cannot be reached nothing is cleared, so the person
 * is not told they are signed out everywhere when they are not.
 */
async function logoutAll() {
  try {
    await apiClient.post("/api/auth/logout-all");
  } catch (error) {
    throw handleAuthError(error);
  }
  logout();
}

/**
 * Retrieves the stored JWT token from localStorage.
 */
function getStoredToken() {
  return localStorage.getItem("token");
}

/**
 * Retrieves the stored user object from localStorage.
 */
function getStoredUser() {
  const userJson = localStorage.getItem("user");
  if (!userJson) return null;

  try {
    return JSON.parse(userJson);
  } catch {
    // If JSON parsing fails, clear invalid data
    localStorage.removeItem("user");
    return null;
  }
}

/**
 * Checks if the user is currently authenticated based on local storage.
 */
function isAuthenticated() {
  return !!getStoredToken();
}

/**
 * Centralized error handler for auth service requests.
 */
function handleAuthError(error) {
  if (!error.response) {
    if (error.code === "ECONNABORTED") {
      return new Error("Request timed out. Please try again.");
    }
    return new Error(
      "Unable to connect to server. Please check your internet connection.",
    );
  }

  const status = error.response.status;
  const backendMessage =
    error.response.data?.msg || error.response.data?.message;

  switch (status) {
    case 400:
      return new Error(backendMessage || "Invalid input data.");
    case 401:
      return new Error(backendMessage || "Invalid email or password.");
    case 403:
      return new Error(backendMessage || "You do not have permission to do that.");
    case 500:
      return new Error(
        "Something went wrong on our end. Please try again later.",
      );
    default:
      return new Error(backendMessage || "An unexpected error occurred.");
  }
}

/**
 * Service for handling auth-related requests.
 */
export const authService = {
  register,
  login,
  logout,
  logoutAll,
  endSession,
  getCurrentUser,
  saveUser,
  getStoredToken,
  getStoredUser,
  isAuthenticated,
};
