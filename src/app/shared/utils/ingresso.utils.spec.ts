import { Ticket } from '../interfaces/price.interface';
import {
  buildMapsUrl,
  classifyTicket,
  composeTheaterAddress,
  formatContentRating,
  formatDurationMinutes,
  getMinSessionPrice,
  isLanguageLabel,
  isTimeFilterActive,
  languageKindFromLabel,
  languageKindLabel,
  matchesTimeFilter,
  normalizeText,
  parsePrice,
  parseTimeToMinutes,
  pickImageUrl,
  selectTicketPrices,
  uniqueStrings,
} from './ingresso.utils';

function ticket(overrides: Partial<Ticket>): Ticket {
  return {
    id: '1',
    name: 'Inteira',
    price: 46,
    service: 6.44,
    total: 52.44,
    groupName: 'Inteira',
    ...overrides,
  };
}

describe('ingresso.utils', () => {
  it('normaliza texto sem acentos e caixa', () => {
    expect(normalizeText('  Meia-Entrada  ')).toBe('meia-entrada');
  });

  it('ignora preços inválidos', () => {
    expect(parsePrice(0)).toBeNull();
    expect(parsePrice(-1)).toBeNull();
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice('19.9')).toBe(19.9);
  });

  it('classifica Inteira e Meia', () => {
    expect(classifyTicket(ticket({}))).toBe('full');
    expect(
      classifyTicket(
        ticket({
          id: '3272',
          name: 'UNIQUE DESC R$1 - Lei de Meia-Entrada',
          groupName: 'Promocional',
          validation: { typeKey: 'UciUnique' },
        })
      )
    ).toBe('half');
  });

  it('usa price (sem taxa) e não total', () => {
    const prices = selectTicketPrices({
      default: [
        ticket({ id: '1', name: 'Inteira', price: 46, total: 52.44 }),
        ticket({
          id: '2',
          name: 'Meia',
          price: 23,
          total: 29.44,
          groupName: 'Meia',
        }),
        ticket({ id: '9', name: 'Voucher', price: 0, total: 0, groupName: null }),
      ],
    });

    expect(prices.fullPrice).toBe(46);
    expect(prices.halfPrice).toBe(23);
    expect(prices.fromPrice).toBe(46);
    expect(prices.priceKind).toBe('inteira');
  });

  it('escolhe o menor preço de cada categoria', () => {
    const prices = selectTicketPrices([
      ticket({ id: '1', name: 'Inteira', price: 50 }),
      ticket({ id: '3', name: 'Inteira Promocional', price: 40 }),
      ticket({ id: '4', name: 'Meia', price: 25, groupName: 'Meia' }),
      ticket({ id: '5', name: 'Meia Estudante', price: 20, groupName: 'Meia' }),
    ]);

    expect(prices.fullPrice).toBe(40);
    expect(prices.halfPrice).toBe(20);
  });

  it('usa promocional como meia apenas quando muito mais barato', () => {
    const prices = selectTicketPrices([
      ticket({ id: '1', name: 'Inteira', price: 40 }),
      ticket({ id: '7', name: 'Ingresso Promocional', price: 20, groupName: null }),
    ]);

    expect(prices.fullPrice).toBe(40);
    expect(prices.halfPrice).toBe(20);
  });

  it('marca promocional quando não existe inteira', () => {
    const prices = selectTicketPrices([
      ticket({ id: '7', name: 'Ingresso Promocional', price: 20, groupName: null }),
    ]);

    expect(prices.fullPrice).toBeNull();
    expect(prices.fromPrice).toBe(20);
    expect(prices.priceKind).toBe('promocional');
  });

  it('retorna indisponível sem tickets válidos', () => {
    const prices = selectTicketPrices({ default: [] });

    expect(prices.fullPrice).toBeNull();
    expect(prices.halfPrice).toBeNull();
    expect(prices.priceKind).toBe('indisponivel');
  });

  it('escolhe imagem com fallback', () => {
    expect(
      pickImageUrl([
        { type: 'PosterHorizontal', url: 'h.jpg' },
        { type: 'PosterPortrait', url: 'p.jpg' },
      ])
    ).toBe('p.jpg');

    expect(pickImageUrl([{ type: 'Other', url: 'x.jpg' }])).toBe('x.jpg');
    expect(pickImageUrl([])).toBeNull();
    expect(pickImageUrl(null)).toBeNull();
  });

  it('remove strings vazias e duplicadas', () => {
    expect(uniqueStrings(['Dublado', ' dublado ', '', null, '3D'])).toEqual([
      'Dublado',
      '3D',
    ]);
  });

  it('converte horário em minutos', () => {
    expect(parseTimeToMinutes('14:30')).toBe(14 * 60 + 30);
    expect(parseTimeToMinutes('9:05')).toBe(9 * 60 + 5);
    expect(parseTimeToMinutes('14:30:00')).toBe(14 * 60 + 30);
    expect(parseTimeToMinutes('')).toBeNull();
    expect(parseTimeToMinutes('25:00')).toBeNull();
  });

  it('aplica filtro de horário nos modos suportados', () => {
    expect(matchesTimeFilter('18:00', 'none', '')).toBe(true);
    expect(matchesTimeFilter('18:00', 'from', '17:00')).toBe(true);
    expect(matchesTimeFilter('16:00', 'from', '17:00')).toBe(false);
    expect(matchesTimeFilter('16:59', 'before', '17:00')).toBe(true);
    expect(matchesTimeFilter('17:00', 'before', '17:00')).toBe(false);
    expect(matchesTimeFilter('17:00', 'exact', '17:00')).toBe(true);
    expect(matchesTimeFilter('17:01', 'exact', '17:00')).toBe(false);
    expect(matchesTimeFilter('15:30', 'between', '14:00', '16:00')).toBe(true);
    expect(matchesTimeFilter('13:00', 'between', '14:00', '16:00')).toBe(false);
    expect(matchesTimeFilter('15:00', 'between', '16:00', '14:00')).toBe(true);
  });

  it('considera filtro de horário ativo só quando completo', () => {
    expect(isTimeFilterActive('none', '')).toBe(false);
    expect(isTimeFilterActive('from', '')).toBe(false);
    expect(isTimeFilterActive('from', '18:00')).toBe(true);
    expect(isTimeFilterActive('between', '18:00', '')).toBe(false);
    expect(isTimeFilterActive('between', '18:00', '20:00')).toBe(true);
  });

  it('formata classificação etária e duração', () => {
    expect(formatContentRating('L')).toBe('Livre');
    expect(formatContentRating('A12')).toBe('12 anos');
    expect(formatContentRating('14')).toBe('14 anos');
    expect(formatContentRating('14 anos')).toBe('14 anos');
    expect(formatContentRating('')).toBeNull();

    expect(formatDurationMinutes('165')).toBe('2h 45min');
    expect(formatDurationMinutes('120')).toBe('2h');
    expect(formatDurationMinutes('45')).toBe('45min');
    expect(formatDurationMinutes('2h 10min')).toBe('2h 10min');
    expect(formatDurationMinutes(null)).toBeNull();
  });

  it('identifica e rotula idioma', () => {
    expect(languageKindFromLabel('Dublado')).toBe('dublado');
    expect(languageKindFromLabel('LEGENDADO')).toBe('legendado');
    expect(languageKindFromLabel('Original')).toBe('original');
    expect(languageKindFromLabel('3D')).toBeNull();
    expect(isLanguageLabel('Dublado')).toBeTrue();
    expect(isLanguageLabel('IMAX')).toBeFalse();
    expect(languageKindLabel('legendado')).toBe('Legendado');
  });

  it('compõe endereço do cinema e URL de mapa', () => {
    const address = composeTheaterAddress({
      address: 'Av. Paulista',
      number: '1000',
      addressComplement: 'Piso 2',
      neighborhood: 'Bela Vista',
      cityName: 'São Paulo',
      uf: 'SP',
    });
    expect(address).toBe('Av. Paulista, 1000 - Piso 2 - Bela Vista - São Paulo/SP');
    expect(composeTheaterAddress({ address: '  ', cityName: 'Rio', uf: 'RJ' })).toBe(
      'Rio/RJ'
    );

    expect(buildMapsUrl('Av. Paulista, 1000')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Av.%20Paulista%2C%201000'
    );
    expect(buildMapsUrl('   ')).toBeNull();
  });

  it('escolhe o menor preço exibível sem usar priceHint', () => {
    expect(getMinSessionPrice({ fullPrice: 40, fromPrice: 35 })).toBe(40);
    expect(getMinSessionPrice({ fullPrice: null, fromPrice: 35 })).toBe(35);
    expect(getMinSessionPrice({ fullPrice: null, fromPrice: null })).toBeNull();
  });
});
