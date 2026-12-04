import { computed, Service, signal } from '@angular/core';

export type ThemeName = 'light' | 'dark';

// The inline script in index.html uses the same key and rules.
export const THEME_STORAGE_KEY = 'fitapp-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function readStoredTheme(): ThemeName | null {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    // Blocked storage must not break the app: behave as if nothing was saved.
    return null;
  }
}

function storeTheme(theme: ThemeName): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The choice still works until the page is closed; it just cannot be remembered.
  }
}

@Service()
export class Theme {
  // matchMedia is missing in some environments (for example jsdom in tests)
  private readonly systemQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
  private readonly manualChoice = signal<ThemeName | null>(readStoredTheme());
  private readonly systemTheme = signal<ThemeName>(this.systemQuery?.matches ? 'dark' : 'light');

  /** The applied theme: a manual choice always wins over the system setting. */
  readonly current = computed(() => this.manualChoice() ?? this.systemTheme());

  constructor() {
    this.apply();
    // Follow later system changes while the app is open. The service lives as long
    // as the app, so the listener is never removed.
    this.systemQuery?.addEventListener('change', (event) => {
      this.systemTheme.set(event.matches ? 'dark' : 'light');
      this.apply();
    });
  }

  toggle(): void {
    const next: ThemeName = this.current() === 'dark' ? 'light' : 'dark';
    this.manualChoice.set(next);
    storeTheme(next);
    this.apply();
  }

  private apply(): void {
    document.documentElement.dataset['theme'] = this.current();
  }
}
