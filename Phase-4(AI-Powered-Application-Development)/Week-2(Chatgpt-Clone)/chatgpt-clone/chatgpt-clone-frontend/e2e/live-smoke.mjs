// LIVE smoke test - uses the REAL backend, REAL MySQL (whatever backend/.env points to) and REAL Gemini.
//   LIVE_OK=1 node e2e/live-smoke.mjs
//
// It makes exactly TWO Gemini calls (a message with emoji, then a follow-up that needs the first turn)
// and leaves ONE chat in the database, titled "QA live check ...", so you can see/delete it yourself.
// It never deletes anything. Prerequisites (start them yourself):
//   backend:   cd chatgpt-clone-backend && npm start                      (http://localhost:3000)
//   frontend:  cd chatgpt-clone-frontend && npm run build && npm run preview -- --host localhost --port 4173
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { findChrome } from './lib.mjs'

if (process.env.LIVE_OK !== '1') {
  console.error('This test spends real Gemini quota and adds one chat to the real database. Re-run with LIVE_OK=1 to confirm.')
  process.exit(2)
}

const here = path.dirname(fileURLToPath(import.meta.url))
const WEB = process.env.LIVE_WEB ?? 'http://localhost:4173'
const API = process.env.LIVE_API ?? 'http://localhost:3000/api'
const BOX = 'textarea[aria-label="Message"]'
const EMOJI = /\p{Extended_Pictographic}/u
const out = { startedAt: new Date().toISOString(), checks: [] }
const pass = (name, detail = '') => {
  out.checks.push({ name, status: 'PASS', detail })
  console.log(`  PASS  ${name}${detail ? ' - ' + detail : ''}`)
}

const prompt1 = 'QA live check (safe to delete): reply with ONE short sentence that contains a rocket emoji 🚀 and a smiley 😀. Automated test message.'
const prompt2 = 'Which single word did my first message in this chat start with? Answer in one short sentence.'

const browser = await puppeteer.launch({ executablePath: findChrome(), headless: true, args: ['--disable-gpu'] })
let exitCode = 0
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 800 })
  page.on('pageerror', (e) => console.log('  pageerror:', e.message))
  await page.goto(WEB, { waitUntil: 'networkidle0' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector(BOX)

  const modelLabel = await page.$eval('header', (h) => h.innerText.split('\n')[0])
  console.log(`  model shown in the header: ${modelLabel}`)

  // ---- call 1: emoji in, emoji out
  await page.focus(BOX)
  await page.keyboard.sendCharacter(prompt1)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('article[data-role="assistant"]').length >= 1, { timeout: 90_000 })
  await page.waitForFunction(() => !document.querySelector('[class*="loadingDot"]'), { timeout: 5000 })
  const reply1 = await page.$$eval('article[data-role="assistant"]', (els) => els.at(-1).innerText.replace(/\n?Copy reply\s*$/, '').trim())
  console.log(`  reply 1: ${reply1}`)
  assert.ok(reply1.length > 0 && !/could not|cannot reach|busy|error/i.test(reply1.slice(0, 60)), 'unexpected error-like reply')
  assert.ok(EMOJI.test(reply1), 'the reply contains no emoji')
  pass('real Gemini replied through the UI with an emoji', reply1)

  const userShown = await page.$$eval('article[data-role="user"]', (els) => els.at(-1).innerText.trim())
  assert.equal(userShown, prompt1)
  pass('the user message (with emoji) is displayed exactly')

  // ---- persistence in the REAL database
  const chatTitle = await page.$eval('#sidebar [aria-current="page"]', (e) => e.title)
  const list = await (await fetch(`${API}/chat/conversations?q=${encodeURIComponent('QA live check')}&limit=5`)).json()
  const chat = list.data.conversations.find((c) => c.title === chatTitle)
  assert.ok(chat, 'chat not found through the API')
  const stored = (await (await fetch(`${API}/chat/conversations/${chat.id}`)).json()).data.messages
  assert.equal(stored.length, 2)
  assert.equal(stored[0].content, prompt1, 'stored user message differs')
  assert.equal(stored[1].content, reply1, 'stored reply differs from what was shown')
  assert.ok(EMOJI.test(stored[1].content))
  pass('both messages are stored in the real database byte-for-byte', `chat id ${chat.id}, message ids ${stored.map((m) => m.id).join(', ')}`)
  out.conversationId = chat.id
  out.messageIds = stored.map((m) => m.id)
  out.title = chat.title

  await page.reload({ waitUntil: 'networkidle0' })
  await page.waitForSelector('article[data-role="assistant"]')
  const afterReload = await page.$$eval('article[data-role="assistant"]', (els) => els.map((e) => e.innerText))
  assert.ok(afterReload[0].includes(reply1.slice(0, 20)))
  const userReload = await page.$$eval('article[data-role="user"]', (els) => els[0].innerText.trim())
  assert.equal(userReload, prompt1)
  pass('after a full page reload the chat comes back from the database with the emoji intact')

  // ---- call 2: conversation memory with the real model
  await page.focus(BOX)
  await page.keyboard.sendCharacter(prompt2)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('article[data-role="assistant"]').length >= 2, { timeout: 90_000 })
  await page.waitForFunction(() => !document.querySelector('[class*="loadingDot"]'), { timeout: 5000 })
  const reply2 = await page.$$eval('article[data-role="assistant"]', (els) => els.at(-1).innerText.replace(/\n?Copy reply\s*$/, '').trim())
  console.log(`  reply 2: ${reply2}`)
  assert.ok(/\bQA\b/i.test(reply2), `the model did not use the first message as context: "${reply2}"`)
  pass('the real model answered using the earlier turn (conversation memory)', reply2)

  await page.screenshot({ path: path.join(here, 'screenshots', 'live-chat.png') })
} catch (error) {
  exitCode = 1
  out.error = error.message
  console.error('\n  FAIL  live smoke test:', error.message)
} finally {
  out.finishedAt = new Date().toISOString()
  fs.writeFileSync(path.join(here, 'live-result.json'), JSON.stringify(out, null, 2))
  await browser.close()
}
console.log(`\nLive smoke test ${exitCode ? 'FAILED' : 'passed'}. The chat "${out.title ?? '?'}" (id ${out.conversationId ?? '?'}) was left in the database for you to review or delete.`)
process.exit(exitCode)
