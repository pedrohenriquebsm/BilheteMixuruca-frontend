import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { TicketPriceService } from './ticket-price.service';

describe('TicketPriceService', () => {
  let service: TicketPriceService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TicketPriceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return an empty selection without session or section', (done) => {
    service.getPrices('', null).subscribe((price) => {
      expect(price.fullPrice).toBeNull();
      expect(price.priceKind).toBe('indisponivel');
      done();
    });
  });
});
