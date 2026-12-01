import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/useAuth.js";
import styles from "./NotFound.module.css";

/** Shown for any address that is not a page of the app (404). */
export default function NotFound() {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();

  return (
    <main className={styles.notFound}>
      <p className={styles.notFound__code}>404</p>
      <h1 className={styles.notFound__title}>Page not found</h1>
      <p className={styles.notFound__text}>
        There is no page at <code>{pathname}</code>. The link may be wrong or
        out of date.
      </p>
      <div className={styles.notFound__actions}>
        <Link
          className={styles.notFound__primary}
          to={isAuthenticated ? "/dashboard" : "/"}
        >
          {isAuthenticated ? "Go to the forum" : "Go to the home page"}
        </Link>
        {!isAuthenticated && (
          <Link className={styles.notFound__secondary} to="/auth">
            Sign in
          </Link>
        )}
      </div>
    </main>
  );
}
