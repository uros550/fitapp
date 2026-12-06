import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthLayout } from './auth-layout';

describe('AuthLayout', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AuthLayout],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    // The theme switch stores its choice; keep tests independent
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  function render() {
    const fixture = TestBed.createComponent(AuthLayout);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows the brand and no navigation', () => {
    const { element } = render();

    expect(element.querySelector('.brand')?.textContent).toBe('FitApp');
    expect(element.querySelector('nav')).toBeNull();
  });

  it('has a main area with a router outlet inside a card', () => {
    const { element } = render();

    expect(element.querySelector('main .card router-outlet')).not.toBeNull();
  });

  it('has a theme switch that changes the theme', () => {
    const { fixture, element } = render();
    const themeSwitch = element.querySelector('[role="switch"]') as HTMLButtonElement;

    // jsdom has no system theme, so the start is light
    expect(themeSwitch.getAttribute('aria-checked')).toBe('false');

    themeSwitch.click();
    fixture.detectChanges();

    expect(themeSwitch.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
