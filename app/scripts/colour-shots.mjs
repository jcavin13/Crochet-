// Routes for app/scripts/screenshots.mjs: colour changes in the graph (notation.md 3.10) and the
// declared shape (3.11). Patterns are typed into the editor (which forks a built-in into "My
// patterns" and makes it the current pattern); then the chart / counter / 3D page opens it.
// The mitred square is the blanket studio's (designBlanket, mitred-square, 30 cm, stripes A/B/C).

export const COLOUR_PATTERNS = {
  granny4: "title: Four-colour granny\ncolors: A Butter #f6d98b; B Apricot #f3a96b; C Coral #e76f51; D Berry #a23e6b\nshape: square\n\nRnd 1 (A): ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12)\nRnd 2 (B): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24)\nRnd 3 (C): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, 3 dc in next ch-1 sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1, 3 dc in next ch-1 sp, ch 1* x3, join. (36)\nRnd 4 (D): sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, (ch 1, 3 dc in next ch-1 sp) x2, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, (ch 1, 3 dc in next ch-1 sp) x2, ch 1* x3, join. (48)\n",
  granny3: "title: Three-round granny square\nterms: US\nyarn: medium-4\nhook: 5.0mm\nparams: worsted-4_5.0mm\nsource: original (written for this project, 2026)\nlicense: CC0-1.0\n\nRnd 1: ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 2, *3 dc in ring, ch 2* x3, join. (12 sts, 4 ch-2 sps)\nRnd 2: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1* x3, join. (24 sts, 4 ch-1 sps, 4 ch-2 sps)\nRnd 3: sl st in next 2 sts, sl st in next ch-2 sp, ch 3 (counts as dc), (2 dc, ch 2, 3 dc) in same sp, ch 1, 3 dc in next ch-1 sp, ch 1, *(3 dc, ch 2, 3 dc) in next ch-2 sp, ch 1, 3 dc in next ch-1 sp, ch 1* x3, join. Fasten off. (36 sts, 8 ch-1 sps, 4 ch-2 sps)\n",
  mitred: "title: Mitred square (30 cm)\nterms: US\nyarn: medium-4\nhook: 5.0mm\nparams: worsted-4_5.0mm\nsource: generated (blanket designer)\nlicense: CC0-1.0\ncolors: A Oatmeal #e9dfcc; B Sage #a3b18a; C Moss #588157\nshape: square\nnotes: Custom, 29.9 x 29.9 cm finished (target 30 x 30 cm). Mitred square, 24 rounds. Colour changes are marked on the round labels, as in \"Rnd 3 (B):\".\n\n# Rounds\nRnd 1 (A): mr, ch 1, 8 sc in ring, join. (8)\nRnd 2: ch 1, (sc in next st, 3 sc in next st) x4, join. (16)\nRnd 3 (B): ch 1, sc in next 2 sts, (3 sc in next st, sc in next 3 sts) x3, 3 sc in next st, sc in next st, join. (24)\nRnd 4: ch 1, sc in next 3 sts, (3 sc in next st, sc in next 5 sts) x3, 3 sc in next st, sc in next 2 sts, join. (32)\nRnd 5 (C): ch 1, sc in next 4 sts, (3 sc in next st, sc in next 7 sts) x3, 3 sc in next st, sc in next 3 sts, join. (40)\nRnd 6: ch 1, sc in next 5 sts, (3 sc in next st, sc in next 9 sts) x3, 3 sc in next st, sc in next 4 sts, join. (48)\nRnd 7 (A): ch 1, sc in next 6 sts, (2 sc in next st, sc in next 11 sts) x3, 2 sc in next st, sc in next 5 sts, join. (52)\nRnd 8: ch 1, sc in next 7 sts, (3 sc in next st, sc in next 12 sts) x3, 3 sc in next st, sc in next 5 sts, join. (60)\nRnd 9 (B): ch 1, sc in next 8 sts, (3 sc in next st, sc in next 14 sts) x3, 3 sc in next st, sc in next 6 sts, join. (68)\nRnd 10: ch 1, sc in next 9 sts, (3 sc in next st, sc in next 16 sts) x3, 3 sc in next st, sc in next 7 sts, join. (76)\nRnd 11 (C): ch 1, sc in next 10 sts, (3 sc in next st, sc in next 18 sts) x3, 3 sc in next st, sc in next 8 sts, join. (84)\nRnd 12: ch 1, sc in next 11 sts, (3 sc in next st, sc in next 20 sts) x3, 3 sc in next st, sc in next 9 sts, join. (92)\nRnd 13 (A): ch 1, sc in next 12 sts, (3 sc in next st, sc in next 22 sts) x3, 3 sc in next st, sc in next 10 sts, join. (100)\nRnd 14: ch 1, sc in next 13 sts, (3 sc in next st, sc in next 24 sts) x3, 3 sc in next st, sc in next 11 sts, join. (108)\nRnd 15 (B): ch 1, sc in next 14 sts, (3 sc in next st, sc in next 26 sts) x3, 3 sc in next st, sc in next 12 sts, join. (116)\nRnd 16: ch 1, sc in next 15 sts, (3 sc in next st, sc in next 28 sts) x3, 3 sc in next st, sc in next 13 sts, join. (124)\nRnd 17 (C): ch 1, sc in next 16 sts, (2 sc in next st, sc in next 30 sts) x3, 2 sc in next st, sc in next 14 sts, join. (128)\nRnd 18: ch 1, sc in next 17 sts, (3 sc in next st, sc in next 31 sts) x3, 3 sc in next st, sc in next 14 sts, join. (136)\nRnd 19 (A): ch 1, sc in next 18 sts, (3 sc in next st, sc in next 33 sts) x3, 3 sc in next st, sc in next 15 sts, join. (144)\nRnd 20: ch 1, sc in next 19 sts, (3 sc in next st, sc in next 35 sts) x3, 3 sc in next st, sc in next 16 sts, join. (152)\nRnd 21 (B): ch 1, sc in next 20 sts, (3 sc in next st, sc in next 37 sts) x3, 3 sc in next st, sc in next 17 sts, join. (160)\nRnd 22: ch 1, sc in next 21 sts, (3 sc in next st, sc in next 39 sts) x3, 3 sc in next st, sc in next 18 sts, join. (168)\nRnd 23 (C): ch 1, sc in next 22 sts, (3 sc in next st, sc in next 41 sts) x3, 3 sc in next st, sc in next 19 sts, join. (176)\nRnd 24: ch 1, sc in next 23 sts, (3 sc in next st, sc in next 43 sts) x3, 3 sc in next st, sc in next 20 sts, join. (184) Fasten off.\n",
};

const start = '/editor/fixture%3Aflat_sc_circle';
const type = async (page, text) => {
  const ta = page.locator('.ed-input');
  await ta.click();
  await ta.fill(text);
  await page.waitForTimeout(900);
};
const go = async (page, route, sel, timeout = 30_000) => {
  await page.evaluate((r) => { location.hash = r; }, route);
  await page.waitForSelector(sel, { timeout });
};
const checkTab = async (page) => {
  const tab = page.getByRole('tab', { name: /Check/ });
  if (await tab.isVisible().catch(() => false)) await tab.click();
};
const toFlat = async (page) => {
  await page.locator('.ed-flat').evaluate((el) => {
    const card = el.closest('section, .ui-card') ?? el;
    card.scrollIntoView({ block: 'start' });
    if (window.innerWidth >= 900) window.scrollTo(0, 0);
  });
  await page.waitForTimeout(3500); // let the toast go
};

/** @type {any[]} */
export const COLOUR_ROUTES = [
  // chart of a 4-colour granny square in its yarn colours (halo per symbol, colour legend)
  ...['light', 'dark'].map((scheme) => ({
    name: scheme === 'dark' ? 'chart-colours-dark' : 'chart-colours', path: start, wait: '.ed-box', only: 'desktop', scheme,
    prepare: async (page) => {
      await type(page, COLOUR_PATTERNS.granny4);
      await go(page, '#/chart', '.ch-svg');
      await page.waitForTimeout(3800); // let the "copied to My patterns" toast go
    },
  })),
  // counter on a phone at a colour change: "Change to B (Apricot)", colour chip, yarn left per colour
  {
    name: 'counter-colour-change', path: start, wait: '.ed-box', only: 'phone',
    prepare: async (page) => {
      await type(page, COLOUR_PATTERNS.granny4);
      const id = await page.evaluate(() => location.hash.replace(/^#\/editor\//, ''));
      await go(page, '#/counter/' + id, '.ctr-tap');
      await page.waitForTimeout(500);
      // step until the step where the yarn changes to B
      for (let i = 0; i < 200; i++) {
        const t = await page.locator('.ctr-change').textContent().catch(() => null);
        if (t && /Change to B/.test(t)) break;
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(3600);
    },
  },
  // editor: an undeclared 3-round granny square — "This looks like a square — mark it as one"
  {
    name: 'editor-shape-hint', path: start, wait: '.ed-box', only: 'desktop',
    prepare: async (page) => { await type(page, COLOUR_PATTERNS.granny3); await checkTab(page); await page.waitForSelector('.ed-flat__hint'); await toFlat(page); },
  },
  // ... and after the tap: judged as a square (declared), every round flat
  {
    name: 'editor-shape-declared', path: start, wait: '.ed-box', only: 'desktop',
    prepare: async (page) => {
      await type(page, COLOUR_PATTERNS.granny3);
      await checkTab(page);
      await page.getByRole('button', { name: 'Mark it as a square' }).click();
      await page.waitForSelector('.ed-flat__rule[data-rule="declared"]');
      await toFlat(page);
    },
  },
  // the blanket studio's mitred square (declared shape: square) in the 3D view, coloured by yarn
  {
    name: 'sim-blanket-mitred', path: start, wait: '.ed-box', only: 'desktop',
    prepare: async (page) => {
      await type(page, COLOUR_PATTERNS.mitred);
      await go(page, '#/sim', 'main h1', 20_000);
      await page.waitForSelector('.sim-stage[data-state="ready"]', { timeout: 240_000 });
      await page.getByRole('radio', { name: 'Stitch map' }).click(); await page.getByRole('combobox', { name: 'Colour' }).selectOption('yarn');
      await page.waitForTimeout(1200);
    },
  },
];
