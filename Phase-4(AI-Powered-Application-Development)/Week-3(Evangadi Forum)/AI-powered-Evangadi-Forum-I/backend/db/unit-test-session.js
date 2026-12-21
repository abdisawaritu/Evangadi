// Unit tests have no database, so they sign in through a stand-in session
// loader. A token from createTestToken names the session "test-session-<id>",
// and the stand-in accepts exactly those. `npm test` installs it from
// unit-test-env.js; it is never loaded by the server or the database tests,
// which use the real sessions table.
import jwt from "jsonwebtoken";

export const testSessionId = (userId) => `test-session-${userId}`;

/** A genuine token for a user's test session. */
export const createTestToken = (userId = 7, claims = {}, options = {}) =>
  jwt.sign({ id: userId, sid: testSessionId(userId), ...claims }, process.env.JWT_SECRET, options);

/** Any "test-session-<id>" is a valid, active member session for that user. */
export const testSessionLoader = async (sessionId) => {
  const match = /^test-session-(\d+)$/.exec(String(sessionId));
  if (!match) return undefined;
  return {
    sessionId,
    userId: Number(match[1]),
    firstName: "Test",
    lastName: "User",
    email: `user${match[1]}@example.com`,
    role: "member",
    status: "active",
  };
};
