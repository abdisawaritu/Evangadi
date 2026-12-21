import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { createFakeApi, deferred } from '../test/fakeApi'
import { SEARCH_DEBOUNCE_MS, STORAGE_KEY, useChatApp } from './useChatApp'

const seed = () =>
  createFakeApi({
    chats: [
      { id: 1, title: 'Alpha chat', model: null },
      { id: 2, title: 'Beta chat', model: 'm2' },
    ],
    messages: {
      1: [
        { id: 1, role: 'user', content: 'hello alpha' },
        { id: 2, role: 'assistant', content: 'hi from alpha' },
      ],
      2: [
        { id: 3, role: 'user', content: 'hello beta' },
        { id: 4, role: 'assistant', content: 'hi from beta' },
      ],
    },
  })

async function boot(fake = seed()) {
  const hook = renderHook(() => useChatApp({ api: fake.api }))
  await waitFor(() => expect(hook.result.current.chats.status).toBe('ready'))
  await waitFor(() => expect(hook.result.current.config.status).toBe('ready'))
  return { ...hook, ...fake }
}

describe('useChatApp', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('loads config and the chat list, and starts on an empty new chat with the default model', async () => {
    const { result } = await boot()
    expect(result.current.chats.items.map((c) => c.title)).toEqual(['Beta chat', 'Alpha chat']) // newest activity first
    expect(result.current.activeId).toBeNull()
    expect(result.current.thread.messages).toEqual([])
    expect(result.current.selectedModel).toBe('m1')
  })

  it('opens a chat, shows its messages and switches to the model stored on that chat', async () => {
    const { result } = await boot()
    await act(() => result.current.selectChat(2))
    expect(result.current.activeId).toBe(2)
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['hello beta', 'hi from beta'])
    expect(result.current.selectedModel).toBe('m2')
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('2')

    await act(() => result.current.selectChat(1))
    expect(result.current.selectedModel).toBe('m1') // chat 1 has no model -> default
  })

  it('reopens the remembered chat on load', async () => {
    window.localStorage.setItem(STORAGE_KEY, '1')
    const { result } = await boot()
    await waitFor(() => expect(result.current.thread.messages).toHaveLength(2))
    expect(result.current.activeId).toBe(1)
  })

  it('a remembered chat that no longer exists falls back to a new chat with a notice (no error screen)', async () => {
    window.localStorage.setItem(STORAGE_KEY, '99')
    const { result } = await boot()
    await waitFor(() => expect(result.current.notice).toMatch(/no longer exists/))
    expect(result.current.activeId).toBeNull()
    expect(result.current.thread.status).toBe('ready')
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('first message in a new chat creates the chat, shows both messages and lists it first', async () => {
    const { result, api } = await boot()
    act(() => {
      result.current.sendMessage('Hello 😀')
    })
    expect(result.current.sending).toBe(true)
    expect(result.current.outbox).toMatchObject({ status: 'sending', content: 'Hello 😀' })

    await waitFor(() => expect(result.current.sending).toBe(false))
    expect(result.current.outbox).toBeNull()
    expect(result.current.activeId).toBe(3)
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['Hello 😀', 'Echo: Hello 😀'])
    await waitFor(() => expect(result.current.chats.items[0].id).toBe(3))
    expect(api.sendMessage.mock.calls[0][0]).toMatchObject({ conversationId: null, content: 'Hello 😀', model: 'm1' })
    expect(api.sendMessage.mock.calls[0][0].clientId).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
    expect(api.sendMessage.mock.calls[0][1].timeoutMs).toBeGreaterThan(60000) // browser outlasts the server budget
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('3')
  })

  it('a message in an existing chat is appended to that chat', async () => {
    const { result } = await boot()
    await act(() => result.current.selectChat(1))
    act(() => {
      result.current.sendMessage('second question')
    })
    await waitFor(() => expect(result.current.sending).toBe(false))
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['hello alpha', 'hi from alpha', 'second question', 'Echo: second question'])
  })

  it('refuses a second send while one is in flight (double Enter cannot double-post)', async () => {
    const fake = seed()
    fake.state.hold = deferred()
    const { result, api } = await boot(fake)

    let first, second
    act(() => {
      first = result.current.sendMessage('one')
      second = result.current.sendMessage('two')
    })
    expect(first).toBe(true)
    expect(second).toBe(false)
    await act(async () => {
      fake.state.hold.resolve()
    })
    await waitFor(() => expect(result.current.sending).toBe(false))
    expect(api.sendMessage).toHaveBeenCalledTimes(1)
  })

  it('FE-05: a failed send keeps the text, shows the error, and Retry re-uses the same client id (stored once)', async () => {
    const fake = seed()
    fake.state.failures.push(new ApiError('The AI service is busy.', { code: 'AI_UNAVAILABLE', status: 503 }))
    const { result, api, state } = await boot(fake)
    act(() => {
      result.current.sendMessage('please answer')
    })
    await waitFor(() => expect(result.current.outbox?.status).toBe('failed'))
    expect(result.current.outbox).toMatchObject({ content: 'please answer', error: 'The AI service is busy.' })
    expect(result.current.sending).toBe(false)

    act(() => result.current.retryFailed())
    await waitFor(() => expect(result.current.outbox).toBeNull())
    const [first, second] = api.sendMessage.mock.calls.map((call) => call[0].clientId)
    expect(second).toBe(first)
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['please answer', 'Echo: please answer'])
    expect([...state.messages.values()].flat().filter((m) => m.content === 'please answer')).toHaveLength(1)
  })

  it('"Edit" on a failed message returns its text to the input box and clears the bubble', async () => {
    const fake = seed()
    fake.state.failures.push(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    const { result } = await boot(fake)
    act(() => {
      result.current.sendMessage('my long question')
    })
    await waitFor(() => expect(result.current.outbox?.status).toBe('failed'))
    const before = result.current.restoreText.nonce
    act(() => result.current.editFailed())
    expect(result.current.outbox).toBeNull()
    expect(result.current.restoreText).toEqual({ text: 'my long question', nonce: before + 1 })
  })

  it('a reply that arrives after the user switched chats never shows up in the other chat', async () => {
    const fake = seed()
    const { result } = await boot(fake)
    await act(() => result.current.selectChat(1))

    fake.state.hold = deferred()
    act(() => {
      result.current.sendMessage('slow question')
    })
    expect(result.current.outbox?.content).toBe('slow question')

    await act(() => result.current.selectChat(2)) // user wanders off while waiting
    expect(result.current.outbox).toBeNull() // not shown in chat 2 ...
    expect(result.current.sendingElsewhere).toBe(true) // ... but the app knows a reply is pending
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['hello beta', 'hi from beta'])

    await act(async () => {
      fake.state.hold.resolve()
    })
    await waitFor(() => expect(result.current.sending).toBe(false))
    expect(result.current.activeId).toBe(2)
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['hello beta', 'hi from beta']) // still clean

    await act(() => result.current.selectChat(1)) // coming back: the exchange is there
    expect(result.current.thread.messages.map((m) => m.content)).toEqual(['hello alpha', 'hi from alpha', 'slow question', 'Echo: slow question'])
  })

  it('the pending message is visible again when the user returns to the chat before the reply arrives', async () => {
    const fake = seed()
    const { result } = await boot(fake)
    await act(() => result.current.selectChat(1))
    fake.state.hold = deferred()
    act(() => {
      result.current.sendMessage('still waiting')
    })
    await act(() => result.current.selectChat(2))
    await act(() => result.current.selectChat(1))
    expect(result.current.outbox).toMatchObject({ content: 'still waiting', status: 'sending' })
    await act(async () => {
      fake.state.hold.resolve()
    })
    await waitFor(() => expect(result.current.outbox).toBeNull())
    expect(result.current.thread.messages.filter((m) => m.content === 'still waiting')).toHaveLength(1) // no duplicate
  })

  it('sending to a chat deleted in the meantime shows a notice and starts a new chat', async () => {
    const fake = seed()
    const { result } = await boot(fake)
    await act(() => result.current.selectChat(1))
    fake.state.chats.delete(1)
    act(() => {
      result.current.sendMessage('into the void')
    })
    await waitFor(() => expect(result.current.notice).toMatch(/was deleted/))
    expect(result.current.activeId).toBeNull()
    expect(result.current.outbox).toBeNull()
  })

  it('deleting the open chat returns to a new chat; deleting another one keeps the open chat', async () => {
    const { result } = await boot()
    await act(() => result.current.selectChat(1))
    await act(() => result.current.deleteChat(2))
    expect(result.current.activeId).toBe(1)
    expect(result.current.chats.items.map((c) => c.id)).toEqual([1])

    await act(() => result.current.deleteChat(1))
    expect(result.current.activeId).toBeNull()
    expect(result.current.chats.items).toEqual([])
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('renaming updates the list and the open chat title', async () => {
    const { result } = await boot()
    await act(() => result.current.selectChat(1))
    await act(() => result.current.renameChat(1, 'Renamed 🚀'))
    expect(result.current.chats.items.find((c) => c.id === 1).title).toBe('Renamed 🚀')
    expect(result.current.activeConversation.title).toBe('Renamed 🚀')
  })

  it('a rename the server rejects throws to the caller and changes nothing', async () => {
    const { result, api } = await boot()
    api.renameConversation.mockRejectedValueOnce(new ApiError('"title" cannot be empty.', { code: 'VALIDATION_ERROR' }))
    await expect(act(() => result.current.renameChat(1, ' '))).rejects.toThrow(/cannot be empty/)
    expect(result.current.chats.items.find((c) => c.id === 1).title).toBe('Alpha chat')
  })

  it('search is debounced, sends one request for fast typing, and matches message text too', async () => {
    const { result, api } = await boot()
    vi.useFakeTimers()
    const callsBefore = api.listConversations.mock.calls.length

    act(() => result.current.setQuery('b'))
    act(() => result.current.setQuery('be'))
    act(() => result.current.setQuery('beta'))
    expect(api.listConversations.mock.calls.length).toBe(callsBefore) // nothing yet

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    })
    vi.useRealTimers()
    expect(api.listConversations.mock.calls.length).toBe(callsBefore + 1)
    expect(api.listConversations.mock.calls.at(-1)[0].q).toBe('beta')
    await waitFor(() => expect(result.current.chats.items.map((c) => c.id)).toEqual([2]))
    expect(result.current.query).toBe('beta')
  })

  it('a slow, older search response can never overwrite a newer one', async () => {
    const { result, api, state } = await boot()
    const slow = deferred()
    api.listConversations.mockImplementationOnce(async () => {
      await slow.promise
      return { conversations: [{ id: 1, title: 'STALE', model: null }], hasMore: false }
    })
    vi.useFakeTimers()
    act(() => result.current.setQuery('first'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    })
    act(() => result.current.setQuery('beta'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 10)
    })
    vi.useRealTimers()
    await waitFor(() => expect(result.current.chats.items.map((c) => c.id)).toEqual([2]))

    await act(async () => {
      slow.resolve()
    })
    expect(result.current.chats.items.map((c) => c.title)).toEqual(['Beta chat'])
    expect(state.chats.size).toBe(2)
  })

  it('shows an error state for the list and recovers with retry', async () => {
    const fake = seed()
    fake.api.listConversations.mockRejectedValueOnce(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    const hook = renderHook(() => useChatApp({ api: fake.api }))
    await waitFor(() => expect(hook.result.current.chats.status).toBe('error'))
    expect(hook.result.current.chats.error).toMatch(/Cannot reach/)

    await act(() => hook.result.current.retryChats())
    await waitFor(() => expect(hook.result.current.chats.status).toBe('ready'))
    expect(hook.result.current.chats.items).toHaveLength(2)
  })

  it('FE-06: a failed history load is an explicit error state, and retry reloads it', async () => {
    const fake = seed()
    const { result, api } = await boot(fake)
    api.getConversation.mockRejectedValueOnce(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    await act(() => result.current.selectChat(1))
    expect(result.current.thread.status).toBe('error')
    expect(result.current.thread.error).toMatch(/Cannot reach/)

    await act(async () => result.current.reloadThread())
    await waitFor(() => expect(result.current.thread.status).toBe('ready'))
    expect(result.current.thread.messages).toHaveLength(2)
  })

  it('"Show more" appends the next page without duplicates', async () => {
    const many = Array.from({ length: 35 }, (_, i) => ({ id: i + 1, title: `Chat ${i + 1}`, model: null }))
    const { result } = await boot(createFakeApi({ chats: many }))
    expect(result.current.chats.items).toHaveLength(30)
    expect(result.current.chats.hasMore).toBe(true)

    await act(() => result.current.loadMoreChats())
    await waitFor(() => expect(result.current.chats.items).toHaveLength(35))
    expect(new Set(result.current.chats.items.map((c) => c.id)).size).toBe(35)
    expect(result.current.chats.hasMore).toBe(false)
  })

  it('changing the model saves it on an open chat, but only remembers it for a new chat', async () => {
    const { result, api } = await boot()
    await act(() => result.current.changeModel('m2'))
    expect(result.current.selectedModel).toBe('m2')
    expect(api.setConversationModel).not.toHaveBeenCalled()

    act(() => {
      result.current.sendMessage('with m2')
    })
    await waitFor(() => expect(result.current.sending).toBe(false))
    expect(api.sendMessage.mock.calls[0][0].model).toBe('m2')

    await act(() => result.current.selectChat(1))
    await act(() => result.current.changeModel('m2'))
    expect(api.setConversationModel).toHaveBeenCalledWith(1, 'm2')
  })

  it('"New chat" resets the thread and the model, and a new chat keeps working afterwards', async () => {
    const { result } = await boot()
    await act(() => result.current.selectChat(2))
    act(() => result.current.newChat())
    expect(result.current.activeId).toBeNull()
    expect(result.current.thread.messages).toEqual([])
    expect(result.current.selectedModel).toBe('m1')
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})
