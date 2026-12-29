import { useEffect, useRef } from "react";
import { HALF, NODES, ROAD_HALF, STATION, nodePos } from "../game/city";
import type { Game } from "../game/engine";

/** Навигатор. Повёрнут на 45°, чтобы совпадать с изометрической камерой. */
export default function MapView({ game, overview }: { game: Game; overview: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = cv.clientWidth * 2;
      const h = cv.clientHeight * 2;
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      const night = game.hour >= 20 || game.hour < 6;
      const pl = game.player;
      const scale = overview ? Math.min(w, h) / (HALF * 2.95) : 3.1;
      const cx = overview ? 0 : pl.x;
      const cz = overview ? 0 : pl.z;
      const k = Math.SQRT1_2;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = night ? "#111827" : "#dfe8d8";
      g.fillRect(0, 0, w, h);
      g.translate(w / 2, h / 2);
      g.scale(scale, scale);
      g.transform(k, k, -k, k, 0, 0);
      g.translate(-cx, -cz);

      g.fillStyle = night ? "#1f2937" : "#cfd6dc";
      for (let i = 0; i < NODES - 1; i++)
        for (let j = 0; j < NODES - 1; j++)
          g.fillRect(nodePos(i) + ROAD_HALF, nodePos(j) + ROAD_HALF, 30, 30);
      g.strokeStyle = night ? "#4b5563" : "#ffffff";
      g.lineWidth = 8;
      g.lineCap = "round";
      g.beginPath();
      for (let i = 0; i < NODES; i++) {
        g.moveTo(nodePos(i), -HALF);
        g.lineTo(nodePos(i), HALF);
        g.moveTo(-HALF, nodePos(i));
        g.lineTo(HALF, nodePos(i));
      }
      g.stroke();

      if (game.route.length > 1) {
        g.strokeStyle = "#2563eb";
        g.lineWidth = 5;
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(game.route[0].x, game.route[0].z);
        for (const p of game.route.slice(1)) g.lineTo(p.x, p.z);
        g.stroke();
      }

      const upright = (x: number, z: number, fn: () => void) => {
        g.save();
        g.translate(x, z);
        g.rotate(-Math.PI / 4);
        g.scale(1 / scale, 1 / scale);
        fn();
        g.restore();
      };
      const pin = (x: number, z: number, color: string, label: string) =>
        upright(x, z, () => {
          g.fillStyle = color;
          g.strokeStyle = "#fff";
          g.lineWidth = 3;
          g.beginPath();
          g.arc(0, 0, 14, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.fillStyle = "#fff";
          g.font = "bold 16px system-ui";
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(label, 0, 1);
        });

      pin(STATION.x, STATION.z, "#e5484d", "⛽");
      g.fillStyle = "#94a3b8";
      for (const c of game.traffic.cars) {
        g.fillStyle = c.fleet ? "#eab308" : "#94a3b8";
        g.fillRect(c.x - 1.6, c.z - 1.6, 3.2, 3.2);
      }
      game.orders.forEach((o, i) => pin(o.pickup.x, o.pickup.z, "#f59e0b", String(i + 1)));
      const t = game.target;
      if (t && !game.navStation) {
        const isDrop = game.ride?.phase === "riding" || game.ride?.phase === "leaving";
        pin(t.x, t.z, isDrop ? "#dc2626" : "#16a34a", isDrop ? "Б" : "А");
      }

      upright(pl.x, pl.z, () => {
        // направление носа на повёрнутой карте
        const fx = Math.sin(pl.h);
        const fz = Math.cos(pl.h);
        g.rotate(Math.atan2((fx + fz) * k, (fx - fz) * k) + Math.PI / 2);
        g.fillStyle = "#facc15";
        g.strokeStyle = "#111";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, -18);
        g.lineTo(13, 14);
        g.lineTo(0, 7);
        g.lineTo(-13, 14);
        g.closePath();
        g.fill();
        g.stroke();
      });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [game, overview]);

  return <canvas ref={ref} className="h-full w-full" />;
}
