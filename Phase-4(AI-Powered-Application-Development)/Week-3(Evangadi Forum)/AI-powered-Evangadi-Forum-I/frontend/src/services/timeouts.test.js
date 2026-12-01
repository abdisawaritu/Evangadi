import { describe, expect, it, vi } from "vitest";
import { apiClient } from "./core/api.client.js";
import { questionService } from "./question/question.service.js";
import { ragService } from "./rag/rag.service.js";

// The longest the backend may spend on each: embedding 20 s, AI text 55 s.
const EMBEDDING = 20_000;
const TEXT = 55_000;

const timeoutOf = async (method, call) => {
  const spy = vi.spyOn(apiClient, method).mockResolvedValue({ data: {} });
  await call();
  const options = spy.mock.calls[0].at(-1);
  spy.mockRestore();
  return options.timeout;
};

describe("AI request timeouts outlast the backend", () => {
  it.each([
    ["posting a question", "post", () => questionService.createQuestion({ title: "t", content: "c" }), EMBEDDING],
    ["question search", "get", () => questionService.searchQuestions({ query: "mysql" }), EMBEDDING],
    ["draft coach", "post", () => questionService.generateQuestionDraftCoach({ title: "t", content: "c" }), TEXT],
    ["answer fit", "post", () => questionService.assessAnswerFit("hash", "text"), TEXT],
    ["document search", "get", () => ragService.searchDocument(1, "notes"), EMBEDDING],
    ["document question", "post", () => ragService.queryDocument(1, "notes?"), EMBEDDING + TEXT],
  ])("%s", async (_name, method, call, backendLimit) => {
    expect(await timeoutOf(method, call)).toBeGreaterThan(backendLimit);
  });
});
