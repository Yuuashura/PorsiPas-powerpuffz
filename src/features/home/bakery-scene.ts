import {
  DirectionalLight, Group, HemisphereLight, LoadingManager, MathUtils, Mesh, OrthographicCamera,
  Raycaster, Scene, Texture, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { areas, storefront, type BakeryView } from "./bakery-tour";

const pinSize = 44; // The size of .bakery-pin in bakery-view.css.

function release(model: Group) {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap) texture.image.close();
  }
}

function lightShop(model: Group) {
  const scene = new Scene();
  const morning = new DirectionalLight(0xffecd4, 2.25);
  morning.position.set(-4, 8, 5);
  const rim = new DirectionalLight(0xffdfad, 1.5);
  rim.position.set(5, 4, -5);
  scene.add(model, morning, rim, new HemisphereLight(0xfffbf4, 0xffdfc8, 1.85));
  return scene;
}

/** The first visible surface wins. A loaf behind the closed wall cannot be picked through it. */
function pick(model: Group, camera: OrthographicCamera, x: number, y: number) {
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(2 * x - 1, 1 - 2 * y), camera);
  const visible = model.children.filter((part) => part.visible);
  let hit: Object3D | null = ray.intersectObjects(visible)[0]?.object;
  while (hit && hit.parent !== model) hit = hit.parent;
  return areas.find((area) => area.node === hit?.name);
}

/** Puts every number over its part of the kitchen. One that would leave the picture or cover another one stays hidden. */
function positionPins(pins: HTMLButtonElement[], camera: OrthographicCamera, { clientWidth, clientHeight }: HTMLCanvasElement, visible: boolean) {
  const half = pinSize / 2;
  const placed: Vector2[] = [];
  areas.forEach((area, index) => {
    const projected = new Vector3(...area.point).project(camera);
    const point = new Vector2((1 + projected.x) * clientWidth / 2, (1 - projected.y) * clientHeight / 2);
    const clipped = point.x < half || point.x > clientWidth - half || point.y < half || point.y > clientHeight - half;
    const pin = pins[index];
    pin.hidden = !visible || clipped || placed.some((other) => other.distanceTo(point) < pinSize);
    if (pin.hidden) return;
    placed.push(point);
    pin.style.transform = `translate(${point.x - half}px, ${point.y - half}px)`;
  });
}

function cameraTarget(view: BakeryView) {
  if (view.area) return new Vector3(...view.area.point);
  return new Vector3(0, view.open ? 1.55 : 2.35, -0.8);
}

/** Draws only while a movement is in progress, and once for a change that needs none. A redraw leaves a running movement alone. */
function animateView(draw: (view: BakeryView, center: Vector3, lift: number) => void) {
  let current = storefront;
  let center = cameraTarget(current);
  let lift = 0;
  let frame = 0;
  const stop = () => cancelAnimationFrame(frame);

  function show(next: BakeryView, animate: boolean) {
    stop();
    const from = { view: current, center, lift };
    const start = performance.now();
    const target = cameraTarget(next);
    const duration = from.view.open === next.open ? 340 : 770;
    const turn = MathUtils.euclideanModulo(next.angle - from.view.angle + 180, 360) - 180;
    function step(now: number) {
      const progress = Math.min(1, (now - start) / duration);
      const t = MathUtils.smootherstep(progress, 0, 1);
      center = from.center.clone().lerp(target, t);
      lift = MathUtils.lerp(from.lift, Number(next.open), t);
      current = progress === 1 ? next : {
        ...next, angle: from.view.angle + turn * t, elevation: MathUtils.lerp(from.view.elevation, next.elevation, t),
        zoom: MathUtils.lerp(from.view.zoom, next.zoom, t),
      };
      draw(current, center, lift);
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) frame = requestAnimationFrame(step);
    else step(start + duration);
  }
  return { stop, show, redraw: () => draw(current, center, lift) };
}

function display(canvas: HTMLCanvasElement, model: Group, pins: HTMLButtonElement[]) {
  const roof = model.getObjectByName("Roof");
  const walls = model.getObjectByName("Walls");
  if (!roof || !walls) throw new Error("Bagian toko tidak lengkap.");
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  const scene = lightShop(model);
  const camera = new OrthographicCamera(-6, 6, 6, -6, 0.1, 60);
  const motion = animateView((view, center, lift) => {
    // The roof rises clear of the shop before the walls disappear, and goes once it has left the picture.
    roof.visible = lift < 0.82;
    roof.position.y = lift * 8;
    walls.visible = lift < 0.65;
    camera.position.setFromSphericalCoords(20, MathUtils.degToRad(90 - view.elevation), MathUtils.degToRad(view.angle)).add(center);
    camera.lookAt(center);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    positionPins(pins, camera, canvas, view.open && !view.area && !roof.visible);
  });
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const scale = Math.max(10.75 / width, 9.65 / height) / 2;
    camera.right = width * scale;
    camera.left = -camera.right;
    camera.top = height * scale;
    camera.bottom = -camera.top;
    renderer.setSize(width, height, false);
    motion.redraw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  return {
    show: motion.show,
    pick: (x: number, y: number) => pick(model, camera, x, y),
    dispose() {
      observer.disconnect();
      motion.stop();
      release(model);
      renderer.dispose();
    },
  };
}

export async function loadBakery(canvas: HTMLCanvasElement, pins: HTMLButtonElement[], signal: AbortSignal) {
  const manager = new LoadingManager();
  let missingTexture = false;
  manager.onError = () => { missingTexture = true; };
  const abort = () => manager.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    const { scene } = await new GLTFLoader(manager).loadAsync("/miniatur/toko.glb");
    try {
      signal.throwIfAborted();
      if (missingTexture) throw new Error("Tekstur toko belum termuat.");
      return display(canvas, scene, pins);
    } catch (error) {
      release(scene);
      throw error;
    }
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
