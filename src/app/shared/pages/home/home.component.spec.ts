import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { State } from '../../interfaces/state.interface';

import { HomeComponent } from './home.component';

const STATES_URL = `${environment.BACKEND_URL}/api0/v0/states`;

const states: State[] = [
  {
    uf: 'SP',
    name: 'São Paulo',
    cities: [
      {
        id: '1',
        name: 'São Paulo',
        uf: 'SP',
        state: 'São Paulo',
        urlKey: 'sao-paulo',
        timeZone: 'America/Sao_Paulo',
      },
      { id: '2', name: 'Campinas', uf: 'SP', state: 'São Paulo', urlKey: 'campinas' },
    ],
  },
];

async function configure(createFixture = true): Promise<{
  fixture: ComponentFixture<HomeComponent> | null;
  httpMock: HttpTestingController;
}> {
  await TestBed.configureTestingModule({
    imports: [HomeComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
    ],
  }).compileComponents();
  const fixture = createFixture ? TestBed.createComponent(HomeComponent) : null;
  const httpMock = TestBed.inject(HttpTestingController);
  fixture?.detectChanges();
  return { fixture, httpMock };
}

describe('HomeComponent', () => {
  let fixture: ComponentFixture<HomeComponent>;
  let component: HomeComponent;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    const created = await configure();
    fixture = created.fixture as ComponentFixture<HomeComponent>;
    httpMock = created.httpMock;
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('loads states and updates the selected state/city signals', async () => {
    httpMock.expectOne(STATES_URL).flush(states);
    await fixture.whenStable();
    fixture.detectChanges();

    const instance = component as any;
    expect(instance.estados().length).toBe(1);
    expect(instance.stateOptions()[0].value).toBe('SP');
    expect(instance.loading()).toBeFalse();

    instance.onEstadoChange('SP');
    expect(
      instance
        .cityOptions()
        .map((option: { label: string }) => option.label)
    ).toEqual(['Campinas', 'São Paulo']);
    instance.onCidadeChange('2');
    expect(instance.cidade()).toBe('2');
    expect(instance.error()).toBeNull();
  });

  it('shows cached states when offline', async () => {
    // Deixa a carga inicial do primeiro componente terminar com sucesso.
    httpMock.expectOne(STATES_URL).flush(states);
    await fixture.whenStable();

    // Recria o serviço/componente para simular um novo carregamento offline.
    TestBed.resetTestingModule();
    localStorage.setItem(
      'bm:cache:states',
      JSON.stringify({ savedAt: Date.now(), data: states })
    );
    const created = await configure();
    const cachedFixture = created.fixture as ComponentFixture<HomeComponent>;
    httpMock = created.httpMock;

    httpMock
      .expectOne(STATES_URL)
      .flush('offline', { status: 0, statusText: 'Unknown Error' });
    await cachedFixture.whenStable();
    cachedFixture.detectChanges();

    const instance = cachedFixture.componentInstance as any;
    expect(instance.estados().length).toBe(1);
    expect(instance.staleAt()).not.toBeNull();
    expect(instance.savedAtLabel()).toContain('/');
    expect(instance.loading()).toBeFalse();
    expect(instance.error()).toBeNull();
  });

  it('explains when geolocation permission is denied without blocking manual selection', async () => {
    httpMock.expectOne(STATES_URL).flush(states);
    await fixture.whenStable();
    fixture.detectChanges();
    const instance = component as any;

    spyOn(navigator.geolocation, 'getCurrentPosition').and.callFake(
      (_success, error) => {
        error?.({ code: 1 } as GeolocationPositionError);
      }
    );
    await instance.locate();

    expect(instance.geoError()).toContain('negada');
    expect(instance.locating()).toBeFalse();
    expect(instance.estado()).toBe('');
  });

  it('navigates to the city page when the form is submitted', async () => {
    httpMock.expectOne(STATES_URL).flush(states);
    await fixture.whenStable();
    fixture.detectChanges();
    const instance = component as any;
    const router = TestBed.inject(Router);
    const navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);

    instance.onEstadoChange('SP');
    instance.onCidadeChange('2');
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const event = new Event('submit', { cancelable: true });
    form.dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
    expect(navigateSpy).toHaveBeenCalledWith(['/filmes', '2']);
  });

  it('does not submit without a valid state/city', async () => {
    httpMock.expectOne(STATES_URL).flush(states);
    await fixture.whenStable();
    fixture.detectChanges();
    const instance = component as any;
    instance.onSubmit();
    expect(instance.error()).toContain('Selecione um estado e uma cidade');
  });
});
