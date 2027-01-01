import { Scroll } from "./Scroll";
// Комната трофеев: 3D-стеллаж с находками. Клик по предмету — его история.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { Game } from "../game/engine";
import { makeItem } from "../game/items";
import { RELICS } from "../game/relics";

const COLS = 5;
const slot = (i: number) => ({ x: ((i % COLS) - (COLS - 1) / 2) * 3.4, y: (1.5 - Math.floor(i / COLS)) * 2.9 });

function Room({ found, selected, onSelect }: { found: string[]; selected: number; onSelect: (i: number) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const sel = useRef(selected);
  sel.current = selected;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0b);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 8, 10);
    scene.add(sun);

    const disposables: { dispose(): void }[] = [];
    const box = (c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const mat = new THREE.MeshLambertMaterial({ color: c });
      disposables.push(geo, mat);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };
    // стены, пол, стеллаж
    box(0x151516, 0, 0, -2.2, 30, 22, 0.2);
    box(0x232325, 0, -6.6, 2, 30, 0.3, 10);
    for (let i = -14; i <= 14; i += 2) box(0x1b1b1d, i, 0, -2.05, 0.12, 22, 0.05);
    for (let row = 0; row < 4; row++) {
      const y = slot(row * COLS).y - 1.15;
      box(0x3a3a3d, 0, y, -1.2, 17.6, 0.18, 2);
      box(0xe8e8e8, 0, y - 0.12, -0.22, 17.6, 0.05, 0.05);
    }
    for (const x of [-8.8, 8.8]) box(0x2b2b2e, x, -0.6, -1.2, 0.25, 12, 2);

    const items = RELICS.map((def, i) => {
      const { x, y } = slot(i);
      const have = found.includes(def.id);
      const g = makeItem(def.kind, 0.85);
      if (!have) {
        const dark = new THREE.MeshBasicMaterial({ color: 0x2a2a2d });
        disposables.push(dark);
        g.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = dark;
        });
      }
      g.position.set(x, y - 0.35, -0.8);
      scene.add(g);
      box(have ? 0xd8d8d8 : 0x343437, x, y - 0.95, -0.8, 1.3, 0.22, 1.3).userData.slot = i;
      const hit = box(0x000000, x, y, -0.8, 2.6, 2.3, 1.4);
      hit.visible = false;
      hit.userData.slot = i;
      return g.getObjectByName("item")!;
    });
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.8, 2.55, 1.6)), new THREE.LineBasicMaterial({ color: 0xffffff }));
    scene.add(frame);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      // весь стеллаж помещается и по ширине, и по высоте
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      const dist = Math.max(6.6 / tan, 9.6 / (tan * camera.aspect));
      camera.position.set(0, 1.2, dist);
      camera.lookAt(0, -0.5, -1);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    const ray = new THREE.Raycaster();
    const click = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(scene.children, false).find((h) => h.object.userData.slot !== undefined);
      if (hit) onSelect(hit.object.userData.slot);
    };
    renderer.domElement.addEventListener("pointerdown", click);

    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const t = now / 1000;
      items.forEach((o, i) => {
        const active = i === sel.current;
        o.rotation.y = active ? t * 1.6 : Math.sin(t * 0.5 + i) * 0.35;
        o.position.y = active ? 0.15 + Math.sin(t * 2.4) * 0.12 : 0;
      });
      const p = slot(sel.current);
      frame.position.set(p.x, p.y - 0.1, -0.8);
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [found, onSelect]);

  return <div ref={host} className="h-full w-full cursor-pointer" />;
}

export default function TrophyRoom({ game }: { game: Game }) {
  const [found] = useState(() => [...(game.save.relics ?? [])]);
  const [selected, setSelected] = useState(() => Math.max(0, RELICS.findIndex((r) => found.includes(r.id))));
  const def = RELICS[selected];
  const have = found.includes(def.id);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.code];
      if (e.code === "Escape") game.setTrophy(false);
      else if (step) setSelected((v) => (v + step + RELICS.length) % RELICS.length);
      else return;
      e.stopImmediatePropagation();
      e.preventDefault();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [game]);

  return (
    <div className="fz-in absolute inset-0 z-30 flex flex-col bg-black text-white">
      <header className="flex items-center gap-4 border-b border-white/15 px-5 py-3">
        <h2 className="fz-title text-2xl">Комната трофеев</h2>
        <span className="bg-white px-2 text-lg font-bold tabular-nums text-black">{found.length} / {RELICS.length}</span>
        <button onClick={() => game.setTrophy(false)} className="fz-tile ml-auto px-4 py-1.5 text-[12px] font-bold uppercase"><span className="kbd-hint">Esc · </span>Назад</button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="min-h-0 flex-1">
          <Room found={found} selected={selected} onSelect={setSelected} />
        </div>
        <aside className="h-[42%] shrink-0 border-t border-white/15 md:h-auto md:w-[340px] md:border-l md:border-t-0">
          <Scroll className="h-full">
          <div className="p-5">
          <div className="fz-label">Находка {selected + 1} из {RELICS.length}</div>
          <div className="fz-title mt-1 text-3xl">{have ? def.title : "Не найдено"}</div>
          <div className="mt-2 inline-block bg-white px-2 py-0.5 text-[11px] font-bold uppercase text-black">{def.place}</div>
          <p className="mt-4 text-[15px] leading-relaxed text-neutral-300">
            {have ? def.story : "Здесь пока пусто. Отыщите белый луч, уходящий в небо, — под ним лежит этот предмет. Подсказка с местом указана выше."}
          </p>
          </div>
          </Scroll>
        </aside>
      </div>
    </div>
  );
}
