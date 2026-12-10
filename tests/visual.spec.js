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

test('live SAN and move replay leave the game and clock running', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('link', { name: 'Start Game' }).click()
  const panel = page.getByRole('tabpanel', { name: 'Moves' })
  await expect(panel.getByRole('button', { name: 'Starting Position' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Play replay' })).toBeDisabled()

  await move(page, 'e2', 'e4')
  await move(page, 'e7', 'e5')
  await move(page, 'g1', 'f3')
  for (const san of ['e4', 'e5', 'Nf3']) await expect(panel.getByRole('button', { name: san, exact: true })).toBeVisible()

  await panel.getByRole('button', { name: 'First move', exact: true }).click()
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, White pawn')
  await move(page, 'd2', 'd4')
  await expect(square(page, 'd2')).toHaveAccessibleName('d2, White pawn')
  await panel.getByRole('button', { name: 'Next move', exact: true }).click()
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, White pawn')
  await panel.getByRole('button', { name: 'Previous move', exact: true }).click()
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, White pawn')

  const blackBefore = await page.getByLabel('Black time').innerText()
  await panel.getByRole('button', { name: 'Play replay' }).click()
  await page.clock.runFor(700)
  await expect(square(page, 'e4')).toHaveAccessibleName('e4, White pawn')
  await panel.getByRole('button', { name: 'Pause replay' }).click()
  await page.clock.runFor(2000)
  await expect(square(page, 'e7')).toHaveAccessibleName('e7, Black pawn')
  await expect(page.getByLabel('Black time')).not.toHaveText(blackBefore)

  await panel.getByRole('button', { name: 'Last move', exact: true }).click()
  await expect(square(page, 'f3')).toHaveAccessibleName('f3, White knight')
  await move(page, 'b8', 'c6')
  await expect(panel.getByRole('button', { name: 'Nc6', exact: true })).toBeVisible()
})

test('draw and resign confirmations appear above the game actions', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Start Game' }).click()
  const panel = page.getByRole('tabpanel', { name: 'Moves' })
  await panel.getByRole('button', { name: 'Request Draw' }).click()
  const draw = panel.getByRole('group', { name: 'Draw request' })
  await expect(draw).toContainText('Black, do you accept?')
  expect((await draw.boundingBox()).y + (await draw.boundingBox()).height)
    .toBeLessThanOrEqual((await panel.getByRole('button', { name: 'Request Draw' }).boundingBox()).y)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await draw.getByRole('button', { name: 'Decline', exact: true }).click()
  await expect(panel.getByRole('button', { name: 'Request Draw' })).toBeFocused()
  await expect(board(page).getByRole('status')).toHaveText('White to move')

  await panel.getByRole('button', { name: 'Request Draw' }).click()
  await page.getByRole('button', { name: 'Accept Draw', exact: true }).click()
  await expect(board(page).getByRole('status')).toHaveText('Draw · Draw by agreement')
  await expect(panel.getByRole('button', { name: 'Resign', exact: true })).toBeDisabled()

  await page.getByRole('tab', { name: 'New Game', exact: true }).click()
  await page.getByRole('button', { name: 'Start Game', exact: true }).click()
  await panel.getByRole('button', { name: 'Resign', exact: true }).click()
  const confirmation = panel.getByRole('group', { name: 'Resign game' })
  await expect(confirmation).toContainText('White, resign this game?')
  expect((await confirmation.boundingBox()).y + (await confirmation.boundingBox()).height)
    .toBeLessThanOrEqual((await panel.getByRole('button', { name: 'Resign', exact: true }).boundingBox()).y)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await confirmation.getByRole('button', { name: 'Confirm Resign', exact: true }).click()
  await expect(board(page).getByRole('status')).toHaveText('Black wins · White resigned')
})
