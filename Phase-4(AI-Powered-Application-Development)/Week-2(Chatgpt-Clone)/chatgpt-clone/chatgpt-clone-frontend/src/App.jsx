import { useEffect, useRef, useState } from "react";
import "./App.css";

import SideBar from "./components/SideBar/SideBar";
import ChatHeader from "./components/ChatHeader/ChatHeader";
import MessageList from "./components/MessageList/MessageList";
import ChatInput from "./components/ChatInput/ChatInput";
import { useChatApp } from "./hooks/useChatApp";
import { useMediaQuery } from "./hooks/useMediaQuery";

const DEFAULT_MAX_CHARS = 32_000;

// `api` is only passed by tests; the real client is the default.
function App({ api } = {}) {
  const chat = useChatApp({ api });
  const isMobile = useMediaQuery("(max-width: 768px)");

  // Two independent "open" memories: the desktop sidebar starts open, the mobile drawer starts closed.
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarOpen = isMobile ? mobileOpen : desktopOpen;
  const setSidebarOpen = isMobile ? setMobileOpen : setDesktopOpen;

  // Keyboard users must not lose their place when the sidebar appears/disappears.
  const previouslyOpen = useRef(sidebarOpen);
  useEffect(() => {
    if (previouslyOpen.current === sidebarOpen) return;
    previouslyOpen.current = sidebarOpen;
    const target = sidebarOpen ? document.querySelector("#sidebar button") : document.getElementById("open-sidebar");
    target?.focus();
  }, [sidebarOpen]);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!isMobile || !mobileOpen) return undefined;
    const onKey = (event) => event.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isMobile, mobileOpen]);

  const title = chat.activeConversation?.title ?? "New chat";
  useEffect(() => {
    document.title = chat.activeId ? `${title} · ChatGPT Clone` : "ChatGPT Clone";
  }, [chat.activeId, title]);

  const closeDrawer = () => {
    if (isMobile) setMobileOpen(false);
  };

  return (
    <div className="app">
      <SideBar
        open={sidebarOpen}
        isMobile={isMobile}
        onToggle={() => setSidebarOpen((open) => !open)}
        chats={chat.chats}
        activeId={chat.activeId}
        query={chat.query}
        onQueryChange={chat.setQuery}
        onNewChat={() => {
          chat.newChat();
          closeDrawer();
        }}
        onSelect={(id) => {
          chat.selectChat(id);
          closeDrawer();
        }}
        onRename={chat.renameChat}
        onDelete={chat.deleteChat}
        onLoadMore={chat.loadMoreChats}
        onRetry={chat.retryChats}
      />

      {isMobile && mobileOpen && <div className="backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <main className="chat">
        <ChatHeader
          sidebarOpen={sidebarOpen}
          isMobile={isMobile}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
          title={title}
          models={chat.config.value?.models ?? []}
          selectedModel={chat.selectedModel}
          onModelChange={chat.changeModel}
        />

        <MessageList
          thread={chat.thread}
          outbox={chat.outbox}
          isDraft={chat.activeId === null}
          activeKey={chat.activeId === null ? "draft" : String(chat.activeId)}
          onRetry={chat.retryFailed}
          onEdit={chat.editFailed}
          onReload={chat.reloadThread}
          notice={chat.notice}
          onDismissNotice={chat.dismissNotice}
        />

        <ChatInput
          onSend={chat.sendMessage}
          sending={chat.sending}
          sendingElsewhere={chat.sendingElsewhere}
          maxChars={chat.config.value?.maxMessageChars ?? DEFAULT_MAX_CHARS}
          focusSignal={chat.focusSignal}
          autoFocus={!isMobile}
          restore={chat.restoreText}
        />
      </main>
    </div>
  );
}

export default App;
