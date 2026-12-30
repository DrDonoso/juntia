import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { WhatsNewOut } from '../src/api/schema.gen'
import { signInAsAdministrator } from './support'

/** The first note (src/whats-new/notes/). */
const LAUNCH_NOTE = '2026-11-17-whats-new'

test('an account starts with nothing new to read, and finds every note at the version button', async ({ page }) => {
  test.skip(Boolean(process.env.E2E_BASE_URL), 'Needs the smoke server, whose administrator has read no note yet')
  const answered = page.waitForResponse(response => response.url().endsWith('/api/whats-new') && response.request().method() === 'GET')
  await signInAsAdministrator(page, '/')
  await answered
  // The first visit of an account marks every note as read, without showing them.
  await expect.poll(async () => ((await (await page.request.get('/api/whats-new')).json()) as WhatsNewOut).seen).toContain(LAUNCH_NOTE)
  await expect(page.getByRole('dialog', { name: "What's new" })).toHaveCount(0)

  const version = page.getByRole('button', { name: /^Version .+ \(local\) · Local build, not checked for updates · See what's new$/ })
  await expect(version.locator('.whats-new-dot')).toHaveCSS('background-color', 'rgb(150, 148, 157)')
  await version.click()
  const dialog = page.getByRole('dialog', { name: "What's new" })
  await expect(dialog).toContainText('Local build, not checked for updates')
  await expect(dialog.getByRole('heading', { name: "Now we tell you what's new", level: 4 })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(version).toBeFocused()
})
