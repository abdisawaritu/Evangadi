import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileText, Mic, MicOff, Paperclip, X } from "lucide-react";
import { MAX_FILES, composeMessage, readAttachment } from "../../utils/attachments";
import { appendTranscript, getSpeechRecognition, speechErrorMessage } from "../../utils/speech";
import styles from "./ChatInput.module.css";

const ACCEPT =
  ".txt,.md,.json,.csv,.tsv,.log,.js,.jsx,.mjs,.cjs,.ts,.tsx,.py,.java,.c,.h,.cpp,.hpp,.cs,.go,.rs,.php,.rb,.sh,.sql,.html,.htm,.css,.scss,.xml,.svg,.yaml,.yml,.toml,.ini,text/*";
const MAX_TEXTAREA_PX = 200;

/**
 * The message box. It is never disabled while a reply is being written, so typing and focus are
 * never lost; sending is simply refused (with a hint) until the current reply has finished.
 *
 * @param {{
 *   onSend: (content: string) => boolean,   returns false when the message was not accepted
 *   sending: boolean, sendingElsewhere?: boolean, maxChars: number,
 *   focusSignal: number, autoFocus: boolean,
 *   restore: {text: string, nonce: number} }} props
 */
export default function ChatInput({ onSend, sending, sendingElsewhere = false, maxChars, focusSignal, autoFocus, restore }) {
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [message, setMessage] = useState({ kind: "info", text: "" });
  const [listening, setListening] = useState(false);
  const [seenRestore, setSeenRestore] = useState(restore.nonce);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const [Recognition] = useState(() => getSpeechRecognition());

  // "Edit" on a failed message hands its text back here (adjusting state while rendering is the
  // React-recommended way to react to a changed prop without an extra render pass).
  if (restore.nonce !== seenRestore) {
    setSeenRestore(restore.nonce);
    setText(restore.text);
    setAttachments([]);
  }

  const content = composeMessage(text, attachments);
  const tooLong = content.length > maxChars;
  const canSend = content.length > 0 && !tooLong && !sending;

  // focus on load, after a send finishes, and when a new chat is opened
  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [focusSignal, autoFocus, restore.nonce]);

  // grow with the text, up to a limit, then scroll inside
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_PX)}px`;
  }, [text]);

  useEffect(() => () => recognitionRef.current?.abort?.(), []);

  const submit = () => {
    if (!content) return;
    if (sending) {
      setMessage({ kind: "info", text: "Please wait - the current reply is still being written." });
      return;
    }
    if (tooLong) {
      setMessage({ kind: "error", text: `This message is ${content.length.toLocaleString("en-US")} characters; the limit is ${maxChars.toLocaleString("en-US")}. Shorten it or remove an attachment.` });
      return;
    }
    if (onSend(content)) {
      setText("");
      setAttachments([]);
      setMessage({ kind: "info", text: "" });
    }
  };

  const onKeyDown = (event) => {
    // Enter sends; Shift+Enter adds a line; Enter while an IME is composing (e.g. Japanese) must not send
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const onFiles = async (event) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = ""; // so choosing the same file again still fires a change
    if (picked.length === 0) return;

    const errors = [];
    const accepted = [];
    for (const file of picked) {
      if (attachments.length + accepted.length >= MAX_FILES) {
        errors.push(`You can attach at most ${MAX_FILES} files.`);
        break;
      }
      try {
        accepted.push(await readAttachment(file));
      } catch (error) {
        errors.push(error.message);
      }
    }
    if (accepted.length) setAttachments((prev) => [...prev, ...accepted]);
    setMessage(errors.length ? { kind: "error", text: errors.join(" ") } : { kind: "info", text: "" });
  };

  const toggleMic = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    const base = text;
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i += 1) transcript += event.results[i][0].transcript;
      setText(appendTranscript(base, transcript));
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted") setMessage({ kind: "error", text: speechErrorMessage(event.error) });
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      textareaRef.current?.focus();
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setMessage({ kind: "info", text: "" });
    } catch {
      recognitionRef.current = null;
      setMessage({ kind: "error", text: speechErrorMessage("unknown") });
    }
  };

  const hint =
    message.text ||
    (listening ? "Listening… click the microphone again to stop." : "") ||
    (sendingElsewhere ? "A reply is still being written in another chat." : "");
  const showCounter = content.length > maxChars * 0.8;

  return (
    <div className={styles.container}>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {attachments.length > 0 && (
          <ul className={styles.chips} aria-label="Attached files">
            {attachments.map((file) => (
              <li key={file.id} className={styles.chip}>
                <FileText size={14} aria-hidden="true" />
                <span className={styles.chipName}>{file.name}</span>
                <button
                  type="button"
                  className={styles.chipRemove}
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setAttachments((prev) => prev.filter((f) => f.id !== file.id))}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className={styles.row}>
          <input ref={fileInputRef} type="file" multiple accept={ACCEPT} className={styles.fileInput} onChange={onFiles} tabIndex={-1} aria-hidden="true" data-testid="file-input" />
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Attach text or code files"
            title="Attach text or code files (images and PDFs are not supported)"
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip size={20} aria-hidden="true" />
          </button>

          <textarea
            ref={textareaRef}
            className={styles.input}
            rows={1}
            placeholder="Ask anything"
            aria-label="Message"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />

          {Recognition ? (
            <button
              type="button"
              className={`${styles.iconButton} ${listening ? styles.listening : ""}`}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
              aria-pressed={listening}
              title={listening ? "Stop voice input" : "Dictate a message"}
              onClick={toggleMic}
            >
              {listening ? <MicOff size={20} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
            </button>
          ) : (
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Voice input is not available in this browser"
              title="Voice input is not supported in this browser. Try Chrome, Edge or Safari."
              aria-disabled="true"
              onClick={() => setMessage({ kind: "info", text: "Voice input is not supported in this browser. Try Chrome, Edge or Safari." })}
            >
              <MicOff size={20} aria-hidden="true" />
            </button>
          )}

          <button type="submit" className={styles.submitBtn} disabled={!canSend} aria-label="Send message" title={sending ? "Wait for the current reply" : "Send message"}>
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        </div>
      </form>

      <div className={styles.footer}>
        <p className={`${styles.hint} ${message.kind === "error" && message.text ? styles.hintError : ""}`} role="status" aria-live="polite">
          {hint || <span className={styles.shortcut}>Enter to send · Shift+Enter for a new line</span>}
        </p>
        {showCounter && (
          <span className={`${styles.counter} ${tooLong ? styles.counterOver : ""}`}>
            {content.length.toLocaleString("en-US")} / {maxChars.toLocaleString("en-US")}
          </span>
        )}
      </div>
    </div>
  );
}
