// Screenshots every /preview screen into screenshots/, and reports console errors per screen.
//
//   npm run dev                      (in another terminal)
//   npm run shots                    all screens
//   npm run shots -- host-lobby home only these screens (ids from /preview)
//
// Playwright is not a project dependency: `npm run shots` runs it through npx.
// Set PREVIEW_URL to use a different dev server address (default http://localhost:5173).

import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, join } from 'node:path'

const base = process.env.PREVIEW_URL ?? 'http://localhost:5173'
const only = process.argv.slice(2)
const outDir = join(process.cwd(), 'screenshots')

async function loadPlaywright() {
  try {
    return await import('playwright')
  } catch {
    // Under `npx -p playwright`, the package lives next to the first .bin folder on PATH.
    for (const dir of (process.env.PATH ?? '').split(delimiter)) {
      if (!dir.endsWith(join('node_modules', '.bin'))) continue
      try {
        return createRequire(join(dir, '..', 'noop.js'))('playwright')
      } catch {
        /* keep looking */
      }
    }
    throw new Error('Playwright not found. Run this through `npm run shots`.')
  }
}

const VIEWPORTS = {
  phone: { width: 390, height: 844 },
  host: { width: 1280, height: 720 },
  desktop: { width: 1280, height: 800 },
}

const { chromium } = await loadPlaywright()
const browser = await chromium.launch()
try {
  const index = await browser.newPage()
  await index.goto(`${base}/preview`, { waitUntil: 'domcontentloaded' })
  await index.waitForSelector('[data-screen]', { timeout: 15_000 })
  const screens = await index.$$eval('[data-screen]', (items) =>
    items.map((item, i) => ({ n: i + 1, id: item.dataset.screen, device: item.dataset.device })),
  )
  await index.close()

  const wanted = only.length ? screens.filter((s) => only.includes(s.id)) : screens
  const unknown = only.filter((id) => !screens.some((s) => s.id === id))
  if (unknown.length) console.warn(`Unknown screen ids: ${unknown.join(', ')}`)
  mkdirSync(outDir, { recursive: true })

  let problems = 0
  for (const screen of wanted) {
    const context = await browser.newContext({ viewport: VIEWPORTS[screen.device], deviceScaleFactor: 2 })
    const page = await context.newPage()
    const errors = []
    page.on('console', (m) => {
      // Realtime sockets to the real project are expected noise in preview mode.
      if (m.type() === 'error' && !/websocket|realtime/i.test(m.text())) errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/preview?s=${screen.id}&bare=1`, { waitUntil: 'domcontentloaded' })
    // Let data load and entrance animations settle. Some screens never finish loading on purpose.
    await page.waitForTimeout(1500)
    const file = join(outDir, `${String(screen.n).padStart(2, '0')}-${screen.id}.png`)
    await page.screenshot({ path: file })
    console.log(`${errors.length ? '✗' : '✓'} ${screen.id}${errors.length ? `\n    ${errors.join('\n    ')}` : ''}`)
    problems += errors.length ? 1 : 0
    await context.close()
  }
  console.log(`\n${wanted.length} screenshots in ${outDir}${problems ? `, ${problems} with console errors` : ''}`)
  process.exitCode = problems ? 1 : 0
} finally {
  await browser.close()
}
