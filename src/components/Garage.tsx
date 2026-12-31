// Гараж-шоурум: подиум, вращение мышью, камеры, фоны, настройка шасси, мастерская и мастерство.
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { buildCar, cityMaterial, uniforms } from "../game/assets";
import { CARS } from "../game/economy";
import { PAINTS, PARTS, SLOT_NAMES, TUNE_STAGES, applyLook, perkText, rewardsFor, tuned, type Look, type Slot } from "../game/cosmetics";
import { MISSIONS } from "../game/missions";
import { SPECIALS } from "../game/specials";
import type { Game } from "../game/engine";
import { MASTERY, mastery } from "../game/tycoon";
import { money } from "./ui";

const BACKDROPS = [
  { name: "Студия", bg: 0x111112, a: 0xf5f5f5, b: 0x8a8a8a },
  { name: "Закат", bg: 0x3a1c2e, a: 0xfb7185, b: 0xfb923c },
  { name: "Неон", bg: 0x0b0a24, a: 0xa855f7, b: 0x22d3ee },
  { name: "Белый куб", bg: 0xc9ced8, a: 0x111827, b: 0xe11d48 },
];
const VIEWS = [
  { name: "3/4", yaw: 0.65, dist: 10.5, h: 3.4 },
  { name: "Бок", yaw: Math.PI / 2, dist: 11, h: 1.8 },
  { name: "Нос", yaw: 0, dist: 8.5, h: 2 },
  { name: "Корма", yaw: Math.PI, dist: 8.5, h: 2.6 },
  { name: "Сверху", yaw: 0.65, dist: 9, h: 9 },
];

interface Ctl {
  yaw: number;
  view: number;
  auto: boolean;
  drag: boolean;
  zoom: number;
  backdrop: number;
}

interface Scene3D {
  dispose: () => void;
  show: (i: number, look: Look | undefined) => void;
  photo: () => string;
}

function mountScene(host: HTMLDivElement, ctl: { current: Ctl }): Scene3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const bg = new THREE.Color(BACKDROPS[0].bg);
  scene.background = bg;
  scene.fog = new THREE.Fog(BACKDROPS[0].bg, 18, 46);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const sun = new THREE.DirectionalLight(0xffffff, 1.7);
  sun.position.set(5, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -9;
  sc.right = sc.top = 9;
  const rimA = new THREE.PointLight(0xffffff, 60, 30);
  rimA.position.set(-7, 3, -4);
  const rimB = new THREE.PointLight(0xffffff, 60, 30);
  rimB.position.set(7, 3, -4);
  scene.add(sun, rimA, rimB, new THREE.HemisphereLight(0xdbeafe, 0x1f2937, 1.3));

  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const glowA = new THREE.MeshBasicMaterial();
  const glowB = new THREE.MeshBasicMaterial();
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    scene.add(mesh);
    return mesh;
  };
  const floor = add(new THREE.BoxGeometry(60, 0.2, 60), new THREE.MeshPhongMaterial({ color: 0x1b1f2a, shininess: 120, specular: 0x555566 }), 0, -0.35, 0);
  floor.receiveShadow = true;
  // подиум
  const deck = add(new THREE.CylinderGeometry(4.2, 4.5, 0.3, 8), new THREE.MeshPhongMaterial({ color: 0x3b4252, shininess: 80 }), 0, -0.14, 0);
  deck.receiveShadow = true;
  add(new THREE.TorusGeometry(4.35, 0.05, 6, 8).rotateX(Math.PI / 2), glowA, 0, 0.03, 0);
  // стены из панелей с подсветкой вокруг подиума
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const x = Math.sin(a) * 17;
    const z = Math.cos(a) * 17;
    add(new THREE.BoxGeometry(5.6, 7, 0.4), lam(0x252b39), x, 3.3, z, a);
    add(new THREE.BoxGeometry(0.14, 6, 0.1), k % 2 ? glowA : glowB, x * 0.975 + Math.cos(a) * 2.6, 3.2, z * 0.975 - Math.sin(a) * 2.6, a);
    add(new THREE.BoxGeometry(3.2, 0.1, 0.12), k % 2 ? glowB : glowA, x * 0.975, 5.6, z * 0.975, a);
    if (k % 4 === 2) {
      for (let t = 0; t < 3; t++) add(new THREE.TorusGeometry(0.62, 0.28, 8, 18).rotateX(Math.PI / 2), lam(0x111318), x * 0.82, t * 0.52, z * 0.82);
    } else if (k % 4 === 0) {
      add(new THREE.BoxGeometry(2.2, 1.3, 0.9), lam(0xb91c1c), x * 0.84, 0.4, z * 0.84, a);
      add(new THREE.BoxGeometry(2.3, 0.12, 1), lam(0x9ca3af), x * 0.84, 1.1, z * 0.84, a);
    }
  }
  for (const x of [-4, 0, 4]) add(new THREE.BoxGeometry(0.3, 0.12, 9), new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }), x, 7.4, 0);

  const mat = cityMaterial();
  let car: THREE.Group | null = null;
  let shown = -1;
  let intro = 0;

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 58 : 36;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);
  let px = 0;
  const down = (e: PointerEvent) => {
    ctl.current.drag = true;
    ctl.current.auto = false;
    px = e.clientX;
    renderer.domElement.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!ctl.current.drag) return;
    ctl.current.yaw -= (e.clientX - px) * 0.009;
    px = e.clientX;
  };
  const up = () => (ctl.current.drag = false);
  const wheel = (e: WheelEvent) => (ctl.current.zoom = Math.max(0.6, Math.min(1.5, ctl.current.zoom + Math.sign(e.deltaY) * 0.08)));
  const el = renderer.domElement;
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("wheel", wheel, { passive: true });

  let raf = 0;
  let yaw = ctl.current.yaw;
  const pos = new THREE.Vector3(0, 3.4, 10.5);
  const render = () => {
    // в гараже сухо и светло, что бы ни было на улице
    const saved = [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value];
    uniforms.uSnow.value = uniforms.uWet.value = 0;
    uniforms.uNight.value = 0.2;
    renderer.render(scene, camera);
    [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value] = saved;
  };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const c = ctl.current;
    if (c.auto) c.yaw += 0.0035;
    yaw += (c.yaw - yaw) * 0.12;
    const v = VIEWS[c.view];
    const d = v.dist * c.zoom;
    pos.lerp(new THREE.Vector3(0, v.h, d), 0.08);
    camera.position.copy(pos);
    camera.lookAt(0, 0.4, 0);
    const b = BACKDROPS[c.backdrop];
    bg.set(b.bg);
    (scene.fog as THREE.Fog).color.set(b.bg);
    glowA.color.set(b.a);
    glowB.color.set(b.b);
    rimA.color.set(b.a);
    rimB.color.set(b.b);
    if (car) {
      intro += (1 - intro) * 0.2;
      car.rotation.y = -yaw;
      car.position.x = (1 - intro) * 7;
    }
    render();
  };
  raf = requestAnimationFrame(frame);
  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
    show(i, look) {
      if (car) scene.remove(car);
      const made = buildCar(CARS[i].model, mat);
      applyLook(made, look);
      car = made.group;
      car.scale.setScalar(1.25);
      car.traverse((o) => (o.castShadow = true));
      if (shown !== i) intro = 0;
      shown = i;
      scene.add(car);
    },
    photo() {
      render();
      return el.toDataURL("image/png");
    },
  };
}

const TABS = [["cars", "Автосалон"], ["paint", "Покраска"], ["parts", "Обвес"], ["tune", "Тюнинг"], ["shop", "Мастерская"], ["mastery", "Мастерство"], ["trophy", "Трофеи"]] as const;
type Tab = (typeof TABS)[number][0];

const QUESTS: Record<string, string> = Object.fromEntries([...Object.values(SPECIALS), ...MISSIONS].map((q) => [q.id, `${q.title}`]));
const SETUP = [
  { key: "gear", name: "Передачи", low: "Разгон", high: "Скорость" },
  { key: "susp", name: "Подвеска", low: "Мягкая", high: "Жёсткая" },
  { key: "tire", name: "Шины", low: "Эко", high: "Цепкие" },
] as const;

function Stat({ name, value, base, max, text }: { name: string; value: number; base: number; max: number; text: string }) {
  const pct = (v: number) => Math.max(4, Math.min(100, (v / max) * 100));
  const better = value >= base;
  return (
    <div>
      <div className="flex justify-between text-[12px]"><span className="uppercase text-slate-300">{name}</span><b className="tabular-nums">{text}</b></div>
      <div className="relative h-1.5 bg-white/10">
        <div className={`absolute inset-y-0 left-0 ${better ? "bg-emerald-400" : "bg-rose-400"}`} style={{ width: `${pct(Math.max(value, base))}%` }} />
        <div className="absolute inset-y-0 left-0 bg-white" style={{ width: `${pct(Math.min(value, base))}%` }} />
      </div>
    </div>
  );
}

function Action({ children, onClick, disabled, tone = "bg-accent-500 text-black hover:bg-neutral-300" }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: string }) {
  return (
    <button disabled={disabled} onClick={(e) => { onClick(); e.currentTarget.blur(); }}
      className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-[13px] font-black uppercase italic transition active:scale-[.98] disabled:bg-white/10 disabled:text-slate-400 ${tone.includes("accent") ? "" : "text-white"} ${tone}`}>
      {children}
    </button>
  );
}

export default function Garage({ game }: { game: Game }) {
  const s = game.save;
  const [i, setI] = useState(() => Math.max(0, CARS.findIndex((c) => c.id === s.car)));
  const [tab, setTab] = useState<Tab>("cars");
  const [slot, setSlot] = useState<Slot>("spoiler");
  const [, redraw] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const view = useRef<Scene3D | null>(null);
  const ctl = useRef<Ctl>({ yaw: 0.65, view: 0, auto: true, drag: false, zoom: 1, backdrop: 0 });
  const set = (patch: Partial<Ctl>) => {
    Object.assign(ctl.current, patch);
    redraw((n) => n + 1);
  };

  useEffect(() => {
    view.current = mountScene(host.current!, ctl);
    return () => view.current?.dispose();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.code === "ArrowLeft" || e.code === "KeyA") setI((v) => (v + CARS.length - 1) % CARS.length);
      if (e.code === "ArrowRight" || e.code === "KeyD") setI((v) => (v + 1) % CARS.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const c = CARS[i];
  const look = s.looks[c.id];
  const lookKey = JSON.stringify(look ?? {});
  useEffect(() => {
    view.current?.show(i, look);
    strip.current?.children[i]?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [i, lookKey]);

  const stats = tuned(c, look);
  const current = tuned(CARS.find((q) => q.id === s.car) ?? CARS[0], s.looks[s.car]);
  const owned = s.owned.includes(c.id);
  const locked = !owned && s.level < (c.level ?? 1);
  const stage = look?.stage ?? 0;
  const nextStage = TUNE_STAGES[stage + 1];
  const rank = mastery(s, c.id);
  const tile = "flex flex-col items-center gap-0.5 rounded-md px-1 py-1.5 text-center text-[11px] ring-1 transition";
  const state = (id: string, price: number, reward?: string, on?: boolean) =>
    on ? <b className="text-emerald-300">Установлено</b> : game.hasPart(id, reward) || id === "stock" ? <span className="text-slate-400">есть</span> : reward ? <span className="text-violet-300">трофей</span> : <b>{money(price)}</b>;
  const serviceCost = (k: "fuel" | "repair") => Math.ceil(game.serviceCost(k) * (game.atStation ? 1 : 0.6));

  const photo = () => {
    const a = document.createElement("a");
    a.href = view.current!.photo();
    a.download = `driver-${c.id}.png`;
    a.click();
  };
  const shuffle = () => {
    const own = PAINTS.filter((p) => p.id === "stock" || game.hasPart(p.id, p.reward));
    game.equip(c.id, "paint", own[Math.floor(Math.random() * own.length)].id);
    for (const k of Object.keys(SLOT_NAMES) as Slot[]) {
      const list = PARTS.filter((p) => p.slot === k && game.hasPart(p.id, p.reward) && game.save.looks[c.id]?.[k] !== p.id);
      if (list.length) game.equip(c.id, k, list[Math.floor(Math.random() * list.length)].id);
    }
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#0d0d0d] text-white">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 sm:px-6">
        <div className="text-2xl font-black uppercase italic">Гараж</div>
        <nav className="order-3 flex w-full gap-1 overflow-x-auto lg:order-none lg:w-auto">
          {TABS.map(([id, name]) => (
            <button key={id} onClick={(e) => { setTab(id); e.currentTarget.blur(); }}
              className={`whitespace-nowrap border-b-4 px-2.5 py-1 text-[12px] font-black uppercase italic ${tab === id ? "border-accent-500" : "border-transparent text-slate-400 hover:text-white"}`}>{name}</button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <b className="text-lg italic tabular-nums">{money(s.money)}</b>
          <button onClick={() => game.closeGarage()} className="rounded-md bg-white px-3 py-1.5 text-[12px] font-black uppercase italic text-black">Выехать</button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="relative min-h-[34vh] flex-1">
          <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
          <div className="pointer-events-none absolute left-4 top-2">
            <div className="text-3xl font-black uppercase italic drop-shadow-[0_2px_8px_#000] sm:text-4xl">{c.name}</div>
            <div className="flex gap-2 text-[12px] font-bold">
              <span className="-skew-x-12 bg-accent-500 px-2 text-black">×{stats.mult}</span>
              <span className="-skew-x-12 bg-white px-2 text-black">{MASTERY[rank.level].name}</span>
            </div>
          </div>
          <div className="absolute bottom-2 left-2 right-2 flex flex-wrap items-end gap-1">
            {VIEWS.map((v, k) => (
              <button key={v.name} onClick={(e) => { set({ view: k, yaw: v.yaw, auto: false }); e.currentTarget.blur(); }}
                className={`rounded px-2 py-1 text-[11px] font-bold ${ctl.current.view === k ? "bg-white text-black" : "bg-black/55"}`}>{v.name}</button>
            ))}
            <button onClick={(e) => { set({ auto: !ctl.current.auto }); e.currentTarget.blur(); }} className={`rounded px-2 py-1 text-[11px] font-bold ${ctl.current.auto ? "bg-accent-500 text-black" : "bg-black/55"}`}>Вращение</button>
            <button onClick={(e) => { set({ backdrop: (ctl.current.backdrop + 1) % BACKDROPS.length }); e.currentTarget.blur(); }} className="rounded bg-black/55 px-2 py-1 text-[11px] font-bold">{BACKDROPS[ctl.current.backdrop].name}</button>
            <button onClick={(e) => { photo(); e.currentTarget.blur(); }} className="rounded bg-black/55 px-2 py-1 text-[11px] font-bold">Фото</button>
          </div>
        </div>

        <aside className="flex max-h-[42vh] w-full shrink-0 flex-col gap-2 overflow-y-auto bg-[#161616] p-3 md:max-h-none md:w-[340px]">
          {tab === "cars" && (
            <>
              <div className="text-[13px] text-slate-300">{c.desc}</div>
              <Stat name="Скорость" value={stats.maxSpeed} base={current.maxSpeed} max={44} text={`${Math.round(stats.maxSpeed * 3.6)} км/ч`} />
              <Stat name="Разгон" value={stats.accel} base={current.accel} max={20} text={stats.accel.toFixed(1)} />
              <Stat name="Торможение" value={stats.brake} base={current.brake} max={33} text={stats.brake.toFixed(0)} />
              <Stat name="Сцепление" value={stats.grip} base={current.grip} max={17} text={stats.grip.toFixed(1)} />
              <Stat name="Комфорт" value={stats.comfort} base={current.comfort} max={0.85} text={`${Math.round(stats.comfort * 100)}%`} />
              <Stat name="Тариф" value={stats.mult} base={current.mult} max={2.8} text={`×${stats.mult}`} />
              <div className="mt-auto">
                {owned ? (
                  <Action tone="bg-emerald-600 hover:bg-emerald-500" disabled={s.car === c.id} onClick={() => game.buyCar(c.id)}>{s.car === c.id ? "Вы за рулём" : "Сесть за руль"}</Action>
                ) : c.reward ? (
                  <Action disabled onClick={() => {}}>Награда за «Охотников за привидениями»</Action>
                ) : locked ? (
                  <Action disabled onClick={() => {}}><span>с {c.level} уровня</span><span>{money(c.price)}</span></Action>
                ) : (
                  <Action disabled={s.money < c.price} onClick={() => game.buyCar(c.id)}><span>Купить</span><span>за {money(c.price)}</span></Action>
                )}
              </div>
            </>
          )}
          {!owned && (tab === "paint" || tab === "tune" || tab === "parts") && (
            <>
              <div className="py-4 text-center text-[13px] text-slate-300">Сначала купите эту машину</div>
              <Action onClick={() => setTab("cars")}>В автосалон</Action>
            </>
          )}
          {owned && tab === "paint" && (
            <div className="grid grid-cols-3 gap-1.5">
              {PAINTS.map((p) => {
                const on = (look?.paint ?? "stock") === p.id;
                return (
                  <button key={p.id} onClick={() => game.equip(c.id, "paint", p.id)} className={`${tile} ${on ? "bg-white/10 ring-white" : "ring-white/10 hover:bg-white/5"}`}>
                    <i className="h-8 w-full -skew-x-12 rounded-sm" style={{ background: p.color < 0 ? "linear-gradient(90deg,#c9c9c9,#fafafa,#a5a5a5)" : `#${p.color.toString(16).padStart(6, "0")}` }} />
                    <span className="leading-tight">{p.name}</span>
                    {state(p.id, p.price, p.reward, on)}
                  </button>
                );
              })}
            </div>
          )}
          {owned && tab === "parts" && (
            <>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(SLOT_NAMES) as Slot[]).map((k) => (
                  <button key={k} onClick={(e) => { setSlot(k); e.currentTarget.blur(); }} className={`rounded px-2 py-1 text-[11px] font-bold uppercase ${slot === k ? "bg-accent-500" : "bg-white/10"}`}>{SLOT_NAMES[k]}</button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PARTS.filter((p) => p.slot === slot).map((p) => {
                  const on = look?.[slot] === p.id;
                  return (
                    <button key={p.id} onClick={() => game.equip(c.id, slot, p.id)} className={`${tile} ${on ? "bg-white/10 ring-white" : "ring-white/10 hover:bg-white/5"}`}>
                      <span className="h-6 w-1.5 bg-white" />
                      <b className="leading-tight">{p.name}</b>
                      <span className="text-[11px] text-sky-300">{perkText(p.perk)}</span>
                      {state(p.id, p.price, p.reward, on)}
                    </button>
                  );
                })}
              </div>
              <Action tone="bg-white/15 hover:bg-white/25" onClick={shuffle}>Случайный образ из своих</Action>
            </>
          )}
          {owned && tab === "tune" && (
            <>
              <b className="text-[14px] uppercase italic">Чип-тюнинг · {TUNE_STAGES[stage].name}</b>
              <div className="flex gap-1">{[1, 2, 3].map((n) => <i key={n} className={`h-2 flex-1 -skew-x-12 ${stage >= n ? "bg-accent-500" : "bg-white/10"}`} />)}</div>
              {nextStage ? (
                <Action disabled={s.money < nextStage.cost} onClick={() => game.tuneCar(c.id)}><span>{nextStage.name}</span><span>за {money(nextStage.cost)}</span></Action>
              ) : <div className="text-[12px] text-emerald-300">Максимум</div>}
              <b className="mt-2 text-[14px] uppercase italic">Настройка шасси</b>
              {SETUP.map((p) => {
                const v = look?.setup?.[p.key] ?? 0;
                return (
                  <div key={p.key}>
                    <div className="text-[12px] uppercase text-slate-300">{p.name}</div>
                    <input type="range" min={-2} max={2} step={1} value={v} onChange={(e) => game.setSetup(c.id, p.key, Number(e.target.value))} className="w-full accent-[#4a4a4a]" />
                    <div className="flex justify-between text-[11px] text-slate-400"><span>{p.low}</span><span>{p.high}</span></div>
                  </div>
                );
              })}
              <div className="text-[12px] font-bold tabular-nums">{Math.round(stats.maxSpeed * 3.6)} км/ч · разгон {stats.accel.toFixed(1)} · сцепление {stats.grip.toFixed(1)} · комфорт {Math.round(stats.comfort * 100)}%</div>
              <b className="mt-2 text-[14px] uppercase italic">Именной номер</b>
              <input value={look?.plate ?? ""} maxLength={9} placeholder="DRIVER 01" onChange={(e) => game.setPlate(c.id, e.target.value)}
                className="w-full shrink-0 rounded-md bg-white px-3 py-1.5 text-center text-base font-black uppercase tracking-widest text-black outline-none" />
            </>
          )}
          {tab === "shop" && (
            <>
              {([["Состояние кузова", s.health], ["Топливо", s.fuel], ["Чистота", s.clean]] as const).map(([name, v]) => (
                <div key={name}>
                  <div className="flex justify-between text-[12px] uppercase"><span>{name}</span><b>{Math.round(v)}%</b></div>
                  <div className="h-2 bg-white/10"><div className={`h-full ${v > 60 ? "bg-emerald-400" : v > 30 ? "bg-orange-400" : "bg-rose-500"}`} style={{ width: `${v}%` }} /></div>
                </div>
              ))}
              <Action disabled={serviceCost("repair") <= 0 || s.money < serviceCost("repair")} onClick={() => game.garageService("repair")}><span>Ремонт</span><span>{money(serviceCost("repair"))}</span></Action>
              <Action disabled={serviceCost("fuel") <= 0 || s.money < serviceCost("fuel")} onClick={() => game.garageService("fuel")}><span>Заправка</span><span>{money(serviceCost("fuel"))}</span></Action>
              <Action disabled={s.clean >= 99 || s.money < game.washCost()} onClick={() => game.washCar()}><span>Мойка</span><span>{money(game.washCost())}</span></Action>
              <Action tone="bg-white/15 hover:bg-white/25" onClick={() => game.horn()}>Проверить клаксон</Action>
            </>
          )}
          {tab === "mastery" && (
            <>
              <div className="flex items-baseline justify-between"><b className="text-xl uppercase italic">{MASTERY[rank.level].name}</b><b className="tabular-nums">{rank.km.toFixed(1)} км</b></div>
              <div className="h-2 bg-white/10"><div className="h-full bg-accent-500" style={{ width: `${rank.progress * 100}%` }} /></div>
              {MASTERY.map((m, k) => (
                <div key={m.name} className={`flex items-center gap-2 rounded-md px-3 py-2 ring-1 ${k <= rank.level ? "bg-emerald-400/10 ring-emerald-400/40" : "ring-white/10"}`}>
                  <b className="w-6 text-center italic">{k + 1}</b>
                  <div className="min-w-0 flex-1"><div className="text-[13px] font-bold">{m.name}</div><div className="text-[12px] text-slate-300">{m.perk}</div></div>
                  <span className="text-[12px] tabular-nums">{m.km} км</span>
                </div>
              ))}
            </>
          )}
          {tab === "trophy" && Object.entries(QUESTS).map(([id, name]) => {
            const done = s.missionsDone.includes(id);
            return (
              <div key={id} className={`shrink-0 rounded-md px-3 py-1.5 text-[12px] ring-1 ${done ? "bg-emerald-400/10 ring-emerald-400/40" : "ring-white/10"}`}>
                <b>{done ? "Открыто:" : "Закрыто:"} {name}</b>
                <div className={done ? "text-emerald-200" : "text-slate-400"}>{rewardsFor(id).join(" · ")}</div>
              </div>
            );
          })}
        </aside>
      </div>

      <div ref={strip} className="flex shrink-0 gap-1.5 overflow-x-auto bg-black/60 p-2">
        {CARS.map((car, k) => {
          const mine = s.owned.includes(car.id);
          return (
            <button key={car.id} onClick={(e) => { setI(k); e.currentTarget.blur(); }}
              className={`w-36 shrink-0 rounded-md border-b-4 px-2 py-1 text-left ${k === i ? "border-accent-500 bg-white/15" : "border-transparent bg-white/5 hover:bg-white/10"}`}>
              <div className="truncate text-[12px] font-black uppercase italic">{car.name}</div>
              <div className={`text-[11px] ${s.car === car.id ? "text-emerald-300" : "text-slate-400"}`}>{s.car === car.id ? "за рулём" : mine ? "в гараже" : car.reward ? "трофей" : money(car.price)}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
