import { Component, computed, input, model, output } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

export type FieldType = 'text' | 'password' | 'number';

// Counter for unique ids, so the label of every field points to its own input
let nextFieldId = 0;

// Implements FormValueControl, so the field can be bound with [formField] (Signal Forms).
// It also still works on its own with [(value)].
@Component({
  selector: 'app-field',
  styleUrl: './field.css',
  templateUrl: './field.html',
})
export class Field implements FormValueControl<string> {
  readonly label = input.required<string>();
  readonly type = input<FieldType>('text');
  readonly hint = input<string | null>(null);
  /** Error message; when set, the field is marked invalid. The feature decides when to show it. */
  readonly error = input<string | null>(null);
  readonly autocomplete = input<string | null>(null);
  readonly disabled = input(false);
  /** Always a string, also for type number: converting to a number is up to the feature. */
  readonly value = model('');
  /** Emits when focus leaves the input; Signal Forms uses it to mark the field as touched. */
  readonly touch = output<void>();

  protected readonly inputId = `field-${++nextFieldId}`;
  protected readonly hintId = `${this.inputId}-hint`;
  protected readonly errorId = `${this.inputId}-error`;

  // Ids of the hint and error that are actually shown, so screen readers read them with the input
  protected readonly describedBy = computed(() => {
    const ids: string[] = [];
    if (this.hint()) {
      ids.push(this.hintId);
    }
    if (this.error()) {
      ids.push(this.errorId);
    }
    return ids.length > 0 ? ids.join(' ') : null;
  });

  protected onInput(event: Event): void {
    this.value.set((event.target as HTMLInputElement).value);
  }

  protected onBlur(): void {
    this.touch.emit();
  }
}

/** The part of Signal Forms field state that the error message needs. */
export interface FieldStateLike {
  touched(): boolean;
  errors(): readonly { message?: string }[];
}

/**
 * Message to show under a field: the first error, and only after the user has touched the field,
 * so nobody sees errors while typing the first character. Use: [error]="fieldError(form.name)".
 */
export function fieldError(field: () => FieldStateLike): string | null {
  const state = field();
  return state.touched() ? (state.errors()[0]?.message ?? null) : null;
}
