import { findNearestCity, haversineKm } from './geo.utils';

describe('geo.utils', () => {
  it('calcula distância aproximada em km (haversine)', () => {
    // São Paulo (Sé) → Rio de Janeiro (Centro) ~ 357 km.
    const distance = haversineKm(-23.5505, -46.6333, -22.9068, -43.1729);
    expect(distance).toBeGreaterThan(340);
    expect(distance).toBeLessThan(380);
    expect(haversineKm(-23.55, -46.63, -23.55, -46.63)).toBe(0);
  });

  it('encontra a cidade mais próxima e ignora coordenadas inválidas', () => {
    const cities = [
      { id: '1', name: 'São Paulo', uf: 'SP', lat: -23.5505, lng: -46.6333 },
      { id: '2', name: 'Campinas', uf: 'SP', lat: -22.9056, lng: -47.0608 },
      { id: '3', name: 'Inválida', uf: 'SP', lat: Number.NaN, lng: -46 },
    ];
    const nearest = findNearestCity(cities, -22.9, -47.05);
    expect(nearest?.city.id).toBe('2');
    expect(nearest?.distanceKm).toBeLessThan(10);

    expect(findNearestCity(cities, Number.NaN, -46)).toBeNull();
    expect(findNearestCity([], -23, -46)).toBeNull();
  });
});
