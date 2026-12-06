import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Register } from './register';

describe('Register', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(Register);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const username = element.querySelector('input[autocomplete="username"]') as HTMLInputElement;
    const [password, confirm] = Array.from(
      element.querySelectorAll<HTMLInputElement>('input[autocomplete="new-password"]'),
    );
    return { fixture, element, username, password: password!, confirm: confirm! };
  }

  function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  // Types a value and leaves the field, like a user moving on to the next one
  function fill(fixture: { detectChanges(): void }, input: HTMLInputElement, value: string) {
    type(input, value);
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function errors(element: HTMLElement): string[] {
    return Array.from(element.querySelectorAll('.error')).map((e) => e.textContent?.trim() ?? '');
  }

  function submitButton(element: HTMLElement): HTMLButtonElement {
    return element.querySelector('button[type="submit"]') as HTMLButtonElement;
  }

  it('shows the title, the three fields, the hints and the link to sign in', () => {
    const { element } = render();
    const labels = Array.from(element.querySelectorAll('label')).map((l) => l.textContent?.trim());
    const hints = Array.from(element.querySelectorAll('.hint')).map((h) => h.textContent?.trim());

    expect(element.querySelector('h1')?.textContent).toBe('Create account');
    expect(labels).toEqual(['Username', 'Password', 'Confirm password']);
    expect(hints).toEqual(['3-30 characters: letters, digits and underscore', '8-64 characters']);
    expect(element.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('shows no errors before the user interacts', () => {
    const { element } = render();

    expect(errors(element)).toEqual([]);
    expect(element.querySelector('.notice')).toBeNull();
  });

  it('rejects a username that is too short', () => {
    const { fixture, element, username } = render();

    fill(fixture, username, 'ab');

    expect(errors(element)).toEqual(['Username must be at least 3 characters']);
  });

  it('rejects a username with characters other than letters, digits and underscore', () => {
    const { fixture, element, username } = render();

    fill(fixture, username, 'an na');

    expect(errors(element)).toEqual(['Use only letters, digits and underscore']);
  });

  it('rejects a username that is too long', () => {
    const { fixture, element, username } = render();

    fill(fixture, username, 'a'.repeat(31));

    expect(errors(element)).toEqual(['Username must be at most 30 characters']);
  });

  it('accepts a valid username', () => {
    const { fixture, element, username } = render();

    fill(fixture, username, 'anna_1');

    expect(errors(element)).toEqual([]);
  });

  it('rejects a password that is too short', () => {
    const { fixture, element, password } = render();

    fill(fixture, password, 'short');

    expect(errors(element)).toEqual(['Password must be at least 8 characters']);
  });

  it('rejects a password that is too long', () => {
    const { fixture, element, password } = render();

    fill(fixture, password, 'a'.repeat(65));

    expect(errors(element)).toEqual(['Password must be at most 64 characters']);
  });

  it('reports a confirmation that differs from the password, and clears it when they match', () => {
    const { fixture, element, password, confirm } = render();
    type(password, 'password1');

    fill(fixture, confirm, 'password2');
    expect(errors(element)).toEqual(['Passwords do not match']);

    type(confirm, 'password1');
    fixture.detectChanges();
    expect(errors(element)).toEqual([]);
  });

  it('shows an error for every field and no notice when the empty form is submitted', async () => {
    const { fixture, element } = render();

    submitButton(element).click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(errors(element)).toEqual([
        'Enter a username',
        'Enter a password',
        'Repeat the password',
      ]);
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.notice')).toBeNull();
  });

  it('shows the temporary notice and no errors when a valid form is submitted', async () => {
    const { fixture, element, username, password, confirm } = render();
    type(username, 'anna_1');
    type(password, 'password1');
    type(confirm, 'password1');
    fixture.detectChanges();

    submitButton(element).click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.notice')?.textContent).toContain('not available yet');
    });
    expect(errors(element)).toEqual([]);
  });
});
