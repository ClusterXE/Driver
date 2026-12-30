// Гараж: 3D-зал, машины стоят в ряд под углом, стрелками выбираем и покупаем.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { buildCar, cityMaterial, uniforms } from "../game/assets";
import { CARS } from "../game/economy";
import type { Game } from "../game/engine";
import { Btn, money } from "./ui";

const GAP = 6.4;

function mountScene(host: HTMLDivElement, index: { current: number }, pick: (i: number) => void) {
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
  const cars = CARS.map((c, i) => {
    const g = buildCar(c.model, mat).group;
    g.position.set(i * GAP, 0, 0);
    g.rotation.y = 0.6; // небольшой угол, как на витрине
    g.traverse((o) => {
      o.castShadow = true;
      o.userData.car = i;
    });
    scene.add(g);
    return g;
  });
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
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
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

export default function Garage({ game }: { game: Game }) {
  const s = game.save;
  const [i, setI] = useState(() => Math.max(0, CARS.findIndex((c) => c.id === s.car)));
  const host = useRef<HTMLDivElement>(null);
  const index = useRef(i);
  index.current = i;
  const go = (d: number) => setI((v) => (v + d + CARS.length) % CARS.length);

  useEffect(() => mountScene(host.current!, index, setI), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") setI((v) => (v + CARS.length - 1) % CARS.length);
      if (e.code === "ArrowRight" || e.code === "KeyD") setI((v) => (v + 1) % CARS.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const c = CARS[i];
  const owned = s.owned.includes(c.id);
  const locked = !owned && s.level < (c.level ?? 1);
  const arrow = "absolute top-1/2 z-10 flex h-14 w-14 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-2xl ring-1 ring-white/20 backdrop-blur hover:bg-amber-400 hover:text-[#14161b]";

  return (
    <div className="absolute inset-0 z-30 bg-[#151a24] text-white">
      <div ref={host} className="absolute inset-0" />
      <header className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
        <div>
          <div className="text-2xl font-extralight tracking-tight">Гараж<span className="text-amber-400">.</span></div>
          <div className="text-[11px] text-slate-400">{i + 1} из {CARS.length} · ← → чтобы листать</div>
        </div>
        <div className="text-right">
          <b className="text-lg tabular-nums text-amber-300">{money(s.money)}</b>
          <div className="text-[11px] text-slate-400">уровень {s.level}</div>
          <Btn className="mt-1" onClick={() => game.closeGarage()}>Выехать (Esc)</Btn>
        </div>
      </header>
      <button aria-label="Предыдущая машина" className={`${arrow} left-4`} onClick={(e) => { go(-1); e.currentTarget.blur(); }}>‹</button>
      <button aria-label="Следующая машина" className={`${arrow} right-4`} onClick={(e) => { go(1); e.currentTarget.blur(); }}>›</button>
      <div className="absolute bottom-3 left-1/2 w-[340px] max-w-[94vw] -translate-x-1/2 space-y-1.5 rounded-2xl bg-[#10131a]/92 p-3 ring-1 ring-white/10 [@media(max-height:560px)]:origin-bottom [@media(max-height:560px)]:scale-75">
        <div className="flex items-baseline justify-between">
          <b className="text-base">{c.name}</b>
          <span className="text-amber-300">тариф ×{c.mult}</span>
        </div>
        <div className="text-[11px] text-slate-400">{c.desc}</div>
        <Stat name="Скорость" value={c.maxSpeed} max={36} text={`${Math.round(c.maxSpeed * 3.6)} км/ч`} />
        <Stat name="Разгон" value={c.accel} max={16} text={`${c.accel}`} />
        <Stat name="Сцепление" value={c.grip} max={14} text={`${c.grip}`} />
        <Stat name="Комфорт" value={c.comfort} max={0.7} text={`${Math.round(c.comfort * 100)}%`} />
        <Stat name="Экономия" value={0.045 - c.fuel} max={0.032} text={c.fuel <= 0.017 ? "эко" : c.fuel <= 0.025 ? "норма" : "прожорлив"} />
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
  );
}
