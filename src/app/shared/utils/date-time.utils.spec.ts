import {
  addMinutesToWallDateTime,
  formatDateKeyBr,
  getZonedDateKey,
  getZonedParts,
  isSessionInFuture,
  toCompactDateTime,
  zonedDateTimeToUtc,
} from './date-time.utils';

describe('date-time.utils', () => {
  it('converte data/hora local para UTC em fusos brasileiros', () => {
    expect(
      zonedDateTimeToUtc('2026-12-27', '18:00', 'America/Sao_Paulo')?.toISOString()
    ).toBe('2026-12-27T21:00:00.000Z');
    expect(
      zonedDateTimeToUtc('2026-12-27', '18:00', 'America/Fortaleza')?.toISOString()
    ).toBe('2026-12-27T21:00:00.000Z');
    expect(
      zonedDateTimeToUtc('2026-12-27', '18:00', 'America/Manaus')?.toISOString()
    ).toBe('2026-12-27T22:00:00.000Z');
    expect(
      zonedDateTimeToUtc('2026-12-27', '18:00', 'America/Rio_Branco')?.toISOString()
    ).toBe('2026-12-27T23:00:00.000Z');
  });

  it('retorna null para data ou horário inválidos', () => {
    expect(zonedDateTimeToUtc('27/12/2026', '18:00')).toBeNull();
    expect(zonedDateTimeToUtc('2026-12-27', '25:00')).toBeNull();
    expect(zonedDateTimeToUtc('2026-12-27', '')).toBeNull();
  });

  it('calcula o dia local no fuso', () => {
    const instant = new Date('2026-12-28T01:30:00.000Z');
    expect(getZonedDateKey(instant, 'America/Sao_Paulo')).toBe('2026-12-27');
    expect(getZonedDateKey(instant, 'UTC')).toBe('2026-12-28');
    const parts = getZonedParts(instant, 'America/Manaus');
    expect([parts.year, parts.month, parts.day, parts.hour, parts.minute]).toEqual([
      2026, 12, 27, 21, 30,
    ]);
  });

  it('compara sessão com agora considerando o fuso', () => {
    const now = new Date('2026-12-27T20:59:00.000Z'); // 17:59 em SP
    expect(isSessionInFuture('2026-12-27', '18:00', 'America/Sao_Paulo', now)).toBeTrue();
    expect(isSessionInFuture('2026-12-27', '16:00', 'America/Sao_Paulo', now)).toBeFalse();
    // 18:00 em Manaus é 22:00Z, ainda no futuro.
    expect(isSessionInFuture('2026-12-27', '18:00', 'America/Manaus', now)).toBeTrue();
    // Data inválida não esconde a sessão por engano.
    expect(isSessionInFuture('data-invalida', '18:00', 'America/Sao_Paulo', now)).toBeTrue();
  });

  it('soma minutos e formata compacto virando o dia corretamente', () => {
    expect(addMinutesToWallDateTime('2026-12-27', '23:30', 90)).toEqual({
      dateKey: '2026-12-28',
      time: '01:00',
    });
    expect(addMinutesToWallDateTime('2026-12-27', '18:00', 165)).toEqual({
      dateKey: '2026-12-27',
      time: '20:45',
    });
    expect(toCompactDateTime('2026-12-27', '18:05')).toBe('20261227T180500');
    expect(toCompactDateTime('2026-12-27', '1:5')).toBeNull();
    expect(formatDateKeyBr('2026-12-27')).toBe('27/12/2026');
    expect(formatDateKeyBr('27/12/2026')).toBe('27/12/2026');
  });
});
