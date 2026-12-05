import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Field } from '../../shared/field/field';

// Placeholder page, real settings (for example the daily calorie goal) come later.
// The preview section below is TEMPORARY: remove it when real settings or login use the shared elements.
@Component({
  imports: [Field, RouterLink],
  selector: 'app-settings',
  template: `
    <h1>Settings</h1>

    <section class="card preview">
      <h2 class="card__title">Shared elements preview (temporary)</h2>

      <div class="row">
        <button type="button" class="btn btn--primary">Primary</button>
        <button type="button" class="btn btn--secondary">Secondary</button>
        <button type="button" class="btn btn--primary" disabled>Disabled</button>
        <a class="btn btn--secondary" routerLink="/">Link button</a>
      </div>

      <app-field
        label="Username"
        hint="3-30 characters: letters, digits and underscore"
        [(value)]="username"
      />
      <app-field
        label="Password"
        type="password"
        autocomplete="current-password"
        [(value)]="password"
      />
      <app-field
        label="Calories"
        type="number"
        error="The total cannot be negative"
        [(value)]="calories"
      />
      <app-field label="Disabled field" [disabled]="true" />

      <p class="notice notice--error" role="alert">Invalid username or password.</p>
      <p class="notice notice--success" role="status">Changes saved.</p>
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-5);
    }

    .preview {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-4);
    }

    .row {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }

    app-field {
      width: 100%;
      max-width: 24rem;
    }
  `,
})
export class Settings {
  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly calories = signal('');
}
