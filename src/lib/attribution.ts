/**
 * c126 — атрибуция заявок (UTM / yclid / gclid / fbclid / referrer).
 *
 * ЗАЧЕМ: реклама приводит визиты, но в заявке не было видно, ИЗ КАКОГО
 * объявления/кампании пришёл клиент. Теперь первый и последний рекламный
 * контакт хранятся в localStorage (90 дней, без PII) и уезжают вместе с
 * заявкой в /api/lead.php → leads.json, письмо владельцу и Telegram.
 *
 * ПРАВИЛА:
 *  - first touch — самый первый визит с рекламными метками (или первый
 *    визит вообще, если меток не было: тогда источник = referrer/прямой);
 *  - last touch — последний визит С рекламными метками (органические
 *    заходы его не перетирают — иначе «последний клик» терялся бы);
 *  - TTL 90 дней; старше — сбрасываем (новая атрибуция);
 *  - referrer храним только hostname (query чужого сайта может содержать
 *    персональные данные — они нам не нужны);
 *  - все значения обрезаются до 200 символов, управляющие символы
 *    вырезаются; на сервере — повторная валидация.
 *
 * Контракт с бэкендом: { first: Touch, last: Touch } — объект ≤ 4 КБ,
 * кладётся в тело POST рядом с payload (см. src/lib/submit-lead.ts).
 */

export type AttributionTouch = {
  /** UNIX-мс момента касания. */
  ts: number;
  /** Путь страницы входа (без query — там могут быть чужие параметры). */
  landing: string;
  /** Hostname внешнего источника (пусто = прямой заход). */
  referrer: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  yclid?: string;
  gclid?: string;
  fbclid?: string;
};

export type Attribution = {
  first: AttributionTouch;
  last: AttributionTouch;
};

const STORAGE_KEY = "catering-attribution";
const TTL_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_LEN = 200;

type Stored = Attribution & { savedAt: number };

const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const;

const CLICK_KEYS = ["yclid", "gclid", "fbclid"] as const;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

/** Обрезка + удаление управляющих символов (защита JSON/уведомлений). */
function clean(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!v) return undefined;
  return v.slice(0, MAX_LEN);
}

/** Внешний referrer → только hostname (без пути/query). */
function referrerHost(): string {
  if (!isBrowser() || !document.referrer) return "";
  try {
    const u = new URL(document.referrer);
    if (u.origin === window.location.origin) return "";
    return clean(u.hostname) ?? "";
  } catch {
    return "";
  }
}

function readStored(): Stored | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    if (typeof data !== "object" || data === null) return null;
    const s = data as Stored;
    if (
      typeof s.savedAt !== "number" ||
      typeof s.first !== "object" ||
      s.first === null ||
      typeof s.last !== "object" ||
      s.last === null
    ) {
      return null;
    }
    if (Date.now() - s.savedAt > TTL_MS) return null;
    return s;
  } catch {
    return null;
  }
}

function writeStored(attribution: Attribution): void {
  if (!isBrowser()) return;
  try {
    const payload: Stored = { ...attribution, savedAt: Date.now() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* приватный режим/квота — атрибуция не критична для работы сайта */
  }
}

/** Текущий визит: метки из URL + referrer + landing. */
function touchFromLocation(): AttributionTouch {
  const touch: AttributionTouch = {
    ts: Date.now(),
    landing: clean(window.location.pathname) ?? "/",
    referrer: referrerHost(),
  };
  const params = new URLSearchParams(window.location.search);
  for (const key of UTM_KEYS) {
    const v = clean(params.get(key));
    if (v) touch[key] = v;
  }
  for (const key of CLICK_KEYS) {
    const v = clean(params.get(key));
    if (v) touch[key] = v;
  }
  return touch;
}

/** Есть ли в касании рекламные метки (utm_* или click-id). */
function hasAdMarkers(t: AttributionTouch): boolean {
  return (
    UTM_KEYS.some((k) => !!t[k]) || CLICK_KEYS.some((k) => !!t[k])
  );
}

/**
 * Зафиксировать текущий визит. Вызывается на монте публичных страниц и
 * перед отправкой заявки. Возвращает актуальную атрибуцию или null
 * (localStorage недоступен).
 */
export function captureAttribution(): Attribution | null {
  if (!isBrowser()) return null;
  const current = touchFromLocation();
  const stored = readStored();

  if (!stored) {
    /* Первый визит: даже без меток сохраняем органический вход —
     * в заявке будет видно landing/referrer. */
    const attribution: Attribution = { first: current, last: current };
    writeStored(attribution);
    return attribution;
  }

  if (hasAdMarkers(current)) {
    const attribution: Attribution = {
      first: stored.first,
      last: current,
    };
    writeStored(attribution);
    return attribution;
  }

  /* Органический/прямой заход: last рекламного касания не перетираем. */
  return { first: stored.first, last: stored.last };
}

/**
 * Атрибуция для заявки: без побочных эффектов записи, но с фиксацией
 * текущего визита (если он рекламный). null — если данных нет.
 */
export function getAttribution(): Attribution | null {
  if (!isBrowser()) return null;
  const stored = readStored();
  if (!stored) return captureAttribution();
  if (hasAdMarkers(touchFromLocation())) return captureAttribution();
  return { first: stored.first, last: stored.last };
}

/** Для админки/отладки: очистить сохранённую атрибуцию. */
export function clearAttribution(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}
