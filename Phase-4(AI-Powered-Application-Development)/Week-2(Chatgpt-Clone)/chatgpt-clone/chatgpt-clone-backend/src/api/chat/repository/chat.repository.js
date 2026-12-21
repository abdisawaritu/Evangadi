// All SQL lives here. Values always go through placeholders (never string-built),
// and LIKE wildcards in search text are escaped.
import { escapeLike } from "../../../utils/chat-utils.js";

const toConversation = (row) => ({
  id: Number(row.id),
  title: row.title,
  model: row.model ?? null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toMessage = (row) => ({
  id: Number(row.id),
  conversationId: Number(row.conversation_id),
  role: row.role,
  content: row.content,
  createdAt: row.created_at,
});

const CONVERSATION_COLUMNS = "id, title, model, created_at, updated_at";
const MESSAGE_COLUMNS = "id, conversation_id, role, content, created_at";

export function createChatRepository(pool) {
  async function getConversation(id) {
    const [rows] = await pool.query(`SELECT ${CONVERSATION_COLUMNS} FROM conversations WHERE id = ?`, [id]);
    return rows[0] ? toConversation(rows[0]) : null;
  }

  return {
    getConversation,

    async createConversation({ title, model }) {
      const [result] = await pool.query("INSERT INTO conversations (title, model) VALUES (?, ?)", [title, model ?? null]);
      return getConversation(result.insertId);
    },

    /** Newest first. Fetches one extra row so the caller can tell whether more exist. */
    async listConversations({ q, limit, offset }) {
      const params = [];
      let where = "";
      if (q) {
        const like = `%${escapeLike(q)}%`;
        where = `WHERE c.title LIKE ? ESCAPE '!'
                 OR EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id AND m.content LIKE ? ESCAPE '!')`;
        params.push(like, like);
      }
      const [rows] = await pool.query(
        `SELECT c.id, c.title, c.model, c.created_at, c.updated_at
           FROM conversations c ${where}
          ORDER BY c.updated_at DESC, c.id DESC
          LIMIT ? OFFSET ?`,
        [...params, limit + 1, offset],
      );
      return { conversations: rows.slice(0, limit).map(toConversation), hasMore: rows.length > limit };
    },

    /** The most recent `limit` messages, returned oldest -> newest. */
    async listMessages(conversationId, { limit }) {
      const [rows] = await pool.query(
        `SELECT * FROM (
           SELECT ${MESSAGE_COLUMNS} FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?
         ) recent ORDER BY id ASC`,
        [conversationId, limit],
      );
      return rows.map(toMessage);
    },

    async updateConversation(id, { title, model }) {
      const sets = [];
      const params = [];
      if (title !== undefined) {
        sets.push("title = ?");
        params.push(title);
      }
      if (model !== undefined) {
        sets.push("model = ?");
        params.push(model);
      }
      if (sets.length === 0) return getConversation(id);
      sets.push("updated_at = CURRENT_TIMESTAMP(3)");
      const [result] = await pool.query(`UPDATE conversations SET ${sets.join(", ")} WHERE id = ?`, [...params, id]);
      return result.affectedRows === 0 ? null : getConversation(id);
    },

    /** Messages are removed by the ON DELETE CASCADE foreign key. Returns true if a chat was deleted. */
    async deleteConversation(id) {
      const [result] = await pool.query("DELETE FROM conversations WHERE id = ?", [id]);
      return result.affectedRows > 0;
    },

    /** Look up an earlier exchange by the browser's idempotency key (used to make retries safe). */
    async findExchangeByClientId(clientId) {
      const [users] = await pool.query(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE client_id = ? LIMIT 1`, [clientId]);
      if (!users[0]) return null;
      const userMessage = toMessage(users[0]);
      const [assistants] = await pool.query(
        `SELECT ${MESSAGE_COLUMNS} FROM messages
          WHERE conversation_id = ? AND role = 'assistant' AND id > ? ORDER BY id ASC LIMIT 1`,
        [userMessage.conversationId, userMessage.id],
      );
      if (!assistants[0]) return null;
      const conversation = await getConversation(userMessage.conversationId);
      return conversation ? { conversation, userMessage, assistantMessage: toMessage(assistants[0]) } : null;
    },

    /**
     * Persist ONE exchange atomically: (optionally the new conversation) + user message +
     * assistant message + conversation bookkeeping. Either everything is saved or nothing is,
     * so a conversation can never contain a dangling user message.
     */
    async saveExchange({
      conversationId,
      newConversation,
      title,
      userContent,
      assistantContent,
      clientId,
      promptTokens,
      completionTokens,
    }) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();

        let targetId = conversationId;
        if (!targetId) {
          const [created] = await conn.query("INSERT INTO conversations (title, model) VALUES (?, ?)", [
            newConversation.title,
            newConversation.model ?? null,
          ]);
          targetId = created.insertId;
        }

        const [user] = await conn.query(
          "INSERT INTO messages (conversation_id, role, content, client_id) VALUES (?, 'user', ?, ?)",
          [targetId, userContent, clientId ?? null],
        );
        const [assistant] = await conn.query(
          "INSERT INTO messages (conversation_id, role, content, prompt_tokens, completion_tokens) VALUES (?, 'assistant', ?, ?, ?)",
          [targetId, assistantContent, promptTokens ?? null, completionTokens ?? null],
        );

        if (title) {
          await conn.query("UPDATE conversations SET title = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?", [title, targetId]);
        } else {
          await conn.query("UPDATE conversations SET updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?", [targetId]);
        }

        const [messages] = await conn.query(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE id IN (?, ?) ORDER BY id`, [
          user.insertId,
          assistant.insertId,
        ]);
        const [conversations] = await conn.query(`SELECT ${CONVERSATION_COLUMNS} FROM conversations WHERE id = ?`, [targetId]);

        await conn.commit();
        return {
          conversation: toConversation(conversations[0]),
          userMessage: toMessage(messages[0]),
          assistantMessage: toMessage(messages[1]),
        };
      } catch (error) {
        await conn.rollback().catch(() => {});
        throw error;
      } finally {
        conn.release();
      }
    },

    async ping() {
      await pool.query("SELECT 1");
    },
  };
}
