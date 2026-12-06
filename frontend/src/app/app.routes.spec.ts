import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Title } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('routes', () => {
  async function navigate(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
    return harness.fixture.nativeElement as HTMLElement;
  }

  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('shows the sign in screen in the auth layout, without the shell', async () => {
    const element = await navigate('/login');

    expect(element.querySelector('app-auth-layout')).not.toBeNull();
    expect(element.querySelector('app-shell')).toBeNull();
    expect(element.querySelector('app-login')).not.toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Sign in - FitApp');
  });

  it('shows the register screen in the auth layout, without the shell', async () => {
    const element = await navigate('/register');

    expect(element.querySelector('app-auth-layout')).not.toBeNull();
    expect(element.querySelector('app-shell')).toBeNull();
    expect(element.querySelector('app-register')).not.toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Create account - FitApp');
  });

  it('shows the forgot password page in the auth layout, without the shell', async () => {
    const element = await navigate('/forgot-password');

    expect(element.querySelector('app-auth-layout')).not.toBeNull();
    expect(element.querySelector('app-shell')).toBeNull();
    expect(element.textContent).toContain('Forgot password');
    expect(TestBed.inject(Title).getTitle()).toBe('Forgot password - FitApp');
  });

  it('shows Home at the root path inside the shell', async () => {
    const element = await navigate('/');

    expect(element.querySelector('app-shell')).not.toBeNull();
    expect(element.querySelector('app-home')).not.toBeNull();
    expect(element.querySelector('app-auth-layout')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Home - FitApp');
  });

  it('shows the other pages inside the shell', async () => {
    const element = await navigate('/nutrition');

    expect(element.querySelector('app-shell')).not.toBeNull();
    expect(element.querySelector('app-auth-layout')).toBeNull();
  });

  it('shows unknown paths inside the shell', async () => {
    const element = await navigate('/no-such-page');

    expect(element.querySelector('app-shell')).not.toBeNull();
    expect(element.querySelector('app-auth-layout')).toBeNull();
  });
});
