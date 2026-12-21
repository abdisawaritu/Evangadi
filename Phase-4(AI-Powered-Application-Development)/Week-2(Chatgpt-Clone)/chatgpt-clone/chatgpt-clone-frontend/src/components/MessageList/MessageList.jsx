import { useEffect, useRef } from "react";
import { Bot, TriangleAlert } from "lucide-react";
import ChatMessage from "../ChatMessage/ChatMessage";
import styles from "./MessageList.module.css";

/**
 * @param {{
 *   thread: {status: 'loading'|'ready'|'error', messages: object[], error: string|null},
 *   outbox: null | {status: 'sending'|'failed', content: string, error?: string, clientId: string},
 *   isDraft: boolean, activeKey: string,
 *   onRetry: () => void, onEdit: () => void, onReload: () => void,
 *   notice?: string|null, onDismissNotice?: () => void }} props
 */
export default function MessageList({ thread, outbox, isDraft, activeKey, onRetry, onEdit, onReload, notice, onDismissNotice }) {
  const endRef = useRef(null);
  const lastKey = useRef(activeKey);
  const lastCount = useRef(0);

  const count = thread.messages.length + (outbox ? 1 : 0);
  const outboxStatus = outbox?.status;

  // Stay on the latest message: jump when a different chat opens, glide when new messages arrive.
  useEffect(() => {
    const sameChat = lastKey.current === activeKey;
    const grew = count > lastCount.current;
    lastKey.current = activeKey;
    lastCount.current = count;
    if (thread.status !== "ready") return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    endRef.current?.scrollIntoView?.({ block: "end", behavior: sameChat && grew && !reduceMotion ? "smooth" : "auto" });
  }, [activeKey, count, outboxStatus, thread.status]);

  let body;
  if (thread.status === "loading") {
    body = (
      <div className={styles.status} role="status" aria-live="polite">
        <div className={styles.skeleton} aria-hidden="true">
          <span /> <span /> <span />
        </div>
        Loading conversation…
      </div>
    );
  } else if (thread.status === "error") {
    body = (
      <div className={styles.errorPanel} role="alert">
        <TriangleAlert size={22} aria-hidden="true" />
        <p className={styles.errorTitle}>Could not load this conversation</p>
        <p className={styles.errorDetail}>{thread.error}</p>
        <button type="button" className={styles.primary} onClick={onReload}>
          Try again
        </button>
      </div>
    );
  } else if (thread.messages.length === 0 && !outbox) {
    body = (
      <div className={styles.empty}>
        <h2>{isDraft ? "What are you working on?" : "This chat has no messages yet."}</h2>
        {isDraft && <p>Ask anything below to start a new chat.</p>}
      </div>
    );
  } else {
    body = (
      <>
        {thread.messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {outbox && (
          <ChatMessage
            key={`outbox-${outbox.clientId}`}
            message={{ id: outbox.clientId, role: "user", content: outbox.content, status: outbox.status, error: outbox.error }}
            onRetry={onRetry}
            onEdit={onEdit}
          />
        )}
        {outbox?.status === "sending" && (
          <div className={styles.loadingContainer} role="status" aria-live="polite">
            <div className={styles.loadingAvatar} aria-hidden="true">
              <Bot size={18} color="white" />
            </div>
            <div className={styles.loading}>
              <span className={styles.srOnly}>The assistant is writing a reply…</span>
              <div className={styles.loadingDot} />
              <div className={styles.loadingDot} />
              <div className={styles.loadingDot} />
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className={styles.messages} role="log" aria-label="Conversation" aria-busy={thread.status === "loading"} tabIndex={-1}>
      {notice && (
        <div className={styles.notice} role="status">
          <span>{notice}</span>
          <button type="button" onClick={onDismissNotice} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}
      {body}
      <div ref={endRef} />
    </div>
  );
}
