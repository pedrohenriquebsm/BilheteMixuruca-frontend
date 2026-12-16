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
  });
});
