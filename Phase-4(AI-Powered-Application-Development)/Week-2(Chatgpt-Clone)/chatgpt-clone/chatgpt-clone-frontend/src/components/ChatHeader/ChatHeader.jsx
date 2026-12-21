import { ChevronDown, Menu, PanelLeftOpen } from "lucide-react";
import styles from "./ChatHeader.module.css";

/**
 * @param {{ sidebarOpen: boolean, isMobile: boolean, onToggleSidebar: () => void, title: string,
 *   models: {id: string, label: string}[], selectedModel: string|null, onModelChange: (id: string) => void }} props
 */
export default function ChatHeader({ sidebarOpen, isMobile, onToggleSidebar, title, models, selectedModel, onModelChange }) {
  // On desktop the sidebar has its own collapse button, so only show "open" when it is hidden.
  const showToggle = isMobile || !sidebarOpen;
  const current = models.find((m) => m.id === selectedModel);

  return (
    <header className={styles.header}>
      {showToggle && (
        <button
          id="open-sidebar"
          type="button"
          className={styles.iconButton}
          onClick={onToggleSidebar}
          aria-label="Open sidebar"
          aria-expanded={sidebarOpen}
          aria-controls="sidebar"
        >
          {isMobile ? <Menu size={22} aria-hidden="true" /> : <PanelLeftOpen size={20} aria-hidden="true" />}
        </button>
      )}

      {models.length > 1 ? (
        <div className={styles.modelPicker}>
          <label htmlFor="model-select" className={styles.srOnly}>
            Model
          </label>
          <select id="model-select" className={styles.select} value={selectedModel ?? ""} onChange={(event) => onModelChange(event.target.value)}>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
          <ChevronDown size={16} aria-hidden="true" className={styles.chevron} />
        </div>
      ) : (
        <span className={styles.modelLabel} title="Model">
          {current?.label ?? models[0]?.label ?? "ChatGPT Clone"}
        </span>
      )}

      <h1 className={styles.title} title={title}>
        {title}
      </h1>
    </header>
  );
}
