import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Home } from './home';

describe('Home', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function render() {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element };
  }

  // The retry button is the only button on this page
  function retryButton(element: HTMLElement): HTMLButtonElement | null {
    return element.querySelector('button');
  }

  it('shows the title and a checking message while waiting for the server', () => {
    const { element } = render();

    expect(element.querySelector('h1')?.textContent).toBe('Home');
    expect(element.textContent).toContain('Checking server...');

    http.expectOne('/api/health').flush({ status: 'ok', database: 'ok' });
  });

  it('shows the four placeholder cards with empty states', () => {
    const { element } = render();
    const titles = Array.from(element.querySelectorAll('.cards h2')).map((h) =>
      h.textContent?.trim(),
    );

    expect(titles).toEqual(['Calories today', 'Macros', "Today's workout", 'Weekly activity']);
    expect(element.querySelectorAll('.cards .empty').length).toBe(4);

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
});
