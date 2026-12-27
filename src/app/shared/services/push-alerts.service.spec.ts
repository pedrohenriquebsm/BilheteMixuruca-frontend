import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PushAlertsService } from './push-alerts.service';

describe('PushAlertsService', () => {
  const originalKey = environment.VAPID_PUBLIC_KEY;

  beforeEach(() => {
    environment.VAPID_PUBLIC_KEY = originalKey;
  });

  afterEach(() => {
    environment.VAPID_PUBLIC_KEY = originalKey;
  });

  it('is disabled when VAPID public key is not configured', async () => {
    environment.VAPID_PUBLIC_KEY = '';
    const service = TestBed.inject(PushAlertsService);
    expect(service.configured).toBeFalse();
    expect(service.available).toBeFalse();
    await expectAsync(service.subscribe()).toBeRejectedWithError(
      /não estão disponíveis/
    );
  });

  it('refreshState leaves subscription false and resolves gracefully', async () => {
    const service = TestBed.inject(PushAlertsService);
    await service.refreshState();
    expect(service.subscribed()).toBeFalse();
    expect(await service.sync()).toBeFalse();
  });
});
