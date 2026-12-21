// In-memory stand-in for the backend, with the same contract as src/api/client.js
// (including idempotent client ids). Lets hook/component tests run without a network.
import { vi } from 'vitest'
import { ApiError } from '../api/client'

export function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

export function createFakeApi({
  chats = [],
  messages = {},
  models = [{ id: 'm1', label: 'm1' }, { id: 'm2', label: 'm2' }],
  defaultModel = 'm1',
  maxMessageChars = 32000,
  requestBudgetMs = 60000,
} = {}) {
  let nextChatId = Math.max(0, ...chats.map((c) => c.id)) + 1
  let nextMessageId = 1000
  let clock = 1
  const stamp = () => new Date(2026, 0, 1, 0, 0, clock++).toISOString()

  const state = {
    chats: new Map(chats.map((c) => [c.id, { model: null, createdAt: stamp(), updatedAt: stamp(), ...c }])),
    messages: new Map(Object.entries(messages).map(([id, list]) => [Number(id), list.map((m) => ({ ...m }))])),
    byClientId: new Map(),
    failures: [], // errors thrown by upcoming sendMessage calls
    hold: null, // a deferred: while set, sendMessage waits for it
    listHold: null,
  }

  const copy = (value) => JSON.parse(JSON.stringify(value))
  const notFound = () => new ApiError('That chat does not exist (it may have been deleted).', { code: 'NOT_FOUND', status: 404 })
  const sorted = () => [...state.chats.values()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))

  const api = {
    getConfig: vi.fn(async () => ({ defaultModel, models, maxMessageChars, requestBudgetMs })),

    listConversations: vi.fn(async ({ q = '', limit = 30, offset = 0 } = {}) => {
      if (state.listHold) await state.listHold.promise
      const needle = q.trim().toLowerCase()
      const matching = sorted().filter(
        (c) =>
          !needle ||
          c.title.toLowerCase().includes(needle) ||
          (state.messages.get(c.id) ?? []).some((m) => m.content.toLowerCase().includes(needle)),
      )
      return { conversations: copy(matching.slice(offset, offset + limit)), hasMore: matching.length > offset + limit }
    }),

    getConversation: vi.fn(async (id) => {
      const chat = state.chats.get(id)
      if (!chat) throw notFound()
      return { conversation: copy(chat), messages: copy(state.messages.get(id) ?? []) }
    }),

    renameConversation: vi.fn(async (id, title) => {
      const chat = state.chats.get(id)
      if (!chat) throw notFound()
      chat.title = title
      return copy(chat)
    }),

    setConversationModel: vi.fn(async (id, model) => {
      const chat = state.chats.get(id)
      if (!chat) throw notFound()
      chat.model = model
      return copy(chat)
    }),

    deleteConversation: vi.fn(async (id) => {
      if (!state.chats.delete(id)) throw notFound()
      state.messages.delete(id)
      return { id }
    }),

    sendMessage: vi.fn(async ({ conversationId, content, clientId, model }) => {
      if (state.hold) await state.hold.promise
      if (state.failures.length) throw state.failures.shift()

      if (clientId && state.byClientId.has(clientId)) return { ...copy(state.byClientId.get(clientId)), replayed: true }

      let chat = conversationId ? state.chats.get(conversationId) : null
      if (conversationId && !chat) throw notFound()
      if (!chat) {
        chat = { id: nextChatId++, title: content.slice(0, 40), model: model ?? null, createdAt: stamp(), updatedAt: stamp() }
        state.chats.set(chat.id, chat)
      }
      chat.updatedAt = stamp()
      const userMessage = { id: nextMessageId++, conversationId: chat.id, role: 'user', content, createdAt: stamp() }
      const assistantMessage = { id: nextMessageId++, conversationId: chat.id, role: 'assistant', content: `Echo: ${content}`, createdAt: stamp() }
      state.messages.set(chat.id, [...(state.messages.get(chat.id) ?? []), userMessage, assistantMessage])
      const result = { conversation: copy(chat), userMessage, assistantMessage, replayed: false }
      if (clientId) state.byClientId.set(clientId, result)
      return copy(result)
    }),
  }

  return { api, state }
}
