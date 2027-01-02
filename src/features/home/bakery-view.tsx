import { useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent } from "react";
import shop from "../../assets/toko.webp";
import kitchen from "../../assets/dapur.webp";
import { areas, changeView, storefront, type BakeryView } from "./bakery-tour";
import type { loadBakery } from "./bakery-scene";
import "./bakery-view.css";

type Viewer = Awaited<ReturnType<typeof loadBakery>>;
type Choose = (action: Parameters<typeof changeView>[1]) => void;

function useBakery() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [viewer, setViewer] = useState<Viewer>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const element = canvas.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let scene: Viewer | undefined;
    let context: WebGL2RenderingContext | null = null;
    function dispose() {
      controller.abort();
      scene?.dispose();
      scene = undefined;
      if (context && !context.isContextLost()) context.getExtension("WEBGL_lose_context")?.loseContext();
      context = null;
    }
    function fallback() {
      if (signal.aborted) return;
      dispose();
      setViewer(undefined);
      setFailed(true);
    }
    element.addEventListener("webglcontextlost", fallback, { signal });
    const timeout = window.setTimeout(fallback, 25000);
    async function open() {
      const { loadBakery } = await import("./bakery-scene");
      if (signal.aborted) return;
      context = element.getContext("webgl2", { alpha: true, antialias: true });
      if (!context) return fallback();
      const pins = [...element.parentElement!.querySelectorAll<HTMLButtonElement>(".bakery-pin")];
      scene = await loadBakery(element, pins, signal);
      if (signal.aborted) return scene.dispose();
      setViewer(scene);
    }
    void open().catch(fallback).finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      dispose();
    };
  }, []);
  return { canvas, viewer, failed };
}

function useDrag(viewer: Viewer | undefined, choose: Choose) {
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  function move(event: PointerEvent<HTMLCanvasElement>) {
    const previous = drag.current;
    if (!previous || previous.id !== event.pointerId) return;
    const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
    if (!previous.moved && Math.hypot(dx, dy) < 5) return;
    choose({ turn: -dx * 360 / event.currentTarget.clientWidth, tilt: event.pointerType === "mouse" ? dy * 0.3 : 0 });
    drag.current = { id: previous.id, x: event.clientX, y: event.clientY, moved: true };
  }
  function finish(event: PointerEvent<HTMLCanvasElement>) {
    const previous = drag.current;
    if (previous?.id !== event.pointerId) return;
    drag.current = null;
    if (previous.moved) return;
    const box = event.currentTarget.getBoundingClientRect();
    const area = viewer?.pick((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
    if (area) choose(area);
  }
  return { onPointerDown: start, onPointerMove: move, onPointerUp: finish, onLostPointerCapture: () => { drag.current = null; } };
}

function CameraButtons({ view, choose }: { view: BakeryView; choose: Choose }) {
  return (
    <div className="bakery-camera" role="group" aria-label="Sudut pandang">
      <button type="button" aria-label="Putar ke kiri" title="Putar ke kiri" onClick={() => choose({ turn: -45 })}>↶</button>
      <button type="button" aria-label="Putar ke kanan" title="Putar ke kanan" onClick={() => choose({ turn: 45 })}>↷</button>
      <button type="button" aria-label="Naikkan kamera" title="Naikkan kamera" aria-disabled={view.elevation >= 76}
        onClick={() => choose({ turn: 0, tilt: 10 })}>↑</button>
      <button type="button" aria-label="Turunkan kamera" title="Turunkan kamera" aria-disabled={view.elevation <= 10}
        onClick={() => choose({ turn: 0, tilt: -10 })}>↓</button>
      <button type="button" aria-label="Perkecil" title="Perkecil" aria-disabled={view.zoom <= 0.8} onClick={() => choose({ zoom: -0.2 })}>−</button>
      <button type="button" aria-label="Perbesar" title="Perbesar" aria-disabled={view.zoom >= 2.4} onClick={() => choose({ zoom: 0.2 })}>+</button>
      <button type="button" onClick={() => choose("reset")}>Atur ulang</button>
    </div>
  );
}

function BakeryDialog({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { canvas, viewer, failed } = useBakery();
  const [view, choose] = useReducer(changeView, storefront);
  const dragging = useRef(false);
  const drag = useDrag(viewer, action => {
    dragging.current = typeof action === "object" && "turn" in action;
    choose(action);
  });
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    viewer?.show(view, !dragging.current);
    dragging.current = false;
  }, [viewer, view]);
  return (
    <dialog className="bakery-dialog" ref={dialog} aria-labelledby="bakery-title" onCancel={close}>
      <header><h2 id="bakery-title">Jelajahi toko</h2><button type="button" className="button button--outline" onClick={close}>Tutup tur</button></header>
      <div className="bakery-tour">
        <div className="bakery-stage" data-ready={Boolean(viewer)}>
          <div className="bakery-model">
            {!viewer && <img src={view.open ? kitchen : shop} alt={view.open ? "Dapur dan enam area kerja" : "Miniatur toko PorsiPas"} />}
            <canvas ref={canvas} aria-hidden="true" {...drag} />
            {areas.map((area, index) => <button key={area.node} type="button" className="bakery-pin" hidden tabIndex={-1}
              aria-label={`${index + 1}. Lihat ${area.label}`} onClick={() => choose(area)}>{index + 1}</button>)}
          </div>
          {viewer ? <CameraButtons view={view} choose={choose} /> : (
            <p role="status">{failed ? "3D tidak tersedia. Pilih area untuk melihat penjelasan." : "Memuat miniatur 3D…"}</p>
          )}
        </div>
        <TourGuide view={view} choose={choose} interactive={Boolean(viewer)} />
      </div>
    </dialog>
  );
}

function tourHint(open: boolean, interactive: boolean) {
  if (!interactive) return "Pilih nama area untuk melihat cara kerja toko roti.";
  return open ? "Pilih nomor di dapur atau nama area di bawah." : "Geser toko ke samping untuk memutarnya. Buka atap untuk melihat enam area kerja.";
}

function TourGuide({ view, choose, interactive }: { view: BakeryView; choose: Choose; interactive: boolean }) {
  return (
    <div className="bakery-guide">
      <div className="bakery-switch">
        <button type="button" className="button button--primary" onClick={() => choose("roof")}>{view.open ? "Tutup atap" : "Buka atap"}</button>
        {interactive && <button type="button" className="button button--outline" onClick={() => choose("kitchen")}>Lihat dapur</button>}
      </div>
      <div className="bakery-notes" aria-live="polite" aria-atomic="true">
        <h3>{view.area?.label ?? (view.open ? "Di dalam dapur" : "Toko roti PorsiPas")}</h3>
        {view.area && <strong>Contoh simulasi · Roti Cokelat</strong>}
        <p>{view.area?.detail ?? tourHint(view.open, interactive)}</p>
      </div>
      <div className="bakery-areas" role="group" aria-label="Area dapur">
        {areas.map((area, index) => <button key={area.node} type="button" aria-pressed={view.area === area} onClick={() => choose(area)}>
          <span aria-hidden="true">{index + 1}</span>{area.label}
        </button>)}
      </div>
    </div>
  );
}

export function BakeryViewfinder() {
  const [exploring, setExploring] = useState(false);
  return (
    <div className="bakery-preview">
      <button type="button" className="bakery-open" aria-haspopup="dialog" onClick={() => setExploring(true)}>
        <img src={shop} width="1220" height="953" fetchPriority="high" alt="" />
        <span><svg viewBox="0 0 32 24" aria-hidden="true"><path d="M9 6C-5 10 2 18 16 18s21-8 7-12M9 13l6 5-6 5M16 1v10" /></svg>Jelajahi toko 3D</span>
      </button>
      {exploring && <BakeryDialog close={() => setExploring(false)} />}
    </div>
  );
}
