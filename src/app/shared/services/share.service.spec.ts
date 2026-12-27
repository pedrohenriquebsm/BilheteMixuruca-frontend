import { TestBed } from '@angular/core/testing';

import { ShareService } from './share.service';

describe('ShareService', () => {
  let service: ShareService;
  const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share');

  beforeEach(() => {
    service = TestBed.inject(ShareService);
  });

  afterEach(() => {
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
      delete (navigator as unknown as { clipboard?: unknown }).clipboard;
    }
    if (originalShare) {
      Object.defineProperty(navigator, 'share', originalShare);
    } else {
      delete (navigator as unknown as { share?: unknown }).share;
    }
  });

  it('builds an encoded WhatsApp fallback URL', () => {
    expect(service.whatsAppUrl('Olá filme & sessão')).toBe(
      'https://wa.me/?text=Ol%C3%A1%20filme%20%26%20sess%C3%A3o'
    );
  });

  it('copies to clipboard through fallback when Web Share is unavailable', async () => {
    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
    });
    const writeText = jasmine.createSpy('writeText').and.resolveTo(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const outcome = await service.share({
      title: 'Filme',
      text: 'Hoje às 18h',
      url: 'https://example.test/sessao',
    });

    expect(outcome).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('https://example.test/sessao');
  });

  it('uses navigator.share when available and reports cancellation', async () => {
    const share = jasmine.createSpy('share').and.callFake(async () => {
      throw Object.assign(new Error('cancel'), { name: 'AbortError' });
    });
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    });

    const outcome = await service.share({
      title: 'Filme',
      text: 'Sessão',
      url: 'https://example.test',
    });

    expect(outcome).toBe('cancelled');
    expect(share).toHaveBeenCalled();
  });
});
