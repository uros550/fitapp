import { Component, signal } from '@angular/core';
import { form, FormField, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { Field, fieldError } from '../../../shared/field/field';

@Component({
  imports: [Field, FormField, RouterLink],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private readonly model = signal({ username: '', password: '' });

  // Login only checks that both fields are filled: the format rules apply when registering
  protected readonly loginForm = form(this.model, (path) => {
    required(path.username, { message: 'Enter your username' });
    required(path.password, { message: 'Enter your password' });
  });

  protected readonly fieldError = fieldError;

  // TEMPORARY: shown after a valid submit until signing in works (auth backend step).
  // Remove it together with the empty action below when the real sign-in call is added.
  protected readonly notAvailable = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.notAvailable.set(false);
    // submit() marks all fields as touched and runs the action only for a valid form
    void submit(this.loginForm, async () => {
      this.notAvailable.set(true);
    });
  }
}
