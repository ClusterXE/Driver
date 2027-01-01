import { useEffect, useState } from "react";

export type Layout = "pc" | "port" | "land";

/** сенсорный экран получает мобильную раскладку по ориентации; мышь — прежнюю настольную */
function read(): Layout {
  if (!window.matchMedia("(pointer: coarse)").matches) return "pc";
  return window.innerWidth <= window.innerHeight ? "port" : "land";
}

export function useLayout(): Layout {
  const [layout, setLayout] = useState(read);
  useEffect(() => {
    const on = () => setLayout(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return layout;
}
