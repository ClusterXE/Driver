// Заставка: логотип по центру чёрного экрана, затем уезжает на своё место в шапке меню.
import { useEffect, useRef, useState, type RefObject } from "react";
import Wordmark from "./Wordmark";

const HOLD = 1400;
export const FLY = 950;

export default function Intro({ ready, target, onDone }: { ready: boolean; target: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const logo = useRef<HTMLDivElement>(null);
  const [waited, setWaited] = useState(false);
  const [fly, setFly] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), HOLD);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!waited || !ready) return;
    // два кадра — чтобы тяжёлая сборка города не «съела» начало полёта
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const a = logo.current!.getBoundingClientRect();
        const b = target.current?.getBoundingClientRect();
        if (!b || !a.width) return onDone();
        setFly(`translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${b.width / a.width})`);
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [waited, ready]);

  useEffect(() => {
    if (!fly) return;
    const t = window.setTimeout(onDone, FLY);
    return () => window.clearTimeout(t);
  }, [fly]);

  return (
    <div data-testid="intro" className="fixed inset-0 z-50 flex items-center justify-center" onClick={() => ready && onDone()}>
      <div className="absolute inset-0 bg-black transition-opacity ease-in" style={{ opacity: fly ? 0 : 1, transitionDuration: `${FLY}ms` }} />
      <div ref={logo} className="intro-logo relative" style={{ transform: fly ?? undefined, transition: `transform ${FLY}ms cubic-bezier(0.7, 0, 0.2, 1)` }}>
        <Wordmark className="h-auto w-[min(76vw,620px,150vh)]" />
      </div>
      {!ready && <div className="absolute bottom-[12%] text-[11px] font-bold uppercase tracking-[.3em] text-neutral-500">Строим город</div>}
    </div>
  );
}
