import axios from 'axios'
import { describe, expect, it } from 'vitest'
import { ApiError, createApiClient, sendTimeoutFor, toApiError, FALLBACK_SEND_TIMEOUT_MS } from './client'

/** axios instance whose "network" is a function we control; mimics real adapters (rejects on status >= 400). */
function fakeHttp(handler) {
  const seen = []
  const http = axios.create({
    baseURL: 'http://test/api',
    adapter: async (config) => {
      seen.push(config)
      const result = await handler(config)
      const response = { data: result.data, status: result.status ?? 200, statusText: '', headers: {}, config }
      if (response.status >= 400) {
        throw new axios.AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, null, response)
      }
      return response
    },
  })
  return { http, seen }
}

describe('api client', () => {
  it('unwraps the success envelope and sends list parameters (empty search is omitted)', async () => {
    const { http, seen } = fakeHttp(() => ({ data: { success: true, data: { conversations: [], hasMore: false } } }))
    const api = createApiClient({ http })

    expect(await api.listConversations({ q: '', limit: 30, offset: 0 })).toEqual({ conversations: [], hasMore: false })
    expect(seen[0].params).toEqual({ q: undefined, limit: 30, offset: 0 })

    await api.listConversations({ q: 'rocket 🚀', limit: 10, offset: 20 })
    expect(seen[1].params).toEqual({ q: 'rocket 🚀', limit: 10, offset: 20 })
  })

  it('turns the server failure envelope into an ApiError with the server message and code', async () => {
    const { http } = fakeHttp(() => ({ status: 503, data: { success: false, message: 'The AI service is busy.', code: 'AI_UNAVAILABLE' } }))
    const error = await createApiClient({ http }).getConfig().catch((e) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('The AI service is busy.')
    expect(error.code).toBe('AI_UNAVAILABLE')
    expect(error.status).toBe(503)
    expect(error.retryable).toBe(true)
  })

  it('a 4xx validation error is not marked retryable', async () => {
    const { http } = fakeHttp(() => ({ status: 400, data: { success: false, message: 'Please type a message before sending.', code: 'VALIDATION_ERROR' } }))
    const error = await createApiClient({ http }).getConfig().catch((e) => e)
    expect(error.retryable).toBe(false)
    expect(error.message).toBe('Please type a message before sending.')
  })

  it('a non-JSON / proxy error page becomes a readable message, never raw HTML', async () => {
    const { http } = fakeHttp(() => ({ status: 502, data: '<html>Bad gateway</html>' }))
    const error = await createApiClient({ http }).getConfig().catch((e) => e)
    expect(error.code).toBe('BAD_RESPONSE')
    expect(error.message).toContain('502')
    expect(error.message).not.toContain('<html>')
  })

  it('an unexpected 200 body is rejected instead of being treated as data', async () => {
    const { http } = fakeHttp(() => ({ data: { hello: 'world' } }))
    await expect(createApiClient({ http }).getConfig()).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
  })

  it('maps a network failure and a client timeout to friendly, retryable errors', () => {
    const network = toApiError(new axios.AxiosError('Network Error', 'ERR_NETWORK'))
    expect(network.code).toBe('NETWORK_ERROR')
    expect(network.retryable).toBe(true)
    expect(network.message).toMatch(/Cannot reach the server/)

    const timeout = toApiError(new axios.AxiosError('timeout of 75000ms exceeded', 'ECONNABORTED'))
    expect(timeout.code).toBe('CLIENT_TIMEOUT')
    expect(timeout.message).toMatch(/Retry/)

    expect(toApiError(new axios.CanceledError('canceled')).code).toBe('ABORTED')
  })

  it('sendMessage posts the right body (undefined fields dropped) with the given timeout', async () => {
    const { http, seen } = fakeHttp(() => ({ status: 201, data: { success: true, data: { ok: 1 } } }))
    const api = createApiClient({ http })

    await api.sendMessage({ conversationId: null, content: 'hi 😀', clientId: 'abc-12345678', model: null }, { timeoutMs: 75000 })
    expect(JSON.parse(seen[0].data)).toEqual({ content: 'hi 😀', clientId: 'abc-12345678' })
    expect(seen[0].timeout).toBe(75000)
    expect(seen[0].url).toBe('/chat/messages')

    await api.sendMessage({ conversationId: 7, content: 'x', clientId: 'abc-12345678', model: 'm2' })
    expect(JSON.parse(seen[1].data)).toEqual({ conversationId: 7, content: 'x', clientId: 'abc-12345678', model: 'm2' })
    expect(seen[1].timeout).toBe(FALLBACK_SEND_TIMEOUT_MS)
  })

  it('rename / model / delete use the right verbs and unwrap the conversation', async () => {
    const { http, seen } = fakeHttp(() => ({ data: { success: true, data: { conversation: { id: 3, title: 'T' } } } }))
    const api = createApiClient({ http })
    expect(await api.renameConversation(3, 'T')).toEqual({ id: 3, title: 'T' })
    expect(seen[0].method).toBe('patch')
    expect(JSON.parse(seen[0].data)).toEqual({ title: 'T' })
    await api.setConversationModel(3, 'm2')
    expect(JSON.parse(seen[1].data)).toEqual({ model: 'm2' })
    await api.deleteConversation(3)
    expect(seen[2].method).toBe('delete')
    expect(seen[2].url).toBe('/chat/conversations/3')
  })

  it('the browser waits LONGER than the server budget (so a "failed" send was not secretly saved)', () => {
    expect(sendTimeoutFor(60000)).toBeGreaterThan(60000)
    expect(sendTimeoutFor(undefined)).toBe(FALLBACK_SEND_TIMEOUT_MS)
    expect(sendTimeoutFor(0)).toBe(FALLBACK_SEND_TIMEOUT_MS)
    expect(FALLBACK_SEND_TIMEOUT_MS).toBeGreaterThan(60000)
  })
})
