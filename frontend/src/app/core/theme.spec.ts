import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Theme, THEME_STORAGE_KEY } from './theme';

type MediaListener = (event: { matches: boolean }) => void;

// Minimal stand-in for MediaQueryList, so tests can simulate a system theme change
class FakeMediaQueryList {
  matches: boolean;
  private listeners: MediaListener[] = [];

  constructor(matches: boolean) {
    this.matches = matches;
  }

  addEventListener(_type: string, listener: MediaListener): void {
    this.listeners.push(listener);
  }

  emit(matches: boolean): void {
    this.matches = matches;
    this.listeners.forEach((listener) => listener({ matches }));
  }
}

describe('Theme', () => {
  const originalMatchMedia = window.matchMedia;
  let media: FakeMediaQueryList;

  function createTheme(systemIsDark: boolean): Theme {
    media = new FakeMediaQueryList(systemIsDark);
    window.matchMedia = (() => media) as unknown as typeof window.matchMedia;
    return TestBed.inject(Theme);
  }

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    document.documentElement.removeAttribute('data-theme');
    vi.restoreAllMocks();
  });

  it('follows a light system setting when nothing is saved', () => {
    const theme = createTheme(false);

    expect(theme.current()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('follows a dark system setting when nothing is saved', () => {
    const theme = createTheme(true);

    expect(theme.current()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('uses the saved choice instead of the system setting', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const theme = createTheme(false);

    expect(theme.current()).toBe('dark');
  });

  it('ignores an invalid saved value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    const theme = createTheme(true);

    expect(theme.current()).toBe('dark');
  });

  it('toggles the theme, applies it and saves the choice', () => {
    const theme = createTheme(false);

    theme.toggle();

    expect(theme.current()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    theme.toggle();

    expect(theme.current()).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('follows system changes while there is no manual choice', () => {
    const theme = createTheme(false);

    media.emit(true);

    expect(theme.current()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('never lets a system change override a manual choice', () => {
    const theme = createTheme(false);
    theme.toggle(); // manual choice: dark

    media.emit(false);
    media.emit(true);
    media.emit(false);

    expect(theme.current()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('falls back to the system setting when reading localStorage fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    const theme = createTheme(true);

    expect(theme.current()).toBe('dark');
  });

  it('still switches the theme when saving to localStorage fails', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const theme = createTheme(false);

    theme.toggle();

    expect(theme.current()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
