import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ChatInput from './ChatInput'

const setup = (props = {}) => {
  const onSend = vi.fn(() => true)
  const view = render(
    <ChatInput onSend={onSend} sending={false} maxChars={200} focusSignal={0} autoFocus restore={{ text: '', nonce: 0 }} {...props} />,
  )
  const rerender = (next = {}) =>
    view.rerender(<ChatInput onSend={onSend} sending={false} maxChars={200} focusSignal={0} autoFocus restore={{ text: '', nonce: 0 }} {...props} {...next} />)
  return { ...view, onSend, rerender, box: screen.getByRole('textbox', { name: 'Message' }) }
}

afterEach(() => {
  delete window.SpeechRecognition
  delete window.webkitSpeechRecognition
})

describe('ChatInput - typing and sending', () => {
  it('Enter sends and clears the box; the text is trimmed by the app, not mangled here', async () => {
    const { onSend, box } = setup()
    await userEvent.type(box, 'Hello 😀{Enter}')
    expect(onSend).toHaveBeenCalledWith('Hello 😀')
    expect(box).toHaveValue('')
  })

  it('Shift+Enter inserts a new line instead of sending', async () => {
    const { onSend, box } = setup()
    await userEvent.type(box, 'line one{Shift>}{Enter}{/Shift}line two')
    expect(onSend).not.toHaveBeenCalled()
    expect(box).toHaveValue('line one\nline two')
  })

  it('Enter while an input method editor is composing does not send', () => {
    const { onSend, box } = setup()
    fireEvent.change(box, { target: { value: 'にほん' } })
    fireEvent.keyDown(box, { key: 'Enter', isComposing: true })
    expect(onSend).not.toHaveBeenCalled()
    expect(box).toHaveValue('にほん')
  })

  it('does not send empty or whitespace-only messages, and the send button reflects that', async () => {
    const { onSend, box } = setup()
    const send = screen.getByRole('button', { name: 'Send message' })
    expect(send).toBeDisabled()
    await userEvent.type(box, '   {Enter}')
    expect(onSend).not.toHaveBeenCalled()
    await userEvent.type(box, 'x')
    expect(send).toBeEnabled()
  })

  it('FE-07: the box is never disabled while a reply is pending; Enter then explains and keeps the text', async () => {
    const { onSend, box } = setup({ sending: true })
    expect(box).toBeEnabled()
    box.focus()
    await userEvent.type(box, 'next question{Enter}')
    expect(onSend).not.toHaveBeenCalled()
    expect(box).toHaveValue('next question')
    expect(box).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent(/wait/i)
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()
  })

  it('FE-07: takes focus on load and again when asked to (new chat / reply finished)', () => {
    const { box, rerender } = setup()
    expect(box).toHaveFocus()
    box.blur()
    expect(box).not.toHaveFocus()
    rerender({ focusSignal: 1 })
    expect(box).toHaveFocus()
  })

  it('does not steal focus on touch devices (autoFocus off)', () => {
    const { box } = setup({ autoFocus: false })
    expect(box).not.toHaveFocus()
  })

  it('keeps the text if the app declines the message', async () => {
    const onSend = vi.fn(() => false)
    render(<ChatInput onSend={onSend} sending={false} maxChars={200} focusSignal={0} autoFocus restore={{ text: '', nonce: 0 }} />)
    const box = screen.getByRole('textbox', { name: 'Message' })
    await userEvent.type(box, 'keep me{Enter}')
    expect(box).toHaveValue('keep me')
  })

  it('blocks messages over the limit, shows a counter and an explanation', async () => {
    const { onSend, box } = setup({ maxChars: 50 })
    await userEvent.click(box)
    await userEvent.paste('x'.repeat(60))
    expect(screen.getByText('60 / 50')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()
    await userEvent.type(box, '{Enter}')
    expect(onSend).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent(/limit is 50/)
  })

  it('"Edit" on a failed message puts its text back in the box', () => {
    const { box, rerender } = setup()
    rerender({ restore: { text: 'restored question', nonce: 1 } })
    expect(box).toHaveValue('restored question')
    expect(box).toHaveFocus()
  })
})

describe('ChatInput - attachments', () => {
  // the browser's file dialog filters by `accept`, but users can switch it to "All files" - so bypass the filter here
  const upload = (files) => userEvent.setup({ applyAccept: false }).upload(screen.getByTestId('file-input'), files)

  it('attaches a text/code file, shows a removable chip, and embeds it in the sent message', async () => {
    const { onSend, box } = setup({ maxChars: 5000 })
    await upload(new File(['const a = 1'], 'a.js', { type: 'text/javascript' }))
    expect(await screen.findByText('a.js')).toBeInTheDocument()

    await userEvent.type(box, 'review this{Enter}')
    const sent = onSend.mock.calls[0][0]
    expect(sent).toContain('review this')
    expect(sent).toContain('[Attached file: a.js]')
    expect(sent).toContain('const a = 1')
    expect(screen.queryByText('a.js')).not.toBeInTheDocument() // cleared after sending
  })

  it('can send a file with no typed text, and the chip can be removed first', async () => {
    const { onSend } = setup({ maxChars: 5000 })
    await upload(new File(['x = 1'], 'x.py', { type: 'text/x-python' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Remove x.py' }))
    expect(screen.queryByText('x.py')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()

    await upload(new File(['x = 1'], 'x.py', { type: 'text/x-python' }))
    await screen.findByText('x.py')
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(onSend.mock.calls[0][0]).toMatch(/^\[Attached file: x\.py\]/)
  })

  it('rejects images / PDFs with an explanation instead of silently ignoring them', async () => {
    setup()
    await upload(new File(['fake'], 'photo.png', { type: 'image/png' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/images, PDFs and other binary files are not supported/))
    expect(screen.queryByText('photo.png')).not.toBeInTheDocument()
  })

  it('limits the number of files', async () => {
    setup({ maxChars: 100000 })
    const files = Array.from({ length: 7 }, (_, i) => new File([`n${i}`], `f${i}.txt`, { type: 'text/plain' }))
    await upload(files)
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/at most 5 files/))
    expect(screen.getAllByRole('button', { name: /^Remove f/ })).toHaveLength(5)
  })

  it('counts attachments toward the message limit', async () => {
    setup({ maxChars: 100 })
    await upload(new File(['y'.repeat(300)], 'big.txt', { type: 'text/plain' }))
    await screen.findByText('big.txt')
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()
  })
})

describe('ChatInput - microphone', () => {
  class FakeRecognition {
    static last = null
    constructor() {
      FakeRecognition.last = this
      this.started = false
    }
    start() {
      this.started = true
    }
    stop() {
      this.onend?.()
    }
    abort() {}
  }
  const speak = (...parts) => act(() => FakeRecognition.last.onresult({ results: parts.map((t) => [{ transcript: t }]) }))

  it('is honest when the browser has no speech recognition: labelled unavailable and explains on click', async () => {
    setup()
    const mic = screen.getByRole('button', { name: /voice input is not available/i })
    expect(mic).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(mic)
    expect(screen.getByRole('status')).toHaveTextContent(/not supported in this browser/)
  })

  it('dictates into the box, appending to existing text, and stops cleanly', async () => {
    window.SpeechRecognition = FakeRecognition
    const { box } = setup()
    await userEvent.type(box, 'Please')
    await userEvent.click(screen.getByRole('button', { name: 'Start voice input' }))
    expect(FakeRecognition.last.started).toBe(true)
    expect(FakeRecognition.last.interimResults).toBe(true)
    expect(screen.getByRole('button', { name: 'Stop voice input' })).toHaveAttribute('aria-pressed', 'true')

    speak('summarise')
    expect(box).toHaveValue('Please summarise')
    speak('summarise this', 'document') // interim result replaces the previous partial text
    expect(box).toHaveValue('Please summarise thisdocument')

    await userEvent.click(screen.getByRole('button', { name: 'Stop voice input' }))
    expect(screen.getByRole('button', { name: 'Start voice input' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('explains permission and network problems in plain language', async () => {
    window.webkitSpeechRecognition = FakeRecognition
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Start voice input' }))
    act(() => FakeRecognition.last.onerror({ error: 'not-allowed' }))
    expect(screen.getByRole('status')).toHaveTextContent(/microphone access was blocked/i)
    act(() => FakeRecognition.last.onend())

    await userEvent.click(screen.getByRole('button', { name: 'Start voice input' }))
    act(() => FakeRecognition.last.onerror({ error: 'network' }))
    expect(screen.getByRole('status')).toHaveTextContent(/internet/i)
  })
})
