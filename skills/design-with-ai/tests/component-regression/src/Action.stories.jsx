import { expect } from 'storybook/test';
import { Action } from './Action.jsx';

export default { title: 'Field/Action', component: Action };

async function capture(canvasElement, name) {
  const { page } = await import('vitest/browser');
  await document.fonts.ready;
  await page.screenshot({
    path: `../captures/vitest/${name}.png`,
    element: canvasElement.querySelector('[data-fixture]'),
  });
}

function expectStyle(element, property, expected) {
  expect(getComputedStyle(element).getPropertyValue(property), property).toBe(expected);
}

async function focusAction(canvas, userEvent) {
  const button = canvas.getByRole('button', { name: 'Save changes' });
  await userEvent.tab();
  await expect(button).toHaveFocus();
  return button;
}

export const CleanLight = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    if (!globalThis.__vitest_browser__) return;
    const button = await focusAction(canvas, userEvent);
    await capture(canvasElement, 'clean-light-focused');
    expectStyle(button, 'outline-style', 'solid');
    expectStyle(button, 'outline-width', '3px');
    expectStyle(button, 'background-color', 'rgb(32, 64, 96)');
    expectStyle(button, 'font-size', '16px');
    expectStyle(canvasElement.querySelector('[data-layout]'), 'column-gap', '12px');
    await userEvent.keyboard('{Enter}');
    await expect(button).toHaveAttribute('aria-busy', 'true');
    await expect(canvas.getByRole('status')).toHaveTextContent('Saving');
    await canvas.findByText('Saved');
    await expect(button).toHaveFocus();
    await userEvent.keyboard(' ');
    await expect(canvas.getByRole('status')).toHaveTextContent('Saving');
    await canvas.findByText('Saved');
    await expect(button).toHaveFocus();
  },
};

export const CleanDark = {
  args: { theme: 'dark' },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'clean-dark');
    expectStyle(canvas.getByRole('button'), 'background-color', 'rgb(168, 204, 242)');
  },
};

export const CleanLoading = {
  args: { initialPending: true },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'clean-loading');
    await expect(canvas.getByRole('button')).toHaveAttribute('aria-busy', 'true');
    await expect(canvas.getByRole('status')).toHaveTextContent('Saving');
  },
};

export const DefectType = {
  args: { defect: 'type' },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'defect-type');
    expectStyle(canvas.getByRole('button'), 'font-size', '16px');
  },
};

export const DefectSpacing = {
  args: { defect: 'spacing' },
  play: async ({ canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'defect-spacing');
    expectStyle(canvasElement.querySelector('[data-layout]'), 'column-gap', '12px');
  },
};

export const DefectFocus = {
  args: { defect: 'focus' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    if (!globalThis.__vitest_browser__) return;
    const button = await focusAction(canvas, userEvent);
    await capture(canvasElement, 'defect-focus');
    expectStyle(button, 'outline-style', 'solid');
  },
};

export const DefectLoading = {
  args: { defect: 'loading', initialPending: true },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'defect-loading');
    await expect(canvas.getByRole('status')).toHaveTextContent('Saving');
  },
};

export const DefectTheme = {
  args: { defect: 'theme', theme: 'dark' },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'defect-theme');
    expectStyle(canvas.getByRole('button'), 'background-color', 'rgb(168, 204, 242)');
  },
};

export const DefectOverride = {
  args: { defect: 'override' },
  play: async ({ canvas, canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    await capture(canvasElement, 'defect-override');
    const button = canvas.getByRole('button');
    expectStyle(button, '--action-color', '#204060');
    expectStyle(button, 'background-color', 'rgb(32, 64, 96)');
  },
};

export const DefectName = {
  args: { defect: 'name' },
  play: async ({ canvasElement }) => {
    if (!globalThis.__vitest_browser__) return;
    // The addon must fail this story on its own after play completes.
    await capture(canvasElement, 'defect-name');
  },
};
