import { DiaDaSemana } from '../interfaces/diadasemana.interface';
import { mapSessions } from './session.mapper';

const days: DiaDaSemana[] = [
  {
    date: '2026-12-16',
    dateFormatted: '16/12',
    dayOfWeek: 'quarta-feira',
    isToday: true,
    theaters: [
      {
        id: '678',
        name: 'UCI Santana',
        rooms: [
          {
            name: 'Sala 6',
            sessions: [
              {
                id: 's1',
                price: 57,
                defaultSector: '5164276',
                siteURL: 'https://checkout.ingresso.com/?sessionId=s1',
                enabled: true,
                types: [
                  { name: 'Normal', alias: '2D', display: false },
                  { name: 'Legendado', alias: 'LEG', display: true },
                ],
                type: ['Normal', 'Legendado'],
                date: {
                  localDate: '2026-12-16T20:00:00-03:00',
                  dayOfWeek: 'quarta-feira',
                  dayAndMonth: '16/12',
                  hour: '20:00',
                  isToday: true,
                },
              },
              {
                id: 's2',
                price: 57,
                defaultSector: '1',
                enabled: false,
                blockMessage: 'Sessão esgotada!',
                date: {
                  localDate: '2026-12-16T00:25:00-03:00',
                  hour: '00:25',
                  dayOfWeek: 'quarta-feira',
                  dayAndMonth: '16/12',
                },
                realDate: {
                  localDate: '2026-12-17T00:25:00-03:00',
                  hour: '00:25',
                  dayOfWeek: 'quinta-feira',
                  dayAndMonth: '17/12',
                },
                midnightMessage: 'Sessão de madrugada',
              },
            ],
          },
        ],
      },
    ],
  },
];

describe('mapSessions', () => {
  it('mapeia dias e sessões', () => {
    const mapped = mapSessions(days);

    expect(mapped.days.length).toBe(1);
    expect(mapped.days[0].isToday).toBeTrue();
    expect(mapped.sessions.length).toBe(2);
  });

  it('normaliza tipos sem repetir "Normal"', () => {
    const [session] = mapSessions(days).sessions;

    expect(session.types).toEqual(['Legendado']);
    expect(session.language).toBe('Legendado');
  });

  it('mantém sessão esgotada desabilitada', () => {
    const session = mapSessions(days).sessions.find((item) => item.id === 's2');

    expect(session?.enabled).toBeFalse();
    expect(session?.buyUrl).toBeNull();
    expect(session?.blockMessage).toBe('Sessão esgotada!');
  });

  it('detecta sessão de madrugada pelo realDate', () => {
    const session = mapSessions(days).sessions.find((item) => item.id === 's2');

    expect(session?.isMidnight).toBeTrue();
    expect(session?.midnightMessage).toBe('Sessão de madrugada');
  });

  it('usa price apenas como heurística', () => {
    const session = mapSessions(days).sessions.find((item) => item.id === 's1');

    expect(session?.priceHint).toBe(57);
    expect(session?.fullPrice).toBeNull();
    expect(session?.priceLoaded).toBeFalse();
    expect(session?.priceStatus).toBe('idle');
  });

  it('mapeia idioma, endereço, geolocalização e site do cinema', () => {
    const dayWithTheater: DiaDaSemana[] = [
      {
        date: '2026-12-27',
        dateFormatted: '27/12',
        dayOfWeek: 'domingo',
        isToday: false,
        theaters: [
          {
            id: '100',
            name: 'Cinema Central',
            siteURL: 'https://cinema.example',
            address: 'Rua A',
            number: '10',
            addressComplement: 'Loja 2',
            neighborhood: 'Centro',
            cityName: 'São Paulo',
            uf: 'SP',
            geolocation: { lat: -23.5, lng: -46.6 },
            rooms: [
              {
                name: 'Sala 1',
                sessions: [
                  {
                    id: 's10',
                    defaultSector: 'sec',
                    siteURL: 'https://checkout.example/s10',
                    enabled: true,
                    types: [{ name: 'Legendado', alias: 'LEG', display: true }],
                    date: {
                      localDate: '2026-12-27T18:00:00-03:00',
                      hour: '18:00',
                      dayOfWeek: 'domingo',
                      dayAndMonth: '27/12',
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    const [session] = mapSessions(dayWithTheater).sessions;
    expect(session.theaterAddress).toBe('Rua A, 10 - Loja 2 - Centro - São Paulo/SP');
    expect(session.theaterSiteUrl).toBe('https://cinema.example');
    expect(session.theaterLat).toBe(-23.5);
    expect(session.theaterLng).toBe(-46.6);
    expect(session.language).toBe('Legendado');
    expect(session.languageKind).toBe('legendado');
    expect(session.room).toBe('Sala 1');
    expect(session.buyUrl).toBe('https://checkout.example/s10');
    expect(session.sectionId).toBe('sec');
  });

  it('marca preço indisponível quando a sessão não tem setor', () => {
    const noSector: DiaDaSemana[] = [
      {
        date: '2026-12-27',
        dateFormatted: '27/12',
        dayOfWeek: 'domingo',
        theaters: [
          {
            id: '1',
            name: 'Cinema',
            rooms: [
              {
                name: 'Sala 1',
                sessions: [
                  {
                    id: 's20',
                    defaultSector: null,
                    enabled: true,
                    date: {
                      localDate: '2026-12-27T19:00:00-03:00',
                      hour: '19:00',
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ];

    const [session] = mapSessions(noSector).sessions;
    expect(session.sectionId).toBeNull();
    expect(session.priceStatus).toBe('unavailable');
  });
});
