import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "../services/auth/auth.service.js";
import { AuthContext } from "./auth-context.js";

/** The saved session, or null. localStorage is synchronous. */
function readStoredUser() {
  const token = authService.getStoredToken();
  const storedUser = authService.getStoredUser();
  return token && storedUser ? storedUser : null;
}

const SHOWN_FIELDS = ["id", "firstName", "lastName", "email", "role", "status"];
const isSameUser = (a, b) => SHOWN_FIELDS.every((field) => a?.[field] === b?.[field]);

/**
 * AuthProvider component that wraps the app to provide authentication context.
 */
export function AuthProvider({ children }) {
  // Authentication state: restored from localStorage for the first render.
  const [user, setUser] = useState(readStoredUser);
  // True while a register or login request is running.
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  // Only a session restored from this device needs checking against the server.
  const [restoredSession] = useState(() => Boolean(user));

  // The saved role and status can be out of date: an administrator may have
  // changed them since. Ask the server once, and quietly keep the answer.
  // - 401: the session ended; the api client has already cleared it and opened sign-in.
  // - 403: the account is suspended; sign out here.
  // - no answer (offline): keep the saved session and try again next time.
  useEffect(() => {
    if (!restoredSession) return undefined;
    let isCurrent = true;
    // An answer that arrives after the person signed out, or in as someone
    // else, must not bring the old session back.
    const token = authService.getStoredToken();
    const isSameSession = () => isCurrent && authService.getStoredToken() === token;
    authService
      .getCurrentUser()
      .then((fresh) => {
        if (!isSameSession() || !fresh) return;
        authService.saveUser(fresh);
        setUser((saved) => (saved && isSameUser(saved, fresh) ? saved : fresh));
      })
      .catch((error) => {
        if (isSameSession() && error?.response?.status === 403) {
          authService.logout();
          setUser(null);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [restoredSession]);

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
   * Signs out here at once, then ends the session on the server so the saved
   * token stops working everywhere. A server that cannot be reached does not
   * keep the person signed in.
   */
  const logout = () => {
    const token = authService.getStoredToken();
    authService.logout();
    setUser(null);
    navigate("/auth");
    authService.endSession(token).catch(() => {});
  };

  /**
   * Ends every session of this user on every device. Rejects, and keeps the
   * person signed in, when the server could not do it.
   */
  const logoutAll = async () => {
    await authService.logoutAll();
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
    logoutAll,
    isAuthenticated: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
