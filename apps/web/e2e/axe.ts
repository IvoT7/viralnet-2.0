import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Fails with a readable list when axe-core finds a WCAG problem on the page as it is now. */
export async function expectNoAxeProblems(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  // One readable line per problem, with the elements it was found on.
  const problems = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(problems, 'accessibility problems found by axe').toEqual([]);
}
