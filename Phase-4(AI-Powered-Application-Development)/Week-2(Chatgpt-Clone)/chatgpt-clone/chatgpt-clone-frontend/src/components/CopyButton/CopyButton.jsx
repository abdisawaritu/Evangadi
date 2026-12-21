import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "../../utils/clipboard";
import styles from "./CopyButton.module.css";

export default function CopyButton({ text, label = "Copy", showLabel = false }) {
  const [state, setState] = useState("idle"); // idle | copied | failed
  const timer = useRef(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(text);
    setState(ok ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2000);
  };

  const text2 = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label;
  return (
    <button type="button" className={styles.button} onClick={onClick} aria-label={state === "idle" ? label : text2} title={text2}>
      {state === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {showLabel && <span>{text2}</span>}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {state === "idle" ? "" : text2}
      </span>
    </button>
  );
}
