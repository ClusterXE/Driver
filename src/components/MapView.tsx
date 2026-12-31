import { useEffect, useRef } from "react";
import { CHALLENGES } from "../game/challenges";
import { STATION, GARAGE } from "../game/city";
import type { Game } from "../game/engine";
import { BOUNDS, CANAL, COUNTRY, EDGES, NODES, POND, RAIL_X, RIVER, X, Z, lightState, pointOn, zoneOf } from "../game/map";

const PX = 3; // пикселей подложки на метр
/** карта вместе с загородом */
const MAP = { ...BOUNDS, x1: COUNTRY.x1, z1: COUNTRY.z1 };

const THEMES = {
  day: {
    land: "#222222", block: "#292929", park: "#333333", plaza: "#323232", water: "#3d3d3d", building: "#393939", tall: "#474747",
    casing: "#151515", road: "#616161", yard: "#4b4b4b", path: "#5f5f5f", rail: "#929292", text: "#e7e7e7", halo: "#2a2a2a",
  },
  night: {
    land: "#111111", block: "#161616", park: "#1d1d1d", plaza: "#1a1a1a", water: "#1f1f1f", building: "#212121", tall: "#2b2b2b",
    casing: "#0d0d0d", road: "#414141", yard: "#303030", path: "#3e3e3e", rail: "#5f5f5f", text: "#969696", halo: "#151515",
  },
};

function baseMap(game: Game, night: boolean) {
  const t = THEMES[night ? "night" : "day"];
  const cv = document.createElement("canvas");
  cv.width = (MAP.x1 - MAP.x0) * PX;
  cv.height = (MAP.z1 - BOUNDS.z0) * PX;
  const g = cv.getContext("2d")!;
  g.scale(PX, PX);
  g.translate(-BOUNDS.x0, -BOUNDS.z0);
  g.fillStyle = t.land;
  g.fillRect(BOUNDS.x0, BOUNDS.z0, cv.width, cv.height);
  for (let i = 0; i < X.length - 1; i++)
    for (let j = 0; j < Z.length - 1; j++) {
      const zone = zoneOf(i, j);
      g.fillStyle = zone === "park" || zone === "forest" ? t.park : zone === "plaza" ? t.plaza : t.block;
      g.fillRect(X[i], Z[j], X[i + 1] - X[i], Z[j + 1] - Z[j]);
    }
  g.fillStyle = t.water;
  g.fillRect(MAP.x0, RIVER.z0, MAP.x1 - MAP.x0, RIVER.z1 - RIVER.z0);
  g.beginPath();
  g.ellipse(566, 62, 24, 19, 0, 0, 7);
  g.fill();
  g.fillRect(CANAL.x0, CANAL.z0, CANAL.x1 - CANAL.x0, BOUNDS.z1 - CANAL.z0);
  g.beginPath();
  g.arc(POND.x, POND.z, POND.r, 0, 7);
  g.fill();
  for (const f of game.city.footprints) {
    g.fillStyle = f.tone === 1 ? t.tall : t.building;
    g.beginPath();
    g.rect(f.x0 + 0.4, f.z0 + 0.4, f.x1 - f.x0 - 0.8, f.z1 - f.z0 - 0.8);
    g.fill();
  }
  g.strokeStyle = t.rail;
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(RAIL_X, BOUNDS.z0);
  g.lineTo(RAIL_X, BOUNDS.z1);
  g.stroke();
  g.strokeStyle = t.land;
  g.lineWidth = 1.8;
  g.setLineDash([4, 4]);
  g.stroke();
  g.setLineDash([]);

  g.lineCap = "round";
  g.lineJoin = "round";
  const lines = (kind: string, width: number, color: string) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (const e of EDGES) {
      if (e.kind !== kind) continue;
      g.moveTo(e.pts[0].x, e.pts[0].z);
      for (const p of e.pts.slice(1)) g.lineTo(p.x, p.z);
    }
    g.stroke();
  };
  lines("park", 5, t.path);
  lines("yard", 6.5, t.casing);
  lines("yard", 4.5, t.yard);
  lines("street", 12, t.casing);
  lines("street", 9.4, t.road);
  lines("road", 12, t.casing);
  lines("road", 9.4, t.road);
  return cv;
}

/** Векторная карта навигатора: «по курсу» или общий вид, совпадающий с камерой */
export default function MapView({ game, overview }: { game: Game; overview: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!;
    const g = cv.getContext("2d")!;
    const cache: Partial<Record<"day" | "night", HTMLCanvasElement>> = {};
    let raf = 0;
    let angle: number | null = null;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dpr = Math.min(2, window.devicePixelRatio || 1) * 1.25;
      const w = Math.round(cv.clientWidth * dpr);
      const h = Math.round(cv.clientHeight * dpr);
      if (!w) return;
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      const night = game.hour >= 20 || game.hour < 6;
      const theme = night ? "night" : "day";
      const t = THEMES[theme];
      const base = (cache[theme] ??= baseMap(game, night));
      const pl = game.player;

      const want = overview ? Math.PI / 4 : -Math.PI / 2 - Math.atan2(Math.cos(pl.h), Math.sin(pl.h));
      angle = angle === null ? want : angle + Math.atan2(Math.sin(want - angle), Math.cos(want - angle)) * 0.12;
      const scale = overview ? Math.min(w / 920, h / 420) : (dpr * 1.85) / (1 + Math.abs(pl.speed) / 45);
      const cx = overview ? (MAP.x0 + MAP.x1) / 2 : pl.x;
      const cz = overview ? (BOUNDS.z0 + BOUNDS.z1) / 2 : pl.z;
      const ox = w / 2;
      const oy = overview ? h / 2 : h * 0.66;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const toScreen = (x: number, z: number) => ({ x: ox + ((x - cx) * cos - (z - cz) * sin) * scale, y: oy + ((x - cx) * sin + (z - cz) * cos) * scale });

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = t.land;
      g.fillRect(0, 0, w, h);
      g.translate(ox, oy);
      g.rotate(angle);
      g.scale(scale, scale);
      g.translate(-cx, -cz);
      g.drawImage(base, MAP.x0, MAP.z0, base.width / PX, base.height / PX);

      // маршрут
      const pts = game.route?.points;
      if (pts && pts.length > 1) {
        const path = () => {
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].z);
          for (const p of pts.slice(1)) g.lineTo(p.x, p.z);
        };
        const px = dpr / scale;
        g.lineCap = "round";
        g.lineJoin = "round";
        path();
        g.strokeStyle = "rgba(123,123,123,.25)";
        g.lineWidth = 11 * px;
        g.stroke();
        g.strokeStyle = "#757575";
        g.lineWidth = 5 * px;
        g.stroke();
        g.strokeStyle = "rgba(255,255,255,.85)";
        g.lineWidth = 1.6 * px;
        g.setLineDash([3 * px, 11 * px]);
        g.lineDashOffset = -(now / 45) * px;
        g.stroke();
        g.setLineDash([]);
      }
      // пробки и аварии
      for (const i of game.incidents.list) {
        const half = i.half;
        g.lineCap = "round";
        g.strokeStyle = i.type === "jam" || i.type === "crash" ? "rgba(104,104,104,.85)" : "rgba(162,162,162,.85)";
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(i.x - i.ux * half, i.z - i.uz * half);
        g.lineTo(i.x + i.ux * half, i.z + i.uz * half);
        g.stroke();
      }
      // переезды
      for (const b of game.city.barriers) {
        if (!game.traffic.crossingClosed(b.z)) continue;
        g.fillStyle = "#686868";
        g.fillRect(RAIL_X - 6, b.z - 1.5, 12, 3);
      }

      // всё, что должно оставаться вертикальным, рисуется в экранных координатах
      g.setTransform(1, 0, 0, 1, 0, 0);
      const u = dpr;
      const visible = (p: { x: number; y: number }) => p.x > -40 && p.x < w + 40 && p.y > -20 && p.y < h + 20;
      if (!overview) {
        g.font = `600 ${8.5 * u}px ui-sans-serif, system-ui`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        const used = new Set<string>();
        for (const e of EDGES) {
          if (e.kind !== "street" || e.len < 30 || used.has(e.name)) continue;
          const m = pointOn(e, e.len / 2);
          if (Math.hypot(m.x - pl.x, m.z - pl.z) > 70) continue;
          const p = toScreen(m.x, m.z);
          if (!visible(p)) continue;
          used.add(e.name);
          let a = Math.atan2(m.dz, m.dx) + angle;
          a = Math.atan2(Math.sin(a), Math.cos(a));
          if (Math.abs(a) > Math.PI / 2) a += Math.PI;
          g.save();
          g.translate(p.x, p.y);
          g.rotate(a);
          g.lineWidth = 3 * u;
          g.strokeStyle = t.halo;
          g.strokeText(e.name.toUpperCase(), 0, 0);
          g.fillStyle = t.text;
          g.fillText(e.name.toUpperCase(), 0, 0);
          g.restore();
        }
        for (const n of NODES) {
          if (!n.signal) continue;
          const p = toScreen(n.x, n.z);
          if (!visible(p)) continue;
          const s = lightState(game.clockTime, n.id, Math.abs(Math.sin(pl.h)) > 0.7).s;
          g.fillStyle = "#0d0d0d";
          g.beginPath();
          g.rect(p.x - 5 * u, p.y - 5 * u, 10 * u, 10 * u);
          g.fill();
          g.fillStyle = s === "g" ? "#adadad" : s === "y" ? "#4a4a4a" : "#686868";
          g.beginPath();
          g.rect(p.x - 2.5 * u, p.y - 2.5 * u, 5 * u, 5 * u);
          g.fill();
        }
      }

      const chip = (x: number, z: number, label: string, color: string, clamp = false) => {
        const p = toScreen(x, z);
        if (clamp) {
          p.x = Math.max(14 * u, Math.min(w - 14 * u, p.x));
          p.y = Math.max(26 * u, Math.min(h - 26 * u, p.y));
        } else if (!visible(p)) return;
        g.fillStyle = color;
        g.strokeStyle = "#fff";
        g.lineWidth = 1.5 * u;
        g.beginPath();
        g.rect(p.x - 7.5 * u, p.y - 7.5 * u, 15 * u, 15 * u);
        g.fill();
        g.stroke();
        g.fillStyle = "#fff";
        g.font = `700 ${9 * u}px ui-sans-serif, system-ui`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(label, p.x, p.y + u * 0.5);
      };
      for (const e of game.life.events) chip(e.x, e.z, "С", night ? "#292929" : "#535353");
      for (const i of game.incidents.list) chip(i.x, i.z, "!", "#3a3a3a");
      chip(STATION.x, STATION.z - 8, "Т", "#a6a6a6");
      chip(GARAGE.x, GARAGE.z - 8, "G", "#606060", game.navGarage);
      if (!game.challenges.active) for (const c of CHALLENGES) chip(c.at[0], c.at[1], "Ч", "#434343");
      const special = game.special?.goal ?? game.challenges.goal ?? game.school?.goal;
      if (special) chip(special.x, special.z, "З", "#535353", true);
      for (const c of game.pursuit.list) if (!c.dead && c.g.visible) chip(c.x, c.z, "!", c.kind === "police" ? "#606060" : "#181818");
      if (game.mission) chip(game.mission.spot.x, game.mission.spot.z, "З", "#555555", true);
      else if (game.ride) {
        const o = game.ride.order;
        if (game.ride.phase !== "riding" && game.ride.phase !== "leaving") chip(o.pickup.x, o.pickup.z, "A", "#919191", true);
        chip(o.dropoff.x, o.dropoff.z, "B", "#686868", game.ride.phase === "riding");
      } else
        game.orders.forEach((o, i) => chip(o.pickup.x, o.pickup.z, String(i + 1), "#848484"));

      // машина
      const me = toScreen(pl.x, pl.z);
      g.translate(me.x, me.y);
      g.rotate(Math.atan2(Math.cos(pl.h), Math.sin(pl.h)) + angle + Math.PI / 2);
      g.fillStyle = "rgba(182,182,182,.22)";
      g.beginPath();
      g.rect(-12 * u, -12 * u, 24 * u, 24 * u);
      g.fill();
      g.fillStyle = "#b6b6b6";
      g.strokeStyle = "#fff";
      g.lineWidth = 2 * u;
      g.beginPath();
      g.moveTo(0, -9 * u);
      g.lineTo(7 * u, 7 * u);
      g.lineTo(0, 3.5 * u);
      g.lineTo(-7 * u, 7 * u);
      g.closePath();
      g.fill();
      g.stroke();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [game, overview]);

  return <canvas ref={ref} className="h-full w-full" />;
}
