import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { FilmeService } from './filme.service';

describe('FilmeService', () => {
  let service: FilmeService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FilmeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return an empty list without city', (done) => {
    service.getCartaz(null).subscribe((movies) => {
      expect(movies).toEqual([]);
      done();
    });
  });
});
