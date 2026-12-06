import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Login } from './login';

describe('Login', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const username = element.querySelector('input[autocomplete="username"]') as HTMLInputElement;
    const password = element.querySelector(
      'input[autocomplete="current-password"]',
    ) as HTMLInputElement;
    return { fixture, element, username, password };
  }

  function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function errors(element: HTMLElement): string[] {
    return Array.from(element.querySelectorAll('.error')).map((e) => e.textContent?.trim() ?? '');
  }

  function submitButton(element: HTMLElement): HTMLButtonElement {
    return element.querySelector('button[type="submit"]') as HTMLButtonElement;
  }

  it('shows the title, both fields and the links', () => {
    const { element } = render();
    const labels = Array.from(element.querySelectorAll('label')).map((l) => l.textContent?.trim());

    expect(element.querySelector('h1')?.textContent).toBe('Sign in');
    expect(labels).toEqual(['Username', 'Password']);
    expect(element.querySelector('input[type="password"]')).not.toBeNull();
    expect(element.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(element.querySelector('a[href="/register"]')).not.toBeNull();
  });

  it('shows no errors before the user interacts', () => {
    const { element } = render();

    expect(errors(element)).toEqual([]);
    expect(element.querySelector('.notice')).toBeNull();
  });

  it('shows an error after the user leaves an empty field', () => {
    const { fixture, element, username } = render();

    username.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(errors(element)).toEqual(['Enter your username']);
  });

  it('shows errors for both fields and no notice when the empty form is submitted', async () => {
    const { fixture, element } = render();

    submitButton(element).click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(errors(element)).toEqual(['Enter your username', 'Enter your password']);
    });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('.notice')).toBeNull();
  });

  it('shows the temporary notice and no errors when a filled form is submitted', async () => {
    const { fixture, element, username, password } = render();
    type(username, 'anna');
    type(password, 'secret');
    fixture.detectChanges();

    submitButton(element).click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('.notice')?.textContent).toContain('not available yet');
    });
    expect(errors(element)).toEqual([]);
  });

  it('keeps "Forgot password?" inside the form and the register link below it', () => {
    const { element } = render();
    const form = element.querySelector('form') as HTMLFormElement;

    expect(form.contains(element.querySelector('a[href="/forgot-password"]'))).toBe(true);
    expect(form.contains(element.querySelector('a[href="/register"]'))).toBe(false);
  });
});
