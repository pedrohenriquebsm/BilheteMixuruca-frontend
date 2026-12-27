import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('defaults to system and applies a theme attribute', () => {
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(['light', 'dark']).toContain(service.effectiveMode());
    expect(['light', 'dark']).toContain(
      document.documentElement.getAttribute('data-theme') ?? ''
    );
  });

  it('persists explicit light/dark preference and updates html data-theme', () => {
    const service = TestBed.inject(ThemeService);

    service.setPreference('dark');
    expect(service.preference()).toBe('dark');
    expect(service.effectiveMode()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('bm:theme')).toBe('"dark"');

    service.setPreference('light');
    expect(service.effectiveMode()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('reads a stored preference on creation', () => {
    localStorage.setItem('bm:theme', '"dark"');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('dark');
    expect(service.effectiveMode()).toBe('dark');
  });
});
