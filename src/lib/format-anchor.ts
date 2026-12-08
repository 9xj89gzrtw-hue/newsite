/**
 * c126 — посадка на якорь формата (#format-…).
 *
 * ЗАЧЕМ: внешние ссылки (Яндекс Бизнес, карточка организации) открывают
 * нужную панель аккордеона. Нативный переход по якорю срабатывает ДО того,
 * как догрузятся ленивые фото: на медленном соединении раскладка выше цели
 * оседает уже ПОСЛЕ посадки (замер 09.12.2026, php -S: menu top 4044→3614,
 * панель уехала на −434px). На проде (nginx) раскладка стабильна к 0,8с —
 * поэтому тактов два: 650мс (после открытия панели) и 2600мс (страховка
 * для медленных соединений). Повторный такт — no-op, если цель уже стоит
 * в пределах допуска.
 *
 * offset: 0 — отступ даёт CSS scroll-margin-top: 96px у .hmenu__item /
 * .hacc__item (Lenis читает его сам; offset: −96 дал бы ×2 — грабля c84).
 *
 * Гвард: как только пользователь сам начал скроллить (wheel/touchmove/
 * стрелки/PageUp/PageDown/Home/End/Space), коррекции отменяются — сайт
 * не имеет права «дёргать» страницу под руками.
 *
 * Возвращает cancel(): вызывает компонент при размонтировании и при
 * смене hash (новая навигация отменяет старую посадку).
 */

type LenisLike = {
  scrollTo?: (target: Element, options?: Record<string, unknown>) => void;
};

/** Целевая позиция верха элемента: sticky-хедер + воздух (CSS 96px). */
const TARGET_TOP = 96;
/** Допуск: в этих пределах посадка считается выполненной. */
const TOLERANCE = 24;
/** Такты коррекции, мс от вызова. */
const PASSES_MS = [650, 2600] as const;

const SCROLL_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End",
  " ",
]);

export function landOnFormatAnchor(
  getTarget: () => HTMLElement | null,
): () => void {
  if (typeof window === "undefined") return () => {};
  let cancelled = false;
  const timers: number[] = [];

  const cleanup = () => {
    for (const id of timers) window.clearTimeout(id);
    timers.length = 0;
    window.removeEventListener("wheel", onIntent);
    window.removeEventListener("touchmove", onIntent);
    window.removeEventListener("keydown", onKey);
  };

  const cancel = () => {
    if (cancelled) return;
    cancelled = true;
    cleanup();
  };

  const onIntent = () => cancel();
  const onKey = (e: KeyboardEvent) => {
    if (SCROLL_KEYS.has(e.key)) cancel();
  };

  const align = () => {
    if (cancelled) return;
    const el = getTarget();
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (Math.abs(top - TARGET_TOP) <= TOLERANCE) return;
    const lenis = (window as Window & { __lenis?: LenisLike }).__lenis;
    if (typeof lenis?.scrollTo === "function") {
      lenis.scrollTo(el, { offset: 0, duration: 0.6 });
    } else {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  window.addEventListener("wheel", onIntent, { passive: true });
  window.addEventListener("touchmove", onIntent, { passive: true });
  window.addEventListener("keydown", onKey);
  for (const ms of PASSES_MS) timers.push(window.setTimeout(align, ms));

  return cancel;
}
