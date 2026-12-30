import { Component, computed, input } from '@angular/core';

const SHAPE = { up: 'M12 5 20 18H4z', down: 'M12 19 4 6h16z', mixed: 'M3 12 9 6v12zM21 12 15 6v12z' };
const SAID = { up: 'Good for', down: 'Bad for', mixed: 'Both ways for' };

/** Which way a piece of news pushes. The shape says it too, not only the color */
@Component({
  selector: 'app-way',
  template: `<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" [class]="way()"><path [attr.d]="shape()" /></svg><span class="sr">{{ said() }} </span>`,
  styles: `:host { display: inline-flex; align-items: center; } svg { fill: var(--soft); } .up { fill: var(--rise); } .down { fill: var(--fall); }`,
})
export class Way {
  readonly way = input.required<'up' | 'down' | 'mixed'>();
  protected readonly shape = computed(() => SHAPE[this.way()] ?? SHAPE.mixed);
  protected readonly said = computed(() => SAID[this.way()] ?? SAID.mixed);
}
