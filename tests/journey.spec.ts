import { test, expect, type Page } from '@playwright/test'
import { a, database, run } from './database'
import { transport } from './transport'
import { createServer, type ViteDevServer } from 'vite'
import { readFile } from 'node:fs/promises'

let server: ViteDevServer
let url: string
test.beforeAll(async () => {
  server = await createServer({
    envDir: false,
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://codraft-test.supabase.co'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_TEST_ONLY'),
    },
    server: { host: '127.0.0.1', port: 0, hmr: false },
  })
  await server.listen()
  url = server.resolvedUrls!.local[0]
})
test.afterAll(async () => {
  await server?.close()
})

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const body = (page: Page) => page.getByRole('textbox', { name: 'Document body' })
const title = (page: Page) => page.getByLabel('Document title')
async function signIn(page: Page, user: string) {
  await page.getByLabel('Email address').fill(user + '@example.test')
  await page.locator('#password').fill('fixture')
  await button(page, 'Sign in').click()
  await expect(button(page, 'New document')).toBeVisible()
}
async function fit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: test.info().outputPath(name + '.png'), animations: 'disabled' })
}

test('two accounts create, format, import, share, edit, conflict and revoke', async ({
  page,
  context,
}) => {
  const db = await database()
  const control = await transport(page, db)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await expect(page.getByText('Welcome back')).toBeVisible()
  await shot(page, 'signin')
  await signIn(page, 'alex')
  await expect(page.getByText('A blank page awaits')).toBeVisible()
  await shot(page, 'empty')
  await button(page, 'New document').click()
  await title(page).fill('Studio notes')
  await body(page).click()
  await page.keyboard.type('Team workshop')
  await page.getByLabel('Paragraph style').selectOption('2')
  await page.keyboard.press('Enter')
  for (const [label, word] of [
    ['Bold', 'Friday,'],
    ['Italic', '10 am'],
    ['Underline', 'in the library'],
  ]) {
    await button(page, label).click()
    await page.keyboard.type(word)
    await button(page, label).click()
    await page.keyboard.type(' ')
  }
  await page.keyboard.press('Enter')
  await button(page, 'Bulleted list').click()
  await page.keyboard.type('Bring one idea for the next edition.')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await button(page, 'Numbered list').click()
  await page.keyboard.type('Review sketches')
  await button(page, 'Undo').click()
  await expect(body(page)).not.toContainText('Review sketches')
  await button(page, 'Redo').click()
  await expect(body(page)).toContainText('Review sketches')
  await page.keyboard.press('Control+s')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByText('Studio notes').click()
  for (const [selector, text] of [
    ['h2', 'Team workshop'],
    ['strong', 'Friday,'],
    ['em', '10 am'],
    ['u', 'in the library'],
    ['ul', 'Bring one idea'],
    ['ol', 'Review sketches'],
  ]) {
    await expect(body(page).locator(selector)).toContainText(text)
  }
  await fit(page)
  await shot(page, 'editor')
  await button(page, 'Export').click()
  await shot(page, 'export')
  const before = await page.title()
  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = document.title
    }
  })
  await button(page, 'Print / Save as PDF').click()
  expect(await page.locator('body').getAttribute('data-printed')).toBe('Studio notes')
  expect(await page.title()).toBe(before)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.print-title')).toHaveText('Studio notes')
  await expect(page.locator('.print-title')).toBeVisible()
  await expect(page.locator('.sticky')).toBeHidden()
  await expect(page.locator('.word-count')).toBeHidden()
  await expect(title(page)).toBeHidden()
  await expect(body(page).locator('strong')).toBeVisible()
  await page.pdf({ path: test.info().outputPath('export.pdf'), format: 'A4' })
  await page.emulateMedia({ media: 'screen' })
  await button(page, 'Share').click()
  await page.getByLabel('Editor email').fill('sam@example.test')
  await button(page, 'Add').click()
  await expect(page.getByText('sam@example.test')).toBeVisible()
  await shot(page, 'share')
  await page.keyboard.press('Escape')
  await button(page, 'Back to documents').click()
  await button(page, 'Import file').click()
  const picker = page.locator('input[type=file]')
  await picker.setInputFiles({ name: 'blank.txt', mimeType: 'text/plain', buffer: Buffer.from(' ') })
  await expect(page.getByRole('alert')).toContainText('empty')
  await picker.setInputFiles({
    name: 'Private-plan.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Research\n\n**Budget**\n\n- Notes'),
  })
  await expect(body(page).locator('strong')).toHaveText('Budget')
  await title(page).fill('Private plan revised')
  await button(page, 'Back to documents').click()
  await expect(page.getByText('Private plan revised')).toBeVisible()
  await shot(page, 'library')
  await page.getByLabel('Search by title').fill('studio')
  await expect(page.getByText('Private plan revised')).toHaveCount(0)
  await expect(page.getByText('Studio notes')).toBeVisible()
  await page.getByText('Studio notes').click()
  await expect(title(page)).toHaveValue('Studio notes')

  const sam = await context.newPage()
  await transport(sam, db)
  await sam.setViewportSize({ width: 375, height: 760 })
  await sam.goto(url)
  await expect(sam.getByText('Welcome back')).toBeVisible()
  await fit(sam)
  await shot(sam, 'mobile-signin')
  await signIn(sam, 'sam')
  await expect(sam.getByText('Studio notes')).toBeVisible()
  await expect(sam.getByText('Private plan revised')).toHaveCount(0)
  await button(sam, 'Shared with me').click()
  await expect(sam.getByText('Studio notes')).toBeVisible()
  await fit(sam)
  await shot(sam, 'mobile-list')
  await expect(button(sam, 'Actions for Studio notes')).toHaveCount(0)
  await sam.getByText('Studio notes').click()
  await expect(title(sam)).toHaveValue('Studio notes')
  await expect(button(sam, 'Share')).toHaveCount(0)
  await fit(sam)
  await shot(sam, 'mobile-editor')
  await button(sam, 'Export').click()
  await fit(sam)
  await shot(sam, 'mobile-export')
  const downloading = sam.waitForEvent('download')
  await button(sam, 'Markdown (.md)').click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('Studio notes.md')
  const source = await readFile(await file.path(), 'utf8')
  for (const part of [
    '# Studio notes',
    '## Team workshop',
    '**Friday,**',
    '*10 am*',
    '<u>in the library</u>',
    '- Bring one idea',
    '1. Review sketches',
  ])
    expect(source).toContain(part)
  for (const width of [320, 768, 1024]) {
    await sam.setViewportSize({ width, height: 760 })
    await fit(sam)
  }
  await sam.setViewportSize({ width: 375, height: 760 })
  await body(sam).click()
  await sam.keyboard.press('Control+End')
  await sam.keyboard.type(' together')
  await button(sam, 'Back to documents').click()
  await sam.reload()
  await sam.getByText('Studio notes').click()
  await expect(body(sam)).toContainText('Review sketches together')
  await title(page).fill('My conflicting version')
  await expect(page.getByRole('alert')).toContainText('newer version')
  await button(page, 'Save a copy').click()
  await expect(title(page)).toHaveValue('Copy of My conflicting version')
  await button(page, 'Back to documents').click()
  await page.getByText('Studio notes').click()
  await expect(body(page)).toContainText('together')
  await button(page, 'Share').click()
  await button(page, 'Remove sam@example.test').click()
  await expect(page.getByText('Access removed.')).toBeVisible()
  await button(page, 'Close').click()
  await title(sam).fill('Revoked')
  await expect(sam.getByRole('alert')).toContainText('access changed')
  await button(sam, 'Back to documents').click()
  await button(sam, 'Discard edits').click()
  await expect(sam.getByText('A blank page awaits')).toBeVisible()
  await button(sam, 'Sign out').click()
  await expect(sam.getByText('Welcome back')).toBeVisible()
  await sam.close()

  control.fail = true
  await title(page).fill('Retry this')
  await expect(page.getByRole('alert')).toContainText('connection')
  control.fail = false
  control.delay = 550
  await button(page, 'Retry').click()
  await expect(page.getByText('Saving', { exact: true })).toBeVisible()
  await title(page).fill('Latest title')
  await button(page, 'Back to documents').click()
  await expect(page.getByText('Latest title')).toBeVisible()
  await page.getByText('Latest title').click()
  await context.setOffline(true)
  await title(page).fill('Offline notes')
  await expect(page.getByText('Save failed', { exact: true })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('Offline notes')).toBeVisible()
  await button(page, 'Sign out').click()
  await signIn(page, 'alex')
  await page.getByText('Offline notes').click()
  await expect(body(page)).toContainText('Review sketches together')
  expect(errors).toEqual([])
  await db.close()
})

test('deleting requires owner confirmation, handles errors and refreshes the workspace', async ({
  page,
}) => {
  const db = await database()
  try {
    const control = await transport(page, db)
    await page.goto(url)
    await signIn(page, 'alex')
    await button(page, 'New document').click()
    await title(page).fill('Delete me')
    await button(page, 'Back to documents').click()
    const actions = button(page, 'Actions for Delete me')
    await actions.click()
    await shot(page, 'delete-menu')
    await page.keyboard.press('Escape')
    await expect(button(page, 'Delete')).toBeHidden()
    await actions.click()
    await button(page, 'Delete').click()
    await button(page, 'Cancel').click()
    expect(control.deletes).toBe(0)
    await page.setViewportSize({ width: 320, height: 700 })
    await actions.click()
    await button(page, 'Delete').click()
    await shot(page, 'delete-confirm')
    await fit(page)
    control.fail = true
    await button(page, 'Delete permanently').click()
    await expect(page.getByRole('alert')).toContainText('connection')
    control.fail = false
    await run(db, a, "update documents set title='Changed elsewhere' where title='Delete me'")
    await button(page, 'Delete permanently').click()
    await expect(page.getByRole('alert')).toContainText('document changed')
    await button(page, 'Cancel').click()
    await button(page, 'Refresh documents').click()
    await button(page, 'Actions for Changed elsewhere').click()
    await button(page, 'Delete').click()
    await button(page, 'Delete permanently').click()
    await expect(page.getByText('A blank page awaits')).toBeVisible()
    expect(control.deletes).toBe(3)
    await page.reload()
    await expect(page.getByText('A blank page awaits')).toBeVisible()
  } finally {
    await db.close()
  }
})
