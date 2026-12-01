import { createContext } from "react";

/**
 * Authentication Context providing user state and auth methods.
 * Provided by `AuthProvider` (AuthContext.jsx), read with `useAuth` (useAuth.js).
 */
export const AuthContext = createContext(undefined);
