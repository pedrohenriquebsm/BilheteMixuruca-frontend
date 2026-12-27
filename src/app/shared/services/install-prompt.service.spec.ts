import { TestBed } from '@angular/core/testing';

import { InstallPromptService } from './install-prompt.service';

interface FakeInstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function installEvent(outcome: 'accepted' | 'dismissed'): FakeInstallEvent {
  const event = new Event('beforeinstallprompt', {
    cancelable: true,
  }) as FakeInstallEvent;
  Object.defineProperty(event, 'prompt', {
    value: jasmine.createSpy('prompt').and.resolveTo(undefined),
  });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
  });
  return event;
}

describe('InstallPromptService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('captures beforeinstallprompt and resolves the user choice', async () => {
    const service = TestBed.inject(InstallPromptService);
    expect(service.showPrompt()).toBeFalse();

    const event = installEvent('accepted');
    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
    expect(service.canInstall()).toBeTrue();
    expect(service.showPrompt()).toBeTrue();

    const outcome = await service.promptInstall();
    expect(outcome).toBe('accepted');
    expect(service.canInstall()).toBeFalse();
  });

  it('persists dismissal and hides the prompt', async () => {
    const service = TestBed.inject(InstallPromptService);
    window.dispatchEvent(installEvent('dismissed'));
    expect(service.showPrompt()).toBeTrue();

    service.dismiss();
    expect(service.dismissed()).toBeTrue();
    expect(service.showPrompt()).toBeFalse();
    expect(localStorage.getItem('bm:installDismissed')).toBe('true');
    expect(await service.promptInstall()).toBe('unavailable');
  });
});
