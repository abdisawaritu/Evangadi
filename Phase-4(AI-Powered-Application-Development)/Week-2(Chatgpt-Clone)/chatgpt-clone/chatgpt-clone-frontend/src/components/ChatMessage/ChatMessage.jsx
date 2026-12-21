import { Bot, FileText, RotateCcw, TriangleAlert, User, Pencil } from "lucide-react";
import CopyButton from "../CopyButton/CopyButton";
import Markdown from "../Markdown/Markdown";
import { splitAttachments } from "../../utils/attachments";
import styles from "./ChatMessage.module.css";

function UserContent({ content }) {
  const { text, files } = splitAttachments(content);
  return (
    <>
      {text && <div className={styles.userText}>{text}</div>}
      {files.map((file, index) => (
        <details key={`${file.name}-${index}`} className={styles.file}>
          <summary>
            <FileText size={14} aria-hidden="true" />
            <span className={styles.fileName}>{file.name}</span>
            <span className={styles.fileMeta}>{file.content.split("\n").length} lines</span>
          </summary>
          <pre className={styles.filePre}>{file.content}</pre>
        </details>
      ))}
    </>
  );
}

/**
 * @param {{ message: {id: string|number, role: 'user'|'assistant', content: string,
 *           status?: 'sending'|'failed', error?: string}, onRetry?: () => void, onEdit?: () => void }} props
 */
export default function ChatMessage({ message, onRetry, onEdit }) {
  const { role, content, status, error } = message;
  const isUser = role === "user";

  return (
    <article
      className={`${styles.message} ${styles[role]}`}
      data-role={role}
      data-status={status ?? "sent"}
      aria-label={isUser ? "You said" : "Assistant said"}
    >
      <div className={`${styles.avatar} ${styles[role]}`} aria-hidden="true">
        {isUser ? <User size={18} color="white" /> : <Bot size={18} color="white" />}
      </div>

      <div className={styles.column}>
        <div className={`${styles.content} ${status === "failed" ? styles.contentFailed : ""}`}>
          {isUser ? <UserContent content={content} /> : <Markdown>{content}</Markdown>}
        </div>

        {status === "failed" && (
          <div className={styles.error} role="alert">
            <TriangleAlert size={16} aria-hidden="true" />
            <span className={styles.errorText}>{error || "This message could not be sent."}</span>
            <div className={styles.errorActions}>
              <button type="button" className={styles.retry} onClick={onRetry}>
                <RotateCcw size={14} aria-hidden="true" /> Retry
              </button>
              <button type="button" className={styles.secondary} onClick={onEdit}>
                <Pencil size={14} aria-hidden="true" /> Edit
              </button>
            </div>
          </div>
        )}

        {!isUser && (
          <div className={styles.actions}>
            <CopyButton text={content} label="Copy reply" />
          </div>
        )}
      </div>
    </article>
  );
}
