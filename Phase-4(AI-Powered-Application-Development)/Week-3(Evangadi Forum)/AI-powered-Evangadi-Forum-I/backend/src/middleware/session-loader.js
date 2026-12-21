// How authentication finds the session behind a token. The default asks the
// database. Unit tests, which have no database, swap in their own with
// setSessionLoader (see db/unit-test-session.js); the database tests use the real one.
import { loadSessionAccount } from '../api/auth/service/session.service.js';

let loader = loadSessionAccount;

export const loadSession = (sessionId) => loader(sessionId);

export const setSessionLoader = (replacement) => {
  loader = replacement;
};

export const resetSessionLoader = () => {
  loader = loadSessionAccount;
};
