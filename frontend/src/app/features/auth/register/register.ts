import { Component, signal } from '@angular/core';
import {
  form,
  FormField,
  maxLength,
  minLength,
  pattern,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { Field, fieldError } from '../../../shared/field/field';

// The password length is provisional: the server decides the final rule (auth backend step)
// and this form then follows it.
const USERNAME_MIN = 3;
const USERNAME_MAX = 30;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 64;

@Component({
  imports: [Field, FormField, RouterLink],
  selector: 'app-register',
  styleUrl: './register.css',
  templateUrl: './register.html',
})
export class Register {
  private readonly model = signal({ username: '', password: '', confirmPassword: '' });

  protected readonly registerForm = form(this.model, (path) => {
    required(path.username, { message: 'Enter a username' });
    minLength(path.username, USERNAME_MIN, {
      message: `Username must be at least ${USERNAME_MIN} characters`,
    });
    maxLength(path.username, USERNAME_MAX, {
      message: `Username must be at most ${USERNAME_MAX} characters`,
    });
    pattern(path.username, /^[A-Za-z0-9_]+$/, {
      message: 'Use only letters, digits and underscore',
    });

    required(path.password, { message: 'Enter a password' });
    minLength(path.password, PASSWORD_MIN, {
      message: `Password must be at least ${PASSWORD_MIN} characters`,
    });
    maxLength(path.password, PASSWORD_MAX, {
      message: `Password must be at most ${PASSWORD_MAX} characters`,
    });

    required(path.confirmPassword, { message: 'Repeat the password' });
    validate(path.confirmPassword, ({ value, valueOf }) => {
      const confirm = value();
      // An empty confirmation is already reported by "required" above
      if (confirm.length > 0 && confirm !== valueOf(path.password)) {
        return { kind: 'passwordMismatch', message: 'Passwords do not match' };
      }
      return null;
    });
  });

  protected readonly fieldError = fieldError;
  protected readonly usernameHint = `${USERNAME_MIN}-${USERNAME_MAX} characters: letters, digits and underscore`;
  protected readonly passwordHint = `${PASSWORD_MIN}-${PASSWORD_MAX} characters`;

  // TEMPORARY: shown after a valid submit until registration works (auth backend step).
  // Remove it together with the empty action below when the real register call is added.
  protected readonly notAvailable = signal(false);

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.notAvailable.set(false);
    // submit() marks all fields as touched and runs the action only for a valid form
    void submit(this.registerForm, async () => {
      this.notAvailable.set(true);
    });
  }
}
