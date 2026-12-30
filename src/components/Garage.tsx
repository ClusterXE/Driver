// Гараж: 3D-зал, машины стоят в ряд под углом, стрелками выбираем и покупаем.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { buildCar, cityMaterial, uniforms } from "../game/assets";
import { CARS } from "../game/economy";
import { PAINTS, PARTS, SLOT_NAMES, TUNE_STAGES, applyLook, perkText, rewardsFor, tuned, type Look, type Slot } from "../game/cosmetics";
import { MISSIONS } from "../game/missions";
import { SPECIALS } from "../game/specials";
import type { Game } from "../game/engine";
import { Btn, money } from "./ui";

const GAP = 6.4;

interface Scene3D {
  dispose: () => void;
  /** пересобрать машину после покраски или тюнинга */
  refresh: (i: number, look: Look | undefined) => void;
  photo: () => string;
}

function mountScene(host: HTMLDivElement, index: { current: number }, pick: (i: number) => void, looks: Record<string, Look>): Scene3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151a24);
  scene.fog = new THREE.Fog(0x151a24, 24, 55);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.6);
  sun.position.set(5, 12, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -14;
  sc.right = sc.top = 14;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xdbeafe, 0x1f2937, 1.5));

  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const basic = (c: number) => new THREE.MeshBasicMaterial({ color: c });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  const len = CARS.length * GAP + 30;
  const mid = ((CARS.length - 1) * GAP) / 2;
  add(new THREE.BoxGeometry(len, 0.2, 40), lam(0x2b313d), mid, -0.12, 0).receiveShadow = true;
  add(new THREE.BoxGeometry(len, 9, 0.4), lam(0x252b38), mid, 4.4, -8);
  add(new THREE.BoxGeometry(len, 0.3, 0.1), basic(0xf59e0b), mid, 1.2, -7.75);
  for (let i = -1; i <= CARS.length; i++) {
    add(new THREE.BoxGeometry(0.12, 0.03, 8), basic(0xfacc15), i * GAP + GAP / 2, 0.01, 0);
    add(new THREE.BoxGeometry(3.6, 0.14, 0.14), basic(0xe0f2fe), i * GAP, 7, -6.8);
    add(new THREE.BoxGeometry(0.7, 9, 0.7), lam(0x3b4252), i * GAP + GAP / 2, 4.4, -7.5);
  }
  // стеллажи с шинами и инструментом
  for (let i = 0; i < CARS.length; i += 2) {
    for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(0.5, 0.22, 8, 18).rotateX(Math.PI / 2), lam(0x111318), i * GAP + 2.4, 0.25 + k * 0.45, -6);
    add(new THREE.BoxGeometry(1.4, 1.2, 0.7), lam(0xb91c1c), i * GAP + GAP - 1.8, 0.6, -6.8);
  }
  const mat = cityMaterial();
  const make = (i: number, look: Look | undefined) => {
    const car = buildCar(CARS[i].model, mat);
    applyLook(car, look);
    const g = car.group;
    g.position.set(i * GAP, 0, 0);
    g.rotation.y = 0.6; // небольшой угол, как на витрине
    g.traverse((o) => {
      o.castShadow = true;
      o.userData.car = i;
    });
    scene.add(g);
    return g;
  };
  const cars = CARS.map((c, i) => make(i, looks[c.id]));
  const disc = add(new THREE.CylinderGeometry(3, 3.2, 0.12, 40), lam(0x475569), 0, 0.02, 0);
  disc.receiveShadow = true;
  const ring = add(new THREE.TorusGeometry(3.05, 0.06, 8, 48).rotateX(Math.PI / 2), basic(0xfbbf24), 0, 0.1, 0);

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 55 : 34;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener("resize", resize);
  const ray = new THREE.Raycaster();
  const click = (e: MouseEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(cars, true)[0];
    if (hit) pick(hit.object.userData.car);
  };
  renderer.domElement.addEventListener("click", click);

  let x = index.current * GAP;
  let raf = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const goal = index.current * GAP;
    x += (goal - x) * 0.09;
    camera.position.set(x + 4.5, 4.6, 13.5);
    camera.lookAt(x, 0.6, 0);
    sun.position.x = x + 5;
    sun.target.position.x = x;
    disc.position.x = ring.position.x = x;
    cars.forEach((g, i) => (g.rotation.y = i === index.current ? 0.6 + Math.sin(now / 1400) * 0.45 : 0.6));
    // в гараже сухо и светло, что бы ни было на улице
    const saved = [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value];
    uniforms.uSnow.value = uniforms.uWet.value = 0;
    uniforms.uNight.value = 0.15;
    renderer.render(scene, camera);
    [uniforms.uSnow.value, uniforms.uWet.value, uniforms.uNight.value] = saved;
  };
  raf = requestAnimationFrame(frame);
  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
    refresh(i, look) {
      scene.remove(cars[i]);
      cars[i] = make(i, look);
    },
    photo() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    },
  };
}

function Stat({ name, value, max, text }: { name: string; value: number; max: number; text: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-20 text-slate-400">{name}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-400" style={{ width: `${Math.max(6, (value / max) * 100)}%` }} /></div>
      <b className="w-16 text-right tabular-nums">{text}</b>
    </div>
  );
}

const TABS = [["cars", "🚗 Машины"], ["paint", "🎨 Покраска"], ["tune", "⚙️ Тюнинг"], ["parts", "🧩 Обвес"], ["trophy", "🏆 Трофеи"]] as const;
type Tab = (typeof TABS)[number][0];

const QUESTS: Record<string, string> = Object.fromEntries([...Object.values(SPECIALS), ...MISSIONS].map((q) => [q.id, `${q.icon} ${q.title}`]));

export default function Garage({ game }: { game: Game }) {
  const s = game.save;
  const [i, setI] = useState(() => Math.max(0, CARS.findIndex((c) => c.id === s.car)));
  const [tab, setTab] = useState<Tab>("cars");
  const [slot, setSlot] = useState<Slot>("spoiler");
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<Scene3D | null>(null);
  const index = useRef(i);
  index.current = i;
  const go = (d: number) => setI((v) => (v + d + CARS.length) % CARS.length);

  useEffect(() => {
    view.current = mountScene(host.current!, index, setI, game.save.looks);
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
  useEffect(() => view.current?.refresh(i, look), [lookKey]);
  const stats = tuned(c, look);
  const owned = s.owned.includes(c.id);
  const locked = !owned && s.level < (c.level ?? 1);
  const arrow = "absolute top-[30%] z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-2xl ring-1 ring-white/20 backdrop-blur hover:bg-amber-400 hover:text-[#14161b]";
  const tile = "flex flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-center text-[11px] ring-1 transition disabled:opacity-40";
  const stage = look?.stage ?? 0;
  const nextStage = TUNE_STAGES[stage + 1];
  const state = (id: string, price: number, reward?: string, on?: boolean) =>
    on ? <b className="text-emerald-300">✓ стоит</b> : game.hasPart(id, reward) || id === "stock" ? <span className="text-slate-400">есть</span> : reward ? <span className="text-violet-300">🔒 трофей</span> : <span className="text-amber-300">{money(price)}</span>;

  const photo = () => {
    const a = document.createElement("a");
    a.href = view.current!.photo();
    a.download = `driver-${c.id}.png`;
    a.click();
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#151a24] text-white">
      <div ref={host} className="absolute inset-0 bottom-[38%]" />
      <header className="absolute inset-x-0 top-0 flex items-start justify-between p-4">
        <div>
          <div className="text-2xl font-extralight tracking-tight">Гараж<span className="text-amber-400">.</span></div>
          <div className="text-[11px] text-slate-400">{i + 1} из {CARS.length} · ← → чтобы листать</div>
          <Btn className="mt-1" onClick={photo}>📸 Фото машины</Btn>
        </div>
        <div className="text-right">
          <b className="text-lg tabular-nums text-amber-300">{money(s.money)}</b>
          <div className="text-[11px] text-slate-400">уровень {s.level}</div>
          <Btn className="mt-1" onClick={() => game.closeGarage()}>Выехать (Esc)</Btn>
        </div>
      </header>
      <button aria-label="Предыдущая машина" className={`${arrow} left-4`} onClick={(e) => { go(-1); e.currentTarget.blur(); }}>‹</button>
      <button aria-label="Следующая машина" className={`${arrow} right-4`} onClick={(e) => { go(1); e.currentTarget.blur(); }}>›</button>

      <div className="absolute inset-x-0 bottom-0 mx-auto flex h-[38%] min-h-[250px] w-full max-w-4xl flex-col rounded-t-3xl bg-[#10131a] ring-1 ring-white/10">
        <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 p-2">
          {TABS.map(([id, name]) => <Btn key={id} tone={tab === id ? "accent" : "ghost"} onClick={() => setTab(id)}>{name}</Btn>)}
          <div className="ml-auto whitespace-nowrap text-right text-[11px]"><b>{c.name}</b> <span className="text-amber-300">тариф ×{stats.mult}</span></div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {tab === "cars" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="text-[11px] text-slate-400">{c.desc}</div>
                <Stat name="Скорость" value={stats.maxSpeed} max={42} text={`${Math.round(stats.maxSpeed * 3.6)} км/ч`} />
                <Stat name="Разгон" value={stats.accel} max={20} text={stats.accel.toFixed(1)} />
                <Stat name="Сцепление" value={stats.grip} max={16} text={stats.grip.toFixed(1)} />
                <Stat name="Комфорт" value={stats.comfort} max={0.85} text={`${Math.round(stats.comfort * 100)}%`} />
                <Stat name="Экономия" value={0.045 - c.fuel} max={0.032} text={c.fuel <= 0.017 ? "эко" : c.fuel <= 0.025 ? "норма" : "прожорлив"} />
              </div>
              <div className="flex flex-col justify-end">
                {owned ? (
                  <Btn tone="good" className="w-full py-2" disabled={s.car === c.id} onClick={() => game.buyCar(c.id)}>{s.car === c.id ? "✓ Экипирована" : "Экипировать"}</Btn>
                ) : c.reward ? (
                  <div className="rounded-md py-2 text-center text-[11px] text-violet-300 ring-1 ring-violet-400/40">🔒 награда за задание «Охотники за привидениями»</div>
                ) : locked ? (
                  <div className="rounded-md py-2 text-center text-[11px] text-slate-400 ring-1 ring-white/10">🔒 с {c.level} уровня · {money(c.price)}</div>
                ) : (
                  <Btn tone="accent" className="w-full py-2" disabled={s.money < c.price} onClick={() => game.buyCar(c.id)}>
                    Купить за {money(c.price)}{s.money < c.price && ` · не хватает ${money(c.price - s.money)}`}
                  </Btn>
                )}
              </div>
            </div>
          )}
          {!owned && (tab === "paint" || tab === "tune" || tab === "parts") && <div className="py-6 text-center text-xs text-slate-400">Сначала купите эту машину на вкладке «Машины»</div>}
          {owned && tab === "paint" && (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-7">
              {PAINTS.map((p) => {
                const on = (look?.paint ?? "stock") === p.id;
                return (
                  <button key={p.id} onClick={() => game.equip(c.id, "paint", p.id)} className={`${tile} ${on ? "bg-white/10 ring-amber-400" : "ring-white/10 hover:bg-white/5"}`}>
                    <i className="h-7 w-7 rounded-full ring-2 ring-white/20" style={{ background: p.color < 0 ? "conic-gradient(#facc15,#f8fafc,#38bdf8,#facc15)" : `#${p.color.toString(16).padStart(6, "0")}` }} />
                    <span className="leading-tight">{p.name}</span>
                    {state(p.id, p.price, p.reward, on)}
                  </button>
                );
              })}
            </div>
          )}
          {owned && tab === "tune" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/[.04] p-3 ring-1 ring-white/10">
                <b className="text-sm">Чип-тюнинг · {TUNE_STAGES[stage].name}</b>
                <div className="my-2 flex gap-1">{[1, 2, 3].map((n) => <i key={n} className={`h-2 flex-1 rounded-full ${stage >= n ? "bg-amber-400" : "bg-white/10"}`} />)}</div>
                <div className="mb-2 text-[11px] text-slate-400">{nextStage ? `${nextStage.name}: ${nextStage.desc}` : "Выжато всё, что можно"}</div>
                {nextStage && <Btn tone="accent" className="w-full py-2" disabled={s.money < nextStage.cost} onClick={() => game.tuneCar(c.id)}>Поставить за {money(nextStage.cost)}</Btn>}
              </div>
              <div className="rounded-2xl bg-white/[.04] p-3 ring-1 ring-white/10">
                <b className="text-sm">Именной номер</b>
                <div className="mb-2 text-[11px] text-slate-400">До 9 символов, появится спереди и сзади</div>
                <input value={look?.plate ?? ""} maxLength={9} placeholder="DRIVER 01" onChange={(e) => game.setPlate(c.id, e.target.value)}
                  className="w-full rounded-lg bg-white px-3 py-1.5 text-center text-base font-bold uppercase tracking-widest text-[#14161b] outline-none" />
                <Btn className="mt-2 w-full py-1.5" onClick={() => game.horn()}>📯 Проверить клаксон</Btn>
              </div>
            </div>
          )}
          {owned && tab === "parts" && (
            <>
              <div className="mb-2 flex flex-wrap gap-1">
                {(Object.keys(SLOT_NAMES) as Slot[]).map((k) => <Btn key={k} tone={slot === k ? "good" : "ghost"} onClick={() => setSlot(k)}>{SLOT_NAMES[k]}</Btn>)}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-5">
                {PARTS.filter((p) => p.slot === slot).map((p) => {
                  const on = look?.[slot] === p.id;
                  return (
                    <button key={p.id} onClick={() => game.equip(c.id, slot, p.id)} title={on ? "Снять" : "Поставить"} className={`${tile} ${on ? "bg-white/10 ring-amber-400" : "ring-white/10 hover:bg-white/5"}`}>
                      <span className="text-2xl">{p.icon}</span>
                      <b className="leading-tight">{p.name}</b>
                      <span className="text-[9px] text-sky-300">{perkText(p.perk)}</span>
                      {state(p.id, p.price, p.reward, on)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {tab === "trophy" && (
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {Object.entries(QUESTS).map(([id, name]) => {
                const done = s.missionsDone.includes(id);
                return (
                  <div key={id} className={`rounded-xl px-3 py-1.5 text-[11px] ring-1 ${done ? "bg-emerald-400/10 ring-emerald-400/40" : "ring-white/10"}`}>
                    <b>{done ? "✓" : "🔒"} {name}</b>
                    <div className={done ? "text-emerald-200" : "text-slate-400"}>{rewardsFor(id).join(" · ")}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
