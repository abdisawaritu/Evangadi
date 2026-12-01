import { countCharacters } from "../../lib/limits.js";
import styles from "./CharacterCount.module.css";

const format = (number) => number.toLocaleString("en-US");

/**
 * "120 / 255 characters" under or beside a field; highlighted when over.
 * @param {{ value: string, max: number, id?: string }} props
 */
export default function CharacterCount({ value, max, id }) {
  const count = countCharacters(value);
  const isOver = count > max;
  return (
    <span
      className={`${styles.characterCount} ${
        isOver ? styles["characterCount--over"] : ""
      }`}
      id={id}
      data-over={isOver}
    >
      {format(count)} / {format(max)} characters
    </span>
  );
}
