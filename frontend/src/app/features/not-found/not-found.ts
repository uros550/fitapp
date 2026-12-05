import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink],
  selector: 'app-not-found',
  template: `
    <h1>Page not found</h1>
    <p>The page you are looking for does not exist.</p>
    <a routerLink="/">Back to Home</a>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-3);
    }

    a {
      color: var(--color-accent);
    }
  `,
})
export class NotFound {}
