import { Component, computed, input, model } from '@angular/core';

export type FieldType = 'text' | 'password' | 'number';

// Counter for unique ids, so the label of every field points to its own input
let nextFieldId = 0;

@Component({
  selector: 'app-field',
  styleUrl: './field.css',
  templateUrl: './field.html',
})
export class Field {
  readonly label = input.required<string>();
  readonly type = input<FieldType>('text');
  readonly hint = input<string | null>(null);
  /** Error message; when set, the field is marked invalid. The feature decides when to show it. */
  readonly error = input<string | null>(null);
  readonly autocomplete = input<string | null>(null);
  readonly disabled = input(false);
  /** Always a string, also for type number: converting to a number is up to the feature. */
  readonly value = model('');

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
}
