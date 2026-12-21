import { useRef, useState } from "react";
import { Check, Pencil, PanelLeftClose, Search, SquarePen, Trash2, X } from "lucide-react";
import ConfirmDialog from "../ConfirmDialog/ConfirmDialog";
import styles from "./SideBar.module.css";

/**
 * @param {{
 *   open: boolean, isMobile: boolean, onToggle: () => void,
 *   chats: {status: 'loading'|'ready'|'error', items: object[], hasMore: boolean, error: string|null, loadingMore: boolean},
 *   activeId: number|null, query: string, onQueryChange: (q: string) => void,
 *   onNewChat: () => void, onSelect: (id: number) => void,
 *   onRename: (id: number, title: string) => Promise<unknown>, onDelete: (id: number) => Promise<unknown>,
 *   onLoadMore: () => void, onRetry: () => void }} props
 */
export default function SideBar({
  open, isMobile, onToggle, chats, activeId, query, onQueryChange,
  onNewChat, onSelect, onRename, onDelete, onLoadMore, onRetry,
}) {
  const [editing, setEditing] = useState(null); // { id, title }
  const [renameError, setRenameError] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [deleting, setDeleting] = useState(null); // { id, title, busy, error }
  const searchRef = useRef(null);

  const startRename = (chat) => {
    setRenameError("");
    setEditing({ id: chat.id, title: chat.title });
  };

  const commitRename = async () => {
    if (!editing || renameBusy) return;
    const title = editing.title.replace(/\s+/g, " ").trim();
    const original = chats.items.find((c) => c.id === editing.id);
    if (!title || title === original?.title) {
      setEditing(null);
      return;
    }
    setRenameBusy(true);
    try {
      await onRename(editing.id, title);
      setEditing(null);
    } catch (error) {
      setRenameError(error.message);
    } finally {
      setRenameBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting((d) => ({ ...d, busy: true, error: "" }));
    try {
      await onDelete(deleting.id);
      setDeleting(null);
    } catch (error) {
      setDeleting((d) => ({ ...d, busy: false, error: error.message }));
    }
  };

  const searching = query.trim().length > 0;

  let list;
  if (chats.status === "loading") {
    list = (
      <div className={styles.skeleton} role="status" aria-label="Loading chats">
        <span /> <span /> <span /> <span />
      </div>
    );
  } else if (chats.status === "error") {
    list = (
      <div className={styles.message} role="alert">
        <p>Could not load your chats.</p>
        <p className={styles.detail}>{chats.error}</p>
        <button type="button" className={styles.linkButton} onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  } else if (chats.items.length === 0) {
    list = (
      <p className={styles.message} role="status">
        {searching ? `No chats match “${query.trim()}”.` : "No chats yet. Start one with “New chat”."}
      </p>
    );
  } else {
    list = (
      <>
        <ul className={styles.list}>
          {chats.items.map((chat) => {
            const isActive = chat.id === activeId;
            const isEditing = editing?.id === chat.id;
            return (
              <li key={chat.id} className={`${styles.row} ${isActive ? styles.active : ""}`}>
                {isEditing ? (
                  <form
                    className={styles.renameForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      commitRename();
                    }}
                  >
                    <input
                      className={styles.renameInput}
                      value={editing.title}
                      maxLength={200}
                      autoFocus
                      aria-label={`Rename chat "${chat.title}"`}
                      onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.stopPropagation();
                          setEditing(null);
                        }
                      }}
                    />
                    <button type="submit" className={styles.iconBtn} aria-label="Save name" disabled={renameBusy}>
                      <Check size={16} aria-hidden="true" />
                    </button>
                    <button type="button" className={styles.iconBtn} aria-label="Cancel rename" onClick={() => setEditing(null)}>
                      <X size={16} aria-hidden="true" />
                    </button>
                    {renameError && (
                      <p className={styles.renameError} role="alert">
                        {renameError}
                      </p>
                    )}
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className={styles.chatButton}
                      aria-current={isActive ? "page" : undefined}
                      title={chat.title}
                      onClick={() => onSelect(chat.id)}
                    >
                      <span className={styles.chatTitle}>{chat.title}</span>
                    </button>
                    <div className={styles.actions}>
                      <button type="button" className={styles.iconBtn} aria-label={`Rename chat "${chat.title}"`} onClick={() => startRename(chat)}>
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.iconBtn}
                        aria-label={`Delete chat "${chat.title}"`}
                        onClick={() => setDeleting({ id: chat.id, title: chat.title, busy: false, error: "" })}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        {chats.hasMore && (
          <button type="button" className={styles.more} onClick={onLoadMore} disabled={chats.loadingMore}>
            {chats.loadingMore ? "Loading…" : "Show more"}
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <aside id="sidebar" className={styles.sidebar} data-open={open} inert={!open} aria-label="Chat history">
        <div className={styles.header}>
          <div className={styles.logo}>
            <img src="/openai-dark.svg" alt="" width="22" height="22" />
            <span>ChatGPT Clone</span>
          </div>
          <button type="button" className={styles.iconBtn} onClick={onToggle} aria-label={isMobile ? "Close sidebar" : "Collapse sidebar"} aria-controls="sidebar">
            <PanelLeftClose size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.nav}>
          <button type="button" className={styles.item} onClick={onNewChat}>
            <SquarePen size={18} aria-hidden="true" />
            <span>New chat</span>
          </button>

          <div className={styles.search} role="search">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              className={styles.searchInput}
              placeholder="Search chats"
              aria-label="Search chats"
              value={query}
              maxLength={100}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.stopPropagation();
                  onQueryChange("");
                }
              }}
            />
            {query && (
              <button
                type="button"
                className={styles.iconBtn}
                aria-label="Clear search"
                onClick={() => {
                  onQueryChange("");
                  searchRef.current?.focus();
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <nav className={styles.listWrap} aria-labelledby="chat-list-label">
          <p id="chat-list-label" className={styles.sectionTitle}>
            {searching ? "Search results" : "Chats"}
          </p>
          {list}
        </nav>
      </aside>

      {deleting && (
        <ConfirmDialog
          title="Delete this chat?"
          message={`“${deleting.title}” and all of its messages will be permanently deleted. This cannot be undone.`}
          confirmLabel="Delete"
          busy={deleting.busy}
          error={deleting.error}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}
