import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    document.documentElement.removeAttribute('data-theme');
  });

  function render() {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element };
  }

  // The page also has the theme switch, so the retry button is found by its text
  function retryButton(element: HTMLElement): HTMLButtonElement | null {
    const buttons = Array.from(element.querySelectorAll('button'));
    return buttons.find((button) => button.textContent?.trim() === 'Try again') ?? null;
  }

  it('shows the title and a checking message while waiting for the server', () => {
    const { element } = render();

    expect(element.textContent).toContain('FitApp');
    expect(element.textContent).toContain('Checking server...');

    http.expectOne('/api/health').flush({ status: 'ok', database: 'ok' });
  });

  it('shows server and database status when both are fine', () => {
    const { fixture, element } = render();

    http.expectOne('/api/health').flush({ status: 'ok', database: 'ok' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Server status: ok');
    expect(element.textContent).toContain('Database status: ok');
    expect(retryButton(element)).toBeNull();
  });

  it('shows an unavailable database and a retry button', () => {
    const { fixture, element } = render();

    http.expectOne('/api/health').flush({ status: 'ok', database: 'unavailable' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Server status: ok');
    expect(element.textContent).toContain('Database status: unavailable');
    expect(retryButton(element)).not.toBeNull();
  });

  it('shows an unavailable message when the health check fails', () => {
    const { fixture, element } = render();

    http.expectOne('/api/health').flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Server is unavailable.');
    expect(element.textContent).not.toContain('Database status');
    expect(retryButton(element)).not.toBeNull();
  });

  it('treats an unexpected status value as unavailable', () => {
    const { fixture, element } = render();

    http.expectOne('/api/health').flush({ status: 'degraded', database: 'ok' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Server is unavailable.');
  });

  it('checks again when Try again is clicked', () => {
    const { fixture, element } = render();

    http.expectOne('/api/health').flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    retryButton(element)?.click();
    fixture.detectChanges();
    expect(element.textContent).toContain('Checking server...');

    http.expectOne('/api/health').flush({ status: 'ok', database: 'ok' });
    fixture.detectChanges();

    expect(element.textContent).toContain('Database status: ok');
  });

  it('switches the theme with the temporary theme switch', () => {
    const { fixture, element } = render();
    http.expectOne('/api/health').flush({ status: 'ok', database: 'ok' });
    fixture.detectChanges();

    const toggle = element.querySelector<HTMLButtonElement>('button[aria-pressed]');
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');

    toggle?.click();
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
