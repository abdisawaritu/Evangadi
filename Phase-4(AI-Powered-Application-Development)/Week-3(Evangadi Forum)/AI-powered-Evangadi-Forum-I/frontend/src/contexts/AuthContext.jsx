import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "../services/auth/auth.service.js";
import { AuthContext } from "./auth-context.js";

/** The saved session, or null. localStorage is synchronous. */
function readStoredUser() {
  const token = authService.getStoredToken();
  const storedUser = authService.getStoredUser();
  return token && storedUser ? storedUser : null;
}

/**
 * AuthProvider component that wraps the app to provide authentication context.
 */
export function AuthProvider({ children }) {
  // Authentication state: restored from localStorage for the first render.
  const [user, setUser] = useState(readStoredUser);
  // True while a register or login request is running.
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  /**
   * Registers a new user. Does not automatically log them in.
   * @param {Object} userData - { firstName, lastName, email, password }
   */
  const register = async (userData) => {
    setLoading(true);
    try {
      const { user } = await authService.register(userData);
      return { success: true, user };
    } finally {
      setLoading(false);
    }
  };

  /**
   * Authenticates a user and updates the session state.
   * @param {Object} credentials - { email, password }
   */
  const login = async (credentials) => {
    setLoading(true);
    try {
      const { user } = await authService.login(credentials);
      setUser(user);
      return { success: true };
    } finally {
      setLoading(false);
    }
  };

  /**
   * Clears the user session and redirects to the login page.
   */
  const logout = () => {
    authService.logout();
    setUser(null);
    navigate("/auth");
  };

  // Context value with state and methods
  const value = {
    user,
    loading,
    register,
    login,
    logout,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
