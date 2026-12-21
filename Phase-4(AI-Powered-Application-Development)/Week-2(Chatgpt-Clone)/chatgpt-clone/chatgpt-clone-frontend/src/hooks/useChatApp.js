// All chat state and server interaction. Components stay presentational.
//
// Key ideas
//  * "view"   = what is on screen: an existing chat (activeId) or an unsaved new chat (activeId null).
//  * "thread" = the messages of the active chat, exactly as stored on the server.
//  * "outbox" = the ONE message being sent (or that failed). It is kept apart from the thread so that
//               switching chats while waiting never loses it, and a failed message always keeps its
//               text and can be retried (same clientId => the server never stores it twice).
//  * Every async result is checked against the view it was started for, so a slow reply can never
//    appear inside a different chat.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api as defaultApi, sendTimeoutFor } from "../api/client";
import { newClientId } from "../utils/clientId";

export const STORAGE_KEY = "chatgpt-clone:active-chat";
export const PAGE_SIZE = 30;
export const SEARCH_DEBOUNCE_MS = 300;

const readStoredId = () => {
  try {
    const n = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
};
const storeId = (id) => {
  try {
    if (id) window.localStorage.setItem(STORAGE_KEY, String(id));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode) - the app still works, it just won't remember the chat */
  }
};

const EMPTY_THREAD = { status: "ready", conversation: null, messages: [], error: null };

/** Does an outbox entry belong to what is currently on screen? */
function belongsToView(entry, view) {
  return entry.chatId === view.activeId && (entry.chatId !== null || entry.draftToken === view.draftToken);
}

export function useChatApp({ api = defaultApi } = {}) {
  const [config, setConfig] = useState({ status: "loading", value: null, error: null });
  const [chats, setChats] = useState({ status: "loading", items: [], hasMore: false, error: null, loadingMore: false });
  const [query, setQueryState] = useState("");
  const [view, setViewState] = useState({ activeId: null, draftToken: 0 });
  const [thread, setThreadState] = useState(EMPTY_THREAD);
  const [outbox, setOutboxState] = useState(null);
  const [selectedModel, setSelectedModel] = useState(null);
  const [notice, setNotice] = useState(null);
  const [focusSignal, setFocusSignal] = useState(0);
  const [restoreText, setRestoreText] = useState({ text: "", nonce: 0 });

  // Refs mirror state that async callbacks must read *at completion time* (not at start time).
  const viewRef = useRef(view);
  const threadRef = useRef(EMPTY_THREAD);
  const outboxRef = useRef(null);
  const configRef = useRef(null);
  const selectedModelRef = useRef(null);
  const chatCountRef = useRef(0);
  const threadRequestRef = useRef(0);
  const listRequestRef = useRef(0);
  const appliedQueryRef = useRef("");
  const searchTimerRef = useRef(null);

  const setView = useCallback((next) => {
    viewRef.current = next;
    setViewState(next);
  }, []);
  const setThread = useCallback((next) => {
    threadRef.current = next;
    setThreadState(next);
  }, []);
  const setOutbox = useCallback((next) => {
    outboxRef.current = next;
    setOutboxState(next);
  }, []);
  const chooseModel = useCallback((model) => {
    selectedModelRef.current = model;
    setSelectedModel(model);
  }, []);

  // ---------------------------------------------------------------- chat list (sidebar)
  const fetchChats = useCallback(
    async ({ reset, silent = false, offset = 0, limit = PAGE_SIZE } = {}) => {
      const token = ++listRequestRef.current;
      if (!silent) {
        setChats((prev) =>
          reset ? { ...prev, status: "loading", error: null, items: [], hasMore: false } : { ...prev, loadingMore: true },
        );
      }
      try {
        const data = await api.listConversations({ q: appliedQueryRef.current, limit, offset });
        if (token !== listRequestRef.current) return; // a newer request superseded this one
        chatCountRef.current = reset ? data.conversations.length : chatCountRef.current + data.conversations.length;
        setChats((prev) => ({
          status: "ready",
          error: null,
          loadingMore: false,
          hasMore: data.hasMore,
          items: reset
            ? data.conversations
            : [...prev.items, ...data.conversations.filter((c) => !prev.items.some((p) => p.id === c.id))],
        }));
      } catch (error) {
        if (token !== listRequestRef.current) return;
        if (silent) return; // a background refresh failing is not worth interrupting the user
        setChats((prev) => ({ ...prev, status: reset ? "error" : prev.status, error: error.message, loadingMore: false }));
      }
    },
    [api],
  );

  /** Re-read the list after the data changed (new chat, title, order) without flashing a loading state. */
  const refreshChats = useCallback(
    () => fetchChats({ reset: true, silent: true, limit: Math.min(100, Math.max(PAGE_SIZE, chatCountRef.current)) }),
    [fetchChats],
  );

  const retryChats = useCallback(() => fetchChats({ reset: true }), [fetchChats]);
  const loadMoreChats = useCallback(
    () => fetchChats({ reset: false, offset: chatCountRef.current }),
    [fetchChats],
  );

  const setQuery = useCallback(
    (text) => {
      setQueryState(text);
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = window.setTimeout(() => {
        appliedQueryRef.current = text.trim();
        fetchChats({ reset: true });
      }, SEARCH_DEBOUNCE_MS);
    },
    [fetchChats],
  );

  // ---------------------------------------------------------------- opening chats
  const syncModelFor = useCallback(
    (conversation) => {
      const wanted = conversation?.model ?? null;
      const cfg = configRef.current;
      if (!cfg) return chooseModel(wanted); // config not loaded yet: validated again once it arrives
      chooseModel(wanted && cfg.models.some((m) => m.id === wanted) ? wanted : cfg.defaultModel);
    },
    [chooseModel],
  );

  const newChat = useCallback(() => {
    threadRequestRef.current += 1; // abandon any chat load in progress
    setView({ activeId: null, draftToken: viewRef.current.draftToken + 1 });
    storeId(null);
    setThread(EMPTY_THREAD);
    syncModelFor(null);
    setFocusSignal((n) => n + 1);
  }, [setView, setThread, syncModelFor]);

  const selectChat = useCallback(
    async (id) => {
      if (viewRef.current.activeId === id && threadRef.current.status === "ready") return; // already open
      const token = ++threadRequestRef.current;
      setView({ activeId: id, draftToken: viewRef.current.draftToken });
      storeId(id);
      setThread({ status: "loading", conversation: null, messages: [], error: null });
      try {
        const data = await api.getConversation(id);
        if (token !== threadRequestRef.current) return;
        setThread({ status: "ready", conversation: data.conversation, messages: data.messages, error: null });
        syncModelFor(data.conversation);
      } catch (error) {
        if (token !== threadRequestRef.current) return;
        if (error.code === "NOT_FOUND") {
          // deleted elsewhere, or a stale id remembered from a previous visit
          storeId(null);
          setView({ activeId: null, draftToken: viewRef.current.draftToken + 1 });
          setThread(EMPTY_THREAD);
          setNotice("That chat no longer exists.");
          refreshChats();
          return;
        }
        setThread({ status: "error", conversation: null, messages: [], error: error.message });
      }
    },
    [api, setView, setThread, syncModelFor, refreshChats],
  );

  const reloadThread = useCallback(() => {
    const { activeId } = viewRef.current;
    if (activeId) selectChat(activeId);
  }, [selectChat]);

  // ---------------------------------------------------------------- sending
  const deliver = useCallback(
    async (entry) => {
      setOutbox(entry);
      try {
        const timeoutMs = sendTimeoutFor(configRef.current?.requestBudgetMs);
        const result = await api.sendMessage(
          { conversationId: entry.chatId, content: entry.content, clientId: entry.clientId, model: entry.model },
          { timeoutMs },
        );
        const { conversation, userMessage, assistantMessage } = result;
        setOutbox(null);

        if (belongsToView(entry, viewRef.current)) {
          if (entry.chatId === null) {
            setView({ activeId: conversation.id, draftToken: viewRef.current.draftToken });
            storeId(conversation.id);
            setThread({ status: "ready", conversation, messages: [userMessage, assistantMessage], error: null });
          } else if (threadRef.current.status !== "ready") {
            // the user switched back and the history is still loading/failed: reload it whole
            threadRequestRef.current += 1;
            selectChat(entry.chatId);
          } else {
            const known = new Set(threadRef.current.messages.map((m) => m.id)); // a reload may already contain them
            setThread({
              status: "ready",
              error: null,
              conversation,
              messages: [...threadRef.current.messages, ...[userMessage, assistantMessage].filter((m) => !known.has(m.id))],
            });
          }
        }
        if (result.truncated) setNotice("The reply hit the length limit and was cut short.");
        setFocusSignal((n) => n + 1);
        refreshChats();
      } catch (error) {
        if (error.code === "NOT_FOUND" && entry.chatId !== null) {
          setOutbox(null);
          if (viewRef.current.activeId === entry.chatId) newChat();
          setNotice("That chat was deleted, so your message was not sent.");
          refreshChats();
          return;
        }
        setOutbox({ ...entry, status: "failed", error: error.message });
      }
    },
    [api, setOutbox, setView, setThread, selectChat, refreshChats, newChat],
  );

  const sendMessage = useCallback(
    (content) => {
      if (outboxRef.current?.status === "sending") return false;
      const { activeId, draftToken } = viewRef.current;
      deliver({
        status: "sending",
        chatId: activeId,
        draftToken,
        clientId: newClientId(),
        content,
        model: selectedModelRef.current,
        error: null,
      });
      return true;
    },
    [deliver],
  );

  const retryFailed = useCallback(() => {
    const failed = outboxRef.current;
    if (!failed || failed.status !== "failed") return;
    deliver({ ...failed, status: "sending", error: null }); // same clientId: never stored twice
  }, [deliver]);

  /** Take the failed message out of the chat and hand its text back to the input box. */
  const editFailed = useCallback(() => {
    const failed = outboxRef.current;
    if (!failed || failed.status !== "failed") return;
    setOutbox(null);
    setRestoreText((prev) => ({ text: failed.content, nonce: prev.nonce + 1 }));
  }, [setOutbox]);

  // ---------------------------------------------------------------- chat management
  const renameChat = useCallback(
    async (id, title) => {
      const updated = await api.renameConversation(id, title);
      setChats((prev) => ({ ...prev, items: prev.items.map((c) => (c.id === id ? updated : c)) }));
      if (threadRef.current.conversation?.id === id) setThread({ ...threadRef.current, conversation: updated });
      return updated;
    },
    [api, setThread],
  );

  const deleteChat = useCallback(
    async (id) => {
      await api.deleteConversation(id);
      chatCountRef.current = Math.max(0, chatCountRef.current - 1);
      setChats((prev) => ({ ...prev, items: prev.items.filter((c) => c.id !== id) }));
      if (viewRef.current.activeId === id) newChat();
      if (outboxRef.current?.chatId === id && outboxRef.current.status === "failed") setOutbox(null);
      refreshChats();
    },
    [api, newChat, setOutbox, refreshChats],
  );

  const changeModel = useCallback(
    async (model) => {
      chooseModel(model);
      const { activeId } = viewRef.current;
      if (!activeId) return; // a new chat stores the model together with its first message
      try {
        const updated = await api.setConversationModel(activeId, model);
        if (threadRef.current.conversation?.id === activeId) setThread({ ...threadRef.current, conversation: updated });
      } catch (error) {
        setNotice(`Could not save the model for this chat: ${error.message}`);
      }
    },
    [api, chooseModel, setThread],
  );

  const dismissNotice = useCallback(() => setNotice(null), []);

  // ---------------------------------------------------------------- first load (runs once)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const value = await api.getConfig();
        if (cancelled) return;
        configRef.current = value;
        setConfig({ status: "ready", value, error: null });
        const current = selectedModelRef.current;
        chooseModel(current && value.models.some((m) => m.id === current) ? current : value.defaultModel);
      } catch (error) {
        if (!cancelled) setConfig({ status: "error", value: null, error: error.message });
      }
    })();
    fetchChats({ reset: true });
    const remembered = readStoredId();
    if (remembered) selectChat(remembered);
    const timer = searchTimerRef;
    return () => {
      cancelled = true;
      window.clearTimeout(timer.current);
    };
    // intentionally once: every callback used here is stable for a given `api`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeConversation = useMemo(() => {
    if (view.activeId === null) return null;
    return thread.conversation ?? chats.items.find((c) => c.id === view.activeId) ?? null;
  }, [view.activeId, thread.conversation, chats.items]);

  const outboxForView = outbox && belongsToView(outbox, view) ? outbox : null;

  return {
    config,
    chats,
    query,
    setQuery,
    retryChats,
    loadMoreChats,
    activeId: view.activeId,
    activeConversation,
    thread,
    reloadThread,
    outbox: outboxForView,
    sending: outbox?.status === "sending",
    sendingElsewhere: outbox?.status === "sending" && !outboxForView,
    selectedModel,
    changeModel,
    newChat,
    selectChat,
    sendMessage,
    retryFailed,
    editFailed,
    renameChat,
    deleteChat,
    notice,
    dismissNotice,
    focusSignal,
    restoreText,
  };
}
