// Вместо прокрутки: содержимое масштабируется под свою область, а длинные списки листаются страницами.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** сжимает содержимое так, чтобы оно целиком помещалось в отведённое место */
export function Fit({ children, className = "", auto = false }: { children: ReactNode; className?: string; auto?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const run = () => {
    const b = box.current;
    const el = inner.current;
    if (!b || !el) return;
    el.style.zoom = "1";
    // auto — высота по содержимому, но не больше max-height контейнера
    const limit = auto ? parseFloat(getComputedStyle(b).maxHeight) || b.clientHeight : b.clientHeight;
    let k = 1;
    for (let i = 0; i < 4 && limit; i++) {
      const need = el.scrollHeight * k;
      const wide = el.scrollWidth * k;
      if (need <= limit + 1 && wide <= b.clientWidth + 1) break;
      k *= Math.min(limit / need, b.clientWidth / wide, 0.98);
      el.style.zoom = String(k);
    }
  };
  useLayoutEffect(run);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(run);
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className={`overflow-hidden ${className}`}>
      <div ref={inner} className={auto ? "" : "flex min-h-full flex-col"}>{children}</div>
    </div>
  );
}

/** сетка без прокрутки: сколько карточек помещается, столько на странице */
export function Paged({ items, minW, itemH, className = "", resetKey = "" }: { items: ReactNode[]; minW: number; itemH: number; className?: string; resetKey?: string }) {
  const area = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState({ cols: 1, rows: 1 });
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const el = area.current!;
    const measure = () => {
      const cols = Math.max(1, Math.floor(el.clientWidth / minW));
      const rows = Math.max(1, Math.floor(el.clientHeight / itemH));
      setGrid((g) => (g.cols === cols && g.rows === rows ? g : { cols, rows }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [minW, itemH]);
  useLayoutEffect(() => setPage(0), [resetKey]);
  const per = grid.cols * grid.rows;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const cur = Math.min(page, pages - 1);
  const arrow = "border border-white/20 px-4 py-1 text-[12px] font-bold uppercase disabled:opacity-30";
  return (
    <div className={`flex min-h-0 flex-col gap-1 ${className}`}>
      <div ref={area} className="min-h-0 flex-1">
        <Fit className="h-full">
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` }}>
            {items.slice(cur * per, cur * per + per)}
          </div>
        </Fit>
      </div>
      {pages > 1 && (
        <div className="flex shrink-0 items-center justify-center gap-3">
          <button className={arrow} disabled={cur === 0} onClick={(e) => { setPage(cur - 1); e.currentTarget.blur(); }}>Назад</button>
          <span className="text-[12px] font-bold tabular-nums">{cur + 1} / {pages}</span>
          <button className={arrow} disabled={cur === pages - 1} onClick={(e) => { setPage(cur + 1); e.currentTarget.blur(); }}>Дальше</button>
        </div>
      )}
    </div>
  );
}
