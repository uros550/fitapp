import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

// Placeholder: the real password request form comes in the password requests step.
@Component({
  imports: [RouterLink],
  selector: 'app-forgot-password',
  template: `
    <h1 class="card__title">Forgot password</h1>
    <p>Password reset requests are not available yet.</p>
    <a class="link" routerLink="/login">Back to sign in</a>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
    }
  `,
})
export class ForgotPassword {}
