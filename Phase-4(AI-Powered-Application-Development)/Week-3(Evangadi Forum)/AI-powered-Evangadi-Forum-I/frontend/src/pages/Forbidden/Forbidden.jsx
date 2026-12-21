import { Link } from "react-router-dom";
import styles from "./Forbidden.module.css";

/** Shown to a signed-in user whose role does not allow the page (403). */
export default function Forbidden() {
  return (
    <main className={styles.forbidden}>
      <p className={styles.forbidden__code}>403</p>
      <h1 className={styles.forbidden__title}>You do not have access to this page</h1>
      <p className={styles.forbidden__text}>
        Your role does not allow it. If you think this is a mistake, ask an
        administrator.
      </p>
      <Link className={styles.forbidden__primary} to="/dashboard">
        Go to the forum
      </Link>
    </main>
  );
}
