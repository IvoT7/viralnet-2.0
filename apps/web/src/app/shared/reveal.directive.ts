import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/** Fades an element in the first time it scrolls into view. */
@Directive({
  selector: '[vnReveal]',
  host: { class: 'reveal' },
})
export class RevealDirective {
  readonly revealDelay = input(0);
  private readonly el = inject(ElementRef<HTMLElement>);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const node = this.el.nativeElement;
      node.style.transitionDelay = `${this.revealDelay()}ms`;
      if (typeof IntersectionObserver === 'undefined') {
        node.classList.add('revealed');
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            node.classList.add('revealed');
            observer.disconnect();
          }
        },
        { threshold: 0.15 },
      );
      observer.observe(node);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
