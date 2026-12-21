import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import MessageList from './MessageList'

const base = {
  thread: { status: 'ready', messages: [], error: null },
  outbox: null,
  isDraft: true,
  activeKey: 'draft',
  onRetry: vi.fn(),
  onEdit: vi.fn(),
  onReload: vi.fn(),
}

describe('MessageList', () => {
  it('a new chat shows the welcome prompt', () => {
    render(<MessageList {...base} />)
    expect(screen.getByRole('heading', { name: 'What are you working on?' })).toBeInTheDocument()
  })

  it('an empty saved chat says so', () => {
    render(<MessageList {...base} isDraft={false} activeKey="3" />)
    expect(screen.getByText('This chat has no messages yet.')).toBeInTheDocument()
  })

  it('shows a loading state while history loads', () => {
    render(<MessageList {...base} thread={{ status: 'loading', messages: [], error: null }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading conversation…')
    expect(screen.getByRole('log')).toHaveAttribute('aria-busy', 'true')
  })

  it('FE-06: a failed history load is an explicit error with a working retry (not an empty chat)', async () => {
    const onReload = vi.fn()
    render(<MessageList {...base} isDraft={false} thread={{ status: 'error', messages: [], error: 'Cannot reach the server.' }} onReload={onReload} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load this conversation')
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(screen.queryByText('What are you working on?')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onReload).toHaveBeenCalledTimes(1)
  })

  it('renders messages in order, with the pending message and a typing indicator at the end', () => {
    render(
      <MessageList
        {...base}
        isDraft={false}
        activeKey="1"
        thread={{ status: 'ready', error: null, messages: [{ id: 1, role: 'user', content: 'first' }, { id: 2, role: 'assistant', content: 'second' }] }}
        outbox={{ status: 'sending', content: 'third', clientId: 'c1' }}
      />,
    )
    const articles = screen.getAllByRole('article').map((a) => a.textContent)
    expect(articles[0]).toContain('first')
    expect(articles[1]).toContain('second')
    expect(articles[2]).toContain('third')
    expect(screen.getByText('The assistant is writing a reply…')).toBeInTheDocument()
  })

  it('a failed outbox shows the error + Retry in the conversation and no typing indicator', async () => {
    const onRetry = vi.fn()
    render(<MessageList {...base} outbox={{ status: 'failed', content: 'lost?', clientId: 'c1', error: 'Cannot reach the server.' }} onRetry={onRetry} />)
    expect(screen.getByText('lost?')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server.')
    expect(screen.queryByText('The assistant is writing a reply…')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('is an accessible live log that screen readers announce', () => {
    render(<MessageList {...base} />)
    expect(screen.getByRole('log', { name: 'Conversation' })).toBeInTheDocument()
  })

  it('shows a dismissible notice', async () => {
    const onDismissNotice = vi.fn()
    render(<MessageList {...base} notice="That chat no longer exists." onDismissNotice={onDismissNotice} />)
    expect(screen.getByRole('status')).toHaveTextContent('That chat no longer exists.')
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss message' }))
    expect(onDismissNotice).toHaveBeenCalled()
  })
})
