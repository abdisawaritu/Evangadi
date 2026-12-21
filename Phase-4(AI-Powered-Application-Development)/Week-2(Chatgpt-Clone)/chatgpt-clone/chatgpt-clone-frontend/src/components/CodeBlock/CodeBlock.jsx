import PrismLight from "react-syntax-highlighter/dist/esm/prism-light";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import c from "react-syntax-highlighter/dist/esm/languages/prism/c";
import cpp from "react-syntax-highlighter/dist/esm/languages/prism/cpp";
import csharp from "react-syntax-highlighter/dist/esm/languages/prism/csharp";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import diff from "react-syntax-highlighter/dist/esm/languages/prism/diff";
import go from "react-syntax-highlighter/dist/esm/languages/prism/go";
import ini from "react-syntax-highlighter/dist/esm/languages/prism/ini";
import java from "react-syntax-highlighter/dist/esm/languages/prism/java";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import markdown from "react-syntax-highlighter/dist/esm/languages/prism/markdown";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import php from "react-syntax-highlighter/dist/esm/languages/prism/php";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import ruby from "react-syntax-highlighter/dist/esm/languages/prism/ruby";
import rust from "react-syntax-highlighter/dist/esm/languages/prism/rust";
import scss from "react-syntax-highlighter/dist/esm/languages/prism/scss";
import sql from "react-syntax-highlighter/dist/esm/languages/prism/sql";
import toml from "react-syntax-highlighter/dist/esm/languages/prism/toml";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import yaml from "react-syntax-highlighter/dist/esm/languages/prism/yaml";
import CopyButton from "../CopyButton/CopyButton";
import { resolveLanguage } from "../../utils/language";
import styles from "./CodeBlock.module.css";

const LANGUAGES = { bash, c, cpp, csharp, css, diff, go, ini, java, javascript, json, jsx, markdown, markup, php, python, ruby, rust, scss, sql, toml, tsx, typescript, yaml };
for (const [name, definition] of Object.entries(LANGUAGES)) PrismLight.registerLanguage(name, definition);

// A code block that scrolls sideways must be reachable with the keyboard (WCAG 2.1.1), so the <pre> is focusable.
function ScrollablePre(props) {
  return <pre {...props} tabIndex={0} />;
}

export default function CodeBlock({ code, language = "" }) {
  const resolved = resolveLanguage(language);
  const label = language.trim() || "code";
  return (
    <div className={styles.block}>
      <div className={styles.bar}>
        <span className={styles.lang}>{label}</span>
        <CopyButton text={code} label="Copy code" showLabel />
      </div>
      <PrismLight
        language={resolved}
        style={vscDarkPlus}
        PreTag={ScrollablePre}
        customStyle={{ margin: 0, padding: "14px 16px", background: "transparent", fontSize: "0.85em", lineHeight: 1.5 }}
        codeTagProps={{ style: { fontFamily: "inherit" } }}
      >
        {code}
      </PrismLight>
    </div>
  );
}
