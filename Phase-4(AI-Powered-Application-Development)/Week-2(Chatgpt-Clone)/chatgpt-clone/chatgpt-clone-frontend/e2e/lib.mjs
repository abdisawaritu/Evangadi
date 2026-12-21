// Support code for the browser end-to-end run (see run.mjs).
import { spawn } from 'node:child_process'
import fs from 'node:fs'

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Start a node script; keeps its output so it can be shown if something goes wrong. */
export function startNode(args, { cwd, env, name }) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  const log = []
  const keep = (chunk) => {
    log.push(chunk.toString())
    if (log.length > 200) log.shift()
  }
  child.stdout.on('data', keep)
  child.stderr.on('data', keep)
  child.name = name
  child.output = () => log.join('')
  return child
}

export async function runNode(args, { cwd, env, name }) {
  const child = startNode(args, { cwd, env, name })
  const code = await new Promise((resolve) => child.on('exit', resolve))
  if (code !== 0) throw new Error(`${name} failed (exit ${code}):\n${child.output()}`)
}

export async function waitForHttp(url, { timeoutMs = 30_000, child } = {}) {
  const deadline = Date.now() + timeoutMs
  let lastError
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) throw new Error(`${child.name} exited early:\n${child.output()}`)
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await sleep(250)
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message}${child ? `\n${child.output()}` : ''}`)
}

export function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((p) => fs.existsSync(p))
  if (!found) throw new Error('Chrome/Chromium not found. Set CHROME_PATH to its executable.')
  return found
}

/** Collects PASS/FAIL results and screenshots a failing page. */
export function createRecorder({ screenshotDir }) {
  const results = []
  fs.mkdirSync(screenshotDir, { recursive: true })

  async function check(id, title, fn, { page } = {}) {
    const started = Date.now()
    try {
      await fn()
      results.push({ id, title, status: 'PASS', ms: Date.now() - started })
      console.log(`  PASS  ${id}  ${title}`)
    } catch (error) {
      const message = String(error?.message ?? error).split('\n').slice(0, 6).join('\n')
      results.push({ id, title, status: 'FAIL', ms: Date.now() - started, error: message })
      console.log(`  FAIL  ${id}  ${title}\n        ${message.replace(/\n/g, '\n        ')}`)
      if (page) await page.screenshot({ path: `${screenshotDir}/FAIL-${id.replace(/[^\w-]+/g, '_')}.png` }).catch(() => {})
    }
  }

  function note(id, title, text) {
    results.push({ id, title, status: 'INFO', ms: 0, error: text })
    console.log(`  INFO  ${id}  ${title}: ${text}`)
  }

  return { results, check, note }
}

/** Layout facts measured inside the page. */
export function measureLayout() {
  const clipped = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const { overflowX } = getComputedStyle(node)
      if (['auto', 'scroll', 'hidden', 'clip'].includes(overflowX) && node.getBoundingClientRect().right <= innerWidth + 1) return true
    }
    return false
  }
  const offenders = []
  for (const el of document.querySelectorAll('#root *')) {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    if (getComputedStyle(el).visibility === 'hidden') continue
    if (rect.right > innerWidth + 1 && !clipped(el)) {
      offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(rect.right)}`)
    }
  }
  const box = document.querySelector('textarea[aria-label="Message"]')?.getBoundingClientRect()
  const chat = document.querySelector('main')?.getBoundingClientRect()
  return {
    innerWidth,
    innerHeight,
    pageScrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    pageScrollHeight: document.documentElement.scrollHeight,
    offenders: offenders.slice(0, 8),
    inputInView: !!box && box.left >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1 && box.top >= 0,
    mainLeft: chat ? Math.round(chat.left) : null,
    mainRight: chat ? Math.round(chat.right) : null,
  }
}
