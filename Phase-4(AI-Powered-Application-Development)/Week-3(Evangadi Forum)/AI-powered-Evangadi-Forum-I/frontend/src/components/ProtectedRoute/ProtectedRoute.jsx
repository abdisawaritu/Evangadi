import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/useAuth.js";
import { hasPermission } from "../../lib/roles.js";
import Forbidden from "../../pages/Forbidden/Forbidden.jsx";
import styles from "./ProtectedRoute.module.css";

/**
 * Wraps protected pages and redirects unauthenticated users to the login page,
 * preserving the original URL for post-login redirection.
 *
 * With `permission` (a key of PERMISSIONS in lib/roles.js) a signed-in user
 * whose role lacks it sees the Forbidden page. This only decides what to show:
 * the server checks every request itself.
 */
export default function ProtectedRoute({ children, permission }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  // Session restore: show a neutral full-page loader (no route flash).
  if (loading) {
    return (
      <div className={styles.protectedRoute__screen} role="status">
        <div className={styles.protectedRoute__spinner} aria-hidden />
        <span>Checking your session…</span>
      </div>
    );
  }

  // Redirect to /auth if not authenticated, preserving the original URL
  if (!isAuthenticated) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (permission && !hasPermission(user?.role, permission)) {
    return <Forbidden />;
  }

  // Render children if authenticated
  return children;
}
