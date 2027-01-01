// Прокрутка без полосы: содержимое всегда в натуральную величину и листается пальцем или колесом.
// Затемнение у края подсказывает, что дальше есть ещё.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export function Scroll({ children, className = "", resetKey = "" }: { children: ReactNode; className?: string; resetKey?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mark = () => {
    const el = box.current;
    if (!el) return;
    el.dataset.up = String(el.scrollTop > 2);
    el.dataset.down = String(el.scrollHeight - el.clientHeight - el.scrollTop > 2);
  };
  useLayoutEffect(mark);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = 0;
  }, [resetKey]);
  useEffect(() => {
    const ro = new ResizeObserver(mark);
    ro.observe(box.current!);
    ro.observe(box.current!.firstElementChild!);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} onScroll={mark} className={`scroll-y ${className}`}>
      <div className="flex min-h-full flex-col">{children}</div>
    </div>
  );
}
