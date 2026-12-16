import { Ticket } from '../interfaces/price.interface';
import {
  classifyTicket,
  normalizeText,
  parsePrice,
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
});
