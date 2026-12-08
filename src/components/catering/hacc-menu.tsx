"use client";

/**
 * HaccMenu — «Каталог меню» (Cycle 58: полный редизайн блока меню)
 * ---------------------------------------------------------------------------
 * Задача: блок «Меню» в том же дизайн-языке, что и блок «Услуги»
 * (hacc-services, gammacatering.com-механика): тот же горизонтальный
 * аккордеон-«корешки», те же пастельные тинты, Marck Script-заголовки,
 * магнитная CTA, ambient-подсветка секции.
 *
 * Один рэк каталогов (Фуршет → Барбекю). Открытая панель:
 *
 *   ┌ tag ───────── Marck Script title ───────── цена ┐
 *   │ фото пакета          │ Базовый / Стандарт / Премиум │
 *   │ (Ken Burns +         │ список блюд гамма-строками   │
 *   │  параллакс мыши)     │ (волосяные линейки, вес)     │
 *   │                      │ «включено» с галочками от    │
 *   │                      │ руки (gamma service-grid)    │
 *   └ hook ────────────────────────── магнитная CTA ┘
 *
 * gamma mechanics (как в hacc-services):
 *  - flex-basis = ширина закрытого корешка, flex-grow 0→1 открывает
 *    (620ms easeInOutSine)
 *  - открытая панель: JS-измеренная ФИКСИРОВАННАЯ px-ширина — ноль
 *    reflow посреди анимации; .is-resizing guard на resize
 *  - full-bleed рэк (edge-to-edge), эксклюзивность: одна панель открыта
 *  - hover-intent открытие (380ms, fine pointer), APG-аккордеон a11y,
 *    inert на закрытых панелях, мобильный toggle-close + scrollIntoView
 *
 * Что перенесено из блоков услуг как есть: entrance-каскад корешков,
 * script-title settle (−6°), весенний параллакс фото, магнитная CTA,
 * ambient tint wash секции, prefers-reduced-motion / print / forced-colors.
 *
 * Что отличает меню от услуг (осознанно):
 *  - БЕЗ автоплея: меню — поверхность ЧТЕНИЯ, ротация категорий каждые
 *    6.5s сбивала бы читающего (WCAG 2.2.2 и просто честность).
 *  - БЕЗ номеров на корешках (заповедь 4: юзер дважды спрашивал «зачем»).
 *  - Пакеты (Базовый/Стандарт/Премиум) — табы, не аккордеон: гамма
 *    показывает ОДНУ вещь за раз; фото панели следует за выбранным пакетом.
 *  - Список блюд — донорский паттерн gamma `.service-section__list`:
 *    одноколоночные строки с волосяной линейкой, без карточек и точек.
 *  - Скачивание PDF всего каталога — одна ссылка в шапке секции
 *    (generateMenuPdf("all")), а не дублирующие кнопки в каждой панели.
 *
 * Умершие элементы старого блока (и почему):
 *  - тёмный hero «фирменные блюда» — дублировал панели и стоящий выше
 *    GammaMarquee; еда теперь в больших полотнах внутри панелей;
 *  - эвристические фильтры «веган/глютен/халяль» (угадывание по названию
 *    блюда = вранье; премиум-модель: состав обсуждается с менеджером);
 *  - раскрытие пакетов аккордеоном (заменено табами).
 */

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Download,
  MousePointer2,
  Plus,
} from "lucide-react";

import { SmartImage } from "@/components/media/smart-image";
import { Magnetic } from "@/components/motion/magnetic";
import { ScrambleText } from "@/components/motion/scramble-text";
import { SplitTextReveal } from "@/components/motion/split-text-reveal";
import { MENU_TYPES, formatRUB, type MenuType } from "@/lib/pricing";
import { GOALS, trackGoal } from "@/lib/analytics";
import { landOnFormatAnchor } from "@/lib/format-anchor";
import "./hacc-menu.css";

/* ------------------------------------------------------------------ config */

const EASE = [0.22, 1, 0.36, 1] as const;
/** Baymard: hover-intent delay — раскрытие при «проживании» на корешке. */
const HOVER_INTENT_MS = 380;
const DESKTOP_MQ = "(min-width: 1024px)";

/** c108: blur-placeholder = тинт категории. Фото тарифов (конвейер
 *  research/c107-c108) красит фон в ТОЧНЫЙ тинт панели — placeholder
 *  того же цвета делает загрузку бесшовной: панель → фото проявляется
 *  без вспышки чужого цвета. Грабля c107: здесь был невалидный 7-симв.
 *  hex #F5F5EE2 — SVG fill падал в ЧЁРНЫЙ (жалоба владельца: «на телефоне
 *  сначала чёрный квадрат, потом фотка»). */
function tintBlurDataUrl(tint: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="${tint}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/* ----------------------------------------------------------------- content */

interface MenuCat extends MenuType {
  /** Пастельный тинт панели — из палитры блока услуг (визуальная связь). */
  tint: string;
  ctaLabel: string;
  ctaHref: string;
  /** «за гостя» / «за человека» / «за порцию» — подпись под ценой. */
  priceLabel: string;
  /** Сниматель возражения одной строкой под хуком (симуляции клиентов C59). */
  hookNote?: string;
  /** W2-FIX: капс-лейбл для data-cursor корешка (1–2 слова, капсом
      в бейдже курсора — см. cursor.tsx: label/preview). */
  cursorLabel: string;
}

/**
 * Мета по каждому каталогу. Тинты взяты из палитры hacc-services —
 * категория меню наследует цвет «своего» формата услуг (фуршет = фуршет).
 */
const META: Record<
  string,
  {
    tint: string;
    ctaLabel: string;
    ctaHref: string;
    priceLabel?: string;
    hookNote?: string;
    cursorLabel: string;
  }
> = {
  buffet: { tint: "#F5EEE2", ctaLabel: "Рассчитать фуршет", ctaHref: "#calculator", cursorLabel: "ФУРШЕТ" },
  banquet: {
    tint: "#F6E0DB",
    ctaLabel: "Рассчитать банкет",
    ctaHref: "#calculator",
    cursorLabel: "БАНКЕТ",
  },
  "snack-box": {
    tint: "#E6EBDF",
    ctaLabel: "Заказать наборы",
    ctaHref: "#calculator",
    priceLabel: "за гостя",
    cursorLabel: "ЗАКУСКИ",
    /* 3-c (владелец): минимальный заказ и срок — под фотографией/списком,
       красным акцентом (паттерн .hmenu__hook-note, как вег-мост C59) */
    hookNote:
      "Минимальный заказ 17 400 ₽. Заказ принимается за 48 часов.",
  },
  "coffee-break": { tint: "#F4DECD", ctaLabel: "Заказать кофе-брейк", ctaHref: "#calculator", cursorLabel: "КОФЕ-БРЕЙК" },
  vegetarian: {
    tint: "#F6E9C9",
    ctaLabel: "Обсудить меню",
    ctaHref: "#contact",
    cursorLabel: "ВЕГЕ МЕНЮ",
    // симуляция C59 (Анастасия/жюри-W3): мостик «вегетарианцы на общем банкете»
    hookNote:
      "Включим вегетарианские позиции и в общий банкет: смешанный состав — это норма.",
  },
  bbq: { tint: "#F3E3E8", ctaLabel: "Рассчитать барбекю", ctaHref: "#calculator", cursorLabel: "БАРБЕКЮ" },
};

const FALLBACK_META = {
  tint: "#F5EEE2",
  ctaLabel: "Обсудить меню",
  ctaHref: "#contact",
  priceLabel: "за гостя",
  cursorLabel: "МЕНЮ",
};

/** Если у пакета нет фото — показываем проверенный фуршетный кадр. */
const FALLBACK_PHOTO = "/media/furshet-1.jpg";

/** Калькулятор читает ?type=… через nuqs (подхватывает history.replaceState).
 *  c84-C: pkg — активная ступень открытой категории (контракт с блоком
 *  расчёта: nuqs-параметр pkg, как type). c86-E: guests больше не пресетим —
 *  ограничений по количеству гостей нет, калькулятор остаётся на своём
 *  дефолте (30), юзер двигает слайдер сам. */
function presetCalculator(typeId: string, pkgIdx?: number) {
  if (typeof window === "undefined") return;
  const pkg =
    pkgIdx !== undefined && pkgIdx >= 0 ? `&pkg=${pkgIdx}` : "";
  window.history.replaceState(
    null,
    "",
    `/?type=${typeId}${pkg}#calculator`,
  );
}

const MENUS: MenuCat[] = MENU_TYPES.map((m) => {
  const meta = META[m.id] ?? FALLBACK_META;
  return { ...m, ...meta, priceLabel: meta.priceLabel ?? "за гостя" };
});

/** Ступень «от» банкетного каталога — для примера бюджета в приписке (из данных). */
const banquetPerGuest =
  MENU_TYPES.find((m) => m.id === "banquet")?.perGuest ?? 4470;

/** 1 блюдо / 2–4 блюда / 5+ блюд — для подписи «Ещё N …» у списка
    и счётчика состава пакета. */
function dishesWord(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "блюдо";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "блюда";
  return "блюд";
}

/* ----------------------------------------------------- hand-drawn check ✎ */

/** SVG-«галочка от руки» — приём из gamma service-section grid. */
function HandCheck() {
  return (
    <svg
      className="hmenu__check"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2.5 8.6c1.5 1.4 2.8 3 3.6 4.4C7.7 9.4 10.4 5 13.9 2.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ------------------------------------------------------------ rack */

function MenuRack({
  cats,
  reduced,
  onOpenChange,
}: {
  cats: MenuCat[];
  reduced: boolean | null;
  /** Открытая категория → секции (для ambient wash). */
  onOpenChange: (i: number | null) => void;
}) {
  const baseId = useId();
  // C62 hydration-safety: entrance variants serialize into SSR HTML — the
  // reduce branch resolves only after mount (direct branch = mismatch:
  // useReducedMotion() is false at SSR, true on reduce-clients' first render).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const reduceSettled = mounted && reduced;

  /* c108 (жалоба владельца «на телефоне фото появляется с опозданием»):
     фоновый прогрев HTTP-кэша ВСЕХ фото тарифов после idle. Фото лёгкие
     (90–160KB webp), старт после load+idle с fetchPriority=low — LCP
     (герой) не конкурирует; к моменту, когда юзер доскроллит до меню
     или переключит таб/панель, фото уже в кэше → lazy <img> отдаётся
     мгновенно, без placeholder-паузы. Это мягкая альтернатива «удлинить
     экран загрузки» — сайт не блокируется, прогрев идёт параллельно. */
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    const warm = () => {
      if (cancelled) return;
      for (const c of cats)
        for (const p of c.packages) {
          if (!p.photo) continue;
          const img = new Image();
          img.fetchPriority = "low";
          img.decoding = "async";
          img.src = p.photo;
        }
    };
    const timer = window.setTimeout(
      () => {
        if (typeof window.requestIdleCallback === "function") {
          window.requestIdleCallback(() => !cancelled && warm(), { timeout: 2500 });
        } else {
          warm();
        }
      },
      900,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mounted, cats]);

  const rackRef = useRef<HTMLDivElement | null>(null);
  // Declare the animation sequence before callbacks/effects that capture it.
  const animSeq = useRef(0);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const spineRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const N = cats.length;

  /** Одна панель открыта (SSR: первая — как в услугах). null = все закрыты. */
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  /** Выбранный пакет на категорию — память не сбрасывается при переключении. */
  const [pkgs, setPkgs] = useState<Record<string, number>>({});

  /** C61 (жалоба клиента): список, раскрытый кнопкой «Ещё N блюд» на
   *  ПОЛНУЮ высоту: рэк отдаёт фиксированную высоту, панель растёт
   *  естественной, чтение идёт скроллом СТРАНИЦЫ — привычным способом;
   *  в конце списка — пилюля «Свернуть список». */
  const [expandedId, setExpandedId] = useState<string | null>(null);

  /* c126: невидимые якоря форматов (#format-furshet, #format-banquet,
   * #format-snack-box, #format-coffee-break, #format-vegetarian,
   * #format-bbq) — внешние ссылки из Яндекс Бизнеса открывают нужную
   * панель. Без hash — внешний вид не меняется. Алиас: furshet → buffet. */
  useEffect(() => {
    const ALIAS: Record<string, string> = { "format-furshet": "buffet" };
    let cancelLanding: (() => void) | null = null;
    const openFromHash = () => {
      /* Любая смена hash отменяет предыдущую посадку: поздний такт не
         имеет права вернуть страницу к старому формату. */
      cancelLanding?.();
      cancelLanding = null;
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash.startsWith("format-")) return;
      const id = ALIAS[hash] ?? hash.slice("format-".length);
      const idx = cats.findIndex((c) => c.id === id);
      if (idx < 0) return;
      setOpenIndex(idx);
      /* Два такта + гвард «юзер сам начал скроллить» — см. lib/format-anchor. */
      cancelLanding = landOnFormatAnchor(() => itemRefs.current[idx]);
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => {
      cancelLanding?.();
      window.removeEventListener("hashchange", openFromHash);
    };
  }, [cats]);

  /* 3-c (жалоба «раздел банкет прыгает при переключении»): таб пакета
     меняет состав списка — ремоунт по key=pkg.name рвёт внутренний
     scrollTop и высоту (раскрытый рэк десктопа / мобильная колонка).
     selectPkg фиксирует геометрию ДО ре-рендера; эффект после коммита
     возвращает позицию скролла и проигрывает плавный переход высоты. */
  const pkgSwitchRef = useRef<{
    catId: string;
    rackH: number;
    panelH: number;
    scrollTop: number;
  } | null>(null);
  /* Зеркало pkgs для selectPkg: клик по уже активному табу не оставляет
     «мёртвый» замер (иначе поздний пресет анимировался бы от него). */
  const pkgsRef = useRef<Record<string, number>>({});

  /** ≥1024px + fine pointer → hover-intent + параллакс разрешены. */
  const [desktopFine, setDesktopFine] = useState(false);

  const openIndexRef = useRef<number | null>(openIndex);
  useEffect(() => {
    openIndexRef.current = openIndex;
  }, [openIndex]);

  /* докладываем секции активную категорию (ambient wash) ------------------ */
  useEffect(() => {
    onOpenChange(openIndex);
  }, [openIndex, onOpenChange]);

  /* media queries ---------------------------------------------------------- */
  useEffect(() => {
    const fine = window.matchMedia("(min-width: 1024px) and (pointer: fine)");
    const update = () => {
      setDesktopFine(fine.matches);
      /* уход с десктопа при раскрытом списке: мгновенный сброс, иначе
         inline-высота рэка (px) ломает мобильную grid-раскладку */
      if (!fine.matches) {
        const rack = rackRef.current;
        if (rack) {
          rack.classList.remove("is-animating");
          rack.classList.remove("is-expanded");
          rack.style.height = "";
        }
        setExpandedId(null);
      }
    };
    update();
    fine.addEventListener("change", update);
    return () => fine.removeEventListener("change", update);
  }, []);

  /* gamma: JS-измерение ширины открытой панели (px, без reflow) ------------ */
  useEffect(() => {
    const rack = rackRef.current;
    if (!rack) return;
    let raf = 0;
    let timer = 0;
    let prevW = -1;

    const measure = () => {
      const cs = getComputedStyle(rack);
      const spine = parseFloat(cs.getPropertyValue("--hmenu-spine")) || 0;
      const spineOpen = parseFloat(cs.getPropertyValue("--hmenu-spine-open")) || 0;
      const gap = parseFloat(cs.getPropertyValue("--hmenu-gap")) || 0;
      const w = rack.clientWidth - (N - 1) * (spine + gap) - spineOpen;
      rack.style.setProperty("--hmenu-panel-w", `${Math.max(w, 0)}px`);
    };

    const onResize = () => {
      if (!window.matchMedia(DESKTOP_MQ).matches) return;
      rack.classList.add("is-resizing");
      measure();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => rack.classList.remove("is-resizing"), 140);
    };

    measure();
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? -1;
      if (w === prevW) return; // высотные (мобильные) события игнорируем
      prevW = w;
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(onResize);
    });
    ro.observe(rack);
    return () => {
      ro.disconnect();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [N]);

  /* open(): единственная точка входа (объявлена ДО hover-intent) ----------- */
  const scrollTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(scrollTimer.current), []);

  /* C60: после КАЖДОГО открытия рэк переверстывается — под неподвижный
     курсор попадает ДРУГОЙ корешок и hover-intent «угоняет» панель
     (на 1024 поймано живьём: 5 кликов подряд дергались обратно).
     700ms тишины после открытия гасят перехват на переверстке */
  const suppressHoverUntil = useRef(0);

  /* c84-C: тариф из навигации — дровер шапки шлёт ?pkg=N (pushState + событие
     "menu:pkg-preset", без перезагрузки) и прямая загрузка /?pkg=N#menu
     (читаем search на монте). Пресет применяется к ОТКРЫТОЙ категории
     (рэк стартует с первой) — с клампом под её набор пакетов; если рэк
     закрыт — сохраняется и применяется при первом открытии категории.
     Ручной клик по табу снимает пресет: юзер взял управление.
     (объявлен ДО open(): open применяет пресет к свежераскрытой категории) */
  const presetPkgRef = useRef<number | null>(null);

  /** Программный скролл страницы: через Lenis, если он жив (гасит колесную
      инерцию), иначе нативно. reduced-motion → мгновенно. Смещение на
      sticky-шапку (~96px) УЖЕ учтено в y вызывающим кодом. 3-c: поднят
      выше open() — схлоп раскрытого рэка при смене категории скроллит
      верх новой панели в кадр (как collapseList). */
  const scrollPageTo = useCallback(
    (y: number) => {
      const target = Math.max(0, y);
      const lenis = (
        window as unknown as {
          __lenis?: { scrollTo: (t: number, o?: object) => void };
        }
      ).__lenis;
      if (lenis?.scrollTo) {
        lenis.scrollTo(target, { duration: 1.1 });
      } else {
        window.scrollTo({
          top: target,
          behavior: reduced ? "auto" : "smooth",
        });
      }
    },
    [reduced],
  );

  /** force=true — явное указание уровня (чип дровера / ?pkg в URL):
   *  перекрывает и ручной выбор таба в ОТКРЫТОЙ категории — это более
   *  свежий интент юзера. force=false (переключение категории в open()):
   *  пресет применяется только если юзер ещё не выбирал таб руками —
   *  ручной выбор в той категории сохраняется. */
  const applyPresetPkg = useCallback(
    (idx: number | null, force = false) => {
      const n = presetPkgRef.current;
      if (n === null || idx === null) return;
      const cat = cats[idx];
      if (!cat || cat.packages.length === 0) return;
      const clamped = Math.max(0, Math.min(n, cat.packages.length - 1));
      setPkgs((prev) =>
        force || prev[cat.id] === undefined
          ? { ...prev, [cat.id]: clamped }
          : prev,
      );
    },
    [cats],
  );

  const open = useCallback(
    (i: number, manual: boolean) => {
      if (i < 0 || i >= N) return;
      suppressHoverUntil.current = Date.now() + 700;
      /* смена категории при раскрытом списке (3-c/C): раньше классы
         снимались мгновенно — раздел прыгал вверх на ~700px. Теперь схлоп
         анимируется measured-переходом (шаблон collapseList: замер →
         is-animating → inline height); ширины корешков перетекают
         параллельно и не конфликтуют — высоту рэка ведёт inline */
      const rack = rackRef.current;
      if (rack && expandedId !== null) {
        setExpandedId(null);
        const seq = ++animSeq.current;
        const finish = () => {
          if (seq !== animSeq.current) return;
          rack.classList.remove("is-animating");
          rack.classList.remove("is-expanded");
          rack.style.height = "";
        };
        if (reduced) {
          finish();
        } else {
          const curH = rack.getBoundingClientRect().height;
          rack.classList.add("is-animating");
          rack.classList.remove("is-expanded");
          const targetH = rack.clientHeight; // clamp компактного рэка
          rack.style.height = `${curH}px`;
          void rack.offsetHeight;
          rack.style.height = `${targetH}px`;
          const onEnd = (ev: TransitionEvent) => {
            if (ev.target !== rack || ev.propertyName !== "height") return;
            finish();
          };
          rack.addEventListener("transitionend", onEnd);
          // страховка: transitionend может не прийти (вкладка в фоне и т.п.)
          window.setTimeout(() => {
            rack.removeEventListener("transitionend", onEnd);
            finish();
          }, 950);
          /* верх рэка — в кадр (sticky-шапка ≈96px): после схлопа читатель
             остаётся у шапки новой панели, а не в пустоте под рэком */
          scrollPageTo(
            rack.getBoundingClientRect().top + window.scrollY - 96,
          );
        }
      }
      if (openIndexRef.current === i) {
        // Мобильный: крестик обещает toggle — закрываем (в услугах так же).
        if (
          typeof window !== "undefined" &&
          !window.matchMedia(DESKTOP_MQ).matches
        ) {
          setOpenIndex(null);
        }
        return;
      }
      setOpenIndex(i);
      /* c84-C: пресет тарифа (из дровера шапки) применяется и к категории,
         открытой ПОСЛЕ клика по чипу, — пока юзер не выбрал таб руками
         (селект в applyPresetPkg не перетирает ручной выбор) */
      applyPresetPkg(i);
      // Мобильный: скроллим к свежераскрытой панели ПОСЛЕ конца анимации.
      if (
        typeof window !== "undefined" &&
        !window.matchMedia(DESKTOP_MQ).matches &&
        !reduced
      ) {
        window.clearTimeout(scrollTimer.current);
        scrollTimer.current = window.setTimeout(() => {
          itemRefs.current[i]?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 600);
      }
    },
    [N, reduced, expandedId, applyPresetPkg, scrollPageTo],
  );

  /* hover-intent (desktop, fine pointer) ----------------------------------- */
  const hoverTimer = useRef(0);
  const onSpineEnter = useCallback(
    (i: number) => {
      if (!desktopFine || reduced) return;
      if (Date.now() < suppressHoverUntil.current) return;
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = window.setTimeout(() => {
        if (i !== openIndexRef.current) open(i, false);
      }, HOVER_INTENT_MS);
    },
    [desktopFine, reduced, open],
  );
  const clearHoverIntent = useCallback(() => {
    window.clearTimeout(hoverTimer.current);
  }, []);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  /* параллакс фото от мыши (spring, как в услугах) -------------------------- */
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const parallaxX = useSpring(px, { stiffness: 140, damping: 22, mass: 0.6 });
  const parallaxY = useSpring(py, { stiffness: 140, damping: 22, mass: 0.6 });

  useEffect(() => {
    if (!desktopFine || reduced) {
      px.set(0);
      py.set(0);
    }
  }, [desktopFine, reduced, px, py]);

  const onRackMouseMove = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (!desktopFine || reduced) return;
      const idx = openIndexRef.current;
      if (idx === null) return;
      const item = itemRefs.current[idx];
      if (!item) return;
      const r = item.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      px.set(Math.max(-0.6, Math.min(0.6, nx)) * 26);
      py.set(Math.max(-0.6, Math.min(0.6, ny)) * 16);
    },
    [desktopFine, reduced, px, py],
  );

  /* клавиатура: стрелки в пределах рэка, Home/End --------------------------- */
  const onRackKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      const idx = Number(
        (e.target as HTMLElement)
          .closest<HTMLElement>("[data-spine-index]")
          ?.dataset.spineIndex ?? -1,
      );
      if (idx < 0) return;
      let target = -1;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
          target = (idx + 1) % N;
          break;
        case "ArrowLeft":
        case "ArrowUp":
          target = (idx - 1 + N) % N;
          break;
        case "Home":
          target = 0;
          break;
        case "End":
          target = N - 1;
          break;
        default:
          return;
      }
      e.preventDefault();
      spineRefs.current[target]?.focus();
    },
    [N],
  );

  /* табы пакетов: role=tablist + стрелки ------------------------------------ */
  const selectPkg = useCallback(
    (catId: string, i: number) => {
      /* 3-c: замер геометрии ДО ре-рендера — отправная высота рэка (B/D),
         высота мобильной панели (D) и внутренний scrollTop списка (A).
         Только на реальную смену (клик по активному табу — no-op) */
      if (pkgsRef.current[catId] !== i) {
        const k = cats.findIndex((c) => c.id === catId);
        const rack = rackRef.current;
        const el = k >= 0 ? listRefs.current[k] : null;
        const panel =
          k >= 0
            ? itemRefs.current[k]?.querySelector<HTMLElement>(".hmenu__open")
            : null;
        if (rack) {
          pkgSwitchRef.current = {
            catId,
            rackH: rack.getBoundingClientRect().height,
            panelH: panel ? panel.getBoundingClientRect().height : 0,
            scrollTop: el ? el.scrollTop : 0,
          };
        }
      }
      setPkgs((prev) => (prev[catId] === i ? prev : { ...prev, [catId]: i }));
    },
    [cats],
  );

  /* c84-C: слушатели пресета тарифа (см. applyPresetPkg выше).
     c84-F1 (критик M1-D4, MINOR): чипы вели на ШАПКУ #menu — табы
     оставались на 270–300px ниже фолда («выбор не видно»). Теперь
     скролл ведёт к ПАНЕЛИ открытой категории (табы в её верхней части);
     если ни одна не открыта — открываем первую (open() сам проскроллит
     на мобиле к свежераскрытой панели). */
  useEffect(() => {
    const onPreset = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return;
      presetPkgRef.current = n;
      const idx = openIndexRef.current;
      if (idx === null) {
        open(0, false);
        return;
      }
      applyPresetPkg(idx, true);
      window.clearTimeout(scrollTimer.current);
      scrollTimer.current = window.setTimeout(() => {
        const item = itemRefs.current[idx];
        if (!item) return;
        /* c84-F2 (дефект оркестратора, замер 390×844 lite-ветка): цель —
           блок деталей с табами (.hmenu__details: label над табами
           + табы + PDF-кнопка), а НЕ весь item. Весь item высок
           (корешок + фото ~200px + список блюд): block:"center" клал
           табы на ~300px ВЫШЕ вьюпорта (scrollY 5974, tabs top −311 —
           юзер не видел применённый пресет — цель чипа убита). Ветка
           срабатывает на ВСЕХ lite-устройствах (нативный скролл без
           Lenis) — ровно та аудитория «экономного режима».
           Двухтактная коррекция (паттерн «пере-якорь» КОНТРАКТ 8 в
           hacc-booking): свежая загрузка → глубокий прыжок → ленивые
           фото/шрифты выше оседают на ~40px ПОСЛЕ вычисления цели —
           первый такт промахивается (замер: 52 вместо 96). Второй такт
           через 720мс: дельта >24px — доводка, иначе ничего (идемпотентно). */
        const target =
          item.querySelector<HTMLElement>(".hmenu__details") ?? item;
        const scrollToDetails = () => {
          const lenis = (
            window as unknown as {
              __lenis?: {
                scrollTo?: (t: Element, o?: object) => void;
                resize?: () => void;
              };
            }
          ).__lenis;
          if (typeof lenis?.scrollTo === "function") {
            /* c84-F2 (замер fresh-load 390×844, Lenis-ветка): после
               дровер-лока (body fixed → документ схлопнут) внутренний
               limit Lenis устаревает до 0 — scrollTo МОЛЧА клампит
               таргет 5584 → 0 === targetScroll → early-return без
               анимации (замер: call был, кадры wST — нет). Тот же фикс,
               что у unlock-restore site-header.tsx: ПЕРЕД scrollTo —
               публичный lenis.resize() (пересчёт геометрии).
               offset: 0 — Lenis сам читает scroll-margin-top цели
               (96px, см. lenis.mjs scrollTo), ручной offset = −96
               считал бы отступ дважды (замер: посадка 148 вместо 96). */
            lenis.resize?.();
            lenis.scrollTo(target, { offset: 0, duration: 0.9 });
          } else {
            target.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        };
        scrollToDetails();
        /* Такт 2: коррекция после оседания layout (грабля c80-подобная:
           цель устаревает — таймер после завершения). c84-F3 (критик C,
           MINOR): гвард «юзер уехал сам» — если за 720мс юзер начал
           скроллить руками (позиция вне ±140px от нашей посадки), доводка
           НЕ дёргает его обратно (паттерн гварда — hacc-booking такт-2). */
        window.setTimeout(() => {
          const delta = target.getBoundingClientRect().top - 96;
          if (Math.abs(delta) > 24 && Math.abs(delta) < 140) scrollToDetails();
        }, 720);
      }, 120);
    };
    window.addEventListener("menu:pkg-preset", onPreset as EventListener);
    return () =>
      window.removeEventListener("menu:pkg-preset", onPreset as EventListener);
  }, [applyPresetPkg, open]);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("pkg");
    if (raw === null) return;
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 0) return;
    presetPkgRef.current = n;
    applyPresetPkg(openIndexRef.current, true);
  }, [applyPresetPkg]);

  /* c84-C: per-tariff PDF — кнопка в панели категории (активный пакет).
     Паттерн FIX-4/W1-D: dynamic import по клику (jspdf+pako не в бандле),
     busy «Готовим PDF…» и честный статус ошибки — как у «Каталог в PDF». */
  const [pkgPdfBusy, setPkgPdfBusy] = useState<string | null>(null);
  const [pkgPdfError, setPkgPdfError] = useState<string | null>(null);

  const downloadPkgPdf = useCallback(
    async (catId: string, pi: number) => {
      const key = `${catId}#${pi}`;
      if (pkgPdfBusy !== null) return;
      setPkgPdfBusy(key);
      setPkgPdfError(null);
      try {
        const { generateMenuPdf } = await import("@/lib/pdf-client");
        await generateMenuPdf(catId, pi);
        /* c126: цель pdf_download — только после успешной генерации. */
        trackGoal(GOALS.PDF_DOWNLOAD, { kind: "pkg", catId, pkg: pi });
      } catch {
        setPkgPdfError(catId);
      } finally {
        setPkgPdfBusy(null);
      }
    },
    [pkgPdfBusy],
  );

  /* M1: fade-индикатор «список продолжается» — живой замер скролла открытой
     панели (перепроверяется при смене пакета/категории и на resize).
     C60 (жалоба клиента): fade+тонкий скроллбар НЕ читаются на десктопе —
     добавлен явный счётчик скрытых блюд (кнопка «Ещё N блюд»),
     пересчитывается live при скролле/resize/смене пакета ------------------- */
  const listRefs = useRef<(HTMLUListElement | null)[]>([]);
  const [scrollable, setScrollable] = useState<Record<string, boolean>>({});
  const [hiddenCount, setHiddenCount] = useState<Record<string, number>>({});

  useEffect(() => {
    if (openIndex === null) return;
    const cat = cats[openIndex];
    const el = listRefs.current[openIndex];
    if (!cat || !el) return;
    let raf = 0;
    const check = () => {
      raf = 0;
      const can = el.scrollHeight > el.clientHeight + 1;
      setScrollable((prev) =>
        prev[cat.id] === can ? prev : { ...prev, [cat.id]: can },
      );
      /* сколько блюд ещё НЕ ПРОЧИТАНО целиком: строка считается скрытой,
         пока её низ ниже нижней кромки списка. Такое правило сходится
         ровно в ноль В МОМЕНТ доскролла до дна (паддинг гарантирует,
         что у дна последняя строка видна целиком) — кнопка не может
         погаснуть, пока что-то срезано (волна-2, аудитор-блокер) */
      const bottom = el.getBoundingClientRect().bottom;
      let n = 0;
      el.querySelectorAll(".hmenu__dish").forEach((li) => {
        if (li.getBoundingClientRect().bottom > bottom + 2) n += 1;
      });
      setHiddenCount((prev) =>
        prev[cat.id] === n ? prev : { ...prev, [cat.id]: n },
      );
      /* C60 (аудитор-блокер): на первом визите куки-баннер (fixed, низ,
         ~77px) ложится НА кнопку-счётчик и перехватывает её клики.
         Если позиция покоя кнопки пересекает полосу баннера И кнопка ещё
         видима — прижимаем её ПОВЕРХ верхней кромки баннера (sticky- effect),
         с клампом внутрь обёртки списка. Волна-3: условие «низ списка на
         экране» оставляло мёртвую зону, когда низ списка уже уехал за сгиб */
      const wrap = el.closest(".hmenu__listwrap");
      if (wrap instanceof HTMLElement) {
        const banner = document.querySelector('[data-component="ea-cookie-banner"]');
        if (banner) {
          const br = banner.getBoundingClientRect();
          const wrapBottom = wrap.getBoundingClientRect().bottom;
          const cueRestBottom = wrapBottom - 10; // bottom:10px в покое
          const vb = window.innerHeight;
          if (cueRestBottom > br.top + 4 && cueRestBottom - 48 < vb) {
            const lift = Math.ceil(cueRestBottom - br.top + 8);
            const maxLift = Math.max(0, Math.floor(wrap.clientHeight - 52));
            wrap.style.setProperty("--hmenu-cue-lift", `${Math.min(lift, maxLift)}px`);
          } else {
            wrap.style.removeProperty("--hmenu-cue-lift");
          }
        } else {
          wrap.style.removeProperty("--hmenu-cue-lift");
        }
      }
    };
    check();
    /* C61/волна-1 (QA): после смены пакета список ремоунтится (key=pkg.name):
       ul приобретает финальный размер сразу, а ОБЁРТКА (listwrap) дозжимается
       позже — ResizeObserver на ul больше НЕ срабатывает, и check() мог
       зафиксировать устаревший scrollHeight>clientHeight → пилюля «Ещё N»
       врёт (видна при полностью видимом списке). Лечится наблюдением за
       обёрткой + контрольными перепроверками после кадра — состояние
       гарантированно сходится */
    const wrapEl = el.closest(".hmenu__listwrap");
    const roWrap = new ResizeObserver(check);
    if (wrapEl) roWrap.observe(wrapEl);
    const rechecks = [340, 800].map((t) => window.setTimeout(check, t));
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(check);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    /* C60/волна-3 (аудитор): скролл СТРАНИЦЫ тоже меняет положение кнопки
       относительно куки-баннера — без этого слушателя lift был бы
       устаревшим и кнопка могла бы лечь ПОД баннер (видима, некликабельна) */
    window.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    window.addEventListener("resize", check);
    /* C61: куки-баннер закрыли — events нет (скролла не было), а lift уже
       выставлен: без MutationObserver кнопка остаётся поднятой над обёрткой
       и уходит под overflow:clip (невидима и некликабельна навсегда) */
    const mo = new MutationObserver(() => {
      if (!raf) raf = window.requestAnimationFrame(check);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      ro.disconnect();
      roWrap.disconnect();
      mo.disconnect();
      rechecks.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("resize", check);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [openIndex, pkgs, cats, expandedId]);

  /* клик по «Ещё N блюд»: C61 (жалоба клиента) — список раскрывается на
     ПОЛНУЮ высоту: рэк отдаёт clamp-высоту, панель растёт естественной,
     и дочитывать меню можно СКРОЛЛОМ СТРАНИЦЫ (привычным способом),
     а не невидимым скроллом внутри окна. Ровно это чинит «непонятно
     как скроллить после этого вверх, чтобы прочитать целиком»:
     вверх скроллит сама страница. В конце списка — пилюля «Свернуть». */
  /* C61/волна-1 (QA): последовательный номер анимации рэка — отменяет
     отложенные done()-колбэки предыдущей анимации (иначе таймер страховки
     прерванного схлопа убивал новое раскрытие на 950-м миллисекунде) */
  /* 3-c/A+B+D: смена пакета — плавные переходы вместо прыжков -------------
     Ремоунт списка (key=pkg.name, кроссфейд C59) сбрасывает внутренний
     scrollTop в 0 и мгновенно меняет высоту панели (раскрытый рэк десктопа
     и мобильная колонка держат списки разной длины). selectPkg зафиксировал
     геометрию ДО ре-рендера; здесь возвращаем позицию скролла и уводим её
     наверх (A), а высоту ведём measured-переходом по шаблону expandList
     (B — рэк, D — grid-строка панели на мобильном, где inline на рэке
     переполнился бы за его границы). */
  useEffect(() => {
    pkgsRef.current = pkgs;
    const cap = pkgSwitchRef.current;
    pkgSwitchRef.current = null;
    if (!cap || openIndex === null || reduced) return;
    const cat = cats[openIndex];
    const rack = rackRef.current;
    if (!cat || cat.id !== cap.catId || !rack) return;

    /* A: внутренний скролл умирает вместе со старым ul — новый стартует
       с 0. Возвращаем прежнюю позицию (мгновенно: входной стаггер списка
       ещё прозрачен, мигания не видно) и плавно уводим наверх — честный
       «возврат к началу» вместо жёсткой смены картинки */
    const el = listRefs.current[openIndex];
    if (el && cap.scrollTop > 0 && el.scrollHeight > el.clientHeight + 1) {
      el.scrollTo({
        top: Math.min(cap.scrollTop, el.scrollHeight - el.clientHeight),
        behavior: "instant",
      });
      el.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    }

    if (window.matchMedia(DESKTOP_MQ).matches) {
      /* B: высота рэка. В компактном рэке высота clamp-нута классом и не
         меняется — ветка вырождается в no-op по дельте замеров */
      rack.style.height = "";
      const newH = rack.getBoundingClientRect().height;
      if (Math.abs(newH - cap.rackH) <= 4) return;
      const seq = ++animSeq.current;
      rack.classList.add("is-animating");
      rack.style.height = `${cap.rackH}px`;
      void rack.offsetHeight;
      rack.style.height = `${newH}px`;
      const finish = () => {
        if (seq !== animSeq.current) return;
        rack.classList.remove("is-animating");
        rack.style.height = "";
      };
      const onEnd = (ev: TransitionEvent) => {
        if (ev.target !== rack || ev.propertyName !== "height") return;
        finish();
      };
      rack.addEventListener("transitionend", onEnd);
      window.setTimeout(() => {
        rack.removeEventListener("transitionend", onEnd);
        finish();
      }, 950);
    } else {
      /* D: мобильный — анимируем grid-строку панели (у неё уже есть
         transition grid-template-rows): коробка item растёт плавно и
         ведёт высоту рэка за собой, ничего не перекрывая */
      const item = itemRefs.current[openIndex];
      const panel = item?.querySelector<HTMLElement>(".hmenu__open");
      if (!item || !panel) return;
      item.style.gridTemplateRows = "";
      const newH = panel.getBoundingClientRect().height;
      if (cap.panelH <= 0 || Math.abs(newH - cap.panelH) <= 4) return;
      item.style.gridTemplateRows = `auto ${cap.panelH}px`;
      void item.offsetHeight;
      item.style.gridTemplateRows = `auto ${newH}px`;
      const finish = () => {
        item.style.gridTemplateRows = "";
      };
      const onEnd = (ev: TransitionEvent) => {
        if (ev.target !== item || ev.propertyName !== "grid-template-rows") {
          return;
        }
        finish();
      };
      item.addEventListener("transitionend", onEnd);
      window.setTimeout(() => {
        item.removeEventListener("transitionend", onEnd);
        finish();
      }, 950);
    }
  }, [pkgs, openIndex, cats, reduced]);

  const expandList = useCallback(
    (catId: string, k: number) => {
      const rack = rackRef.current;
      const list = listRefs.current[k];
      if (!rack || !list) return;
      /* прерванная анимация (быстрый цикл collapse→reveal, QA-случай 3):
         мгновенно завершаем её в компактное состояние и мерим с чистого */
      if (rack.classList.contains("is-animating")) {
        animSeq.current += 1;
        rack.classList.remove("is-animating");
        rack.classList.remove("is-expanded");
        rack.style.height = "";
      }
      /* ВАЖНО: все замеры — ДО смены классов, иначе clientHeight/scrollHeight
         уже пересчитаны под auto-высоту и deficit == 0. Паддинг-компенсацию
         (3.2rem под кнопку-счётчик) вычитаем: вместе с is-scrollable она
         снимется, и без вычета рэк получит лишние ~51px воздуха в конце */
      const fromH = rack.clientHeight;
      const preListClient = list.clientHeight;
      const padBottom =
        parseFloat(getComputedStyle(list).paddingBottom) || 0;
      const deficit = Math.max(
        0,
        list.scrollHeight - padBottom - list.clientHeight,
      );
      const seq = ++animSeq.current;
      setExpandedId(catId);
      rack.classList.add("is-expanded"); // высота auto (цель анимации)

      const finish = () => {
        if (seq !== animSeq.current) return; // отменено новой анимацией
        rack.classList.remove("is-animating");
        rack.style.height = ""; // дальше высоту ведёт .is-expanded (auto)
      };

      if (reduced || deficit <= 4) {
        finish();
        return;
      }

      /* жюри-волна-1: после раскрытия читатель должен оказаться на ПЕРВОЙ
         из скрытых строк — скроллим страницу к линии прежнего сгиба */
      scrollPageTo(
        list.getBoundingClientRect().top + window.scrollY + preListClient - 96,
      );

      rack.classList.add("is-animating");
      rack.style.height = `${fromH}px`; // старт = компактная высота
      void rack.offsetHeight; // фиксируем стартовое значение
      rack.style.height = `${fromH + deficit}px`;
      const done = () => finish();
      rack.addEventListener("transitionend", done, { once: true });
      // страховка: transitionend может не прийти (вкладка в фоне и т.п.)
      window.setTimeout(done, 950);
    },
    [reduced, scrollPageTo],
  );

  const collapseList = useCallback(
    (k: number) => {
      const rack = rackRef.current;
      if (!rack) return;
      const item = itemRefs.current[k];
      /* QA-волна-1: если пилюля в фокусе, после размонтирования фокус упадёт
         в <body> (Tab начнёт со страницы). Заранее переводим фокус на
         корешок открытой панели — стабильная точка возврата */
      const pillFocused =
        document.activeElement?.closest(".hmenu__collapse") != null;
      if (pillFocused) {
        spineRefs.current[k]?.focus({ preventScroll: true });
      }
      setExpandedId(null);
      const seq = ++animSeq.current;

      const finish = () => {
        if (seq !== animSeq.current) return;
        rack.classList.remove("is-animating");
        rack.classList.remove("is-expanded");
        rack.style.height = "";
      };

      if (reduced) {
        finish();
        // возвращаем верх панели в кадр — точка чтения сбрасывается наверх
        item?.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }

      /* порядок критичен: curH — при снятой inline-высоте и ЖИВОМ
         is-expanded; targetH — после снятия is-expanded (clamp из
         стилей), но ещё БЕЗ inline px (иначе замер вернёт inline) */
      const curH = rack.getBoundingClientRect().height;
      rack.classList.add("is-animating");
      rack.classList.remove("is-expanded");
      const targetH = rack.clientHeight; // clamp из стилей
      rack.style.height = `${curH}px`; // визуально без change (rendered = curH)
      void rack.offsetHeight;
      rack.style.height = `${targetH}px`;
      // верх панели — в кадр (sticky header ≈ 96px); позиция панели в
      // документе при схлопе не меняется — контент выше неё статичен
      scrollPageTo(item.getBoundingClientRect().top + window.scrollY - 96);
      const done = () => finish();
      rack.addEventListener("transitionend", done, { once: true });
      window.setTimeout(done, 950);
    },
    [reduced, scrollPageTo],
  );

  const onTabKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>, catId: string, pkgCount: number, current: number) => {
      let next = -1;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (current + 1) % pkgCount;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (current - 1 + pkgCount) % pkgCount;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = pkgCount - 1;
      if (next < 0) return;
      e.preventDefault();
      presetPkgRef.current = null; // c84-C: ручная навигация табом снимает пресет
      selectPkg(catId, next);
      document
        .getElementById(`${baseId}-pkg-${catId}-${next}`)
        ?.focus();
    },
    [baseId, selectPkg],
  );

  const panelId = (i: number) => `${baseId}-panel-${cats[i].id}`;
  const spineId = (i: number) => `${baseId}-spine-${cats[i].id}`;

  /* entrance-каскад корешков (как в услугах) -------------------------------- */
  /* c83-F2 (V1b RM): под reduce варианты остаются ОПРЕДЕЛЁННЫМИ (нулевая
     длительность) + рэк получает animate="show" — прежде снятие
     whileInView оставляло залитый в SSR initial opacity:0 навсегда
     (замер: каталоги/корешки невидимы под prefers-reduced-motion). */
  const rackVariants = reduceSettled
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0 } } }
    : { hidden: { opacity: 0 }, show: { opacity: 1 } };
  const itemVariants = reduceSettled
    ? {
        hidden: { opacity: 0, y: 44 },
        show: { opacity: 1, y: 0, transition: { duration: 0 } },
      }
    : {
        hidden: { opacity: 0, y: 44 },
        show: (i: number) => ({
          opacity: 1,
          y: 0,
          transition: { duration: 0.7, ease: EASE, delay: 0.05 + i * 0.06 },
        }),
      };

  /* ─────────────────────────────────────────────────────────────── render */

  return (
    <motion.div
      ref={rackRef}
      className={
        "hmenu__rack" + (expandedId !== null ? " is-expanded" : "")
      }
      role="group"
      aria-label="Каталоги меню — направления кейтеринга"
      initial={reduceSettled ? false : "hidden"}
      whileInView={reduceSettled ? undefined : "show"}
      /* c83-F2: под reduce финал через animate (duration 0), а не через
         снятие whileInView — иначе залипание SSR-initial. */
      animate={reduceSettled ? "show" : undefined}
      viewport={{ once: true, margin: "-60px" }}
      variants={rackVariants}
      onMouseMove={onRackMouseMove}
      onMouseLeave={() => {
        clearHoverIntent();
        px.set(0);
        py.set(0);
      }}
      onKeyDown={onRackKeyDown}
    >
      {cats.map((cat, k) => {
        const isOpen = openIndex === k;
        /* дефолтная ступень — самая доступная: тогда цена в шапке совпадает
           с «от N» калькулятора и лидом (симуляция Марина C59/W2: у
           snack-box самый дешёвый пакет не первый в данных) */
        const minIdx = cat.packages.reduce(
          (best, p, i, arr) => (p.pricePerGuest < arr[best].pricePerGuest ? i : best),
          0,
        );
        const pkgIdx = Math.max(
          0,
          Math.min(pkgs[cat.id] ?? minIdx, cat.packages.length - 1),
        );
        // лёгкий guard от развязки данных (n6): пустой/битый массив пакетов
        const pkg = cat.packages[pkgIdx] ?? cat.packages[0];
        return (
          <motion.div
            key={cat.id}
            id={`format-${cat.id}`}
            ref={(el) => {
              itemRefs.current[k] = el;
            }}
            className={"hmenu__item" + (isOpen ? " is-open" : "")}
            style={
              {
                backgroundColor: cat.tint,
                "--hmenu-item-tint": cat.tint,
              } as CSSProperties
            }
            variants={itemVariants}
            custom={k}
          >
            {/* c126: алиас якоря (нулевой размер, невидим) — внешняя
                ссылка #format-furshet открывает «Фуршет» (buffet). */}
            {cat.id === "buffet" ? (
              <span
                id="format-furshet"
                aria-hidden="true"
                style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1 }}
              />
            ) : null}
            {/* — — корешок: вертикальная «обложка книги» — — */}
            <h3 className="hmenu__spine-heading">
              <button
                type="button"
                ref={(el) => {
                  spineRefs.current[k] = el;
                }}
                id={spineId(k)}
                data-spine-index={k}
                /* C79: тач-нажатие — WAAPI-пружина (MicroDelights);
                    transition корешка — width (transform свободен). */
                data-press
                /* W2-FIX (ВАУ-фича курсора): на каждом корешке каталога —
                   превью-фото выбранного пакета (120px карточка у курсора,
                   cursor.tsx читает data-cursor-image с ближайшего
                   интерактива; атрибут на самой кнопке = closest(button)).
                   Бейдж-лейбл — data-cursor (1–2 слова капсом). Пока панель
                   закрыта — превью фото пакета; открытая панель и так
                   показывает это фото крупно (undefined → без превью). */
                data-cursor={cat.cursorLabel}
                data-cursor-image={
                  !isOpen ? (cat.packages[pkgIdx]?.photo ?? FALLBACK_PHOTO) : undefined
                }
                className="hmenu__spine"
                aria-expanded={isOpen}
                aria-controls={panelId(k)}
                aria-label={
                  isOpen
                    ? `${cat.label} — открыто`
                    : `Раскрыть каталог — ${cat.label}`
                }
                onClick={() => open(k, true)}
                onMouseEnter={() => onSpineEnter(k)}
                onMouseLeave={clearHoverIntent}
              >
                <span className="hmenu__spine-title">
                  <span className="hmenu__spine-title-text">{cat.label}</span>
                </span>
                <span className="hmenu__spine-plus" aria-hidden="true">
                  <Plus />
                </span>
                {/* фото-подглядывание: полоса кадра из-под корешка на hover
                    (сигнатурный момент жюри C59; ноль сдвигов layout) */}
                {!isOpen && cat.packages[pkgIdx]?.photo ? (
                  <span className="hmenu__spine-peek" aria-hidden="true">
                    {/* сырой <img>: next/image с sizes=64px отдавал вариант
                        64px шириной, который растягивался в полосу 54×648
                        (10–15× апскейл — «каша» на самой кликаемой рейке).
                        Декоративный слой за hover — оригинал даёт резкость,
                        файлы панели и так загружены */}
                    <img
                      src={cat.packages[pkgIdx].photo as string}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className="hmenu__spine-peek-img"
                    />
                  </span>
                ) : null}
              </button>
            </h3>

            {/* — — открытая панель: фиксированная ширина, clip-reveal — — */}
            <div
              id={panelId(k)}
              className="hmenu__open"
              role="region"
              aria-labelledby={spineId(k)}
              inert={!isOpen}
            >
              {pkg ? (
              <div className="hmenu__body">
                {/* head: tag · script-заголовок · цена «от» */}
                <div className="hmenu__row-head">
                  <span className="hmenu__tag">{cat.short}</span>
                  <p className="hmenu__title">{cat.label}</p>
                  <span className="hmenu__price" aria-live="polite">
                    <motion.span
                      key={pkg?.name ?? "pkg"}
                      className="hmenu__price-num"
                      data-testid="hmenu-price-morph"
                      initial={reduceSettled ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.34, ease: EASE }}
                    >
                      {/* 3-c: «от» у любой ступени — состав пакета
                          пересобирается под событие, точной цены нет */}
                      от {formatRUB(pkg ? pkg.pricePerGuest : cat.perGuest)}
                    </motion.span>
                    <small>{cat.priceLabel}</small>
                  </span>
                </div>

                {/* середина: фото пакета + табы/блюда */}
                <div className="hmenu__mid">
                  <figure className="hmenu__media">
                    <motion.div
                      className="hmenu__media-inner"
                      style={{ x: parallaxX, y: parallaxY }}
                    >
                      <motion.div
                        key={pkg.photo ?? FALLBACK_PHOTO}
                        className="hmenu__media-fade"
                        initial={reduceSettled ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.5, ease: EASE }}
                      >
                        <SmartImage
                          src={pkg.photo ?? FALLBACK_PHOTO}
                          alt={`«${pkg.name}» — ${cat.label}: ${pkg.description}`}
                          fill
                          blurDataURL={tintBlurDataUrl(cat.tint)}
                          /* 81-W2F2 (E MAJOR, критик E волна-2): было
                             100vw/38vw — реальный слот фото ~92vw мобайл
                             (323px фигура + 24px parallax-bleed @390) и
                             ~32vw десктоп (427px + bleed @1440); 38vw
                             пере-декларировал → лишние байты, а на узких
                             десктопах 100vw-мобайл недобирал. Теперь
                             браузер на DPR2 просит w=750 (как в ТЗ) /
                             w=1080; лимит — ширина ИСХОДНИКА (у c60/c61
                             1200–1920px всё покрыто; furshet-1.jpg
                             524×700 — оптимизатор честно капает до 524,
                             retina-запас 0.81× — ограничение источника,
                             не sizes). */
                          sizes="(max-width: 1023px) 92vw, 32vw"
                          /* C71-P1 (K8 MAJOR, Task 4): было
                             loading={isOpen ? "eager" : "lazy"} —
                             default-open категория сериализовала
                             loading="eager" в SSR и тянула ниже-фолдное
                             фото в первых ~500ms (конкуренция с LCP, K8).
                             lazy остаётся; НО c108 (жалоба владельца
                             «фотка появляется с опозданием»): приоритет
                             динамический — закрытым панелям low, открытой
                             high (атрибут живой: браузер применяет его
                             к ещё не начавшейся загрузке при входе
                             панели в вьюпорт). Плюс фоновый прогрев кэша
                             всех фото после idle (см. эффект ниже) —
                             к моменту скролла фото уже в кэше. */
                          loading="lazy"
                          fetchPriority={isOpen ? "high" : "low"}
                          /* c107: фото конвейера blend (фон = тинт панели) —
                             без CSS-фильтра: saturate/contrast сдвигает тинт
                             краёв и раскрывает прямоугольную границу фото
                             (см. .hmenu__img--blend в hacc-menu.css).
                             c108–c113: конвейер переехал в /media/c108 →
                             c113 — префиксы всех поколений. */
                          className={
                            pkg.photo?.startsWith("/media/c107") ||
                              pkg.photo?.startsWith("/media/c108") ||
                              pkg.photo?.startsWith("/media/c109") ||
                              pkg.photo?.startsWith("/media/c110") ||
                              pkg.photo?.startsWith("/media/c111") ||
                              pkg.photo?.startsWith("/media/c112") ||
                              pkg.photo?.startsWith("/media/c113")
                              ? "hmenu__img hmenu__img--blend"
                              : "hmenu__img"
                          }
                        />
                      </motion.div>
                    </motion.div>
                    {/* c103: текстовая плашка с именем тарифа поверх фото
                        удалена — имя уже в заголовке панели и в табах,
                        надпись на еде создавала визуальную грязь. */}
                  </figure>

                  <div className="hmenu__details">
                    {/* c84-C/c86-E: явная инструкция над табами (мобайл:
                        непонятно, что ступени — кнопки, жалоба владельца) +
                        «цена за гостя» рядом с именами пакетов — числа
                        в табах читаются без вопросов */}
                    <p className="hmenu__tabs-label">
                      Уровень меню — цена за гостя:
                    </p>

                    {/* табы пакетов */}
                    <div
                          className="hmenu__tabs"
                          data-packages={cat.packages.length}
                      role="tablist"
                      aria-label={`Уровень меню — ${cat.label}`}
                    >
                      {cat.packages.map((p, pi) => (
                        <button
                          key={p.name}
                          type="button"
                          role="tab"
                          id={`${baseId}-pkg-${cat.id}-${pi}`}
                          /* W2-FIX: строка меню с фото — превью пакета у
                             курсора (см. spine выше), бейдж = имя ступени
                             (скобочные уточнения срезаем — бейдж 1–2 слова) */
                          data-cursor={p.name.split(" (")[0].toUpperCase()}
                          data-cursor-image={p.photo ?? undefined}
                          className="hmenu__tab"
                          data-testid={`hmenu-tab-${cat.id}-${pi}`}
                          aria-selected={pi === pkgIdx}
                          aria-controls={`${baseId}-dishlist-${cat.id}`}
                          tabIndex={pi === pkgIdx ? 0 : -1}
                          onClick={() => {
                            presetPkgRef.current = null; // c84-C: ручной выбор снимает пресет
                            selectPkg(cat.id, pi);
                          }}
                          onKeyDown={(e) =>
                            onTabKeyDown(e, cat.id, cat.packages.length, pi)
                          }
                        >
                          {/* цена видна ДО клика — сравнение ступеней без
                              переключения (симуляции Марина/Артём C59/W2).
                              3-c: «от» у каждой ступени — единая рамка
                              честной цены, как в шапке панели */}
                          <span className="hmenu__tab-name">{p.name}</span>
                          <span className="hmenu__tab-sum">
                            от {formatRUB(p.pricePerGuest)}
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* c84-C/c86-E: панель активного пакета — описание
                        (что это: «N позиций — …», из данных) + кнопка
                        per-tariff PDF (одна на активную ступень) */}
                    <div className="hmenu__pkgbar">
                      <p className="hmenu__pkg-desc">{pkg.description}</p>
                      <button
                        type="button"
                        className="hmenu__pkgpdf"
                        data-press
                        data-testid={`hmenu-pkgpdf-${cat.id}`}
                        onClick={() => downloadPkgPdf(cat.id, pkgIdx)}
                        disabled={pkgPdfBusy !== null}
                        aria-label={`Скачать PDF пакета «${pkg.name}» — ${cat.label}`}
                      >
                        <Download aria-hidden="true" />
                        <span className="hmenu__pkgpdf-label">
                          {pkgPdfBusy === `${cat.id}#${pkgIdx}`
                            ? "Готовим PDF…"
                            : `Скачать PDF — ${pkg.name}`}
                        </span>
                      </button>
                      {pkgPdfError === cat.id ? (
                        <span
                          className="hmenu__pkgpdf-status"
                          role="status"
                          aria-live="polite"
                        >
                          Не удалось собрать PDF — попробуйте ещё раз.
                        </span>
                      ) : null}
                    </div>

                    {/* блюда выбранного пакета. tabIndex=0 — панель со
                        скроллом доступна с клавиатуры (APG tabs).
                        c86-E: счётчик состава над списком — «что это»
                        в двух словах, выведен из длины данных, не руками */}
                    <div
                      className="hmenu__tabpanel"
                      id={`${baseId}-dishlist-${cat.id}`}
                      role="tabpanel"
                      aria-labelledby={`${baseId}-pkg-${cat.id}-${pkgIdx}`}
                      tabIndex={0}
                      aria-label={`Состав — ${pkg.name}`}
                    >
                      <p className="hmenu__list-cap">
                        Состав — {pkg.dishes.length} {dishesWord(pkg.dishes.length)}
                      </p>
                      <div
                        className={
                          "hmenu__listwrap" +
                          /* C60: fade честен — гаснет, когда скрытых блюд не
                             осталось (доскроллили до дна), даже если
                             scrollHeight ещё больше clientHeight (паддинг) */
                          (scrollable[cat.id] && (hiddenCount[cat.id] ?? 0) > 0
                            ? " is-scrollable"
                            : "")
                        }
                      >
                        {/* кроссфейд списка при смене пакета (моушн-критик
                            C59): remount по имени пакета, opacity/y — без
                            reflow; ref живёт на motion.ul как на ul */}
                        <motion.ul
                          key={pkg.name}
                          className="hmenu__list"
                          initial={reduceSettled ? false : "hidden"}
                          animate="show"
                          variants={{
                            hidden: {},
                            show: {
                              transition: { staggerChildren: 0.024 },
                            },
                          }}
                          transition={{ duration: 0.32, ease: EASE }}
                          ref={(el) => {
                            listRefs.current[k] = el;
                          }}
                        >
                          {pkg.dishes.map((dish, di) => (
                            <motion.li
                              key={`${dish.name}-${di}`}
                              className="hmenu__dish"
                              variants={{
                                hidden: { opacity: 0, y: 8 },
                                show: {
                                  opacity: 1,
                                  y: 0,
                                  transition: { duration: 0.3, ease: EASE },
                                },
                              }}
                              /* c83-C: hover-глисс — строка блюда при hover
                                 мягко съезжает вправо на 6px (паттерн
                                 ea-faq-accordion, transform-only,
                                 [0.22,1,0.36,1], снимается на leave).
                                 Гейты: reduced-motion и coarse-pointer
                                 (desktopFine = ≥1024px + fine) — на таче
                                 и скролле жеста нет. Золотая hairline снизу
                                 — чистый CSS ::after в hacc-menu.css.
                                 Кроссфейд-remount списка и стаггер
                                 вариантов не затронуты. */
                              whileHover={
                                reduced || !desktopFine
                                  ? undefined
                                  : {
                                      x: 6,
                                      transition: {
                                        duration: 0.35,
                                        ease: EASE,
                                      },
                                    }
                              }
                            >
                              <span className="hmenu__dish-name">{dish.name}</span>
                              {dish.weight ? (
                                <span className="hmenu__dish-weight">{dish.weight}</span>
                              ) : null}
                            </motion.li>
                          ))}
                        </motion.ul>

                        {/* C60/C61: явный аффорданс скролла — живой счётчик скрытых
                            блюд; клик теперь РАСКРЫВАЕТ список на всю высоту
                            (чтение — скроллом страницы, жалоба клиента C61);
                            в раскрытом состоянии кнопка исчезает (счётчик 0) */}
                        {scrollable[cat.id] && (hiddenCount[cat.id] ?? 0) > 0 ? (
                          <button
                            type="button"
                            className="hmenu__scrollcue"
                            data-testid={`hmenu-scrollcue-${cat.id}`}
                            onClick={() => expandList(cat.id, k)}
                            aria-label={`Раскрыть весь список — ещё ${hiddenCount[cat.id]} ${dishesWord(hiddenCount[cat.id])} из пакета «${pkg.name}»`}
                          >
                            <span aria-hidden="true">
                              Ещё {hiddenCount[cat.id]} {dishesWord(hiddenCount[cat.id])}
                            </span>
                            <ChevronDown aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>

                      {/* C61: пилюля «Свернуть список» — конец раскрытого списка.
                          Возвращает компактную высоту рэка и верх панели в кадр */}
                      {expandedId === cat.id ? (
                        <button
                          type="button"
                          className="hmenu__collapse"
                          data-testid={`hmenu-collapse-${cat.id}`}
                          onClick={() => collapseList(k)}
                          aria-label="Свернуть список — вернуться к компактному виду"
                        >
                          <ChevronUp aria-hidden="true" />
                          <span>Свернуть список</span>
                        </button>
                      ) : null}
                    </div>

                    {/* «включено» — галочки от руки, gamma-style */}
                    <div className="hmenu__incl">
                      <p className="hmenu__incl-label">В любой пакет входит</p>
                      <ul className="hmenu__incl-grid">
                        {cat.included.map((inc) => (
                          <li key={inc} className="hmenu__incl-item">
                            <HandCheck />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* foot: описание формата + магнитная CTA. CTA калькулятора
                    предварительно ставит ?type= (и pkg) — калькулятор
                    открывается с нужным форматом (свадьба C59) */}
                <div className="hmenu__row-foot">
                  <div className="hmenu__foot-text">
                    <p className="hmenu__hook">{cat.description}</p>
                    {cat.hookNote ? (
                      <p className="hmenu__hook-note">{cat.hookNote}</p>
                    ) : null}
                  </div>
                  <Magnetic className="hmenu__cta-wrap" strength={0.17}>
                    <a
                      href={cat.ctaHref}
                      className="ea-outline-btn hmenu__cta"
                      aria-label={`${cat.ctaLabel} — ${cat.label}`}
                      onClick={
                        cat.ctaHref === "#calculator"
                          ? () => presetCalculator(cat.id, pkgIdx)
                          : undefined
                      }
                    >
                      {cat.ctaLabel}
                      <ArrowUpRight aria-hidden="true" />
                    </a>
                  </Magnetic>
                </div>
              </div>
              ) : null}
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

/* ───────────────────────────────────────────────────────────── the section */

export function HaccMenu() {
  const prefersReduced = useReducedMotion();
  // C62 hydration-safety: the head's entrance props serialize into SSR HTML —
  // the reduce branch resolves only after mount (direct branch = mismatch).
  const [headMounted, setHeadMounted] = useState(false);
  useEffect(() => setHeadMounted(true), []);
  const headReduceSettled = headMounted && prefersReduced;
  /** Скачивание PDF-каталога — единственная ссылка, в шапке секции. */
  const [pdfBusy, setPdfBusy] = useState(false);
  /** m3: честный статус ошибки — молча падать нельзя (проверка критика). */
  const [pdfError, setPdfError] = useState(false);
  /** Открытая категория — ведёт ambient wash (как focus-модель в услугах). */
  const [activeIdx, setActiveIdx] = useState<number | null>(0);
  const handleOpenChange = useCallback((i: number | null) => setActiveIdx(i), []);

  const downloadPdf = useCallback(async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    setPdfError(false);
    try {
      // FIX-4 [F4, W1-D]: jspdf+pako (~127КБ) больше НЕ в стартовом бандле —
      // статический импорт заменён на dynamic по клику. Кнопка уже в
      // loading-состоянии: disabled + «Готовим PDF…» (первый клик — чанк
      // качается ~200–500ms, последующие — из кэша модулей). API pdf-client
      // не менялся: generateMenuPdf("all") как раньше.
      const { generateMenuPdf } = await import("@/lib/pdf-client");
      await generateMenuPdf("all");
      /* c126: цель pdf_download — только после успешной генерации. */
      trackGoal(GOALS.PDF_DOWNLOAD, { kind: "all" });
    } catch {
      setPdfError(true);
    } finally {
      setPdfBusy(false);
    }
  }, [pdfBusy]);

  return (
    <section
      id="menu"
      data-header-theme="light"
      aria-labelledby="hmenu-heading"
      className="hmenu ea-section ea-section--cream"
    >
      {/* ambient tint wash — фон секции подсвечивается тинтом открытой панели.
          Реактивность: активный индекс живёт в MenuRack, поэтому wash
          сделан CSS-слоями с transition, а не состоянием секции. */}
      <div className="hmenu__ambient" aria-hidden="true">
        {MENUS.map((m, i) => (
          <span
            key={m.id}
            className="hmenu__ambient-layer"
            style={{
              backgroundColor: m.tint,
              opacity: activeIdx === i ? 0.34 : 0,
            }}
          />
        ))}
      </div>

      {/* шапка секции — в сетке сайта (как в услугах) */}
      <div className="ea-container ea-container--wide">
        <motion.div
          className="hmenu__head"
          initial={headReduceSettled ? false : { opacity: 0, y: 26 }}
          whileInView={headReduceSettled ? undefined : { opacity: 1, y: 0 }}
          /* c83-F2 (V1b RM): под reduce финал мгновенно через animate
             (duration 0) — снятие whileInView без animate оставляло
             SSR-стиль opacity:0 навсегда (шапка невидима под RM). */
          animate={headReduceSettled ? { opacity: 1, y: 0 } : undefined}
          viewport={{ once: true, margin: "-80px" }}
          transition={headReduceSettled ? { duration: 0 } : { duration: 0.7, ease: EASE }}
        >
          <div className="hmenu__head-text">
            {/* c85 (понятность): глава 02 — единая нумерация главных глав
                страницы (см. .ea-chapter в globals.css). Decorative. */}
            <span className="ea-chapter" aria-hidden="true">Глава 02</span>
            {/* C71: eyebrow собирается перебором символов (ScrambleText):
                тот же класс/шрифт/цвет. A11y (81-F3): sr-only-твин внутри
                носителя + aria-hidden скрамбл-узел — aria-label на generic-
                ролях запрещён (Lighthouse aria-prohibited-attr). */}
            <ScrambleText className="ea-eyebrow--script" delayMs={150}>
              Каталог меню
            </ScrambleText>
            {/* C71: H2 — слова поднимаются каскадом (SplitTextReveal, дефолты
                SPEC: words / stagger 0.06 / 0.7s / [0.22,1,0.36,1]). Визуальный
                стиль не меняется: те же id/классы, тот же <i>-фрагмент —
                сплит-спаны живут ВНУТРИ h2, курсив-кусок наследует
                .ea-italic-fragment как раньше. */}
            <h2 id="hmenu-heading" className="ea-section-h2">
              <SplitTextReveal as="span" mode="words">
                Настоящие блюда.
              </SplitTextReveal>{" "}
              <i className="ea-italic-fragment">
                <SplitTextReveal as="span" mode="words" delay={0.12}>
                  Честные цены.
                </SplitTextReveal>
              </i>
            </h2>
            <p className="hmenu__lede">
              От канапе до мангала. Раскройте каталог: пакеты, состав блюд
              и цена за гостя.
            </p>
          </div>
          <div className="hmenu__meta">
            <span
              className="hmenu__pdf-status"
              aria-live="polite"
              role="status"
            >
              {pdfError
                ? "Не удалось собрать PDF — попробуйте ещё раз."
                : ""}
            </span>
            <button
              type="button"
              className="ea-text-link hmenu__pdf"
              onClick={downloadPdf}
              disabled={pdfBusy}
            >
              <Download aria-hidden="true" />
              {pdfBusy ? "Готовим PDF…" : "Каталог в PDF"}
            </button>
            <span className="hmenu__hint" aria-hidden="true">
              <MousePointer2 aria-hidden="true" />
              Выберите раздел — меню развернётся
            </span>
          </div>
        </motion.div>
      </div>

      {/* метка рэка + печать кухни (C77: НАСТОЯЩИЙ логотип компании —
          растр emblem-black-480 на прозрачном: золотые кольца + чёрные
          буквы, как сургучная печать на краю каталога) */}
      <div className="ea-container ea-container--wide">
        <p className="hmenu__rack-label">
          <span>Каталоги — от канапе до мангала</span>
          <img
            src="/brand/emblem-black-480.png"
            alt=""
            width={480}
            height={558}
            loading="lazy"
            decoding="async"
            className="hmenu__seal"
          />
        </p>
      </div>

      <MenuRack
        cats={MENUS}
        reduced={prefersReduced}
        onOpenChange={handleOpenChange}
      />

      {/* c84-C: скролл-подсказка (мобайл) — «сайт продолжается». Владелец:
          читатели останавливаются на середине и не понимают, что ниже
          есть ещё. eyebrow-идиома секции, шеврон — bob из hmenu-cue-bob;
          десктоп не показывает (там рэк виден целиком). */}
      <div className="ea-container ea-container--wide">
        <p className="hmenu__morecue" data-testid="hmenu-morecue">
          <ChevronDown aria-hidden="true" />
          <span>Ниже — ещё форматы и смета-калькулятор</span>
        </p>
      </div>

      {/* честная приписка под рэком: условия до заявки + ориентир бюджета
          (CFO/невеста C59/W5: «не входит» дублируем у цен, пример бюджета
          считаем ИЗ ДАННЫХ, не руками). c86-E: ужата до главного — без
          FAQ-перекрёстных ссылок и перечислений, читается одним взглядом.
          3-c: сезонный коэффициент отменён (pricing.ts давно без него) —
          предложение убрано и здесь, и в PDF */}
      <div className="ea-container ea-container--wide">
        <p className="hmenu__note">
          {/* c105 (аудит-В P2): «от» связано с суммой неразрывным
              пробелом — на узких экранах предлог не повисает строкой
              над ценой. */}
          Цены — за одного гостя. Ориентир: банкет на 40 гостей —
          от&nbsp;{formatRUB(40 * banquetPerGuest)}.
          Алкоголь, аренда площадки и музыка — отдельными строками по
          запросу. Состав любого пакета пересобираем под ваше событие:
          заменить блюдо или смешать уровни — нормальная практика.
        </p>
      </div>

      {/* Task 7-E: «Не нашли нужное?» — мостик к индивидуальному меню.
          Заголовок — Marck Script-акцент с наклоном (тот же приём, что
          корешки рэка); золотая линейка перекликается с пульс-точкой бейджа
          «Отвечаем в любое время» в блоке заявки. CTA ведёт на #contact —
          тот же якорь, что «Обсудить меню» вегетарианского каталога.
          Вход — whileInView (y+opacity, transform-only),
          hydration-гейт как у шапки секции (C62 §34). */}
      <div className="ea-container ea-container--wide">
        <motion.div
          className="mt-10 md:mt-14"
          initial={headReduceSettled ? false : { opacity: 0, y: 26 }}
          whileInView={headReduceSettled ? undefined : { opacity: 1, y: 0 }}
          /* c83-F2 (V1b RM): финал мгновенно через animate (duration 0). */
          animate={headReduceSettled ? { opacity: 1, y: 0 } : undefined}
          viewport={{ once: true, margin: "-60px" }}
          transition={headReduceSettled ? { duration: 0 } : { duration: 0.7, ease: EASE }}
        >
          <p className="hmenu__rack-label">Своё меню</p>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10">
            <div>
              <h3 className="tott-script-ru origin-left -rotate-3 text-[length:clamp(1.8rem,2.6vw,2.75rem)] leading-[1.08] text-[color:var(--hmenu-ink)]">
                Не нашли нужное?
              </h3>
              <span
                className="mt-2 block h-[3px] w-14 rounded-full bg-gold"
                aria-hidden="true"
              />
              <p className="hmenu__lede">
                Составим меню специально под ваше событие — под бюджет, кухню
                и повод.
              </p>
            </div>
            <Magnetic className="hmenu__cta-wrap" strength={0.17}>
              <a
                href="#contact"
                className="ea-outline-btn hmenu__cta"
                aria-label="Обсудить меню — составим под ваше событие"
              >
                Обсудить меню
                <ArrowUpRight aria-hidden="true" />
              </a>
            </Magnetic>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

export default HaccMenu;
