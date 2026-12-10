import { expect, test } from '@playwright/test'

const square = (page, name) => page.locator(`[data-square="${name}"]`)
const status = page => page.getByRole('status')
const load = (page, fen) => page.goto(fen ? `/tests/fixtures/chessboard.html?fen=${encodeURIComponent(fen)}` : '/board/')

async function move(page, from, to) {
  await square(page, from).click()
  await square(page, to).click()
}

async function center(page, name) {
  const bounds = await square(page, name).boundingBox()
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
}

test('opens to a board with 32 pieces and validates clicks and turn order', async ({ page }) => {
  await load(page)
  await expect(page.locator('[data-square]')).toHaveCount(64)
  await expect(page.locator('[data-square] img')).toHaveCount(32)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(status(page)).toHaveText('White to move')
  await square(page, 'e7').click()
  await expect(square(page, 'e7')).toHaveAttribute('aria-pressed', 'false')
  await square(page, 'e2').click()
  await expect(square(page, 'e2')).toHaveAttribute('aria-pressed', 'true')
  await expect(square(page, 'e4')).toHaveClass(/target/)
  await square(page, 'e5').click()
  await expect(square(page, 'e2')).toHaveAccessibleName('e2, White pawn')
  await square(page, 'e4').click()
  await expect(square(page, 'e2')).toHaveClass(/last/)
  await expect(square(page, 'e4')).toHaveClass(/last/)
  await expect(status(page)).toHaveText('Black to move')
})

test('plays a complete game through checkmate and prevents further moves', async ({ page }) => {
  await load(page)
  for (const [from, to] of [['f2','f3'], ['e7','e5'], ['g2','g4'], ['d8','h4']]) await move(page, from, to)
  await expect(status(page)).toHaveText('Checkmate · Black wins')
  await expect(square(page, 'e1')).toHaveClass(/check/)
  await move(page, 'b1', 'c3')
  await expect(square(page, 'b1')).toHaveAccessibleName('b1, White knight')
})

test('moves each piece, captures, and marks a non-terminal check', async ({ page }) => {
  await load(page, '4k3/8/8/3p4/4P3/8/8/RNBQK3 w - - 0 1')
  for (const [from, to, name] of [
    ['e4','d5','White pawn'], ['e8','d7','Black king'], ['b1','c3','White knight'],
    ['d7','d6','Black king'], ['c1','f4','White bishop'], ['d6','c5','Black king'],
    ['a1','a5','White rook'],
  ]) {
    await move(page, from, to)
    await expect(square(page, to)).toHaveAccessibleName(`${to}, ${name}`)
  }
  await expect(status(page)).toHaveText('Black to move · Check')
  await expect(square(page, 'c5')).toHaveClass(/check/)
  await move(page, 'c5', 'b4')
  await move(page, 'd1', 'd4')
  await expect(square(page, 'd4')).toHaveAccessibleName('d4, White queen')
})

test('supports both castling sides and rejects castling through an attacked square', async ({ page }) => {
  for (const [king, rook] of [['g1','f1'], ['c1','d1']]) {
    await load(page, '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1')
    await move(page, 'e1', king)
    await expect(square(page, king)).toHaveAccessibleName(`${king}, White king`)
    await expect(square(page, rook)).toHaveAccessibleName(`${rook}, White rook`)
  }
  await load(page, '4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1')
  await move(page, 'e1', 'g1')
  await expect(square(page, 'g1')).toHaveAccessibleName('g1')
  await expect(square(page, 'e1')).toHaveAccessibleName('e1, White king')
})

test('en passant captures only on the next move and cannot expose the king', async ({ page }) => {
  const fen = '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1'
  await load(page, fen)
  await move(page, 'd7', 'd5')
  await move(page, 'e5', 'd6')
  await expect(square(page, 'd6')).toHaveAccessibleName('d6, White pawn')
  await expect(square(page, 'd5')).toHaveAccessibleName('d5')
  await load(page, fen)
  await move(page, 'd7', 'd5')
  await move(page, 'e1', 'd1')
  await move(page, 'e8', 'e7')
  await move(page, 'e5', 'd6')
  await expect(square(page, 'd6')).toHaveAccessibleName('d6')
  await load(page, 'k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')
  await move(page, 'e5', 'd6')
  await expect(square(page, 'e5')).toHaveAccessibleName('e5, White pawn')
})

for (const type of ['queen', 'rook', 'bishop', 'knight']) {
  test(`chooses ${type} for quiet promotion and capture-promotion`, async ({ page }) => {
    for (const [destination, rank] of [['a8','7k'], ['b8','1r5k']]) {
      await load(page, `${rank}/P7/8/8/8/8/8/7K w - - 0 1`)
      await move(page, 'a7', destination)
      await expect(page.getByRole('dialog', { name: 'Choose promotion' })).toBeVisible()
      await expect(square(page, 'a7')).toHaveAccessibleName('a7, White pawn')
      await page.getByRole('button', { name: `Promote to ${type}` }).click()
      await expect(square(page, destination)).toHaveAccessibleName(`${destination}, White ${type}`)
    }
  })
}

test('detects stalemate, insufficient material, the fifty-move rule, and repetition', async ({ page }) => {
  for (const [fen, result] of [
    ['7k/5K2/6Q1/8/8/8/8/8 b - - 0 1','Stalemate'],
    ['7k/8/8/8/8/8/8/7K w - - 0 1','Insufficient material'],
    ['7k/8/8/8/8/8/8/R6K w - - 100 51','Fifty-move rule'],
  ]) {
    await load(page, fen)
    await expect(status(page)).toHaveText(`Draw · ${result}`)
  }
  await load(page)
  for (let repeat = 0; repeat < 2; repeat++) {
    for (const [from, to] of [['g1','f3'], ['g8','f6'], ['f3','g1'], ['f6','g8']]) await move(page, from, to)
  }
  await expect(status(page)).toHaveText('Draw · Threefold repetition')
})

test('mouse drag and keyboard share the legal move path', async ({ page }) => {
  await load(page)
  const from = await center(page, 'g1')
  const to = await center(page, 'f3')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 10 })
  await page.mouse.up()
  await expect(square(page, 'f3')).toHaveAccessibleName('f3, White knight')
  await square(page, 'e7').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await expect(square(page, 'e5')).toHaveAccessibleName('e5, Black pawn')
})

test('touch supports taps and dragging on a narrow screen', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 375, height: 720 }, hasTouch: true, isMobile: true })
  try {
    await load(page)
    await square(page, 'e2').tap()
    await square(page, 'e4').tap()
    await expect(square(page, 'e4')).toHaveAccessibleName('e4, White pawn')
    const from = await center(page, 'd7')
    const to = await center(page, 'd5')
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(square(page, 'd5')).toHaveAccessibleName('d5, Black pawn')
    const { width, height } = await page.getByRole('group', { name: 'Chessboard' }).boundingBox()
    expect(Math.abs(width - height)).toBeLessThan(1)
  } finally {
    await page.close()
  }
})
