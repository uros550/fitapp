import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Shell } from './shell';

@Component({ selector: 'app-test-page', template: '<h1>Test page</h1>' })
class TestPage {}

describe('Shell', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: Shell,
            children: [
              { path: '', pathMatch: 'full', component: TestPage },
              { path: 'nutrition', component: TestPage },
              { path: 'workouts', component: TestPage },
              { path: 'statistics', component: TestPage },
            ],
          },
        ]),
      ],
    });
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  async function renderAt(url: string) {
    const harness = await RouterTestingHarness.create(url);
    // The active link is updated right after navigation, so wait for it
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { harness, element: harness.routeNativeElement as HTMLElement };
  }

  function currentLinks(element: HTMLElement): string[] {
    return Array.from(element.querySelectorAll('nav a[aria-current="page"]')).map(
      (link) => link.textContent?.trim() ?? '',
    );
  }

  it('shows the four navigation items in order', async () => {
    const { element } = await renderAt('/');

    const labels = Array.from(element.querySelectorAll('nav a')).map((link) =>
      link.textContent?.trim(),
    );
    expect(labels).toEqual(['Home', 'Nutrition', 'Workouts', 'Statistics']);
  });

  it('shows the brand and the routed page inside the content area', async () => {
    const { element } = await renderAt('/nutrition');

    expect(element.querySelector('.brand')?.textContent).toContain('FitApp');
    expect(element.querySelector('main')?.textContent).toContain('Test page');
  });

  it('marks only Home as current on the start page', async () => {
    const { element } = await renderAt('/');

    expect(currentLinks(element)).toEqual(['Home']);
  });

  it('marks the page that is open as current', async () => {
    const { element } = await renderAt('/nutrition');

    expect(currentLinks(element)).toEqual(['Nutrition']);
  });

  it('moves the current mark when navigating', async () => {
    const { harness, element } = await renderAt('/nutrition');

    await harness.navigateByUrl('/workouts');
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(currentLinks(element)).toEqual(['Workouts']);
  });
});
