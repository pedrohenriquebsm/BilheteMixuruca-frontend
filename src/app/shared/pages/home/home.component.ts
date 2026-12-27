import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { City } from '../../interfaces/city.interface';
import { State } from '../../interfaces/state.interface';
import { EstadoService } from '../../services/estado.service';
import {
  SelectedCity,
  SelectedCityService,
} from '../../services/selected-city.service';
import { AnalyticsService } from '../../services/analytics.service';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { SeoService } from '../../services/seo.service';
import {
  SearchableOption,
  SearchableSelectComponent,
} from '../../ui/searchable-select/searchable-select.component';
import { CityCoordinate, findNearestCity } from '../../utils/geo.utils';
import { normalizeText } from '../../utils/ingresso.utils';
import { formatShortDateTime } from '../../utils/date-time.utils';
import { readCacheAnyAge, writeCache } from '../../utils/storage';

const STATES_CACHE_KEY = 'bm:cache:states';
const STATES_TTL_MS = 12 * 60 * 60 * 1000;

@Component({
  selector: 'app-home',
  imports: [FormsModule, SearchableSelectComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
})
export class HomeComponent {
  estados = signal<State[]>([]);
  estado = signal('');
  cidade = signal('');
  loading = signal(true);
  error = signal<string | null>(null);
  staleAt = signal<number | null>(null);
  locating = signal(false);
  geoMessage = signal<string | null>(null);
  geoError = signal<string | null>(null);

  private readonly estadoService = inject(EstadoService);
  private readonly router = inject(Router);
  private readonly selectedCity = inject(SelectedCityService);
  private readonly analytics = inject(AnalyticsService);
  private readonly seo = inject(SeoService);
  private readonly breadcrumbs = inject(BreadcrumbService);

  readonly recentCities = this.selectedCity.recent;
  readonly submitting = signal(false);

  protected readonly stateOptions = computed<SearchableOption[]>(() =>
    this.estados().map((item) => ({
      value: item.uf,
      label: item.name,
      hint: `${item.cities?.length ?? 0} cidade${(item.cities?.length ?? 0) === 1 ? '' : 's'}`,
    }))
  );

  protected readonly cityOptions = computed<SearchableOption[]>(() => {
    const uf = this.estado();
    const state = this.estados().find((item) => item.uf === uf);
    return [...(state?.cities ?? [])]
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
      .map((city) => ({ value: city.id, label: city.name }));
  });

  protected readonly savedAtLabel = computed(() => {
    const savedAt = this.staleAt();
    return savedAt ? formatShortDateTime(savedAt) : '';
  });

  async ngOnInit() {
    this.breadcrumbs.clear();
    this.seo.setPage({
      title: 'Bilhete Mixuruca — ingressos de cinema baratos, sem taxa de serviço',
      description:
        'Encontre sessões de cinema baratas perto de você. Escolha estado e cidade e compare horários e preços de bilheteria sem taxa de serviço.',
      url: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Bilhete Mixuruca',
        url: 'https://bilhetemixuruca.pages.dev/',
        inLanguage: 'pt-BR',
      },
    });
    await this.load();
  }

  async load() {
    this.loading.set(true);
    this.error.set(null);
    this.staleAt.set(null);

    try {
      const estados = await firstValueFrom(this.estadoService.getEstados());
      this.estados.set(estados);
      writeCache(STATES_CACHE_KEY, estados);
      this.restoreSelection();
    } catch (error: unknown) {
      const cached = readCacheAnyAge<State[]>(STATES_CACHE_KEY);
      if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
        this.estados.set(cached.data);
        this.staleAt.set(cached.savedAt);
        this.restoreSelection();
      } else {
        this.error.set(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar os estados.'
        );
      }
    } finally {
      this.loading.set(false);
    }
  }

  protected onEstadoChange(uf: string): void {
    const changed = uf !== this.estado();
    this.estado.set(uf);
    if (changed) {
      this.cidade.set('');
    }
    this.error.set(null);
    this.geoMessage.set(null);
  }

  protected onCidadeChange(cityId: string): void {
    this.cidade.set(cityId);
    this.error.set(null);
  }

  protected onSubmit(): void {
    if (this.submitting()) {
      return;
    }
    if (!this.estado() || !this.cidade()) {
      this.error.set('Selecione um estado e uma cidade para continuar.');
      return;
    }

    const city = this.findCityById(this.cidade());
    if (!city) {
      this.error.set('Cidade inválida. Selecione novamente.');
      return;
    }

    this.openCity(city);
  }

  protected openRecent(city: SelectedCity): void {
    this.selectedCity.select(city);
    this.analytics.track('city_selected', { cityId: city.id, uf: city.uf, source: 'recent' });
    void this.router.navigate(['/filmes', city.id]);
  }

  protected removeRecent(cityId: string, event: Event): void {
    event.stopPropagation();
    this.selectedCity.removeRecent(cityId);
  }

  protected async locate(): Promise<void> {
    if (this.locating()) {
      return;
    }
    this.geoError.set(null);
    this.geoMessage.set(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.geoError.set('Geolocalização não disponível neste navegador.');
      return;
    }
    if (this.estados().length === 0) {
      this.geoError.set('Aguarde o carregamento dos estados ou tente novamente.');
      return;
    }

    this.locating.set(true);
    try {
      const position = await this.getCurrentPosition();
      const coordinates = await this.loadCityCoordinates();
      const nearest = findNearestCity(
        coordinates,
        position.coords.latitude,
        position.coords.longitude
      );
      if (!nearest) {
        this.geoError.set('Não encontramos uma cidade atendida próxima de você.');
        this.analytics.track('geolocation_used', { result: 'no_match' });
        return;
      }

      const city = this.findCityById(nearest.city.id ?? '') ?? this.findCityByName(nearest.city);
      if (!city) {
        this.geoError.set('Não encontramos uma cidade atendida próxima de você.');
        this.analytics.track('geolocation_used', { result: 'no_match' });
        return;
      }

      this.estado.set(city.uf);
      this.cidade.set(city.id);
      this.error.set(null);
      this.geoMessage.set(
        `Parece que você está em ${city.name} (${city.uf}). Cidade selecionada; ajuste se precisar.`
      );
      this.analytics.track('geolocation_used', { result: 'found' });
    } catch (error: unknown) {
      this.geoError.set(this.geolocationErrorMessage(error));
      this.analytics.track('geolocation_used', { result: 'error' });
    } finally {
      this.locating.set(false);
    }
  }

  private openCity(city: City): void {
    this.submitting.set(true);
    this.selectedCity.select({
      id: city.id,
      name: city.name,
      uf: city.uf,
      state: city.state,
      urlKey: city.urlKey,
      timeZone: city.timeZone ?? null,
    });
    this.analytics.track('city_selected', { cityId: city.id, uf: city.uf, source: 'form' });
    void this.router.navigate(['/filmes', city.id]).finally(() => {
      this.submitting.set(false);
    });
  }

  private restoreSelection(): void {
    const selected = this.selectedCity.selected();
    if (!selected) {
      return;
    }
    const city = this.findCityById(selected.id);
    if (city && this.estados().some((state) => state.uf === city.uf)) {
      this.estado.set(city.uf);
      this.cidade.set(city.id);
    } else if (this.estados().some((state) => state.uf === selected.uf)) {
      this.estado.set(selected.uf);
    }
  }

  private findCityById(cityId: string): City | null {
    for (const state of this.estados()) {
      const city = state.cities?.find((item) => item.id === cityId);
      if (city) {
        return city;
      }
    }
    return null;
  }

  private findCityByName(coordinate: CityCoordinate): City | null {
    const targetName = normalizeText(coordinate.name);
    for (const state of this.estados()) {
      for (const city of state.cities ?? []) {
        if (city.uf === coordinate.uf && normalizeText(city.name) === targetName) {
          return city;
        }
      }
    }
    return null;
  }

  private async loadCityCoordinates(): Promise<CityCoordinate[]> {
    if (this.coordinatesCache) {
      return this.coordinatesCache;
    }
    const response = await fetch('/geo/br-cities.json');
    if (!response.ok) {
      throw new Error('geo-data');
    }
    const data = (await response.json()) as CityCoordinate[];
    this.coordinatesCache = Array.isArray(data) ? data : [];
    return this.coordinatesCache;
  }

  private coordinatesCache: CityCoordinate[] | null = null;

  private getCurrentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 5 * 60 * 1000,
      });
    });
  }

  private geolocationErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message === 'geo-data') {
      return 'Não foi possível carregar a base de cidades para localização.';
    }
    if (typeof error === 'object' && error !== null && 'code' in error) {
      const code = (error as { code?: number }).code;
      if (code === 1) {
        return 'Permissão de localização negada. Selecione estado e cidade manualmente.';
      }
      if (code === 2) {
        return 'Sua localização não está disponível no momento.';
      }
      if (code === 3) {
        return 'Tempo esgotado ao tentar localizar você. Tente novamente.';
      }
    }
    return 'Não foi possível obter sua localização. Selecione estado e cidade manualmente.';
  }
}
