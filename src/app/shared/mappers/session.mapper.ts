import { DiaDaSemana } from '../interfaces/diadasemana.interface';
import { Room } from '../interfaces/room.interface';
import { Session } from '../interfaces/session.interface';
import { SessionDayView, SessionViewModel } from '../interfaces/sessionsPayload.interface';
import { Theater } from '../interfaces/theater.interface';
import {
  composeTheaterAddress,
  languageKindFromLabel,
  normalizeText,
  parsePrice,
  uniqueStrings,
} from '../utils/ingresso.utils';

export interface MappedSessions {
  days: SessionDayView[];
  sessions: SessionViewModel[];
}

export function mapSessions(days: DiaDaSemana[] | null | undefined): MappedSessions {
  const dayViews: SessionDayView[] = [];
  const sessions: SessionViewModel[] = [];
  const seenSessions = new Set<string>();

  for (const day of days ?? []) {
    const dateKey = day.date ?? day.dateFormatted ?? '';

    dayViews.push({
      key: dateKey,
      dateFormatted: day.dateFormatted ?? '',
      dayOfWeek: day.dayOfWeek ?? '',
      isToday: day.isToday === true,
    });

    for (const theater of day.theaters ?? []) {
      for (const room of theater.rooms ?? []) {
        for (const session of room.sessions ?? []) {
          if (!session.id || seenSessions.has(session.id)) {
            continue;
          }
          seenSessions.add(session.id);
          sessions.push(mapSession(day, theater, room, session));
        }
      }
    }
  }

  dayViews.sort((a, b) => a.key.localeCompare(b.key));

  return { days: dayViews, sessions };
}

function mapSession(
  day: DiaDaSemana,
  theater: Theater,
  room: Room,
  session: Session
): SessionViewModel {
  const displayTypes = (session.types ?? []).filter((type) => type.display !== false);
  const typeLabels = displayTypes.map((type) => {
    const name = type.name?.trim() ?? '';
    const alias = type.alias?.trim() ?? '';
    return normalizeText(name) === 'normal' && alias ? alias : name || alias;
  });

  // `session.type` repete os mesmos rótulos; só usamos como fallback quando
  // a API não envia a lista detalhada de tipos.
  const fallbackLabels =
    (session.types?.length ?? 0) > 0
      ? []
      : (session.type ?? []).map((type) => type?.trim() ?? '');
  const types = uniqueStrings([...typeLabels, ...fallbackLabels]);

  const language = types.find((type) => {
    const normalized = normalizeText(type);
    return normalized.includes('dubl') || normalized.includes('leg');
  }) ?? null;

  const date = session.date;
  const realDate = session.realDate;
  const localDay = date?.localDate?.slice(0, 10);
  const realDay = realDate?.localDate?.slice(0, 10);
  const isMidnight =
    !!session.midnightMessage ||
    (!!localDay && !!realDay && localDay !== realDay);

  const theaterId = theater.id ?? theater.name ?? '';
  const theaterName = theater.name?.trim() || 'Cinema não informado';
  const enabled = session.enabled !== false;
  const theaterAddress = composeTheaterAddress({
    address: theater.address,
    number: theater.number,
    addressComplement: theater.addressComplement,
    neighborhood: theater.neighborhood,
    cityName: theater.cityName,
    uf: theater.uf,
  });
  const lat = theater.geolocation?.lat;
  const lng = theater.geolocation?.lng;

  const defaultSector = session.defaultSector ?? null;

  return {
    id: session.id,
    sectionId: defaultSector,
    theaterId,
    theaterName,
    theaterAddress,
    theaterSiteUrl: theater.siteURL?.trim() || null,
    theaterLat: typeof lat === 'number' && Number.isFinite(lat) ? lat : null,
    theaterLng: typeof lng === 'number' && Number.isFinite(lng) ? lng : null,
    room: room.name?.trim() ?? '',
    dateKey: day.date ?? date?.localDate?.slice(0, 10) ?? '',
    dateFormatted: day.dateFormatted ?? date?.dayAndMonth ?? '',
    dayOfWeek: day.dayOfWeek ?? date?.dayOfWeek ?? '',
    isToday: day.isToday === true || date?.isToday === true,
    time: date?.hour ?? session.time ?? '',
    enabled,
    blockMessage: session.blockMessage?.trim() ?? '',
    buyUrl: enabled
      ? session.siteURL ?? session.appCheckoutUrl ?? session.nationalSiteURL ?? null
      : null,
    types,
    language,
    languageKind: languageKindFromLabel(language),
    isMidnight,
    midnightMessage: session.midnightMessage?.trim() ?? '',
    priceHint: parsePrice(session.price),
    fullPrice: null,
    halfPrice: null,
    fromPrice: null,
    priceKind: 'indisponivel',
    priceLoaded: false,
    priceStatus: enabled && !defaultSector ? 'unavailable' : 'idle',
    priceFetchedAt: null,
  };
}
