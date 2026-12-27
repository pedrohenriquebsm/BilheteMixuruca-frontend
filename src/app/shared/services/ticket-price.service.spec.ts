import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { TicketSelection } from '../utils/ingresso.utils';

import { TicketPriceService } from './ticket-price.service';

describe('TicketPriceService', () => {
  let service: TicketPriceService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TicketPriceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    service.clearCache();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('returns an empty selection without session or section', (done) => {
    service.getPrices('', null).subscribe((price) => {
      expect(price.fullPrice).toBeNull();
      expect(price.priceKind).toBe('indisponivel');
      done();
    });
  });

  it('uses ticket.price (box office, no service fee) and caches successes', () => {
    const firstHolder: { value: TicketSelection | null } = { value: null };
    const secondHolder: { value: TicketSelection | null } = { value: null };

    service.getPrices('s1', 'sec1').subscribe((price) => {
      firstHolder.value = price;
    });
    const req = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s1/sections/sec1/tickets`
    );
    expect(req.request.method).toBe('GET');
    req.flush({
      default: [
        {
          id: '1',
          name: 'Inteira',
          price: 40,
          service: 8.5,
          total: 48.5,
          groupName: 'Inteira',
        },
      ],
    });

    const first = firstHolder.value as TicketSelection;
    expect(first).toEqual({
      fullPrice: 40,
      halfPrice: null,
      fromPrice: 40,
      priceKind: 'inteira',
    });

    service.getPrices('s1', 'sec1').subscribe((price) => {
      secondHolder.value = price;
    });
    httpMock.expectNone(
      `${environment.BACKEND_URL}/api1/v1/sessions/s1/sections/sec1/tickets`
    );
    expect(secondHolder.value).toEqual(first);
  });

  it('returns unavailable for empty ticket lists', (done) => {
    service.getPrices('s2', 'sec2').subscribe((price) => {
      expect(price.fullPrice).toBeNull();
      expect(price.fromPrice).toBeNull();
      expect(price.priceKind).toBe('indisponivel');
      done();
    });
    const req = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s2/sections/sec2/tickets`
    );
    req.flush({ default: [] });
  });

  it('propagates errors without caching them so retry hits the API again', () => {
    let firstError: unknown = null;
    service.getPrices('s3', 'sec3').subscribe({
      next: () => fail('should not succeed'),
      error: (error) => (firstError = error),
    });
    const firstReq = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s3/sections/sec3/tickets`
    );
    firstReq.flush('erro', { status: 500, statusText: 'Server Error' });
    expect(firstError).toBeTruthy();

    const retryHolder: { value: TicketSelection | null } = { value: null };
    service.getPrices('s3', 'sec3').subscribe((price) => {
      retryHolder.value = price;
    });
    const retryReq = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s3/sections/sec3/tickets`
    );
    expect(retryReq).not.toBe(firstReq);
    retryReq.flush({
      default: [
        { id: '1', name: 'Inteira', price: 30, total: 36, groupName: 'Inteira' },
      ],
    });
    expect((retryHolder.value as TicketSelection).fullPrice).toBe(30);
  });

  it('invalidate and clearCache force new requests', () => {
    const first: Array<TicketSelection> = [];
    service.getPrices('s4', 'sec4').subscribe((price) => first.push(price));
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api1/v1/sessions/s4/sections/sec4/tickets`
      )
      .flush({
        default: [
          { id: '1', name: 'Inteira', groupName: 'Inteira', price: 30 },
        ],
      });

    service.invalidate('s4', 'sec4');
    const afterInvalidate: Array<TicketSelection> = [];
    service.getPrices('s4', 'sec4').subscribe((price) =>
      afterInvalidate.push(price)
    );
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api1/v1/sessions/s4/sections/sec4/tickets`
      )
      .flush({
        default: [
          { id: '1', name: 'Inteira', groupName: 'Inteira', price: 35 },
        ],
      });

    service.clearCache();
    const afterClear: Array<TicketSelection> = [];
    service.getPrices('s4', 'sec4').subscribe((price) =>
      afterClear.push(price)
    );
    httpMock
      .expectOne(
        `${environment.BACKEND_URL}/api1/v1/sessions/s4/sections/sec4/tickets`
      )
      .flush({
        default: [
          { id: '1', name: 'Inteira', groupName: 'Inteira', price: 40 },
        ],
      });

    expect(first[0]?.fullPrice).toBe(30);
    expect(afterInvalidate[0]?.fullPrice).toBe(35);
    expect(afterClear[0]?.fullPrice).toBe(40);
  });

  it('cancels an in-flight HTTP request after unsubscribing and retries on next subscribe', () => {
    const subscription = service.getPrices('s5', 'sec5').subscribe();
    const request = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s5/sections/sec5/tickets`
    );
    expect(request.cancelled).toBeFalse();

    subscription.unsubscribe();
    expect(request.cancelled).toBeTrue();

    let result: TicketSelection | null = null;
    service.getPrices('s5', 'sec5').subscribe((price) => (result = price));
    const retry = httpMock.expectOne(
      `${environment.BACKEND_URL}/api1/v1/sessions/s5/sections/sec5/tickets`
    );
    retry.flush({
      default: [
        { id: '1', name: 'Inteira', price: 25, total: 30, groupName: 'Inteira' },
      ],
    });
    expect(result as TicketSelection | null).toEqual({
      fullPrice: 25,
      halfPrice: null,
      fromPrice: 25,
      priceKind: 'inteira',
    } as TicketSelection);
  });
});
