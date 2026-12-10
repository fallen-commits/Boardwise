import { expect, test } from '@playwright/test'

const board = page => page.locator('#visual-game')
const square = (page, name) => board(page).locator(`[data-square="${name}"]`)

async function move(page, from, to) {
  await square(page, from).click()
  await square(page, to).click()
}

test('localhost opens the dashboard and starts a playable game in its layout', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/visual\/$/)
  await expect(page.getByRole('heading', { name: 'Game History' })).toBeVisible()

  await page.getByRole('button', { name: '1 min', exact: true }).click()
  await page.getByRole('link', { name: 'Start Game' }).click()
  await expect(page).toHaveURL(/#online$/)
  await expect(board(page).getByRole('group', { name: 'Chessboard' })).toBeVisible()
  await expect(page.getByRole('navigation')).toBeVisible()
  await expect(board(page).locator('.piece')).toHaveCount(32)
  await expect(page.getByLabel('White time')).toHaveText('1:00')

  await move(page, 'f2', 'f5')
  await expect(square(page, 'f2')).toHaveAccessibleName('f2, White pawn')
  await square(page, 'f3').click()
  await expect(square(page, 'f3')).toHaveAccessibleName('f3, White pawn')
  for (const [from, to] of [['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) await move(page, from, to)
  await expect(board(page).getByRole('status')).toHaveText('Black wins · Checkmate')
})

test('board settings update the playable board without resetting the game', async ({ page }) => {
  await page.goto('/#online')
  await expect(page.getByText('Local two-player', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Start Game' }).click()
  await move(page, 'e2', 'e4')

  await page.getByRole('button', { name: 'Board settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByLabel('Coordinates').selectOption('hidden')
  await settings.getByRole('switch', { name: 'Flip board' }).check()
  await settings.getByRole('button', { name: 'Save' }).click()

  await expect(board(page).locator('[data-square]').first()).toHaveAttribute('data-square', 'h1')
  await expect(board(page).locator('.coordinate')).toHaveCount(0)
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, White pawn')
  await expect(page.locator('.online-player').first().getByLabel('White time')).toBeVisible()
})

test('local clocks use the selected base and run after the first move', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('button', { name: '1 min', exact: true }).click()
  await page.getByRole('link', { name: 'Start Game' }).click()
  await expect(page.getByLabel('White time')).toHaveText('1:00')
  await move(page, 'e2', 'e4')
  await page.clock.fastForward(3000)
  await expect(page.getByLabel('Black time')).toHaveText('0:57')
  await page.clock.fastForward(60000)
  await expect(board(page).getByRole('status')).toHaveText('White wins · Time expired')
})
