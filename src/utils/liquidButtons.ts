const buttonSelector = '.sb-app-shell :is(button,a.sb-ui-button,summary,[role="button"],[role="menuitem"])';

export function installLiquidButtons() {
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hover = window.matchMedia('(hover: hover) and (pointer: fine)');

  function buttonFor(event: Event): HTMLElement | null {
    const button = event.target instanceof Element
      ? event.target.closest<HTMLElement>(buttonSelector)
      : null;
    return button?.matches(':disabled,[aria-disabled="true"],[aria-busy="true"]') ? null : button;
  }

  function place(button: HTMLElement, event?: PointerEvent) {
    const rect = button.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const percent = (value: number, origin: number, size: number) =>
      Math.max(0, Math.min(100, (value - origin) / size * 100));
    button.style.setProperty('--tirmo-liquid-x', event ? percent(event.clientX, rect.left, rect.width) + '%' : '50%');
    button.style.setProperty('--tirmo-liquid-y', event ? percent(event.clientY, rect.top, rect.height) + '%' : '50%');
    if (getComputedStyle(button).position === 'static') button.dataset.liquidRelative = '';
    button.dataset.liquid = '';
  }

  document.addEventListener('pointerover', event => {
    if (reducedMotion.matches || !hover.matches || event.pointerType === 'touch') return;
    const button = buttonFor(event);
    if (button && !(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) place(button, event);
  }, options);
  document.addEventListener('pointerdown', event => {
    if (reducedMotion.matches || event.button !== 0) return;
    const button = buttonFor(event);
    if (button) {
      place(button, event);
      if (event.pointerType !== 'mouse') {
        button.removeAttribute('data-liquid-tap');
        requestAnimationFrame(() => { button.dataset.liquidTap = ''; });
      }
    }
  }, options);
  document.addEventListener('focusin', event => {
    const button = buttonFor(event);
    if (!reducedMotion.matches && button?.matches(':focus-visible')) place(button);
  }, options);
  document.addEventListener('animationend', event => {
    if (event.animationName === 'tirmo-liquid-tap' && event.target instanceof HTMLElement) {
      event.target.removeAttribute('data-liquid-tap');
    }
  }, options);
  return () => controller.abort();
}
