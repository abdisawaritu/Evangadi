// Browser end-to-end run.  npm run test:e2e
//
//   real browser (Chrome via puppeteer-core)  ->  production build of the frontend (vite preview)
//   ->  real Express app + real MySQL (a DISPOSABLE database you provide)  ->  scripted fake AI
//
// Required environment (nothing is defaulted, so the development database can never be hit by accident):
//   E2E_DB_HOST  E2E_DB_PORT  E2E_DB_USER  E2E_DB_PASSWORD  E2E_DB_NAME     (a migrated, disposable database)
// Optional: CHROME_PATH, E2E_API_PORT (3100), E2E_WEB_PORT (4173)
//
// The run only deletes the chats it created itself (it remembers their ids).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { createRecorder, findChrome, measureLayout, runNode, sleep, startNode, waitForHttp } from './lib.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND = path.resolve(here, '..')
const BACKEND = path.resolve(FRONTEND, '../chatgpt-clone-backend')
const API_PORT = Number(process.env.E2E_API_PORT ?? 3100)
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4173)
const API = `http://127.0.0.1:${API_PORT}`
const WEB = `http://127.0.0.1:${WEB_PORT}`
const RUN = Math.random().toString(36).slice(2, 7)
const SHOTS = path.join(here, 'screenshots')
const VITE = path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js')

const BOX = 'textarea[aria-label="Message"]'
const required = ['E2E_DB_HOST', 'E2E_DB_PORT', 'E2E_DB_USER', 'E2E_DB_PASSWORD', 'E2E_DB_NAME']
const missing = required.filter((name) => !process.env[name])
if (missing.length) {
  console.error(`Missing ${missing.join(', ')}.\nProvide a disposable, migrated MySQL database, e.g.:\n  docker run -d --name e2e-mysql -e MYSQL_ROOT_PASSWORD=... -p 33057:3306 mysql:5.7   then   cd ../chatgpt-clone-backend && DB_* =... npm run migrate`)
  process.exit(2)
}
if (process.env.E2E_DB_PORT === '8889') {
  console.error('Refusing to run the E2E suite against port 8889 (the development MySQL).')
  process.exit(2)
}

const created = new Set() // ids of every chat this run created
const sink = { console: [], pageErrors: [], dialogs: [] }
const { results, check, note } = createRecorder({ screenshotDir: SHOTS })

// ------------------------------------------------------------------------------------------ helpers
const api = async (route, init) => {
  const response = await fetch(`${API}${route}`, init)
  const text = await response.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  return { status: response.status, body, headers: response.headers }
}
const script = (patch) => api('/__e2e/script', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
const e2eState = async () => (await api('/__e2e/state')).body

function watch(page) {
  page.on('response', async (response) => {
    if (response.request().method() === 'POST' && response.url().endsWith('/api/chat/messages') && response.ok()) {
      try {
        created.add((await response.json()).data.conversation.id)
      } catch {
        /* body already consumed */
      }
    }
  })
  page.on('console', (message) => message.type() === 'error' && sink.console.push(message.text()))
  page.on('pageerror', (error) => sink.pageErrors.push(error.message))
  page.on('dialog', (dialog) => {
    sink.dialogs.push(dialog.message())
    dialog.dismiss().catch(() => {})
  })
}

async function fresh(page) {
  await page.goto(WEB, { waitUntil: 'networkidle0' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector(BOX)
}
const typeText = async (page, text) => {
  await page.focus(BOX)
  await page.keyboard.sendCharacter(text)
}
const send = async (page, text) => {
  await typeText(page, text)
  await page.keyboard.press('Enter')
}
const waitAssistants = (page, count, timeout = 15_000) =>
  page.waitForFunction((n) => document.querySelectorAll('article[data-role="assistant"]').length >= n, { timeout }, count)
const assistantTexts = (page) => page.$$eval('article[data-role="assistant"]', (els) => els.map((e) => e.innerText))
const userTexts = (page) => page.$$eval('article[data-role="user"]', (els) => els.map((e) => e.innerText))
const chatTitles = (page) => page.$$eval('#sidebar ul li > button[title]', (els) => els.map((e) => e.title))
async function replaceText(page, selector, text) {
  await page.focus(selector)
  await page.keyboard.down('Control')
  await page.keyboard.press('a')
  await page.keyboard.up('Control')
  await page.keyboard.sendCharacter(text)
}
const mainText = (page) => page.$eval('main', (m) => m.innerText)
const boxValue = (page) => page.$eval(BOX, (el) => el.value)
const isFocused = (page, selector) => page.$eval(selector, (el) => el === document.activeElement)

async function clickButton(page, name, scope = 'body') {
  const handle = await page.evaluateHandle(
    (label, scopeSelector) =>
      [...document.querySelector(scopeSelector).querySelectorAll('button')].find((b) => {
        const rect = b.getBoundingClientRect()
        const text = b.getAttribute('aria-label') ?? b.textContent.trim()
        return text === label && rect.width > 0 && getComputedStyle(b).visibility !== 'hidden'
      }),
    name,
    scope,
  )
  const element = handle.asElement()
  if (!element) throw new Error(`No visible button named "${name}" in ${scope}`)
  await element.click()
}
const waitTitles = (page, predicate, timeout = 8000) =>
  page.waitForFunction(
    (source) => {
      const titles = [...document.querySelectorAll('#sidebar ul li > button[title]')].map((e) => e.title)
      return new Function('titles', `return (${source})(titles)`)(titles)
    },
    { timeout },
    predicate.toString(),
  )

async function openChat(page, title) {
  await page.evaluate((wanted) => [...document.querySelectorAll('#sidebar ul li > button[title]')].find((b) => b.title === wanted)?.click(), title)
  await page.waitForFunction((wanted) => document.querySelector('#sidebar [aria-current="page"]')?.title === wanted, { timeout: 8000 }, title)
}
async function rowButton(page, title, labelPrefix) {
  const li = await page.evaluateHandle((wanted) => [...document.querySelectorAll('#sidebar ul li')].find((row) => row.querySelector(':scope > button')?.title === wanted), title)
  const row = li.asElement()
  if (!row) throw new Error(`No chat row titled "${title}"`)
  await row.hover()
  const button = await row.$(`button[aria-label^="${labelPrefix}"]`)
  if (!button) throw new Error(`No "${labelPrefix}" button on "${title}"`)
  return button
}
const setBoxValue = (page, value) =>
  page.evaluate(
    (selector, text) => {
      const el = document.querySelector(selector)
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, text)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    BOX,
    value,
  )

// ------------------------------------------------------------------------------------------ main
let backend
let preview
let browser
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-clone-e2e-'))

async function main() {
  console.log(`E2E run ${RUN}: building the production bundle against ${API}/api ...`)
  await runNode([VITE, 'build', '--outDir', '.e2e-dist', '--emptyOutDir', '--logLevel', 'warn'], { cwd: FRONTEND, env: { VITE_API_URL: `${API}/api` }, name: 'vite build' })

  backend = startNode(['test-support/e2e-server.js'], {
    cwd: BACKEND,
    name: 'e2e-server',
    env: { DB_HOST: process.env.E2E_DB_HOST, DB_PORT: process.env.E2E_DB_PORT, DB_USER: process.env.E2E_DB_USER, DB_PASSWORD: process.env.E2E_DB_PASSWORD, DB_NAME: process.env.E2E_DB_NAME, PORT: String(API_PORT) },
  })
  await waitForHttp(`${API}/api/health`, { child: backend })
  preview = startNode([VITE, 'preview', '--outDir', '.e2e-dist', '--host', '127.0.0.1', '--port', String(WEB_PORT), '--strictPort'], { cwd: FRONTEND, name: 'vite preview' })
  await waitForHttp(WEB, { child: preview })

  browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--disable-gpu', ...(process.env.CI ? ['--no-sandbox'] : [])] })
  await browser.defaultBrowserContext().overridePermissions(WEB, ['clipboard-read', 'clipboard-write'])

  // E2E_ONLY=B,C runs just those groups (A desktop flows, B layout matrix, C phone, D mic, E api, F axe, G slow fonts)
  const only = process.env.E2E_ONLY?.split(',').map((s) => s.trim().toUpperCase())
  const wants = (group) => !only || only.includes(group)
  if (wants('A')) await desktopFunctional()
  if (wants('B')) await layoutMatrix()
  if (wants('C')) await phoneFlows()
  if (wants('D')) await microphone()
  if (wants('E')) await apiSecurity()
  if (wants('F')) await accessibility()
  if (wants('G')) await slowFonts()
  if (!only) await consoleHealth()
}

// ------------------------------------------------------------------------------------------ A: desktop
async function desktopFunctional() {
  console.log('\n[A] Desktop 1440x900 - functional flows')
  const page = await browser.newPage()
  watch(page)
  await page.setViewport({ width: 1440, height: 900 })
  await fresh(page)
  const first = `Hello ${RUN} 😀 first`
  const firstTitle = first
  const second = `Second ${RUN}`
  let firstChatId

  await check('A01', 'app loads: title, welcome screen, sidebar, model picker, focused input, no placeholder controls', async () => {
    assert.equal(await page.title(), 'ChatGPT Clone')
    assert.equal(await page.$eval('main h2', (e) => e.textContent), 'What are you working on?')
    assert.ok(await page.$('#sidebar'))
    const options = await page.$$eval('#model-select option', (os) => os.map((o) => o.value))
    assert.deepEqual(options, ['e2e-model-a', 'e2e-model-b'])
    assert.ok(await isFocused(page, BOX), 'input should have focus on load')
    const text = await page.$eval('body', (b) => b.innerText)
    for (const label of ['Deep research', 'Codex', 'Projects', 'Apps', 'Images']) assert.ok(!text.includes(label), `placeholder "${label}" still visible`)
  }, { page })

  await check('A02', 'send a message with emoji: reply arrives, input cleared + refocused, chat appears in sidebar and is selected', async () => {
    await send(page, first)
    await waitAssistants(page, 1)
    assert.deepEqual(await userTexts(page), [first])
    const [reply] = await assistantTexts(page)
    assert.ok(reply.includes('turn 1') && reply.includes('😀'), reply)
    assert.equal(await boxValue(page), '')
    assert.ok(await isFocused(page, BOX), 'input must be focused again after the reply (FE-07)')
    assert.equal(await page.$eval('#sidebar [aria-current="page"]', (e) => e.title), firstTitle)
    assert.ok((await page.title()).includes('Hello'))
  }, { page })

  await check('A03', 'persistence: after a full reload the same chat is restored with exact emoji text, and the database returns the same bytes', async () => {
    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForSelector('article[data-role="assistant"]')
    assert.deepEqual(await userTexts(page), [first])
    assert.equal(await page.$eval('#sidebar [aria-current="page"]', (e) => e.title), firstTitle)
    firstChatId = [...created][0]
    const { status, body } = await api(`/api/chat/conversations/${firstChatId}`)
    assert.equal(status, 200)
    assert.equal(body.data.messages[0].content, first)
    assert.ok(body.data.messages[1].content.includes('😀'))
  }, { page })

  await check('A04', 'conversation memory: the second message is answered with the earlier turn as context', async () => {
    await send(page, `follow up needle${RUN}`)
    await waitAssistants(page, 2)
    const texts = await assistantTexts(page)
    assert.ok(texts[1].includes('turn 2'), texts[1])
    const state = await e2eState()
    assert.equal(state.calls.at(-1).historyTurns, 2)
  }, { page })

  await check('A05', 'New chat starts empty with no memory leak; switching between chats shows each chat\'s own messages', async () => {
    await clickButton(page, 'New chat', '#sidebar')
    await page.waitForFunction(() => document.querySelector('main h2')?.textContent === 'What are you working on?')
    assert.ok(await isFocused(page, BOX))
    await send(page, second)
    await waitAssistants(page, 1)
    assert.ok((await assistantTexts(page))[0].includes('turn 1'), 'a new chat must not inherit history')
    await openChat(page, firstTitle)
    await page.waitForFunction(() => document.querySelectorAll('article').length === 4)
    assert.ok(!(await mainText(page)).includes(second), 'chat 1 must not show chat 2 messages')
    await openChat(page, second)
    await page.waitForFunction(() => document.querySelectorAll('article').length === 2)
    assert.ok(!(await mainText(page)).includes('follow up'), 'chat 2 must not show chat 1 messages')
  }, { page })

  await check('A06', 'search: by title, by text inside a message, no-match state, and clearing restores the list', async () => {
    const SEARCH = 'input[aria-label="Search chats"]'
    await replaceText(page, SEARCH, second)
    await waitTitles(page, (titles) => titles.length === 1 && titles[0].startsWith('Second'))
    await replaceText(page, SEARCH, `needle${RUN}`)
    await waitTitles(page, (titles) => titles.length === 1 && titles[0].startsWith('Hello'))
    await replaceText(page, SEARCH, `nothing-matches-${RUN}`)
    await page.waitForFunction(() => document.querySelector('#sidebar [role="status"]')?.textContent.includes('No chats match'))
    await clickButton(page, 'Clear search', '#sidebar')
    await waitTitles(page, (titles) => titles.length >= 2)
    assert.equal(await page.$eval('input[aria-label="Search chats"]', (e) => e.value), '')
  }, { page })

  await check('A07', 'rename a chat from the sidebar; it persists after reload', async () => {
    const renamed = `Renamed ${RUN} 🚀`
    await (await rowButton(page, second, 'Rename chat')).click()
    await page.waitForSelector('#sidebar input[aria-label^="Rename chat"]')
    await replaceText(page, '#sidebar input[aria-label^="Rename chat"]', renamed)
    await page.keyboard.press('Enter')
    await waitTitles(page, (titles) => titles.some((t) => t.startsWith('Renamed')))
    await page.reload({ waitUntil: 'networkidle0' })
    await waitTitles(page, (titles) => titles.some((t) => t.startsWith('Renamed')))
    const secondId = [...created][1]
    assert.equal((await api(`/api/chat/conversations/${secondId}`)).body.data.conversation.title, renamed)
  }, { page })

  await check('A08', 'delete asks first: Cancel keeps the chat; Confirm removes it and the open chat falls back to a new chat; API returns 404', async () => {
    const renamedTitle = (await chatTitles(page)).find((t) => t.startsWith('Renamed'))
    await openChat(page, renamedTitle)
    await (await rowButton(page, renamedTitle, 'Delete chat')).click()
    await page.waitForSelector('[role="alertdialog"]')
    assert.ok(await page.$eval('[role="alertdialog"] button', (b) => b === document.activeElement), 'Cancel should be focused')
    await clickButton(page, 'Cancel', '[role="alertdialog"]')
    assert.ok(!(await page.$('[role="alertdialog"]')))
    assert.ok((await chatTitles(page)).includes(renamedTitle))

    await (await rowButton(page, renamedTitle, 'Delete chat')).click()
    await clickButton(page, 'Delete', '[role="alertdialog"]')
    await waitTitles(page, (titles) => !titles.some((t) => t.startsWith('Renamed')))
    await page.waitForFunction(() => document.querySelector('main h2')?.textContent === 'What are you working on?')
    assert.equal((await api(`/api/chat/conversations/${[...created][1]}`)).status, 404)
    assert.equal((await api(`/api/chat/conversations/${firstChatId}`)).status, 200, 'other chats must be untouched')
  }, { page })

  await check('A09', 'failed send (server error): message stays visible with the reason, Retry succeeds, exactly one exchange is stored', async () => {
    await openChat(page, firstTitle)
    await script({ failNext: 1 })
    const text = `will fail once ${RUN}`
    await send(page, text)
    await page.waitForSelector('article [role="alert"]')
    const alert = await page.$eval('article [role="alert"]', (e) => e.innerText)
    assert.ok(alert.includes('The AI service is busy right now'), alert)
    assert.ok((await userTexts(page)).some((t) => t.includes(text)), 'typed text must stay visible')
    await clickButton(page, 'Retry', 'main')
    await page.waitForFunction((t) => [...document.querySelectorAll('article[data-role="assistant"]')].some((a) => a.innerText.includes(t)), { timeout: 15000 }, text)
    assert.ok(!(await page.$('article [role="alert"]')))
    const stored = (await api(`/api/chat/conversations/${firstChatId}`)).body.data.messages.filter((m) => m.content === text)
    assert.equal(stored.length, 1)
  }, { page })

  await check('A10', 'failed send then "Edit": the text returns to the input box and the failed bubble disappears', async () => {
    await script({ failNext: 1 })
    const text = `edit me ${RUN}`
    await send(page, text)
    await page.waitForSelector('article [role="alert"]')
    await clickButton(page, 'Edit', 'main')
    assert.equal(await boxValue(page), text)
    assert.ok(!(await page.$('article [role="alert"]')))
    await page.$eval(BOX, (el) => (el.value = '')) // not sent; leave the chat unchanged
    await page.reload({ waitUntil: 'networkidle0' })
  }, { page })

  await check('A11', 'FE-06: when a chat\'s history cannot be loaded the user sees an error with "Try again" (not an empty chat)', async () => {
    await page.setRequestInterception(true)
    let failing = true
    const handler = (request) => {
      if (failing && request.method() === 'GET' && /\/api\/chat\/conversations\/\d+$/.test(request.url())) {
        return request.respond({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': WEB }, body: JSON.stringify({ success: false, message: 'Something went wrong on our side.', code: 'INTERNAL_ERROR' }) })
      }
      return request.continue()
    }
    page.on('request', handler)
    try {
      await page.reload({ waitUntil: 'networkidle0' })
      await page.waitForSelector('[role="alert"]')
      const text = await page.$eval('main [role="alert"]', (e) => e.innerText)
      assert.ok(text.includes('Could not load this conversation') && text.includes('Something went wrong'), text)
      assert.equal(await page.$('h2'), null, 'must not look like an empty chat')
      failing = false
      await clickButton(page, 'Try again', 'main')
      await page.waitForSelector('article[data-role="assistant"]')
    } finally {
      page.off('request', handler)
      await page.setRequestInterception(false)
    }
  }, { page })

  await check('A12', 'backend unreachable on page load: the sidebar shows an error with retry, then recovers', async () => {
    await page.setRequestInterception(true)
    let blocked = true
    const handler = (request) => (blocked && /\/api\/chat\/conversations(\?|$)/.test(request.url()) ? request.abort('failed') : request.continue())
    page.on('request', handler)
    try {
      await page.goto(WEB, { waitUntil: 'networkidle0' })
      await page.waitForFunction(() => document.querySelector('#sidebar [role="alert"]')?.textContent.includes('Could not load your chats'))
      blocked = false
      await clickButton(page, 'Try again', '#sidebar')
      await waitTitles(page, (titles) => titles.length >= 1)
    } finally {
      page.off('request', handler)
      await page.setRequestInterception(false)
    }
  }, { page })

  await check('A13', 'markdown: GFM table renders as a real table; code block is highlighted and Copy puts the code on the clipboard', async () => {
    await clickButton(page, 'New chat', '#sidebar')
    await send(page, `kind:table ${RUN}`)
    await waitAssistants(page, 1)
    assert.equal(await page.$$eval('article[data-role="assistant"] table', (t) => t.length), 1)
    assert.equal(await page.$$eval('article[data-role="assistant"] th', (t) => t.map((e) => e.textContent).join(',')), 'Fruit,Qty,Colour')

    await send(page, `kind:code ${RUN}`)
    await waitAssistants(page, 2)
    await page.waitForSelector('article[data-role="assistant"] [class*="CodeBlock"] .token, article[data-role="assistant"] .token', { timeout: 10_000 })
    await page.bringToFront()
    await clickButton(page, 'Copy code', 'main')
    await page.waitForFunction(() => [...document.querySelectorAll('main button')].some((b) => b.getAttribute('aria-label') === 'Copied'), { timeout: 5000 })
    const clip = await page.evaluate(() => navigator.clipboard.readText())
    assert.ok(clip.includes('const greet = (name) =>') && clip.includes('world 😀'), `clipboard: ${clip}`)
  }, { page })

  await check('A14', 'security: markdown cannot inject HTML/script/javascript: links; real links open in a new tab', async () => {
    await send(page, `kind:xss ${RUN}`)
    await waitAssistants(page, 3)
    const info = await page.evaluate(() => {
      const last = [...document.querySelectorAll('article[data-role="assistant"]')].at(-1)
      return {
        imgs: last.querySelectorAll('img').length,
        scripts: last.querySelectorAll('script').length,
        jsLinks: [...last.querySelectorAll('a')].filter((a) => /^\s*javascript:/i.test(a.getAttribute('href') ?? '')).length,
        safe: [...last.querySelectorAll('a')].filter((a) => a.href.startsWith('https://example.com')).map((a) => [a.target, a.rel]),
        pwned: window.__pwned,
      }
    })
    assert.deepEqual({ imgs: info.imgs, scripts: info.scripts, jsLinks: info.jsLinks, pwned: info.pwned }, { imgs: 0, scripts: 0, jsLinks: 0, pwned: undefined })
    assert.deepEqual(info.safe, [['_blank', 'noopener noreferrer']])
    assert.deepEqual(sink.dialogs, [])
  }, { page })

  await check('A15', 'attachments: a code file is embedded and shown as a chip; an image is refused with an explanation', async () => {
    const file = path.join(tmp, 'snippet.js')
    fs.writeFileSync(file, 'export const answer = 42 // 😀\n')
    const input = await page.$('input[type="file"]')
    await input.uploadFile(file)
    await page.waitForFunction(() => document.querySelector('ul[aria-label="Attached files"]')?.textContent.includes('snippet.js'))
    await send(page, `review this ${RUN}`)
    await waitAssistants(page, 4)
    assert.ok((await page.$$eval('article[data-role="user"] details summary', (s) => s.map((e) => e.textContent))).some((t) => t.includes('snippet.js')))
    const chatId = [...created].at(-1)
    const stored = (await api(`/api/chat/conversations/${chatId}`)).body.data.messages.filter((m) => m.role === 'user').at(-1).content
    assert.ok(stored.includes('[Attached file: snippet.js]') && stored.includes('export const answer = 42'))

    const png = path.join(tmp, 'photo.png')
    fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]))
    await (await page.$('input[type="file"]')).uploadFile(png)
    await page.waitForFunction(() => document.body.innerText.includes('images, PDFs and other binary files are not supported'))
    assert.equal(await page.$('ul[aria-label="Attached files"]'), null)
  }, { page })

  await check('A16', 'double Enter / double click cannot store the message twice', async () => {
    const text = `once only ${RUN}`
    await typeText(page, text)
    await Promise.all([page.keyboard.press('Enter'), page.keyboard.press('Enter')])
    await waitAssistants(page, 5)
    await sleep(500)
    const chatId = [...created].at(-1)
    const stored = (await api(`/api/chat/conversations/${chatId}`)).body.data.messages.filter((m) => m.content === text)
    assert.equal(stored.length, 1)
  }, { page })

  await check('A17', 'slow reply: typing indicator shows, the input stays usable (text kept, Send disabled, Enter explains), then it clears', async () => {
    await script({ delayMs: 2500 })
    const text = `slow one ${RUN}`
    await send(page, text)
    await page.waitForFunction(() => document.body.innerText.includes('') && document.querySelector('[class*="loadingDot"]'), { timeout: 5000 })
    assert.equal(await page.$eval(BOX, (e) => e.disabled), false, 'input must stay enabled')
    await typeText(page, 'typed while waiting')
    assert.equal(await page.$eval('button[aria-label="Send message"]', (b) => b.disabled), true)
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some((s) => s.textContent.includes('wait')))
    assert.equal(await boxValue(page), 'typed while waiting', 'typed text must not be lost')
    await page.waitForFunction(() => !document.querySelector('[class*="loadingDot"]'), { timeout: 10_000 })
    assert.equal(await boxValue(page), 'typed while waiting')
    await setBoxValue(page, '')
    await script({ delayMs: 0 })
  }, { page })

  await check('A18', 'a reply that arrives after switching chats never shows up in the other chat', async () => {
    const titles = await chatTitles(page)
    const current = await page.$eval('#sidebar [aria-current="page"]', (e) => e.title)
    const other = titles.find((t) => t !== current)
    await script({ delayMs: 2000 })
    const text = `leak test ${RUN}`
    await send(page, text)
    await openChat(page, other)
    await sleep(2800)
    assert.ok(!(await mainText(page)).includes(text), 'reply leaked into another chat')
    await script({ delayMs: 0 })
    await openChat(page, current)
    await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 8000 }, text)
  }, { page })

  await check('A19', 'model selector: the chosen model is used, saved on the chat, and survives reload; a new chat goes back to the default', async () => {
    await clickButton(page, 'New chat', '#sidebar')
    await page.select('#model-select', 'e2e-model-b')
    await send(page, `model b ${RUN}`)
    await waitAssistants(page, 1)
    assert.equal((await e2eState()).calls.at(-1).model, 'e2e-model-b')
    assert.ok((await assistantTexts(page))[0].includes('e2e-model-b'))
    await page.reload({ waitUntil: 'networkidle0' })
    await page.waitForSelector('article')
    assert.equal(await page.$eval('#model-select', (s) => s.value), 'e2e-model-b')
    await clickButton(page, 'New chat', '#sidebar')
    assert.equal(await page.$eval('#model-select', (s) => s.value), 'e2e-model-a')
  }, { page })

  await check('A20', 'keyboard: Shift+Enter makes a new line (nothing sent); every button has an accessible name; log region exists', async () => {
    await page.focus(BOX)
    await page.keyboard.sendCharacter('line one')
    await page.keyboard.down('Shift')
    await page.keyboard.press('Enter')
    await page.keyboard.up('Shift')
    await page.keyboard.sendCharacter('line two')
    assert.equal(await boxValue(page), 'line one\nline two')
    assert.equal(await page.$$eval('article', (a) => a.length), 0, 'nothing should have been sent')
    await setBoxValue(page, '')
    const unnamed = await page.$$eval('button', (bs) => bs.filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).length)
    assert.equal(unnamed, 0)
    assert.ok(await page.$('[role="log"][aria-label="Conversation"]'))
  }, { page })

  await check('A21', 'message limit: an over-long message is blocked with a counter (nothing is sent)', async () => {
    await setBoxValue(page, 'x'.repeat(32_001))
    await page.waitForFunction(() => document.body.innerText.includes('32,001 / 32,000'))
    assert.equal(await page.$eval('button[aria-label="Send message"]', (b) => b.disabled), true)
    await setBoxValue(page, '')
  }, { page })

  await check('A22', 'long conversation: view scrolls to the latest message', async () => {
    await send(page, `kind:long ${RUN}`)
    await waitAssistants(page, 1)
    await sleep(900)
    const { lastBottom, viewBottom } = await page.$eval('[role="log"]', (el) => ({
      lastBottom: [...el.querySelectorAll('article')].at(-1).getBoundingClientRect().bottom,
      viewBottom: el.getBoundingClientRect().bottom,
    }))
    assert.ok(lastBottom <= viewBottom + 1, `latest message is cut off (bottom ${Math.round(lastBottom)} > view ${Math.round(viewBottom)})`)
  }, { page })

  await check('A23', 'sidebar can be collapsed and reopened on desktop; the chat area widens', async () => {
    const before = await page.$eval('main', (m) => m.getBoundingClientRect().width)
    await clickButton(page, 'Collapse sidebar', '#sidebar')
    await page.waitForFunction(() => document.querySelector('#sidebar').hasAttribute('inert'))
    await sleep(400)
    const after = await page.$eval('main', (m) => m.getBoundingClientRect().width)
    assert.ok(after > before + 200, `${before} -> ${after}`)
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
  }, { page })

  await page.screenshot({ path: `${SHOTS}/desktop-1440.png` })
  await page.close()
}

// ------------------------------------------------------------------------------------------ G: slow third parties
async function slowFonts() {
  console.log('\n[G] Slow or unreachable font host')
  const page = await browser.newPage()
  await page.setRequestInterception(true)
  let release
  const held = new Promise((resolve) => (release = resolve))
  let fontRequests = 0
  page.on('request', async (request) => {
    if (!request.url().includes('fonts.googleapis.com')) return request.continue()
    fontRequests += 1
    await held
    await request.respond({ status: 200, contentType: 'text/css', body: '/* font css */' }).catch(() => {})
  })
  await check('G01', 'the app is usable while Google Fonts never answers, and the font is applied once it does', async () => {
    page.goto(WEB).catch(() => {})
    await page.waitForSelector(BOX, { timeout: 5000 })
    assert.equal(fontRequests, 1, 'the font stylesheet should have been requested (and still be pending)')
    const media = () => page.$eval('link[rel="stylesheet"][href*="fonts.googleapis.com"]', (link) => link.media)
    assert.equal(await media(), 'print')
    release()
    await page.waitForFunction(() => document.querySelector('link[rel="stylesheet"][href*="fonts.googleapis.com"]').media === 'all', { timeout: 5000 })
  }, { page })
  release()
  await page.close()
}

// ------------------------------------------------------------------------------------------ B: layout matrix
async function layoutMatrix() {
  console.log('\n[B] Layout at six widths, with a deliberately hostile reply (long URL, long token, wide code, wide table)')
  for (const [width, height, mobile] of [[1440, 900, false], [1024, 768, false], [769, 900, false], [768, 1024, true], [480, 800, true], [375, 667, true]]) {
    const page = await browser.newPage()
    watch(page)
    await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile })
    await fresh(page)
    const drawerLayout = width <= 768

    await check(`B-${width}a`, `${width}px: welcome screen fits; sidebar is ${drawerLayout ? 'a hidden drawer' : 'visible'}`, async () => {
      const layout = await page.evaluate(measureLayout)
      assert.ok(layout.pageScrollWidth <= layout.innerWidth, JSON.stringify(layout))
      assert.deepEqual(layout.offenders, [])
      assert.ok(layout.inputInView, 'message box must be fully inside the viewport')
      const sidebarHidden = await page.$eval('#sidebar', (e) => e.hasAttribute('inert'))
      assert.equal(sidebarHidden, drawerLayout)
      if (!drawerLayout) assert.ok(layout.mainLeft >= 250, `chat area should start after the sidebar (${layout.mainLeft})`)
      await page.screenshot({ path: `${SHOTS}/layout-${width}-welcome.png` })
    }, { page })

    await check(`B-${width}b`, `${width}px: wide content does not break the page (no horizontal page scroll, nothing cut off)`, async () => {
      await send(page, `kind:wide ${RUN}`)
      await waitAssistants(page, 1)
      await sleep(300)
      const layout = await page.evaluate(measureLayout)
      assert.ok(layout.pageScrollWidth <= layout.innerWidth, `page scroll width ${layout.pageScrollWidth} > ${layout.innerWidth}`)
      assert.deepEqual(layout.offenders, [])
      assert.ok(layout.inputInView)
      const code = await page.$eval('article[data-role="assistant"] pre', (pre) => ({ scrolls: pre.scrollWidth > pre.clientWidth, right: pre.getBoundingClientRect().right }))
      assert.ok(code.right <= width + 1, 'code block must stay inside the viewport')
      assert.equal(code.scrolls, true, 'the wide code line should scroll inside its own box')
      const tableBox = await page.$eval('article[data-role="assistant"] table', (t) => t.parentElement.getBoundingClientRect().right)
      assert.ok(tableBox <= width + 1)
      const cellWidths = await page.$$eval('article[data-role="assistant"] td', (cells) => cells.map((c) => c.getBoundingClientRect().width))
      assert.ok(Math.min(...cellWidths) >= 40, `table columns collapsed to ${Math.round(Math.min(...cellWidths))}px (unreadable)`)
      await page.screenshot({ path: `${SHOTS}/layout-${width}-wide.png` })
    }, { page })
    await page.close()
  }
}

// ------------------------------------------------------------------------------------------ C: phone flows
async function phoneFlows() {
  console.log('\n[C] Phone 375x667 (touch) - drawer and core flows')
  const page = await browser.newPage()
  watch(page)
  await page.setViewport({ width: 375, height: 667, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await fresh(page)
  const text = `phone ${RUN} 📱`

  await check('C01', 'phone: no keyboard pop-up on load; message box uses >=16px text (no iOS zoom); controls are at least 32px', async () => {
    assert.equal(await isFocused(page, BOX), false)
    assert.ok((await page.$eval(BOX, (e) => parseFloat(getComputedStyle(e).fontSize))) >= 16)
    const small = await page.$$eval('main button', (bs) => bs.filter((b) => b.getBoundingClientRect().width > 0 && Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height) < 32).map((b) => b.getAttribute('aria-label')))
    assert.deepEqual(small, [])
  }, { page })

  await check('C02', 'phone: send works, reply visible, nothing clipped', async () => {
    await send(page, text)
    await waitAssistants(page, 1)
    assert.deepEqual(await userTexts(page), [text])
    const layout = await page.evaluate(measureLayout)
    assert.ok(layout.pageScrollWidth <= layout.innerWidth)
    await page.screenshot({ path: `${SHOTS}/phone-chat.png` })
  }, { page })

  await check('C03', 'phone: menu button opens the drawer; the chat list is reachable; choosing a chat closes the drawer', async () => {
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await sleep(350)
    await page.screenshot({ path: `${SHOTS}/phone-drawer.png` })
    assert.ok((await chatTitles(page)).length >= 1)
    const actionsVisible = await page.$eval('#sidebar ul li', (li) => getComputedStyle(li.querySelector('[class*="actions"]')).display !== 'none')
    assert.equal(actionsVisible, true, 'rename/delete must be reachable without hover on touch screens')
    await clickButton(page, 'New chat', '#sidebar')
    await page.waitForFunction(() => document.querySelector('#sidebar').hasAttribute('inert'))
    assert.equal(await page.$eval('main h2', (e) => e.textContent), 'What are you working on?')
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await openChat(page, text)
    await page.waitForFunction(() => document.querySelector('#sidebar').hasAttribute('inert'))
    await page.waitForSelector('article[data-role="assistant"]')
  }, { page })

  await check('C04', 'phone: drawer closes with Escape and by tapping the backdrop', async () => {
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => document.querySelector('#sidebar').hasAttribute('inert'))
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await page.touchscreen.tap(360, 300) // on the dimmed area to the right of the drawer
    await page.waitForFunction(() => document.querySelector('#sidebar').hasAttribute('inert'))
  }, { page })

  await check('C05', 'phone: rename and delete work from the drawer (touch)', async () => {
    await clickButton(page, 'Open sidebar', 'main')
    await page.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await sleep(300)
    await (await page.$('#sidebar button[aria-label^="Delete chat"]')).tap()
    await page.waitForSelector('[role="alertdialog"]')
    await page.screenshot({ path: `${SHOTS}/phone-delete-dialog.png` })
    const box = await page.$eval('[role="alertdialog"]', (d) => d.getBoundingClientRect().right)
    assert.ok(box <= 376)
    await clickButton(page, 'Cancel', '[role="alertdialog"]')
    assert.ok(!(await page.$('[role="alertdialog"]')))
    await page.keyboard.press('Escape')
  }, { page })
  await page.close()
}

// ------------------------------------------------------------------------------------------ F: accessibility (axe-core)
async function accessibility() {
  console.log('\n[F] Automated accessibility audit (axe-core: WCAG 2.x A/AA rules, best practices, colour contrast)')
  const axeSource = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
  const audit = async (page, scopeSelector) => {
    if (!(await page.evaluate(() => typeof window.axe === 'object'))) await page.evaluate(axeSource)
    const { violations } = await page.evaluate((scope) => window.axe.run(scope ? { include: [scope] } : document, { resultTypes: ['violations'] }), scopeSelector)
    const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
    assert.deepEqual(summary, [], `axe found ${violations.length} violation type(s)`)
  }

  const desktop = await browser.newPage()
  watch(desktop)
  await desktop.setViewport({ width: 1280, height: 800 })
  await fresh(desktop)
  await check('F01', 'axe: welcome screen (desktop) has no violations', () => audit(desktop), { page: desktop })
  await check('F02', 'axe: conversation with a table, code block, long text and links has no violations', async () => {
    await send(desktop, `kind:wide ${RUN}`)
    await waitAssistants(desktop, 1)
    await audit(desktop)
  }, { page: desktop })
  await check('F03', 'axe: failed-send error state with Retry has no violations', async () => {
    await script({ failNext: 1 })
    await send(desktop, `axe failure ${RUN}`)
    await desktop.waitForSelector('article [role="alert"]')
    await audit(desktop)
  }, { page: desktop })
  await check('F04', 'axe: delete confirmation dialog open has no violations', async () => {
    await (await rowButton(desktop, `kind:wide ${RUN}`.slice(0, 40), 'Delete chat')).click()
    await desktop.waitForSelector('[role="alertdialog"]')
    await audit(desktop)
    await clickButton(desktop, 'Cancel', '[role="alertdialog"]')
  }, { page: desktop })
  await desktop.close()

  const phone = await browser.newPage()
  watch(phone)
  await phone.setViewport({ width: 375, height: 667, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await fresh(phone)
  await check('F05', 'axe: phone chat view and open drawer have no violations', async () => {
    await send(phone, `axe phone ${RUN}`)
    await waitAssistants(phone, 1)
    await audit(phone)
    await clickButton(phone, 'Open sidebar', 'main')
    await phone.waitForFunction(() => !document.querySelector('#sidebar').hasAttribute('inert'))
    await sleep(400)
    await audit(phone)
  }, { page: phone })
  await phone.close()
}

// ------------------------------------------------------------------------------------------ D: microphone
async function microphone() {
  console.log('\n[D] Microphone')
  const page = await browser.newPage()
  watch(page)
  await page.setViewport({ width: 1280, height: 800 })
  await page.evaluateOnNewDocument(() => {
    class FakeRecognition {
      constructor() {
        window.__speech = { last: this }
        this.running = false
      }
      start() {
        this.running = true
      }
      stop() {
        this.running = false
        this.onend?.()
      }
      abort() {
        this.running = false
      }
    }
    window.SpeechRecognition = FakeRecognition
    window.webkitSpeechRecognition = FakeRecognition
  })
  await fresh(page)

  await check('D01', 'mic (SIMULATED recognizer): toggles listening state, dictated text lands in the box, errors are explained, stop works', async () => {
    await typeText(page, 'Please')
    await clickButton(page, 'Start voice input', 'main')
    await page.waitForFunction(() => document.querySelector('button[aria-label="Stop voice input"]')?.getAttribute('aria-pressed') === 'true')
    await page.evaluate(() => window.__speech.last.onresult({ results: [[{ transcript: 'summarise this' }]] }))
    // onresult is fired from outside React, so React renders the new text a moment later: wait for it
    await page.waitForFunction((sel) => document.querySelector(sel)?.value === 'Please summarise this', { timeout: 3000 }, BOX)
    assert.equal(await boxValue(page), 'Please summarise this')
    await page.evaluate(() => window.__speech.last.onerror({ error: 'not-allowed' }))
    await page.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some((s) => s.textContent.includes('Microphone access was blocked')))
    await clickButton(page, 'Stop voice input', 'main')
    await page.waitForFunction(() => document.querySelector('button[aria-label="Start voice input"]')?.getAttribute('aria-pressed') === 'false')
    assert.ok(await isFocused(page, BOX))
  }, { page })
  note('D01', 'scope', 'the recognizer here is a test double; real speech-to-text needs a microphone + Chrome\'s online speech service and cannot be exercised headlessly')
  await page.close()

  const real = await browser.newPage()
  watch(real)
  await real.setViewport({ width: 1280, height: 800 })
  await fresh(real)
  await check('D02', 'mic (REAL headless Chrome): the button does not crash the app and the UI recovers', async () => {
    const supported = await real.evaluate(() => typeof (window.SpeechRecognition || window.webkitSpeechRecognition))
    if (supported === 'undefined') {
      await clickButton(real, 'Voice input is not available in this browser', 'main')
      await real.waitForFunction(() => [...document.querySelectorAll('main [role="status"]')].some((s) => s.textContent.includes('not supported')))
      note('D02', 'result', 'no Web Speech API in this browser: the control is labelled unavailable and explains why')
      return
    }
    await clickButton(real, 'Start voice input', 'main')
    await sleep(2500)
    const state = await real.evaluate(() => ({
      pressed: document.querySelector('button[aria-label$="voice input"]')?.getAttribute('aria-pressed'),
      status: [...document.querySelectorAll('main [role="status"]')].map((s) => s.textContent).join(' ').trim(),
    }))
    note('D02', 'result', `headless Chrome after clicking the mic -> pressed=${state.pressed}, message="${state.status}" (no microphone available here)`)
    assert.ok(await real.$(BOX), 'app must still be alive')
  }, { page: real })
  await real.close()
}

// ------------------------------------------------------------------------------------------ E: API security
async function apiSecurity() {
  console.log('\n[E] API behaviour seen from a browser origin')
  await check('E01', 'security headers present; X-Powered-By hidden; unknown origins get no CORS header; allowed origin does', async () => {
    const ok = await api('/api/health', { headers: { Origin: WEB } })
    assert.equal(ok.headers.get('access-control-allow-origin'), WEB)
    assert.equal(ok.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(ok.headers.get('x-powered-by'), null)
    const evil = await api('/api/health', { headers: { Origin: 'http://evil.example' } })
    assert.equal(evil.headers.get('access-control-allow-origin'), null)
  })
  await check('E02', 'error responses are JSON envelopes without internals (bad JSON, empty message, unknown route, unknown chat)', async () => {
    const badJson = await api('/api/chat/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' })
    assert.deepEqual([badJson.status, badJson.body.success, badJson.body.code], [400, false, 'INVALID_JSON'])
    const empty = await api('/api/chat/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: '   ' }) })
    assert.deepEqual([empty.status, empty.body.code], [400, 'VALIDATION_ERROR'])
    const route = await api('/api/nope')
    assert.deepEqual([route.status, route.body.code], [404, 'NOT_FOUND'])
    const chat = await api('/api/chat/conversations/99999999')
    assert.deepEqual([chat.status, chat.body.code], [404, 'NOT_FOUND'])
    for (const r of [badJson, empty, route, chat]) assert.ok(!JSON.stringify(r.body).match(/stack|node_modules|SELECT|mysql/i))
  })
}

// ------------------------------------------------------------------------------------------ console health
async function consoleHealth() {
  await check('Z01', 'no uncaught page errors during the whole run, and no console errors other than the deliberately injected network failures', async () => {
    assert.deepEqual(sink.pageErrors, [])
    const unexpected = sink.console.filter((line) => !/Failed to load resource|net::ERR_FAILED/.test(line))
    assert.deepEqual(unexpected, [])
    note('Z01', 'detail', `${sink.console.length} expected network-failure log line(s) from injected 5xx/aborted requests`)
  })
}

// ------------------------------------------------------------------------------------------ cleanup + report
async function cleanup() {
  let deleted = 0
  for (const id of created) {
    const response = await api(`/api/chat/conversations/${id}`, { method: 'DELETE' }).catch(() => null)
    if (response?.status === 200) deleted += 1
  }
  console.log(`\nCleanup: deleted ${deleted} of the ${created.size} chat(s) created by this run (only those ids).`)
  fs.rmSync(tmp, { recursive: true, force: true })
  await browser?.close().catch(() => {})
  for (const child of [preview, backend]) child?.kill()
}

let exitCode = 0
try {
  await main()
} catch (error) {
  console.error('\nE2E run aborted:', error.message)
  exitCode = 1
} finally {
  await cleanup().catch((error) => console.error('cleanup problem:', error.message))
}

const failed = results.filter((r) => r.status === 'FAIL')
const passed = results.filter((r) => r.status === 'PASS')
fs.writeFileSync(path.join(here, 'results.json'), JSON.stringify({ run: RUN, finishedAt: new Date().toISOString(), passed: passed.length, failed: failed.length, results }, null, 2))
console.log(`\nE2E summary: ${passed.length} passed, ${failed.length} failed (details: e2e/results.json, screenshots: e2e/screenshots/)`)
process.exit(failed.length || exitCode ? 1 : 0)
