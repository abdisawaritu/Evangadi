import { describe, expect, it } from 'vitest'
import { AttachmentError, MAX_FILE_BYTES, composeMessage, readAttachment, splitAttachments } from './attachments'
import { newClientId } from './clientId'
import { resolveLanguage } from './language'
import { appendTranscript, getSpeechRecognition, speechErrorMessage } from './speech'

const file = (content, name, type = '') => new File([content], name, { type })

describe('attachments: compose / split', () => {
  it('round-trips text plus several files', () => {
    const files = [
      { name: 'a.js', language: 'javascript', content: 'const a = 1\nconsole.log("😀")' },
      { name: 'notes.txt', language: '', content: 'line1\nline2' },
    ]
    const composed = composeMessage('please review these', files)
    const parsed = splitAttachments(composed)

    expect(parsed.text).toBe('please review these')
    expect(parsed.files).toEqual(files)
  })

  it('uses a longer fence when the file itself contains ``` so it cannot close early', () => {
    const tricky = { name: 'README.md', language: 'markdown', content: 'before\n```js\nlet x\n```\nafter' }
    const composed = composeMessage('docs', [tricky])
    expect(composed).toContain('````markdown')
    expect(splitAttachments(composed).files[0].content).toBe(tricky.content)
  })

  it('a plain message (no attachment marker) is untouched, even if it has its own code fence', () => {
    const text = 'Why does this fail?\n\n```js\nfoo()\n```'
    expect(composeMessage(text)).toBe(text)
    expect(splitAttachments(text)).toEqual({ text, files: [] })
  })

  it('works for an attachment-only message', () => {
    const composed = composeMessage('   ', [{ name: 'x.py', language: 'python', content: 'print(1)\n' }])
    expect(composed.startsWith('[Attached file: x.py]')).toBe(true)
    expect(splitAttachments(composed).text).toBe('')
  })
})

describe('attachments: reading files', () => {
  it('accepts a code file and reports its language', async () => {
    const a = await readAttachment(file('let a = 1', 'app.js', 'text/javascript'))
    expect(a).toMatchObject({ name: 'app.js', language: 'javascript', content: 'let a = 1' })
  })

  it('accepts extension-less well-known text files', async () => {
    expect((await readAttachment(file('FROM node', 'Dockerfile'))).name).toBe('Dockerfile')
  })

  it.each([
    ['photo.png', 'image/png', 'x'],
    ['report.pdf', 'application/pdf', 'x'],
    ['archive.zip', '', 'x'],
    ['data.xyz', '', 'x'],
  ])('rejects %s with a clear message', async (name, type, content) => {
    await expect(readAttachment(file(content, name, type))).rejects.toBeInstanceOf(AttachmentError)
    await expect(readAttachment(file(content, name, type))).rejects.toThrow(/cannot be attached/)
  })

  it('rejects binary content disguised with a text extension', async () => {
    await expect(readAttachment(file('abc\u0000def', 'fake.txt', 'text/plain'))).rejects.toThrow(/UTF-8 text/)
  })

  it('rejects empty and oversized files', async () => {
    await expect(readAttachment(file('   \n', 'empty.txt', 'text/plain'))).rejects.toThrow(/empty/)
    const big = new File(['x'.repeat(MAX_FILE_BYTES + 1)], 'big.txt', { type: 'text/plain' })
    await expect(readAttachment(big)).rejects.toThrow(/too large/)
  })

  it('neutralises brackets/newlines in a file name so the marker cannot be forged', async () => {
    const a = await readAttachment(file('x', 'evil]\n[Attached file: y.txt', 'text/plain'))
    expect(a.name).not.toMatch(/[\]\n[]/)
  })
})

describe('speech helpers', () => {
  it('appends dictated text with exactly one space', () => {
    expect(appendTranscript('', 'hello world')).toBe('hello world')
    expect(appendTranscript('hello', 'world')).toBe('hello world')
    expect(appendTranscript('hello ', 'world')).toBe('hello world')
    expect(appendTranscript('hello', '   ')).toBe('hello')
  })

  it('explains known recognition errors and has a safe default', () => {
    expect(speechErrorMessage('not-allowed')).toMatch(/blocked/)
    expect(speechErrorMessage('no-speech')).toMatch(/didn't hear/i)
    expect(speechErrorMessage('network')).toMatch(/internet/)
    expect(speechErrorMessage('???')).toMatch(/try again/i)
  })

  it('detects the Web Speech API (standard and webkit-prefixed)', () => {
    expect(getSpeechRecognition()).toBeNull() // jsdom has none
    window.webkitSpeechRecognition = function Fake() {}
    expect(getSpeechRecognition()).toBe(window.webkitSpeechRecognition)
    delete window.webkitSpeechRecognition
  })
})

describe('code-fence language names', () => {
  it('maps common aliases and falls back to plain text', () => {
    expect(resolveLanguage('js')).toBe('javascript')
    expect(resolveLanguage('PY')).toBe('python')
    expect(resolveLanguage('html')).toBe('markup')
    expect(resolveLanguage('sh')).toBe('bash')
    expect(resolveLanguage('klingon')).toBe('text')
    expect(resolveLanguage('')).toBe('text')
    expect(resolveLanguage(undefined)).toBe('text')
  })
})

describe('client ids', () => {
  it('match the backend pattern and are unique', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newClientId()))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/)
  })
})
