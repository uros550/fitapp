import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form, FormField } from '@angular/forms/signals';
import { Field, fieldError } from './field';

// Small host component, so the field is tested the way features will use it
@Component({
  imports: [Field, FormField],
  selector: 'app-test-host',
  template: '<app-field label="Username" [formField]="userForm.username" />',
})
class TestHost {
  readonly model = signal({ username: '' });
  readonly userForm = form(this.model);
}

describe('Field', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Field] }).compileComponents();
  });

  // Creates a field with a default label; the given inputs are set before the first render
  function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(Field);
    fixture.componentRef.setInput('label', 'Username');
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const control = element.querySelector('input') as HTMLInputElement;
    return { fixture, element, control };
  }

  it('links the label to the input', () => {
    const { element, control } = render();
    const label = element.querySelector('label') as HTMLLabelElement;

    expect(label.textContent?.trim()).toBe('Username');
    expect(control.id).not.toBe('');
    expect(label.htmlFor).toBe(control.id);
  });

  it('gives every field its own id', () => {
    const first = render();
    const second = render();

    expect(first.control.id).not.toBe(second.control.id);
  });

  it('uses a text input by default and applies the given type', () => {
    expect(render().control.type).toBe('text');
    expect(render({ type: 'password' }).control.type).toBe('password');
  });

  it('shows the value it is given', () => {
    const { control } = render({ value: 'anna' });

    expect(control.value).toBe('anna');
  });

  it('updates its value when the user types', () => {
    const { fixture, control } = render();

    control.value = 'anna';
    control.dispatchEvent(new Event('input'));

    expect(fixture.componentInstance.value()).toBe('anna');
  });

  it('shows the hint and links it to the input', () => {
    const { element, control } = render({ hint: '3-30 characters' });
    const hint = element.querySelector('.hint') as HTMLElement;

    expect(hint.textContent).toContain('3-30 characters');
    expect(control.getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('shows the error, links it to the input and marks the input invalid', () => {
    const { element, control } = render({ error: 'Required' });
    const error = element.querySelector('.error') as HTMLElement;

    expect(error.textContent).toContain('Required');
    expect(control.getAttribute('aria-invalid')).toBe('true');
    expect(control.getAttribute('aria-describedby')).toBe(error.id);
  });

  it('describes the input with both the hint and the error when both are shown', () => {
    const { element, control } = render({ hint: 'A hint', error: 'An error' });
    const hint = element.querySelector('.hint') as HTMLElement;
    const error = element.querySelector('.error') as HTMLElement;

    expect(control.getAttribute('aria-describedby')?.split(' ')).toEqual([hint.id, error.id]);
  });

  it('has no invalid mark and no description without a hint or an error', () => {
    const { element, control } = render();

    expect(control.getAttribute('aria-invalid')).toBeNull();
    expect(control.getAttribute('aria-describedby')).toBeNull();
    expect(element.querySelector('.hint')).toBeNull();
    expect(element.querySelector('.error')).toBeNull();
  });

  it('can be disabled', () => {
    expect(render({ disabled: true }).control.disabled).toBe(true);
    expect(render().control.disabled).toBe(false);
  });

  it('passes the autocomplete value to the input', () => {
    const { control } = render({ autocomplete: 'current-password' });

    expect(control.getAttribute('autocomplete')).toBe('current-password');
  });

  it('emits touch when the input loses focus', () => {
    const { fixture, control } = render();
    let touchCount = 0;
    fixture.componentInstance.touch.subscribe(() => touchCount++);

    control.dispatchEvent(new Event('blur'));

    expect(touchCount).toBe(1);
  });

  it('works with Signal Forms: typing updates the model and leaving the field marks it touched', () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const control = (fixture.nativeElement as HTMLElement).querySelector(
      'input',
    ) as HTMLInputElement;

    control.value = 'anna';
    control.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.componentInstance.model().username).toBe('anna');
    expect(fixture.componentInstance.userForm.username().touched()).toBe(false);

    control.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(fixture.componentInstance.userForm.username().touched()).toBe(true);
  });
});

describe('fieldError', () => {
  // A tiny stand-in for the state of a Signal Forms field
  function state(touched: boolean, errors: { message?: string }[]) {
    return () => ({ touched: () => touched, errors: () => errors });
  }

  it('returns the first message once the field is touched', () => {
    const field = state(true, [{ message: 'First' }, { message: 'Second' }]);

    expect(fieldError(field)).toBe('First');
  });

  it('returns nothing before the field is touched', () => {
    expect(fieldError(state(false, [{ message: 'First' }]))).toBeNull();
  });

  it('returns nothing when there are no errors', () => {
    expect(fieldError(state(true, []))).toBeNull();
  });

  it('returns nothing when the first error has no message', () => {
    expect(fieldError(state(true, [{}]))).toBeNull();
  });
});
