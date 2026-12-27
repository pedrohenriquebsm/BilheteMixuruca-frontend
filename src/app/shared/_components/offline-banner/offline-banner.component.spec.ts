import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfflineBannerComponent } from './offline-banner.component';

describe('OfflineBannerComponent', () => {
  let fixture: ComponentFixture<OfflineBannerComponent>;
  let online = true;

  beforeEach(() => {
    online = true;
    spyOnProperty(navigator, 'onLine', 'get').and.callFake(() => online);
    TestBed.configureTestingModule({ imports: [OfflineBannerComponent] });
    fixture = TestBed.createComponent(OfflineBannerComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('shows the offline message only while navigator is offline', () => {
    expect(fixture.nativeElement.textContent).not.toContain('Você está offline');

    online = false;
    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();
    const status = fixture.nativeElement.querySelector('[role="status"]');
    expect(status).toBeTruthy();
    expect(status.textContent).toContain(
      'Você está offline. Mostrando dados salvos quando disponíveis.'
    );

    online = true;
    window.dispatchEvent(new Event('online'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')).toBeNull();
  });

  it('starts hidden when navigator reports online', () => {
    expect(navigator.onLine).toBeTrue();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
