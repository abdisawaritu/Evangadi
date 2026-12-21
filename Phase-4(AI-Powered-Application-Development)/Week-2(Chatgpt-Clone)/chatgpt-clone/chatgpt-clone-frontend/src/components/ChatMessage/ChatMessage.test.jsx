import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ChatMessage from './ChatMessage'
import { composeMessage } from '../../utils/attachments'

const assistant = (content) => ({ id: 1, role: 'assistant', content })
const user = (content, extra = {}) => ({ id: 2, role: 'user', content, ...extra })

describe('ChatMessage - assistant markdown', () => {
  it('renders GitHub-style tables as real tables (FE-08)', () => {
    render(<ChatMessage message={assistant('| Name | Qty |\n|---|---|\n| Apple | 3 |\n| Pear | 5 |')} />)
    const table = screen.getByRole('table')
    expect(table).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Pear' })).toBeInTheDocument()
    expect(screen.queryByText(/\|---\|/)).not.toBeInTheDocument()
  })

  it('opens links in a new tab without giving the page access to the opener (FE-12)', () => {
    render(<ChatMessage message={assistant('See [the docs](https://example.com/docs) and https://auto.example.org')} />)
    for (const link of screen.getAllByRole('link')) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link.getAttribute('rel')).toContain('noopener')
      expect(link.getAttribute('rel')).toContain('noreferrer')
    }
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('cannot be used to inject HTML, scripts or javascript: links', () => {
    const evil = [
      'Hello <img src=x onerror="window.__pwned=1"> <script>window.__pwned=1</script>',
      '[click](javascript:window.__pwned=1)',
      '<a href="javascript:window.__pwned=1">raw html link</a>',
    ].join('\n\n')
    const { container } = render(<ChatMessage message={assistant(evil)} />)

    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    for (const a of container.querySelectorAll('a')) expect(a.getAttribute('href') ?? '').not.toMatch(/^\s*javascript:/i)
    expect(window.__pwned).toBeUndefined()
  })

  it('shows emoji and non-Latin text correctly', () => {
    render(<ChatMessage message={assistant('Done 🚀🎉 — café, 日本語, 𝔘𝔫𝔦𝔠𝔬𝔡𝔢')} />)
    expect(screen.getByText(/Done 🚀🎉 — café, 日本語, 𝔘𝔫𝔦𝔠𝔬𝔡𝔢/)).toBeInTheDocument()
  })

  describe('code blocks (FE-08)', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('are syntax highlighted, labelled, and have a working Copy button', async () => {
      const writeText = vi.fn().mockResolvedValue()
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      const code = 'const a = 1;\nconsole.log("hi 😀");'
      const { container } = render(<ChatMessage message={assistant('Here:\n\n```js\n' + code + '\n```\n\nbye')} />)

      // the highlighter is downloaded lazily, so allow more than the 1s default on a busy machine
      const copy = await screen.findByRole('button', { name: /copy code/i }, { timeout: 8000 })
      expect(screen.getByText('js')).toBeInTheDocument()
      await waitFor(() => expect(container.querySelector('.token')).not.toBeNull(), { timeout: 8000 }) // coloured tokens

      await userEvent.click(copy)
      expect(writeText).toHaveBeenCalledWith(code)
      await waitFor(() => expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument())
    })

    it('can be scrolled with the keyboard: the code box and wide tables are focusable (FE-10)', async () => {
      const { container } = render(<ChatMessage message={assistant('| A | B |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1\n```')} />)
      expect(screen.getByRole('group', { name: 'Table' })).toHaveAttribute('tabindex', '0')
      await screen.findByRole('button', { name: /copy code/i }, { timeout: 8000 })
      await waitFor(() => expect(container.querySelector('pre')).toHaveAttribute('tabindex', '0'), { timeout: 8000 })
    })

    it('unknown languages still show the code, uncoloured', async () => {
      render(<ChatMessage message={assistant('```klingon\nnuqneH\n```')} />)
      expect(await screen.findByText('nuqneH', undefined, { timeout: 8000 })).toBeInTheDocument()
      expect(screen.getByText('klingon')).toBeInTheDocument()
    })

    it('inline code is not turned into a block', () => {
      const { container } = render(<ChatMessage message={assistant('Run `npm test` now')} />)
      expect(screen.queryByRole('button', { name: /copy code/i })).not.toBeInTheDocument()
      expect(container.querySelector('p code')).toHaveTextContent('npm test')
    })
  })

  it('has a button to copy the whole reply', async () => {
    const writeText = vi.fn().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    render(<ChatMessage message={assistant('The **answer** is 42')} />)
    await userEvent.click(screen.getByRole('button', { name: 'Copy reply' }))
    expect(writeText).toHaveBeenCalledWith('The **answer** is 42')
  })
})

describe('ChatMessage - user messages', () => {
  it('keeps line breaks and shows literal text (no markdown applied to what the user typed)', () => {
    const { container } = render(<ChatMessage message={user('line one\n*not italic*\n<b>not bold</b>')} />)
    const text = container.querySelector('[class*="userText"]')
    expect(text).toHaveTextContent('*not italic*')
    expect(text).toHaveTextContent('<b>not bold</b>')
    expect(container.querySelector('b')).toBeNull()
  })

  it('shows an attached file as a compact, expandable chip instead of a wall of code', () => {
    const content = composeMessage('please review', [{ name: 'app.js', language: 'javascript', content: 'let a = 1\nlet b = 2' }])
    render(<ChatMessage message={user(content)} />)

    expect(screen.getByText('please review')).toBeInTheDocument()
    expect(screen.getByText('app.js')).toBeInTheDocument()
    expect(screen.getByText('2 lines')).toBeInTheDocument()
    expect(screen.queryByText(/Attached file:/)).not.toBeInTheDocument()
    expect(screen.queryByText(/```/)).not.toBeInTheDocument()
  })

  it('a failed message shows the error with Retry and Edit (FE-05)', async () => {
    const onRetry = vi.fn()
    const onEdit = vi.fn()
    render(<ChatMessage message={user('my question', { status: 'failed', error: 'The AI service is busy.' })} onRetry={onRetry} onEdit={onEdit} />)

    expect(screen.getByRole('alert')).toHaveTextContent('The AI service is busy.')
    expect(screen.getByText('my question')).toBeInTheDocument() // the typed text is NOT lost
    await userEvent.click(screen.getByRole('button', { name: /retry/i }))
    await userEvent.click(screen.getByRole('button', { name: /edit/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledTimes(1)
  })

  it('a message that is still sending has no error UI', () => {
    render(<ChatMessage message={user('hello', { status: 'sending' })} />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
