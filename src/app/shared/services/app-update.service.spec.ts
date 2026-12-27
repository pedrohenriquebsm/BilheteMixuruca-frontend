import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { Subject } from 'rxjs';

import { AppUpdateService } from './app-update.service';

describe('AppUpdateService', () => {
  it('flags an update when versionUpdates emits VERSION_READY', () => {
    const updates = new Subject<{ type: string }>();
    const unrecoverable = new Subject<unknown>();
    const swUpdate = {
      isEnabled: true,
      versionUpdates: updates.asObservable(),
      unrecoverable: unrecoverable.asObservable(),
      activateUpdate: jasmine.createSpy().and.resolveTo(true),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: SwUpdate, useValue: swUpdate }],
    });
    const service = TestBed.inject(AppUpdateService);
    expect(service.updateAvailable()).toBeFalse();

    service.start();
    updates.next({ type: 'VERSION_DETECTED' });
    expect(service.updateAvailable()).toBeFalse();
    updates.next({ type: 'VERSION_READY' });
    expect(service.updateAvailable()).toBeTrue();

    service.dismiss();
    expect(service.updateAvailable()).toBeFalse();
  });

  it('is safe to start without the service worker', () => {
    TestBed.configureTestingModule({ providers: [] });
    const service = TestBed.inject(AppUpdateService);
    expect(() => service.start()).not.toThrow();
    expect(service.updateAvailable()).toBeFalse();
  });
});
