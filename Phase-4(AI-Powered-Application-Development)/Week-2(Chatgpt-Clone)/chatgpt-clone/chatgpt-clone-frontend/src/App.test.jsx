// Whole-app tests: the real components + real hook against an in-memory backend.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'
import { ApiError } from './api/client'
import { createFakeApi } from './test/fakeApi'

const seed = (extra = {}) =>
  createFakeApi({
    chats: [
      { id: 1, title: 'Alpha chat' },
      { id: 2, title: 'Beta chat', model: 'm2' },
    ],
    messages: {
      1: [{ id: 1, role: 'user', content: 'hello alpha' }, { id: 2, role: 'assistant', content: 'hi from **alpha**' }],
      2: [{ id: 3, role: 'user', content: 'hello beta' }, { id: 4, role: 'assistant', content: 'hi from beta' }],
    },
    ...extra,
  })

async function open(fake = seed()) {
  const user = userEvent.setup()
  render(<App api={fake.api} />)
  await screen.findByRole('button', { name: 'Alpha chat' })
  return { user, ...fake }
}

const setViewport = (mobile) => {
  window.matchMedia = (query) => ({
    matches: mobile && query.includes('max-width: 768px'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })
}

beforeEach(() => setViewport(false))
afterEach(() => setViewport(false))

describe('App (desktop)', () => {
  it('starts on a new chat with the welcome prompt, the chat list and the real model name', async () => {
    await open()
    expect(screen.getByRole('heading', { name: 'What are you working on?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Beta chat' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('m1')
  })

  it('send -> the user message and the reply appear, the chat shows in the sidebar, the box is cleared and focused', async () => {
    const { user } = await open()
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, 'What is 2+2? 😀{Enter}')

    expect(await screen.findByText('Echo: What is 2+2? 😀')).toBeInTheDocument()
    expect(screen.getByText('What is 2+2? 😀', { selector: '[class*="userText"]' })).toBeInTheDocument()
    expect(box).toHaveValue('')
    await waitFor(() => expect(box).toHaveFocus())
    expect(await screen.findByRole('button', { name: 'What is 2+2? 😀', current: 'page' })).toBeInTheDocument()
    expect(document.title).toContain('What is 2+2?')
  })

  it('opening an existing chat shows its history rendered as markdown; New chat returns to the welcome screen', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Alpha chat' }))
    expect(await screen.findByText('hello alpha')).toBeInTheDocument()
    expect(screen.getByText('alpha', { selector: 'strong' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New chat' }))
    expect(await screen.findByRole('heading', { name: 'What are you working on?' })).toBeInTheDocument()
    expect(screen.queryByText('hello alpha')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus()
  })

  it('switching chats shows each chat\'s own messages, and the model follows the chat', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Beta chat' }))
    await screen.findByText('hello beta')
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('m2')
    await user.click(screen.getByRole('button', { name: 'Alpha chat' }))
    await screen.findByText('hello alpha')
    expect(screen.queryByText('hello beta')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue('m1')
  })

  it('search filters the list (by title or message text) and shows an empty state', async () => {
    const { user } = await open()
    const search = screen.getByRole('searchbox', { name: 'Search chats' })
    await user.type(search, 'hello beta')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha chat' })).not.toBeInTheDocument(), { timeout: 3000 })
    expect(screen.getByRole('button', { name: 'Beta chat' })).toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'no such thing')
    expect(await screen.findByText(/No chats match/, undefined, { timeout: 3000 })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(await screen.findByRole('button', { name: 'Alpha chat' }, { timeout: 3000 })).toBeInTheDocument()
  })

  it('rename and delete (with confirmation) work end to end', async () => {
    const { user, state } = await open()
    await user.click(screen.getByRole('button', { name: 'Rename chat "Alpha chat"' }))
    const input = screen.getByRole('textbox', { name: /Rename chat/ })
    await user.clear(input)
    await user.type(input, 'Renamed{Enter}')
    expect(await screen.findByRole('button', { name: 'Renamed' })).toBeInTheDocument()
    expect(state.chats.get(1).title).toBe('Renamed')

    await user.click(screen.getByRole('button', { name: 'Delete chat "Beta chat"' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Beta chat' })).not.toBeInTheDocument())
    expect(state.chats.has(2)).toBe(false)
    expect(state.chats.has(1)).toBe(true)
  })

  it('FE-05: a failed send keeps the message on screen with the reason; Retry then succeeds', async () => {
    const fake = seed()
    fake.state.failures.push(new ApiError('The AI service is busy right now.', { code: 'AI_UNAVAILABLE', status: 503 }))
    const { user } = await open(fake)
    await user.type(screen.getByRole('textbox', { name: 'Message' }), 'important question{Enter}')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The AI service is busy right now.')
    expect(screen.getByText('important question')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(await screen.findByText('Echo: important question')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.querySelectorAll('[data-role="user"]')).toHaveLength(1) // retried message is shown once, not duplicated
  })

  it('"Edit" on a failed message puts the text back in the input', async () => {
    const fake = seed()
    fake.state.failures.push(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    const { user } = await open(fake)
    const box = screen.getByRole('textbox', { name: 'Message' })
    await user.type(box, 'draft that failed{Enter}')
    await user.click(await screen.findByRole('button', { name: /edit/i }))
    expect(box).toHaveValue('draft that failed')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('FE-06: if a chat cannot be loaded the user sees an error, not an empty chat', async () => {
    const fake = seed()
    const { user, api } = await open(fake)
    api.getConversation.mockRejectedValueOnce(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    await user.click(screen.getByRole('button', { name: 'Alpha chat' }))
    expect(await screen.findByText('Could not load this conversation')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('hello alpha')).toBeInTheDocument()
  })

  it('the backend being down shows an error in the sidebar with a retry (not a blank app)', async () => {
    const fake = seed()
    fake.api.listConversations.mockRejectedValueOnce(new ApiError('Cannot reach the server.', { code: 'NETWORK_ERROR' }))
    const user = userEvent.setup()
    render(<App api={fake.api} />)
    expect(await screen.findByText('Could not load your chats.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Alpha chat' })).toBeInTheDocument()
  })

  it('the sidebar can be collapsed and reopened, and focus moves sensibly', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(document.getElementById('sidebar')).toHaveAttribute('inert')
    const openButton = await screen.findByRole('button', { name: 'Open sidebar' })
    await waitFor(() => expect(openButton).toHaveFocus())

    await user.click(openButton)
    expect(document.getElementById('sidebar')).not.toHaveAttribute('inert')
    expect(screen.queryByRole('button', { name: 'Open sidebar' })).not.toBeInTheDocument()
  })

  it('does not show the removed placeholder controls', async () => {
    await open()
    for (const label of ['Images', 'Apps', 'Deep research', 'Codex', 'Projects', 'AB']) expect(screen.queryByText(label)).not.toBeInTheDocument()
  })
})

describe('App (phone width)', () => {
  beforeEach(() => setViewport(true))

  it('the sidebar is a hidden drawer: opens from the menu button, closes on choosing a chat, on Escape and on the backdrop', async () => {
    const user = userEvent.setup()
    const fake = seed()
    render(<App api={fake.api} />)
    const sidebar = document.getElementById('sidebar')
    expect(sidebar).toHaveAttribute('inert')
    expect(screen.queryByRole('button', { name: 'Alpha chat' })).not.toBeInTheDocument() // hidden from assistive tech

    await user.click(screen.getByRole('button', { name: 'Open sidebar' }))
    expect(sidebar).not.toHaveAttribute('inert')
    await user.click(await screen.findByRole('button', { name: 'Alpha chat' }))
    await screen.findByText('hello alpha')
    expect(sidebar).toHaveAttribute('inert')

    await user.click(screen.getByRole('button', { name: 'Open sidebar' }))
    await user.keyboard('{Escape}')
    expect(sidebar).toHaveAttribute('inert')

    await user.click(screen.getByRole('button', { name: 'Open sidebar' }))
    await user.click(document.querySelector('.backdrop'))
    expect(sidebar).toHaveAttribute('inert')
  })

  it('does not pop the on-screen keyboard on load (no autofocus on touch layouts)', async () => {
    render(<App api={seed().api} />)
    await screen.findByRole('heading', { name: 'What are you working on?' })
    expect(screen.getByRole('textbox', { name: 'Message' })).not.toHaveFocus()
  })
})
