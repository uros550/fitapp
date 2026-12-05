import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Theme } from '../theme';

// TEMPORARY: placeholder until real authentication exists. This is NOT a logged-in user.
// Remove this constant when the username comes from the real session (auth phase).
export const TEMPORARY_USERNAME = 'Demo';

@Component({
  imports: [RouterLink],
  selector: 'app-profile-menu',
  styleUrl: './profile-menu.css',
  templateUrl: './profile-menu.html',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
})
export class ProfileMenu {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly theme = inject(Theme);
  protected readonly username = TEMPORARY_USERNAME;
  protected readonly initial = TEMPORARY_USERNAME.charAt(0).toUpperCase();
  protected readonly open = signal(false);

  protected toggle(): void {
    this.open.update((value) => !value);
  }

  protected close(): void {
    this.open.set(false);
  }

  // Used from the host bindings above, so these two are left public on purpose
  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  onEscape(): void {
    if (!this.open()) {
      return;
    }
    this.close();
    // Give the focus back to the button that opened the menu
    this.trigger().nativeElement.focus();
  }
}
