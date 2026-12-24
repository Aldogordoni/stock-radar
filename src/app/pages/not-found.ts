import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `<section class="section wrap"><h1>This page doesn’t exist</h1><p class="lede">The address may be mistyped or old. <a routerLink="/">Go to the front page</a></p></section>`,
})
export class NotFound {}
