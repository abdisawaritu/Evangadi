import { lazy, Suspense } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";

// The syntax highlighter (grammars for ~25 languages) is the heaviest part of the app, so it is
// downloaded only when a reply actually contains a code block. Until then - and if it fails to
// load - the code is shown as plain text, so nothing is ever hidden.
const CodeBlock = lazy(() => import("../CodeBlock/CodeBlock"));

const REMARK_PLUGINS = [remarkGfm];

function PlainCode({ code }) {
  return (
    <pre className={styles.plainCode} tabIndex={0}>
      <code>{code}</code>
    </pre>
  );
}

// Raw HTML in the model's answer is NOT rendered (react-markdown escapes it) and javascript: links
// are removed by react-markdown's default URL transform, so a reply cannot inject script.
const COMPONENTS = {
  // every link opens in a new tab so a click never navigates away from the chat
  a: ({ node, ...props }) => {
    void node;
    return <a {...props} target="_blank" rel="noopener noreferrer" />;
  },
  // fenced code -> highlighted block with a copy button
  pre: ({ node, children }) => {
    const code = node?.children?.[0];
    if (code?.tagName === "code") {
      const classes = code.properties?.className ?? [];
      const language = String(classes.find((c) => String(c).startsWith("language-")) ?? "").replace("language-", "");
      const text = (code.children ?? []).map((child) => child.value ?? "").join("").replace(/\n$/, "");
      return (
        <Suspense fallback={<PlainCode code={text} />}>
          <CodeBlock code={text} language={language} />
        </Suspense>
      );
    }
    return <pre>{children}</pre>;
  },
  // wide tables scroll inside their own box instead of stretching the message
  table: ({ node, ...props }) => {
    void node;
    return (
      <div className={styles.tableScroll} role="group" aria-label="Table" tabIndex={0}>
        <table {...props} />
      </div>
    );
  },
};

export default function Markdown({ children }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
