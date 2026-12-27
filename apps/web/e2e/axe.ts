import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Fails with a readable list when axe-core finds a WCAG problem on the page as it is now. */
export async function expectNoAxeProblems(page: Page): Promise<void> {
  // After a theme switch the text changes at once, but a background can keep its old colour for one
  // more frame (its transition). On a slow computer axe then sees dark text on a dark button.
  await page.evaluate(async () => {
    const transitions = document.getAnimations().filter((a) => a instanceof CSSTransition);
    await Promise.all(transitions.map((a) => a.finished.catch(() => undefined)));
  });
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  // One readable line per problem, with the elements it was found on.
  const problems = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(problems, 'accessibility problems found by axe').toEqual([]);
}

/** Checks the page in the dark theme and in the light one, and goes back to dark. */
export async function checkBothThemes(page: Page): Promise<void> {
  await expectNoAxeProblems(page);
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expectNoAxeProblems(page);
  await page.getByRole('button', { name: 'Light theme' }).click();
}
