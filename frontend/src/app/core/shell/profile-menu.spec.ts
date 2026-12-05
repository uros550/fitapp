import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProfileMenu, TEMPORARY_USERNAME } from './profile-menu';

describe('ProfileMenu', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [ProfileMenu],
      providers: [provideRouter([{ path: 'settings', children: [] }])],
    }).compileComponents();
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  function render() {
    const fixture = TestBed.createComponent(ProfileMenu);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector<HTMLButtonElement>('button.avatar') as HTMLButtonElement;
    return { fixture, element, trigger };
  }

  function openMenu(fixture: ReturnType<typeof render>['fixture'], trigger: HTMLButtonElement) {
    trigger.click();
    fixture.detectChanges();
  }

  it('shows the first letter of the username on the avatar', () => {
    const { trigger } = render();

    expect(trigger.textContent?.trim()).toBe(TEMPORARY_USERNAME.charAt(0).toUpperCase());
  });

  it('starts closed', () => {
    const { element, trigger } = render();

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('.panel')).toBeNull();
  });

  it('opens with the username, Settings and the theme switch, but no Log out', () => {
    const { fixture, element, trigger } = render();

    openMenu(fixture, trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(element.textContent).toContain(TEMPORARY_USERNAME);
    expect(element.textContent).toContain('Settings');
    expect(element.querySelector('[role="switch"]')?.textContent).toContain('Dark theme');
    expect(element.textContent).not.toContain('Log out');
  });

  it('closes on Escape and returns the focus to the avatar', () => {
    const { fixture, element, trigger } = render();
    openMenu(fixture, trigger);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(element.querySelector('.panel')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes when clicking outside the menu', () => {
    const { fixture, element, trigger } = render();
    openMenu(fixture, trigger);

    document.body.click();
    fixture.detectChanges();

    expect(element.querySelector('.panel')).toBeNull();
  });

  it('stays open when clicking inside the menu', () => {
    const { fixture, element, trigger } = render();
    openMenu(fixture, trigger);

    element.querySelector<HTMLElement>('.panel-username')?.click();
    fixture.detectChanges();

    expect(element.querySelector('.panel')).not.toBeNull();
  });

  it('closes after choosing Settings', () => {
    const { fixture, element, trigger } = render();
    openMenu(fixture, trigger);

    element.querySelector<HTMLAnchorElement>('a.panel-item')?.click();
    fixture.detectChanges();

    expect(element.querySelector('.panel')).toBeNull();
  });

  it('switches the theme with the dark theme switch', () => {
    const { fixture, element, trigger } = render();
    openMenu(fixture, trigger);

    const toggle = element.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(toggle?.getAttribute('aria-checked')).toBe('false');

    toggle?.click();
    fixture.detectChanges();

    expect(toggle?.getAttribute('aria-checked')).toBe('true');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
