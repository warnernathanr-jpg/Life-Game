"use client";

import { MapControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { MapControls as MapControlsImpl } from "three-stdlib";
import { AVENUE_TYPE, BRIDGE_TYPE, DIRT_ROAD_TYPE, effectiveFacing, isRoadType, FACING_ROTATION, key, type Facing, rowJoins, roadSet, roadShape, ROAD_TYPE, strokePath, boxPath, type Lot, type Tile } from "@/lib/roads";
import { layerColor, transitShare, type LayerCell } from "@/lib/layers";
import { worldOffset, worldSize } from "@/lib/game";
import { lakeBanks } from "@/lib/lake-banks";
import { across, distToRoundLand, LAKE_ROUND, LEFT_OF, ROUND_CENTRE, roundFacing, roundOutline, roundToWorld, waterSet } from "@/lib/lakes";
import { Clouds } from "./clouds";
import { Buses } from "./buses";
import { Taxis } from "./taxis";
import { Emergencies } from "./emergencies";
import { Traffic, type SimProps } from "./traffic";
import { LotDressing } from "./lot-dressing";
import { Airplanes } from "./airplanes";
import { ZooAnimals } from "./zoo-animals";
import { FountainWater } from "./fountain-water";
import { ParkRides } from "./park-rides";
import { palFor } from "./models-catalog";
import { DayNight, GRID_MAT, StreetLights, useSun, WATER_LIGHT } from "./day-night";
import { RoadControls } from "./road-controls";
import { CityGraphics, grassTexture } from "./graphics";
import type { RoadControlKind } from "@/lib/database.types";
import { BOX, BuildingModel, GoodsMarker, MODEL_HEIGHT, NoRoadMarker, OCTA, WorkerMarker, colorSeed, leafMat, mat } from "./models";
import { BARK, FIR, FIR_GREENS, FOLIAGE_ON, GRASS, LEAF_BUSH, LEAF_CROWN, LEAF_GREENS, TRUNK } from "./foliage";
import { Surroundings } from "./surroundings";
import { withGrassVariation } from "./grass";

export type Preview = { tiles: Tile[]; ok: boolean; height?: number } | null;

export type City3DProps = {
  size: number;
  lots: Lot[];
  /** Buildings with no road beside them (red marker). */
  needsRoad: Set<string>;
  /** Shops and industry short of workers (yellow marker). */
  understaffed: Set<string>;
  /** Shops short of goods from industry (orange crate marker). */
  noGoods?: Set<string>;
  selectedId?: string;
  dimmedId?: string;
  /** "stroke": drag paints a path (roads, bulldozer); "point": tap a tile. */
  input: "point" | "stroke";
  /** Footprint shown under the pointer in point mode (null = no ghost). */
  ghostDims: { w: number; h: number } | null;
  ghostOk: (x: number, y: number) => boolean;
  strokeOk: (tiles: Tile[]) => boolean;
  strokeColor: "build" | "demolish";
  /** Type being painted (road, tree, water): tiles that already have it are free and not highlighted. */
  paintTypeId?: string;
  onTile: (x: number, y: number) => void;
  onStroke: (tiles: Tile[]) => void;
  onStrokeChange: (tiles: Tile[] | null) => void;
  /** A building preview held at this tile (waiting for Confirm) instead of following the pointer. */
  ghostAt?: Tile | null;
  /** Called while the held preview is dragged to another spot (top-left tile). */
  onGhostMove?: (t: Tile) => void;
  /** Painted tiles waiting for Confirm (shown highlighted). */
  previewTiles?: Tile[];
  /** Where the next tapped stretch of road starts (a pin on the map). */
  anchorTile?: Tile | null;
  previewOk?: boolean;
  /** A map layer to show (green good … red bad), or null. */
  overlay?: LayerCell[] | null;
  /** Citizens travelling around the city (cars and walkers), with pause and tap-to-inspect. */
  sim?: SimProps;
  /** Tile grid lines (off in scenic view). */
  showGrid?: boolean;
  /** Stop signs and traffic lights by tile key. */
  controls?: Map<string, RoadControlKind>;
};

export type City3DHandle = { zoom: (factor: number) => void; rotate: (radians: number) => void; reset: () => void };

/** The 3D city. Client-only (loaded with next/dynamic, ssr: false). */
/** Phones and tablets (touch is the main pointer). */
const isCoarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * Animations (cars, water) only keep the map redrawing while it's on screen and the page isn't being scrolled,
 * so a phone's scrolling never competes with the 3D view.
 */
const motion = { on: true };
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const isMoving = () => motion.on;

/** True while a building preview is being dragged (the map must not pan meanwhile). */
const gesture = { ghostDrag: false };

function MotionGate() {
  const { gl, invalidate } = useThree();
  useLayoutEffect(() => {
    let visible = true;
    let scrolling = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const was = motion.on;
      motion.on = visible && !scrolling && document.visibilityState === "visible";
      if (motion.on && !was) invalidate();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      update();
    });
    io.observe(gl.domElement);
    const onScroll = () => {
      scrolling = true;
      update();
      clearTimeout(timer);
      timer = setTimeout(() => {
        scrolling = false;
        update();
      }, 250);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true }); // capture: also scrolling inside the app frame
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("visibilitychange", update);
      motion.on = true;
    };
  }, [gl, invalidate]);
  return null;
}

const City3D = forwardRef<City3DHandle, City3DProps>(function City3D(props, ref) {
  const [coarse] = useState(isCoarse);
  return (
    <Canvas
      shadows
      frameloop="demand"
      dpr={coarse ? [1, 1.5] : [1, 2]}
      camera={{ fov: 40, near: 0.1, far: 500 }}
      gl={{ antialias: true }}
      aria-label="3D city map"
    >
      <MotionGate />
      <Scene {...props} handleRef={ref} />
    </Canvas>
  );
});
export default City3D;

function Scene(props: City3DProps & { handleRef: React.ForwardedRef<City3DHandle> }) {
  const { size, lots, needsRoad, understaffed, input } = props;
  const roads = useMemo(() => roadSet(lots), [lots]);
  const sun = useSun();
  const transit = useMemo(() => transitShare(lots), [lots]);
  const buildings = useMemo(() => lots.filter((l) => !isRoadType(l.type_id) && l.type_id !== WATER_TYPE), [lots]);
  // Bridges stand on water, so the pond keeps flowing underneath them.
  const waterTiles = useMemo(() => lots.filter((l) => l.type_id === WATER_TYPE || l.type_id === BRIDGE_TYPE), [lots]);
  const bridgeTiles = useMemo(() => lots.filter((l) => l.type_id === BRIDGE_TYPE), [lots]);
  // Rounded lake corners, turned so their straight water sides meet the lake.
  const roundEnds = useMemo(() => {
    const water = waterSet(lots);
    return lots.filter((l) => l.type_id === LAKE_ROUND).map((l) => ({ x: l.x, y: l.y, f: roundFacing(l, water) }));
  }, [lots]);
  // Townhomes side by side facing the same way join into a row.
  const joins = useMemo(() => rowJoins(lots, roadSet(lots), "house"), [lots]);
  const roadTiles = useMemo(
    () => ({
      dirt: lots.filter((l) => l.type_id === DIRT_ROAD_TYPE),
      two: lots.filter((l) => l.type_id === ROAD_TYPE),
      four: lots.filter((l) => l.type_id === AVENUE_TYPE),
    }),
    [lots],
  );
  const byTile = useMemo(() => {
    const m = new Map<string, Lot>();
    for (const l of lots) for (let dx = 0; dx < l.w; dx++) for (let dy = 0; dy < l.h; dy++) m.set(key(l.x + dx, l.y + dy), l);
    return m;
  }, [lots]);

  const [hover, setHover] = useState<Tile | null>(null);
  const [stroke, setStrokeState] = useState<{ start: Tile; end: Tile; pointer: number } | null>(null);
  // The latest stroke, also kept in a ref: on touch screens the finger can lift before React has re-rendered with the last
  // move, and the pointer-up handler would otherwise see the stroke as it was at the start (a one-tile box).
  const strokeRef = useRef<{ start: Tile; end: Tile; pointer: number } | null>(null);
  const setStroke = useCallback((next: { start: Tile; end: Tile; pointer: number } | null) => {
    strokeRef.current = next;
    setStrokeState(next);
  }, []);
  // Only one finger draws: a second finger (pinch/zoom) cancels the stroke, and nothing is drawn until all fingers lift.
  const multiTouch = useRef(false);
  // Dragging the held preview: grab it anywhere on its footprint and it follows the finger / mouse, tile by tile.
  const ghostDrag = useRef<{ pointer: number; ox: number; oy: number; moved: boolean } | null>(null);
  const getScene = useThree((st) => st.get);
  const setControlsEnabled = useCallback(
    (on: boolean) => {
      const c = getScene().controls as unknown as { enabled: boolean } | null;
      if (c) c.enabled = on;
    },
    [getScene],
  );
  const endGhostDrag = useCallback(() => {
    ghostDrag.current = null;
    gesture.ghostDrag = false;
    setControlsEnabled(true);
  }, [setControlsEnabled]);
  const gl = useThree((st) => st.gl);
  const onStrokeChangeRef = useRef(props.onStrokeChange);
  useLayoutEffect(() => {
    onStrokeChangeRef.current = props.onStrokeChange;
  });
  useLayoutEffect(() => {
    const el = gl.domElement;
    const onTouch = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        if (!multiTouch.current) {
          multiTouch.current = true;
          setStroke(null);
          onStrokeChangeRef.current(null);
          if (ghostDrag.current) endGhostDrag();
        }
      } else if (e.touches.length === 0) {
        multiTouch.current = false;
      }
    };
    el.addEventListener("touchstart", onTouch, { passive: true });
    el.addEventListener("touchend", onTouch, { passive: true });
    el.addEventListener("touchcancel", onTouch, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouch);
      el.removeEventListener("touchend", onTouch);
      el.removeEventListener("touchcancel", onTouch);
    };
  }, [gl, endGhostDrag, setStroke]);
  // Roads follow an L-shaped path (tapped point to point on a touch screen); the bulldozer, trees and water fill the whole
  // box between the two corners of a drag.
  const demolishing = props.strokeColor === "demolish";
  const boxMode = demolishing || props.paintTypeId === "tree" || props.paintTypeId === "water";
  const pathFor = useCallback((a: Tile, b: Tile) => (boxMode ? boxPath(a, b) : strokePath(a, b)), [boxMode]);
  const strokeTiles = useMemo(() => (stroke ? pathFor(stroke.start, stroke.end) : null), [stroke, pathFor]);

  const tileFrom = useCallback(
    (e: ThreeEvent<PointerEvent | MouseEvent>): Tile | null => {
      // Where the pointer's ray meets the ground (y = 0). Worked out from the ray itself rather than the list of meshes hit:
      // during a touch drag the hit list can still be the one from when the finger went down (pointer capture), which
      // made dragged boxes snap back to the starting tile.
      const point = e.ray?.intersectPlane(GROUND_PLANE, new THREE.Vector3());
      const hit = point ?? e.intersections.find((i) => i.object.userData.ground)?.point;
      if (!hit) return null;
      const x = Math.floor(hit.x);
      const y = Math.floor(hit.z);
      return x >= 0 && y >= 0 && x < size && y < size ? { x, y } : null;
    },
    [size],
  );

  function onMove(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation();
    const t = tileFrom(e);
    if (t && (t.x !== hover?.x || t.y !== hover?.y)) setHover(t);
    const g = ghostDrag.current;
    if (g && e.pointerId === g.pointer && t && props.ghostAt) {
      const next = { x: t.x - g.ox, y: t.y - g.oy };
      if (next.x !== props.ghostAt.x || next.y !== props.ghostAt.y) {
        g.moved = true;
        props.onGhostMove?.(next);
      }
      return;
    }
    const cur = strokeRef.current;
    if (cur && e.pointerId === cur.pointer && t && (t.x !== cur.end.x || t.y !== cur.end.y)) {
      const next = { ...cur, end: t };
      setStroke(next);
      props.onStrokeChange(pathFor(next.start, next.end));
    }
  }

  function onDown(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation();
    if (input === "point" && e.button === 0 && props.ghostAt && props.ghostDims && !multiTouch.current) {
      const t = tileFrom(e);
      const a = props.ghostAt;
      if (t && t.x >= a.x && t.x < a.x + props.ghostDims.w && t.y >= a.y && t.y < a.y + props.ghostDims.h) {
        ghostDrag.current = { pointer: e.pointerId, ox: t.x - a.x, oy: t.y - a.y, moved: false };
        gesture.ghostDrag = true;
        setControlsEnabled(false);
        (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
      }
      return;
    }
    if (input !== "stroke" || e.button !== 0 || strokeRef.current || multiTouch.current) return;
    const t = tileFrom(e);
    if (!t) return;
    // On a touch screen roads, trees and water are drawn by tapping points (a drag moves the map); only the bulldozer drags.
    if (e.pointerType === "touch" && !boxMode) {
      touchTap.current = { pointer: e.pointerId, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, tile: t };
      return;
    }
    (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
    setStroke({ start: t, end: t, pointer: e.pointerId });
    props.onStrokeChange([t]);
  }

  // A tap on the held preview itself doesn't move it.
  const tappedGhost = useRef(false);
  const touchTap = useRef<{ pointer: number; x: number; y: number; tile: Tile } | null>(null);
  function onUp(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation();
    const tap = touchTap.current;
    if (tap && e.pointerId === tap.pointer) {
      touchTap.current = null;
      const moved = Math.hypot(e.nativeEvent.clientX - tap.x, e.nativeEvent.clientY - tap.y);
      if (moved < 10 && !multiTouch.current) props.onStroke([tap.tile]);
      return;
    }
    if (ghostDrag.current && e.pointerId === ghostDrag.current.pointer) {
      tappedGhost.current = true;
      endGhostDrag();
      return;
    }
    const cur = strokeRef.current;
    if (!cur || e.pointerId !== cur.pointer || multiTouch.current) return;
    const tiles = pathFor(cur.start, cur.end);
    setStroke(null);
    props.onStrokeChange(null);
    props.onStroke(tiles);
  }

  function onClick(e: ThreeEvent<MouseEvent>) {
    e.stopPropagation();
    if (input !== "point" || e.delta > 6) return; // a drag that moved the camera, not a tap
    if (tappedGhost.current) {
      tappedGhost.current = false;
      return;
    }
    // Prefer the building actually hit (tall buildings hide the ground behind them).
    const lotId = e.intersections.map((i) => lotIdOf(i.object)).find(Boolean);
    const lot = lotId ? lots.find((l) => l.id === lotId) : null;
    if (lot && !props.ghostDims) return props.onTile(lot.x, lot.y);
    const t = tileFrom(e);
    if (t) props.onTile(t.x, t.y);
  }

  const ghostTile = props.ghostAt ?? hover;
  const ghost =
    input === "point" && props.ghostDims && ghostTile
      ? { x: ghostTile.x, y: ghostTile.y, ...props.ghostDims, ok: props.ghostOk(ghostTile.x, ghostTile.y) }
      : null;
  const strokeOk = strokeTiles ? props.strokeOk(strokeTiles) : true;

  return (
    <>
      <CameraRig size={size} handleRef={props.handleRef} panEnabled={input === "point"} painting={input === "stroke" && (props.strokeColor === "demolish" || props.paintTypeId === "tree" || props.paintTypeId === "water")} />
      <DayNight sun={sun} size={size} />

      <group
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerLeave={() => setHover(null)}
        onClick={onClick}
      >
        <Ground size={size} showGrid={props.showGrid ?? true} />
        <Surroundings size={size} />
        {/* Roads and everything on them sit lower, so the road surface is flush with the ground (curbs stay a step up). */}
        <group position-y={-ROAD_DROP}>
        <Roads tiles={roadTiles.dirt} roads={roads} variant="dirt" />
        <Roads tiles={roadTiles.two} roads={roads} variant="two" />
        <Roads tiles={roadTiles.four} roads={roads} variant="four" />
        </group>
        <Water tiles={waterTiles} roads={roads} rounds={roundEnds} size={size} />
        <group position-y={-ROAD_DROP}>
        <Bridges tiles={bridgeTiles} roads={roads} typeAt={byTile} />
        <StreetLights lots={lots} roads={roads} night={sun.night} />
        {props.controls && props.controls.size > 0 && <RoadControls controls={props.controls} />}
        {/* Moving things: left out of standard quality's kept shadows (graphics.tsx). */}
        <group userData={{ moving: true }}>
        {props.sim && <Traffic sim={props.sim} roads={roads} controls={props.controls} transit={transit} />}
        {props.sim && <Taxis places={props.sim.places} roads={roads} paused={props.sim.paused} />}
        {props.sim && <Buses places={props.sim.places} roads={roads} paused={props.sim.paused} />}
        {props.sim && <Emergencies places={props.sim.places} roads={roads} paused={props.sim.paused} onNews={props.sim.onNews} />}
        </group>
        </group>
        {props.overlay && <LayerOverlay cells={props.overlay} byTile={byTile} />}
        <Wilds size={size} occupied={byTile} rounds={roundEnds} />
        <Clouds from={-worldOffset(size)} to={size + worldOffset(size)} moving={isMoving} />
        <group name="buildings">
        {buildings.map((b) => (
          <group key={b.id} position={[b.x + b.w / 2, 0, b.y + b.h / 2]} userData={{ lotId: b.id, w: b.w, h: b.h }}>
            {/* Turn the model so its front (doors, awnings) faces the road. */}
            {(() => {
              const facing = effectiveFacing(b, roads);
              const sideways = facing === "east" || facing === "west";
              return (
                <group rotation-y={FACING_ROTATION[facing]}>
                  <BuildingModel typeId={b.type_id} seed={b.color_seed ?? colorSeed(b.id)} join={joins.get(b.id)} />
                  <LotDressing typeId={b.type_id} seed={colorSeed(b.id)} lw={sideways ? b.h : b.w} ld={sideways ? b.w : b.h} />
                  {/* Moving parts stay out of the batched building meshes (graphics.tsx). */}
                  <group userData={{ noBatch: true }}>
                  {b.type_id === "zoo" && <ZooAnimals seed={colorSeed(b.id)} />}
                  {b.type_id === "fountain" && <FountainWater moving={isMoving} />}
                  {b.type_id === "amusement_park" &&
                    (() => {
                      const pal = palFor(b.color_seed ?? colorSeed(b.id));
                      return <ParkRides moving={isMoving} seed={colorSeed(b.id)} colors={[pal.accent, pal.awning, pal.roof, "#facc15"]} />;
                    })()}
                  {b.type_id === "airport" && <Airplanes seed={colorSeed(b.id)} accent={palFor(b.color_seed ?? colorSeed(b.id)).accent} />}
                  </group>
                </group>
              );
            })()}
            <group userData={{ noBatch: true }}>
            {needsRoad.has(b.id) && <NoRoadMarker y={MODEL_HEIGHT[b.type_id] ?? 1} />}
            {understaffed.has(b.id) && <WorkerMarker y={MODEL_HEIGHT[b.type_id] ?? 1} />}
            {props.noGoods?.has(b.id) && <GoodsMarker y={MODEL_HEIGHT[b.type_id] ?? 1} x={understaffed.has(b.id) ? 0.3 : 0} />}
            </group>
          </group>
        ))}
        </group>
      </group>
      <CityGraphics size={size} version={lots} sun={sun} moving={isMoving} />

      {props.selectedId && <Selection lot={lots.find((l) => l.id === props.selectedId)} />}
      {props.dimmedId && <Selection lot={lots.find((l) => l.id === props.dimmedId)} color="#f59e0b" />}
      {ghost && <Footprint tiles={[{ x: ghost.x, y: ghost.y }]} w={ghost.w} h={ghost.h} ok={ghost.ok} raised />}
      {props.anchorTile && <AnchorPin tile={props.anchorTile} />}
      {props.previewTiles && props.previewTiles.length > 0 && (
        <Footprint
          tiles={props.previewTiles}
          ok={props.previewOk ?? true}
          skip={(t) => alreadyPainted(byTile.get(key(t.x, t.y))?.type_id, props.paintTypeId ?? ROAD_TYPE)}
        />
      )}
      {strokeTiles && (
        <Footprint
          tiles={strokeTiles}
          ok={strokeOk}
          demolish={props.strokeColor === "demolish"}
          skip={props.strokeColor === "build" ? (t) => alreadyPainted(byTile.get(key(t.x, t.y))?.type_id, props.paintTypeId ?? ROAD_TYPE) : undefined}
        />
      )}
      {input === "stroke" && hover && !stroke && <Footprint tiles={[hover]} ok demolish={props.strokeColor === "demolish"} />}
    </>
  );
}

/** The placed building an object belongs to (walks up from a mesh to its building group). */
function lotIdOf(object: THREE.Object3D | null): string | undefined {
  for (let o = object; o; o = o.parent) if (o.userData.lotId) return o.userData.lotId as string;
  return undefined;
}

// ---------------------------------------------------------------------------
// Camera: map-style controls kept over the city, with zoom/rotate/reset buttons.
// ---------------------------------------------------------------------------

function CameraRig({
  size,
  handleRef,
  panEnabled,
  painting,
}: {
  size: number;
  handleRef: React.ForwardedRef<City3DHandle>;
  panEnabled: boolean;
  painting: boolean;
}) {
  const controls = useRef<MapControlsImpl>(null);
  const { camera, invalidate } = useThree();
  const center = useMemo(() => new THREE.Vector3(size / 2, 0, size / 2), [size]);

  const getState = useThree((s) => s.get);
  const reset = useCallback(() => {
    // Narrow (portrait) screens see less sideways, so pull back until the whole city fits.
    const { width, height } = getState().size;
    const aspect = height > 0 ? width / height : 1;
    const k = aspect < 1.2 ? Math.min(2.2, 1.2 / Math.max(aspect, 0.3)) : 1;
    const offset = new THREE.Vector3(size * 0.55, size * 0.85 + 3, size * 0.95 + 3).multiplyScalar(k);
    camera.position.copy(center).add(offset);
    controls.current?.target.copy(center);
    controls.current?.update();
    invalidate();
  }, [camera, center, size, invalidate, getState]);

  // Touch gestures are handled here with plain touch events (the most reliable thing on phones, iPhones especially);
  // the controls only handle the mouse. One finger drags the map (unless painting, where it draws); two fingers pinch to
  // zoom, twist to rotate and slide up/down to tilt. A tap still selects (no movement, so the browser still sends the click).
  const gl = useThree((st) => st.gl);
  const paintingRef = useRef(painting);
  useLayoutEffect(() => {
    paintingRef.current = painting;
  }, [painting]);
  useLayoutEffect(() => {
    const c = controls.current;
    if (!c) return;
    c.touches = { ONE: -1 as unknown as THREE.TOUCH, TWO: -1 as unknown as THREE.TOUCH };
    const el = gl.domElement;
    const persp = camera as THREE.PerspectiveCamera;
    let last: { x: number; y: number; dist: number; angle: number; n: number } | null = null;
    const read = (e: TouchEvent) => {
      const t = e.touches;
      if (t.length >= 2) {
        const dx = t[1].clientX - t[0].clientX;
        const dy = t[1].clientY - t[0].clientY;
        return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, dist: Math.hypot(dx, dy), angle: Math.atan2(dy, dx), n: 2 };
      }
      return { x: t[0].clientX, y: t[0].clientY, dist: 0, angle: 0, n: 1 };
    };
    const panBy = (dx: number, dy: number) => {
      const offset = camera.position.clone().sub(c.target);
      const dist = offset.length();
      const perPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2))) / Math.max(1, el.clientHeight);
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0).setY(0).normalize();
      const forward = new THREE.Vector3(-offset.x, 0, -offset.z).normalize();
      // The ground is foreshortened when tilted: a pixel up the screen covers more ground.
      const tilt = Math.max(0.35, offset.y / dist);
      const move = right.multiplyScalar(-dx * perPx).add(forward.multiplyScalar((dy * perPx) / tilt));
      camera.position.add(move);
      c.target.add(move);
    };
    const settle = () => {
      const margin = Math.max(4, worldOffset(size));
      const t = c.target;
      const clamped = new THREE.Vector3(THREE.MathUtils.clamp(t.x, -margin, size + margin), 0, THREE.MathUtils.clamp(t.z, -margin, size + margin));
      camera.position.add(clamped.clone().sub(t));
      t.copy(clamped);
      c.update();
      invalidate();
    };
    const onStart = (e: TouchEvent) => {
      last = e.touches.length === 1 && paintingRef.current ? null : read(e);
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && (paintingRef.current || gesture.ghostDrag)) return; // drawing, or dragging a preview
      const now = read(e);
      if (!last || last.n !== now.n) {
        last = now;
        return;
      }
      e.preventDefault();
      if (now.n === 1) {
        panBy(now.x - last.x, now.y - last.y);
      } else if (last.dist > 0 && now.dist > 0) {
        // Two fingers: pinch to zoom, twist to rotate, slide up/down together to tilt (top-down <-> side view).
        const offset = camera.position.clone().sub(c.target);
        const len = THREE.MathUtils.clamp(offset.length() * (last.dist / now.dist), c.minDistance, c.maxDistance);
        const sph = new THREE.Spherical().setFromVector3(offset);
        sph.radius = len;
        sph.theta += now.angle - last.angle; // same direction as the fingers turn
        sph.phi = THREE.MathUtils.clamp(sph.phi - (now.y - last.y) * 0.006, c.minPolarAngle, c.maxPolarAngle);
        camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph));
        camera.lookAt(c.target);
      }
      last = now;
      settle();
    };
    const onEnd = (e: TouchEvent) => {
      last = e.touches.length > 0 && !(e.touches.length === 1 && paintingRef.current) ? read(e) : null;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [gl, camera, invalidate, size]);

  // Depth precision: the road surface sits only ~0.01 above the grass and its paint a few thousandths above the asphalt.
  // With a fixed near plane of 0.1 the depth buffer can't tell those apart from far away (zoomed out over a big city,
  // especially on phones), so distant roads flickered with grass showing through. The near plane moves out with the zoom
  // distance instead: the camera always sits well above the ground, so nothing comes that close to it.
  useFrame((state) => {
    const c = controls.current;
    const persp = state.camera as THREE.PerspectiveCamera;
    if (!c || !persp.isPerspectiveCamera) return;
    const near = Math.max(0.1, persp.position.distanceTo(c.target) * 0.03);
    if (Math.abs(near - persp.near) > persp.near * 0.02) {
      persp.near = near;
      persp.updateProjectionMatrix();
    }
  });

  // Frame the whole city on first load and whenever the land grows.
  useLayoutEffect(() => {
    reset();
  }, [reset]);

  useImperativeHandle(
    handleRef,
    () => ({
      zoom(factor) {
        const c = controls.current;
        if (!c) return;
        const offset = camera.position.clone().sub(c.target);
        const len = THREE.MathUtils.clamp(offset.length() * factor, c.minDistance, c.maxDistance);
        camera.position.copy(c.target).add(offset.setLength(len));
        c.update();
        invalidate();
      },
      rotate(radians) {
        const c = controls.current;
        if (!c) return;
        const offset = camera.position.clone().sub(c.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), radians);
        camera.position.copy(c.target).add(offset);
        c.update();
        invalidate();
      },
      reset,
    }),
    [camera, invalidate, reset],
  );

  // Keep the view over the city. Must stay the same function between renders: drei reconnects the controls whenever
  // onChange changes, which drops the mouse drag in progress (the map re-renders as the pointer crosses tiles, so a
  // desktop click-and-drag stopped after the first tile).
  const keepOverCity = useCallback(() => {
    const t = controls.current?.target;
    if (!t) return;
    const margin = Math.max(4, worldOffset(size));
    const clamped = t.clone();
    clamped.x = THREE.MathUtils.clamp(t.x, -margin, size + margin);
    clamped.z = THREE.MathUtils.clamp(t.z, -margin, size + margin);
    clamped.y = 0;
    if (!clamped.equals(t)) {
      camera.position.add(clamped.clone().sub(t));
      t.copy(clamped);
    }
  }, [camera, size]);

  return (
    <MapControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      screenSpacePanning={false}
      enablePan={panEnabled}
      minDistance={3}
      maxDistance={Math.max(size * 2.6 + 10, worldSize(size) * 1.4)}
      minPolarAngle={0.15}
      maxPolarAngle={Math.PI / 2.25}
      onChange={keepOverCity}
    />
  );
}

// ---------------------------------------------------------------------------
// Ground, roads and overlays
// ---------------------------------------------------------------------------

function Ground({ size, showGrid = true }: { size: number; showGrid?: boolean }) {
  const off = worldOffset(size);
  const lines = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i <= size; i++) {
      pts.push(i, 0.003, 0, i, 0.003, size, 0, 0.003, i, size, 0.003, i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [size]);
  const edge = 0.08;
  const grass = useMemo(() => {
    const t = grassTexture();
    const far = t?.clone() ?? null;
    if (far) { far.repeat.set((size + off * 2) / 4, (size + off * 2) / 4); far.needsUpdate = true; }
    t?.repeat.set(size / 4, size / 4);
    return {
      far: withGrassVariation(new THREE.MeshStandardMaterial({ color: "#86a865", map: far })),
      land: withGrassVariation(new THREE.MeshStandardMaterial({ color: "#a3cf6e", map: t })),
    };
  }, [size, off]);
  return (
    <>
      {/* Land beyond yours, out to the edge of the world (50 wide, or the city itself once it is bigger), which ends in a soil edge (nothing beyond it). */}
      <mesh rotation-x={-Math.PI / 2} position={[size / 2, -0.02, size / 2]} receiveShadow>
        <planeGeometry args={[size + off * 2, size + off * 2]} />
        <primitive object={grass.far} attach="material" />
      </mesh>
      <mesh geometry={BOX} material={mat("#6b4f35")} position={[size / 2, -0.04 - 0.6, size / 2]} scale={[size + off * 2, 1.2, size + off * 2]} />
      {/* Your land */}
      <mesh rotation-x={-Math.PI / 2} position={[size / 2, 0, size / 2]} receiveShadow userData={{ ground: true }}>
        <planeGeometry args={[size, size]} />
        <primitive object={grass.land} attach="material" />
      </mesh>
      {/* Grid lines never take taps (a line's hit area is a whole tile wide, so it would block cars and buildings). */}
      {showGrid && <lineSegments geometry={lines} material={GRID_MAT} raycast={() => null} />}
      {/* A low hedge marks the edge of your land */}
      {[
        [size / 2, -edge / 2, size + edge, edge],
        [size / 2, size + edge / 2, size + edge, edge],
        [-edge / 2, size / 2, edge, size + edge * 2],
        [size + edge / 2, size / 2, edge, size + edge * 2],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} geometry={BOX} material={mat("#3f6212")} position={[x, 0.06, z]} scale={[w, 0.12, d]} />
      ))}
    </>
  );
}

/** How far roads (and the traffic on them) sit below their modelled height: the asphalt's top ends 0.01 above the ground
 * (not less: any closer and the grass shows through distant roads). Paint sits 0.006 above the asphalt for the same reason. */
const ROAD_DROP = 0.02;

const ROAD_PARTS = {
  asphalt: mat("#4b5563"),
  asphaltDark: mat("#4b5563"), // same asphalt as 2-lane roads, so the two join cleanly
  curb: mat("#d1d5db"),
  line: mat("#facc15"),
  white: mat("#f1f5f9"),
  dirt: mat("#9a8f7d"), // packed gravel, close to the asphalt's tone so roads of different kinds blend
  rut: mat("#857a69"),
};

type RoadVariant = "dirt" | "two" | "four";

/**
 * Road tiles of one kind, drawn as instanced boxes. Every kind joins up with every other (`roads` holds them all).
 * Dirt: packed earth with wheel ruts, no curbs. 2-lane: asphalt, curbs, a dashed yellow centre line. 4-lane: darker
 * asphalt, curbs, a double yellow centre line and white dashed lane lines.
 */
function Roads({ tiles, roads, variant }: { tiles: Lot[]; roads: Set<string>; variant: RoadVariant }) {
  const parts = useMemo(() => {
    const surface: THREE.Matrix4[] = [];
    const curbs: THREE.Matrix4[] = [];
    const yellow: THREE.Matrix4[] = [];
    const white: THREE.Matrix4[] = [];
    const ruts: THREE.Matrix4[] = [];
    const m = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    const C = 0.14; // curb / sidewalk width
    for (const t of tiles) {
      const cx = t.x + 0.5;
      const cz = t.y + 0.5;
      surface.push(m(cx, 0.015, cz, 1, 0.03, 1));
      const s = roadShape(t.x, t.y, roads);
      const arms = [s.n && [0, -1], s.s && [0, 1], s.w && [-1, 0], s.e && [1, 0]].filter(Boolean) as number[][];
      // A strip from the centre toward an arm, offset sideways by `off` (perpendicular to the arm).
      const strip = (list: THREE.Matrix4[], ax: number, az: number, off: number, len: number, width: number, y: number, from = 0) => {
        const mid = from + len / 2;
        list.push(m(cx + ax * mid + (az ? off : 0), y, cz + az * mid + (ax ? off : 0), ax ? len : width, 0.004, az ? len : width));
      };
      if (variant === "dirt") {
        // Two wheel ruts along each arm (a lone tile gets a short pair).
        const R = 0.15; // half the distance between the wheels
        const W = 0.06; // rut width
        if (arms.length === 2 && arms[0][0] !== -arms[1][0]) {
          // A corner: each wheel track turns, so the two ruts form nested L shapes that meet cleanly.
          const [a, b] = arms;
          for (const k of [-1, 1]) {
            const px = cx + k * R * (a[0] + b[0]);
            const pz = cz + k * R * (a[1] + b[1]);
            for (const [dx, dz] of [a, b]) {
              // From the turning point (plus half a rut, so the joint is square) out to the tile edge along this arm.
              const len = 0.5 - k * R + W / 2;
              const mid = len / 2 - W / 2;
              ruts.push(m(px + dx * mid, 0.034, pz + dz * mid, dx ? len : W, 0.004, dz ? len : W));
            }
          }
          continue;
        }
        if (arms.length >= 3) {
          // A junction: a square of ruts in the middle. Each arm's ruts run from the square to the tile edge, and the
          // square's sides are only drawn where no road leaves, so tracks turn cleanly instead of crossing.
          for (const [ax, az] of arms) for (const off of [-R, R]) strip(ruts, ax, az, off, 0.5 - R + W / 2, W, 0.034, R - W / 2);
          for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            if (arms.some(([ax, az]) => ax === dx && az === dz)) continue;
            const len = 2 * R + W;
            ruts.push(m(cx + dx * R, 0.034, cz + dz * R, dz ? len : W, 0.004, dx ? len : W));
          }
          continue;
        }
        const list = arms.length ? arms : [[1, 0], [-1, 0]];
        for (const [ax, az] of list) for (const off of [-R, R]) strip(ruts, ax, az, off, 0.5, W, 0.034);
        continue;
      }
      // Curbs on sides without a neighboring road; corner posts always (junctions read cleanly).
      if (!s.n) curbs.push(m(cx, 0.03, t.y + C / 2, 1, 0.03, C));
      if (!s.s) curbs.push(m(cx, 0.03, t.y + 1 - C / 2, 1, 0.03, C));
      if (!s.w) curbs.push(m(t.x + C / 2, 0.03, cz, C, 0.03, 1));
      if (!s.e) curbs.push(m(t.x + 1 - C / 2, 0.03, cz, C, 0.03, 1));
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        curbs.push(m(t.x + C / 2 + dx * (1 - C), 0.03, t.y + C / 2 + dz * (1 - C), C, 0.03, C));
      }
      if (arms.length > 2) {
        // Crossings: no lane paint, but a zebra crosswalk across each road that meets here, just inside the tile edge.
        for (const [ax, az] of arms) {
          const along = 0.36; // distance from the centre to the crosswalk
          for (let i = -3; i <= 3; i++) {
            const across = i * 0.085;
            white.push(
              m(cx + ax * along + (az ? across : 0), 0.034, cz + az * along + (ax ? across : 0), ax ? 0.14 : 0.045, 0.004, az ? 0.14 : 0.045),
            );
          }
        }
        continue;
      }
      if (variant === "two") {
        if (arms.length === 0) yellow.push(m(cx, 0.034, cz, 0.3, 0.004, 0.05));
        for (const [ax, az] of arms) strip(yellow, ax, az, 0, 0.22, 0.05, 0.034, 0.19);
      } else {
        const list = arms.length ? arms : [[1, 0], [-1, 0]];
        for (const [ax, az] of list) {
          strip(yellow, ax, az, -0.025, 0.5, 0.025, 0.034); // double yellow
          strip(yellow, ax, az, 0.025, 0.5, 0.025, 0.034);
          strip(white, ax, az, -0.21, 0.2, 0.025, 0.034, 0.2); // lane dashes
          strip(white, ax, az, 0.21, 0.2, 0.025, 0.034, 0.2);
        }
      }
    }
    return { surface, curbs, yellow, white, ruts };
  }, [tiles, roads, variant]);

  if (tiles.length === 0) return null;
  return (
    <>
      <Boxes list={parts.surface} material={variant === "dirt" ? ROAD_PARTS.dirt : variant === "four" ? ROAD_PARTS.asphaltDark : ROAD_PARTS.asphalt} />
      {variant === "dirt" ? (
        <Boxes list={parts.ruts} material={ROAD_PARTS.rut} />
      ) : (
        <>
          <Boxes list={parts.curbs} material={ROAD_PARTS.curb} />
          <Boxes list={parts.yellow} material={ROAD_PARTS.line} />
          <Boxes list={parts.white} material={ROAD_PARTS.white} />
        </>
      )}
    </>
  );
}

const LAYER_FLAT = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false });
const LAYER_BOX = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false });

/**
 * A map layer: tinted patches on land and roads, and see-through colored boxes around buildings (as tall as the
 * building, so the color shows through the model). Colors run green (good) to red (bad).
 */
function LayerOverlay({ cells, byTile }: { cells: LayerCell[]; byTile: Map<string, Lot> }) {
  const flatRef = useRef<THREE.InstancedMesh>(null);
  const boxRef = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  const parts = useMemo(() => {
    const flat: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const box: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const q = new THREE.Quaternion();
    for (const cell of cells) {
      const color = new THREE.Color(layerColor(cell.v));
      if (cell.raise) {
        const lot = byTile.get(key(cell.x, cell.y));
        const h = (lot ? MODEL_HEIGHT[lot.type_id] : undefined) ?? 0.8;
        box.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(cell.x + cell.w / 2, (h + 0.1) / 2, cell.y + cell.h / 2), q, new THREE.Vector3(cell.w - 0.06, h + 0.1, cell.h - 0.06)), c: color });
      } else {
        flat.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(cell.x + cell.w / 2, 0.08, cell.y + cell.h / 2), q, new THREE.Vector3(cell.w - 0.04, 0.01, cell.h - 0.04)), c: color });
      }
    }
    return { flat, box };
  }, [cells, byTile]);
  useLayoutEffect(() => {
    for (const [ref, list] of [[flatRef, parts.flat], [boxRef, parts.box]] as const) {
      const mesh = ref.current;
      if (!mesh) continue;
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m);
        mesh.setColorAt(i, it.c);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [parts, invalidate]);
  return (
    <>
      <instancedMesh key={`f${parts.flat.length}`} ref={flatRef} args={[BOX, LAYER_FLAT, Math.max(1, parts.flat.length)]} raycast={() => null} renderOrder={2} />
      <instancedMesh key={`b${parts.box.length}`} ref={boxRef} args={[BOX, LAYER_BOX, Math.max(1, parts.box.length)]} raycast={() => null} renderOrder={3} />
    </>
  );
}

const OVERLAY = {
  ok: new THREE.MeshBasicMaterial({ color: "#16a34a", transparent: true, opacity: 0.45, depthWrite: false }),
  bad: new THREE.MeshBasicMaterial({ color: "#dc2626", transparent: true, opacity: 0.45, depthWrite: false }),
  demolish: new THREE.MeshBasicMaterial({ color: "#f97316", transparent: true, opacity: 0.5, depthWrite: false }),
};

function Footprint({
  tiles,
  w = 1,
  h: d = 1,
  ok,
  raised,
  demolish,
  skip,
}: {
  tiles: Tile[];
  w?: number;
  h?: number;
  ok: boolean;
  raised?: boolean;
  demolish?: boolean;
  skip?: (t: Tile) => boolean;
}) {
  const material = demolish ? OVERLAY.demolish : ok ? OVERLAY.ok : OVERLAY.bad;
  const h = raised ? 0.5 : 0.06;
  return (
    <>
      {tiles.filter((t) => !skip?.(t)).map((t) => (
        <mesh
          key={`${t.x},${t.y}`}
          geometry={BOX}
          material={material}
          position={[t.x + w / 2, h / 2 + 0.01, t.y + d / 2]}
          scale={[w - 0.04, h, d - 0.04]}
          raycast={() => null}
        />
      ))}
    </>
  );
}

/** The pin marking where the next tapped stretch of road starts. */
function AnchorPin({ tile }: { tile: Tile }) {
  const x = tile.x + 0.5;
  const z = tile.y + 0.5;
  return (
    <group position={[x, 0, z]} raycast={() => null}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]} raycast={() => null}>
        <ringGeometry args={[0.28, 0.42, 24]} />
        <meshBasicMaterial color="#fbbf24" transparent opacity={0.9} />
      </mesh>
      <mesh position={[0, 0.3, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.025, 0.025, 0.5, 8]} />
        <meshStandardMaterial color="#374151" />
      </mesh>
      <mesh position={[0, 0.6, 0]} raycast={() => null}>
        <sphereGeometry args={[0.11, 16, 12]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.4} />
      </mesh>
    </group>
  );
}

function Selection({ lot, color = "#fbbf24" }: { lot?: Lot; color?: string }) {
  if (!lot) return null;
  const sw = lot.w;
  const sh = lot.h;
  const w = 0.07;
  const m = mat(color);
  const cx = lot.x + sw / 2;
  const cz = lot.y + sh / 2;
  return (
    <group raycast={() => null}>
      {[
        [cx, lot.y + w / 2, sw, w],
        [cx, lot.y + sh - w / 2, sw, w],
        [lot.x + w / 2, cz, w, sh],
        [lot.x + sw - w / 2, cz, w, sh],
      ].map(([x, z, sx, sz], i) => (
        <mesh key={i} geometry={BOX} material={m} position={[x, 0.06, z]} scale={[sx, 0.08, sz]} raycast={() => null} />
      ))}
    </group>
  );
}

const WATER_TYPE = "water";

/** Is this tile already what the paint tool would make? (A bridge already is road and already is water.) */
function alreadyPainted(current: string | undefined, paint: string) {
  return current === paint || (current === BRIDGE_TYPE && (isRoadType(paint) || paint === WATER_TYPE));
}

const BRIDGE_DECK = 0.03; // top of a bridge deck: level with the road surface
const BRIDGE = { deck: mat("#4b5563"), wood: mat("#8a6f52"), wall: mat("#a8a29e"), wallTop: mat("#d6d3d1"), rail: mat("#e2e8f0"), line: mat("#fde047") };

/** Bridge tiles: a deck level with the road, with railings along the direction the road runs. */
/** What a bridge carries: the kind of road at either end of its run of bridge tiles (4-lane wins, then 2-lane, then dirt). */
function bridgeKind(t: Lot, alongX: boolean, typeAt: Map<string, Lot>): RoadVariant {
  const found = new Set<string>();
  for (const dir of [-1, 1]) {
    for (let i = 1; i <= 50; i++) {
      const x = alongX ? t.x + dir * i : t.x;
      const y = alongX ? t.y : t.y + dir * i;
      const type = typeAt.get(key(x, y))?.type_id;
      if (type === BRIDGE_TYPE) continue;
      if (type) found.add(type);
      break;
    }
  }
  return found.has(AVENUE_TYPE) ? "four" : found.has(ROAD_TYPE) ? "two" : found.has(DIRT_ROAD_TYPE) ? "dirt" : "two";
}

function Bridges({ tiles, roads, typeAt }: { tiles: Lot[]; roads: Set<string>; typeAt: Map<string, Lot> }) {
  return (
    <>
      {tiles.map((t) => {
        const s = roadShape(t.x, t.y, roads);
        // Runs east-west when there's road to the east or west (or nothing either way), otherwise north-south.
        const alongX = s.e || s.w || !(s.n || s.s);
        // Side walls only where no road leaves that side (a crossing on a bridge stays open to the cross road).
        const open = { [-1]: alongX ? s.n : s.w, [1]: alongX ? s.s : s.e } as Record<number, boolean>;
        const kind = bridgeKind(t, alongX, typeAt);
        return (
          <group key={t.id} position={[t.x + 0.5, 0, t.y + 0.5]} rotation-y={alongX ? 0 : Math.PI / 2} userData={{ lotId: t.id }}>
            <mesh geometry={BOX} material={kind === "dirt" ? BRIDGE.wood : BRIDGE.deck} position={[0, BRIDGE_DECK / 2, 0]} scale={[1, BRIDGE_DECK, 1]} castShadow receiveShadow />
            {/* Side walls at the tile's edges: a low concrete parapet with a capstone and a metal guardrail on posts. */}
            {[-0.465, 0.465].filter((z) => !open[Math.sign(z)]).map((z) => (
              <group key={z}>
                <mesh geometry={BOX} material={BRIDGE.wall} position={[0, BRIDGE_DECK + 0.04, z]} scale={[1, 0.1, 0.07]} castShadow receiveShadow />
                <mesh geometry={BOX} material={BRIDGE.wallTop} position={[0, BRIDGE_DECK + 0.095, z]} scale={[1, 0.015, 0.09]} />
                {[-0.375, -0.125, 0.125, 0.375].map((x) => (
                  <mesh key={x} geometry={BOX} material={BRIDGE.rail} position={[x, BRIDGE_DECK + 0.135, z]} scale={[0.03, 0.07, 0.03]} />
                ))}
                <mesh geometry={BOX} material={BRIDGE.rail} position={[0, BRIDGE_DECK + 0.17, z]} scale={[1, 0.022, 0.035]} castShadow />
              </group>
            ))}
            {(() => {
              if (kind === "dirt") return null; // a plain deck for a dirt road
              if (kind === "two")
                return <mesh geometry={BOX} material={BRIDGE.line} position={[0, BRIDGE_DECK + 0.002, 0]} scale={[0.28, 0.004, 0.04]} raycast={() => null} />;
              // 4-lane: a solid double yellow line in the middle and dashed white lane lines, like the road itself.
              return (
                <>
                  {[-0.025, 0.025].map((z) => (
                    <mesh key={z} geometry={BOX} material={BRIDGE.line} position={[0, BRIDGE_DECK + 0.002, z]} scale={[1, 0.004, 0.025]} raycast={() => null} />
                  ))}
                  {[-0.21, 0.21].flatMap((z) =>
                    [-0.3, 0.3].map((x) => (
                      <mesh key={`${z},${x}`} geometry={BOX} material={ROAD_PARTS.white} position={[x, BRIDGE_DECK + 0.002, z]} scale={[0.2, 0.004, 0.025]} raycast={() => null} />
                    )),
                  )}
                </>
              );
            })()}
          </group>
        );
      })}
    </>
  );
}

/** Hash of a tile position (stable "random" per tile). */
function tileHash(x: number, y: number, salt = 0): number {
  let h = Math.imul(x * 73856093 ^ y * 19349663 ^ salt * 83492791, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// The bank: lusher, darker grass than the lawn, with mossy rocks and reeds.
const WATER_PARTS = { bank: mat("#4a8a32"), rock: mat("#8b8f87"), rockDark: mat("#62675f"), reed: mat("#5b8c22"), reedTip: mat("#8a6a3b") };

/** Shared clock for the water shader (seconds). */
const waterTime = { value: 0 };

/**
 * Stylized water: one smooth surface per pond, deep blue in the middle fading to lighter shallows at the shore
 * (a per-vertex "shallow" value) and a soft foam line breathing along the shore.
 */
const WATER_MATERIAL = new THREE.ShaderMaterial({
  uniforms: { uTime: waterTime, uLight: WATER_LIGHT },
  vertexShader: `
    attribute float aShallow;
    varying float vShallow;
    varying vec2 vXZ;
    void main() {
      vShallow = aShallow;
      vXZ = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uLight;
    varying float vShallow;
    varying vec2 vXZ;
    void main() {
      // Linear colors, tone mapped like everything else (so the water looks the same with or without post effects).
      vec3 deep = vec3(0.008, 0.085, 0.36);
      vec3 shallow = vec3(0.03, 0.30, 0.52);
      vec3 col = mix(deep, shallow, smoothstep(0.0, 1.0, vShallow));
      // Shore foam: a thin light band that slowly moves in and out.
      float edge = vShallow + 0.06 * sin(uTime * 1.4 + vXZ.x * 3.0 + vXZ.y * 2.3);
      float foam = smoothstep(0.95, 1.0, edge);
      col = mix(col, vec3(0.55, 0.72, 0.78), foam * 0.35) * uLight;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** A rounded lake end: its tile and which side its flat edge (joined to the pond) faces. */
type RoundEnd = { x: number; y: number; f: Facing };

/**
 * One surface for all water tiles, 3x3 vertices per tile, plus a half-circle fan for each rounded end;
 * shallow = 1 at land, 0 a tile or more away. A rounded end's dry corners count as land.
 */
function waterGeometry(tiles: Lot[], rounds: RoundEnd[] = []) {
  const water = new Set(tiles.map((t) => key(t.x, t.y)));
  const roundAt = new Map(rounds.map((r) => [key(r.x, r.y), r]));
  const shallowAt = (px: number, pz: number) => {
    let d = 9;
    for (let tx = Math.floor(px) - 2; tx <= Math.floor(px) + 1; tx++) {
      for (let tz = Math.floor(pz) - 2; tz <= Math.floor(pz) + 1; tz++) {
        if (water.has(key(tx, tz))) continue;
        const r = roundAt.get(key(tx, tz));
        if (r) {
          d = Math.min(d, distToRoundLand(r.x, r.y, r.f, px, pz));
          continue;
        }
        const dx = Math.max(tx - px, 0, px - (tx + 1));
        const dz = Math.max(tz - pz, 0, pz - (tz + 1));
        d = Math.min(d, Math.hypot(dx, dz));
      }
    }
    return 1 - Math.min(d / 0.9, 1);
  };
  const pos: number[] = [];
  const shallow: number[] = [];
  const index: number[] = [];
  const Y = 0.02;
  for (const t of tiles) {
    // A bridge's deck covers its whole tile, so no water is drawn there (the water sits above the lowered road deck).
    if (t.type_id === BRIDGE_TYPE) continue;
    const base = pos.length / 3;
    for (let j = 0; j <= 2; j++) {
      for (let i = 0; i <= 2; i++) {
        const x = t.x + i / 2;
        const z = t.y + j / 2;
        pos.push(x, Y, z);
        shallow.push(shallowAt(x, z));
      }
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 2; i++) {
        const a = base + j * 3 + i;
        // Split along the diagonal through the quad's deepest corner: at a pond's outer corner the other diagonal
        // makes a triangle whose corners are all on the shore, which paints a pale foam wedge past the bank.
        const sh = (k: number) => shallow[k];
        if (Math.min(sh(a), sh(a + 4)) < Math.min(sh(a + 1), sh(a + 3))) index.push(a, a + 3, a + 4, a, a + 4, a + 1);
        else index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    }
  }
  // Rounded corners: the outline, a ring halfway in and the centre, joined as a fan (the shape is convex).
  const outline = roundOutline();
  const n = outline.length;
  const tri = (a: number, b: number, c: number) => {
    // Keep every triangle facing up, whichever way the tile is turned.
    const ux = pos[b * 3] - pos[a * 3], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    if (uz * vx - ux * vz > 0) index.push(a, b, c);
    else index.push(a, c, b);
  };
  for (const r of rounds) {
    const base = pos.length / 3;
    const add = (u: number, v: number) => {
      const [x, z] = roundToWorld(r.x, r.y, r.f, u, v);
      pos.push(x, Y, z);
      shallow.push(shallowAt(x, z));
    };
    for (const [u, v] of outline) add(u, v);
    const [cu, cv] = ROUND_CENTRE;
    for (const [u, v] of outline) add(cu + (u - cu) * 0.5, cv + (v - cv) * 0.5);
    add(cu, cv);
    const centre = base + 2 * n;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(base + i, base + j, base + n + i);
      tri(base + j, base + n + j, base + n + i);
      tri(base + n + i, base + n + j, centre);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aShallow", new THREE.Float32BufferAttribute(shallow, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Instanced boxes from a list of matrices (re-uploaded when the list changes). */
function Boxes({ list, material, shadow }: { list: THREE.Matrix4[]; material: THREE.Material; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [list, invalidate]);
  const cap = Math.max(1, list.length);
  return <instancedMesh key={cap} ref={ref} args={[BOX, material, cap]} castShadow={shadow} receiveShadow raycast={() => null} />;
}

/** Water tiles joined into ponds and lakes, edged by a grassy bank with rocks and reeds on sides without water. */
// The grassy bank: the lawn's own green and grass texture where it meets the lawn, fading to a lusher green at the water,
// so the shore has no visible join with the land around it (lakeBanks() builds the shape).
const LAWN_GREEN = new THREE.Color("#a3cf6e"); // the land's material color (Ground)
const BANK_GREEN = new THREE.Color("#5f9a3a");
// The whole bank sits just above the water (0.02); a lawn-colored skirt takes its lawn edge down to the ground.
const BANK_LIP = 0.022;
const BANK_TOP = 0.027;
const BANK_WALL = new THREE.MeshStandardMaterial({ color: "#4a7d2e", side: THREE.DoubleSide });
let bankMat: THREE.MeshStandardMaterial | null = null;
function bankMaterial() {
  if (bankMat) return bankMat;
  const map = grassTexture()?.clone() ?? null;
  if (map) {
    map.repeat.set(1, 1);
    map.needsUpdate = true;
  }
  bankMat = withGrassVariation(new THREE.MeshStandardMaterial({ vertexColors: true, map }));
  return bankMat;
}
function bankGeometry(tiles: Lot[], rounds: RoundEnd[], roads: Set<string>, size: number) {
  const { tris, walls, edges } = lakeBanks(tiles, rounds, roads);
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const nrm: number[] = [];
  const c = new THREE.Color();
  const verts: [number, number, number, number][] = tris.map(([x, z, t]) => [x, BANK_LIP + (BANK_TOP - BANK_LIP) * t, z, t]);
  // The skirt faces up and has the lawn's color, so from above it reads as more lawn.
  for (const [x0, z0, x1, z1] of edges) {
    const t0: [number, number, number, number] = [x0, BANK_LIP, z0, 0];
    const t1: [number, number, number, number] = [x1, BANK_LIP, z1, 0];
    const b0: [number, number, number, number] = [x0, 0, z0, 0];
    const b1: [number, number, number, number] = [x1, 0, z1, 0];
    // Both windings, so the side facing the lawn is always a front face (lit from above like the lawn).
    verts.push(t0, b0, t1, t1, b0, b1, t0, t1, b0, t1, b1, b0);
  }
  for (const [x, y, z, t] of verts) {
    pos.push(x, y, z);
    c.copy(LAWN_GREEN).lerp(BANK_GREEN, t);
    col.push(c.r, c.g, c.b);
    // Same texture placement as the land (a plane of size tiles with the texture repeated every 4 tiles).
    uv.push(x / 4, (size - z) / 4);
    nrm.push(0, 1, 0); // lit exactly like the flat lawn
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  top.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  top.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  top.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  // The low edge where the bank drops to the water.
  const wp: number[] = [];
  for (const [x0, z0, x1, z1] of walls) {
    const lo = 0.012;
    wp.push(x0, BANK_TOP, z0, x0, lo, z0, x1, BANK_TOP, z1, x1, BANK_TOP, z1, x0, lo, z0, x1, lo, z1);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3));
  wall.computeVertexNormals();
  return { top, wall };
}

function Water({ tiles, roads, rounds = [], size }: { tiles: Lot[]; roads: Set<string>; rounds?: RoundEnd[]; size: number }) {
  const { invalidate } = useThree();
  const geometry = useMemo(() => waterGeometry(tiles, rounds), [tiles, rounds]);
  useLayoutEffect(() => () => geometry.dispose(), [geometry]);
  const bank = useMemo(() => {
    const set = new Set(tiles.map((t) => key(t.x, t.y)));
    const rocks: THREE.Matrix4[] = [];
    const darkRocks: THREE.Matrix4[] = [];
    const reeds: THREE.Matrix4[] = [];
    const tips: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion();
    const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rot = 0) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y + sy / 2, z), rot ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot) : q, new THREE.Vector3(sx, sy, sz));
    const W = 0.13; // bank width
    // A rounded corner's two straight water sides join the lake: no bank on the water tiles across them.
    for (const r of rounds) {
      set.add(key(...across(r.x, r.y, r.f)) + ">" + key(r.x, r.y));
      set.add(key(...across(r.x, r.y, LEFT_OF[r.f])) + ">" + key(r.x, r.y));
    }
    const joinsRound = (x: number, y: number, nx: number, ny: number) => set.has(key(x, y) + ">" + key(nx, ny));
    for (const t of tiles) {
      const s = roadShape(t.x, t.y, set);
      if (joinsRound(t.x, t.y, t.x, t.y - 1)) s.n = true;
      if (joinsRound(t.x, t.y, t.x, t.y + 1)) s.s = true;
      if (joinsRound(t.x, t.y, t.x - 1, t.y)) s.w = true;
      if (joinsRound(t.x, t.y, t.x + 1, t.y)) s.e = true;
      // Each open side: [along-x?, fixed coordinate of the bank's centre line]
      const sides: [boolean, number, number][] = [];
      // No bank where a road meets the water (a bridge's ends): the grass would cross the road.
      const road = (x: number, y: number) => roads.has(key(x, y));
      if (!s.n && !road(t.x, t.y - 1)) sides.push([true, t.y + W / 2, 0]);
      if (!s.s && !road(t.x, t.y + 1)) sides.push([true, t.y + 1 - W / 2, 1]);
      if (!s.w && !road(t.x - 1, t.y)) sides.push([false, t.x + W / 2, 2]);
      if (!s.e && !road(t.x + 1, t.y)) sides.push([false, t.x + 1 - W / 2, 3]);
      for (const [alongX, c, side] of sides) {
        // 0–2 rocks and 0–2 reed clumps per side, placed by the tile's hash so they stay put.
        for (let k = 0; k < 4; k++) {
          const h = tileHash(t.x * 4 + side, t.y * 4 + k, 31);
          const along = 0.12 + tileHash(t.x, t.y * 7 + side * 3 + k, 32) * 0.76;
          const x = alongX ? t.x + along : c;
          const z = alongX ? c : t.y + along;
          if (k < 2 && h < 0.55) {
            const sz = 0.05 + tileHash(t.y, t.x + k, 33) * 0.06;
            (h < 0.25 ? darkRocks : rocks).push(box(x, 0.02, z, sz * 1.3, sz * 0.8, sz, h * 6));
          } else if (k >= 2 && h < 0.5) {
            for (let r = 0; r < 3; r++) {
              const ox = (r - 1) * 0.025;
              const hgt = 0.1 + tileHash(t.x + r, t.y + k, 34) * 0.08;
              const rx = x + (alongX ? ox : 0);
              const rz = z + (alongX ? 0 : ox);
              reeds.push(box(rx, 0.02, rz, 0.012, hgt, 0.012));
              if (r === 1) tips.push(box(rx, 0.02 + hgt, rz, 0.022, 0.04, 0.022));
            }
          }
        }
      }
    }
    // Rounded corners: rocks and reeds along the curve.
    for (const r of rounds) {
      const at = (u: number, v: number) => roundToWorld(r.x, r.y, r.f, u, v);
      for (let i = 0; i < 12; i++) {
        const am = (Math.PI / 2) * ((i + 0.5) / 12);
        const [mx, mz] = at((1 - W / 2) * Math.cos(am), (1 - W / 2) * Math.sin(am));
        const h = tileHash(r.x * 11 + i, r.y * 13, 35);
        if (h < 0.18) {
          const sz = 0.05 + tileHash(r.y, r.x + i, 36) * 0.06;
          (h < 0.08 ? darkRocks : rocks).push(box(mx, 0.02, mz, sz * 1.3, sz * 0.8, sz, h * 30));
        } else if (h < 0.32) {
          for (let k = 0; k < 3; k++) {
            const hgt = 0.1 + tileHash(r.x + k, r.y + i, 37) * 0.08;
            const rx = mx + (k - 1) * 0.022;
            reeds.push(box(rx, 0.02, mz, 0.012, hgt, 0.012));
            if (k === 1) tips.push(box(rx, 0.02 + hgt, mz, 0.022, 0.04, 0.022));
          }
        }
      }
    }
    const shore = bankGeometry(tiles, rounds, roads, size);
    return { rocks, darkRocks, reeds, tips, shore };
  }, [tiles, roads, rounds, size]);
  useLayoutEffect(() => () => {
    bank.shore.top.dispose();
    bank.shore.wall.dispose();
  }, [bank]);

  useFrame((_, delta) => {
    if (tiles.length === 0 && rounds.length === 0) return;
    waterTime.value += Math.min(delta, 0.05);
    if (motion.on) invalidate(); // keep the water moving
  });

  if (tiles.length === 0 && rounds.length === 0) return null;
  return (
    <>
      <mesh geometry={geometry} material={WATER_MATERIAL} raycast={() => null} />
      <mesh geometry={bank.shore.top} material={bankMaterial()} raycast={() => null} receiveShadow />
      <mesh geometry={bank.shore.wall} material={BANK_WALL} raycast={() => null} receiveShadow />
      <Boxes list={bank.rocks} material={WATER_PARTS.rock} shadow />
      <Boxes list={bank.darkRocks} material={WATER_PARTS.rockDark} shadow />
      <Boxes list={bank.reeds} material={WATER_PARTS.reed} />
      <Boxes list={bank.tips} material={WATER_PARTS.reedTip} />
    </>
  );
}

const WILD = {
  rock: mat("#a8a29e"),
  rockDark: mat("#78716c"),
  tuft: FOLIAGE_ON ? mat("#6a9435") : mat("#65a30d"),
  bush: FOLIAGE_ON ? leafMat("#4c7429") : mat("#3f6212"),
  trunk: mat(FOLIAGE_ON ? BARK : "#78350f"),
  crown: leafMat("#ffffff"), // each tree's green comes from its instance color
  pine: leafMat("#ffffff"),
};

/**
 * Undeveloped land: grass tufts, rocks and the odd wild bush, placed the same way every time (from the tile position).
 * Anything built on a tile clears it. Drawn as instanced meshes that ignore clicks.
 */
function Wilds({ size, occupied, rounds }: { size: number; occupied: Map<string, Lot>; rounds: RoundEnd[] }) {
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const tuftRef = useRef<THREE.InstancedMesh>(null);
  const bushRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const pineRef = useRef<THREE.InstancedMesh>(null);
  const { invalidate } = useThree();
  const parts = useMemo(() => {
    const MARGIN = worldOffset(size); // locked land out to the world edge
    const h = (x: number, y: number, salt = 0) => tileHash(x + MARGIN, y + MARGIN, salt); // world position, so trees stay put as land grows

    const rock: THREE.Matrix4[] = [];
    const tuft: THREE.Matrix4[] = [];
    const bush: THREE.Matrix4[] = [];
    const trunk: THREE.Matrix4[] = [];
    const crown: THREE.Matrix4[] = [];
    const pine: THREE.Matrix4[] = [];
    const crownC: string[] = [];
    const pineC: string[] = [];
    const roundAt = new Map(rounds.map((r) => [key(r.x, r.y), r]));
    const q = new THREE.Quaternion();
    const m = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rot = 0) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.clone().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(sx, sy, sz));
    for (let x = -MARGIN; x < size + MARGIN; x++) {
      for (let y = -MARGIN; y < size + MARGIN; y++) {
        const outside = x < 0 || y < 0 || x >= size || y >= size;
        if (outside) {
          // Beyond your land: woods that thin out near the hedge, with rocks in the clearings.
          const edge = Math.min(Math.abs(x < 0 ? x + 1 : x - size), Math.abs(y < 0 ? y + 1 : y - size), MARGIN);
          const near = x >= -1 && y >= -1 && x <= size && y <= size; // the strip right outside the hedge
          const r = h(x, y, 7);
          const treeChance = near ? 0.12 : 0.28 + Math.min(0.3, edge * 0.04);
          if (r < treeChance) {
            const count = 1 + Math.floor(h(x, y, 8) * 2);
            for (let i = 0; i < count; i++) {
              const tx = x + 0.2 + h(x, y, 40 + i) * 0.6;
              const tz = y + 0.2 + h(x, y, 50 + i) * 0.6;
              const sc = 0.8 + h(x, y, 60 + i) * 0.7;
              const tint = h(x, y, 90 + i);
              trunk.push(m(tx, 0.13 * sc, tz, 0.08 * sc, 0.26 * sc, 0.08 * sc)); // reaches up into the crown
              if (h(x, y, 70 + i) < 0.45) {
                pine.push(m(tx, 0.42 * sc, tz, 0.34 * sc, 0.58 * sc, 0.34 * sc, h(x, y, 80 + i) * 6));
                pineC.push(FOLIAGE_ON ? FIR_GREENS[Math.floor(tint * FIR_GREENS.length)] : "#1f5f2a");
              } else {
                crown.push(m(tx, 0.34 * sc, tz, 0.38 * sc, 0.34 * sc, 0.38 * sc, h(x, y, 80 + i) * 6));
                crownC.push(FOLIAGE_ON ? LEAF_GREENS[Math.floor(tint * LEAF_GREENS.length)] : "#2f7d32");
              }
            }
            continue;
          }
          if (r < treeChance + 0.08) {
            const sc = 0.08 + h(x, y, 3) * 0.12;
            rock.push(m(x + 0.5, sc * 0.4, y + 0.5, sc * 1.3, sc, sc, h(x, y, 4) * 6));
            continue;
          }
          const tufts = 1 + Math.floor(h(x, y, 6) * 3);
          for (let i = 0; i < tufts; i++) {
            tuft.push(m(x + 0.15 + h(x, y, 10 + i) * 0.7, 0.015, y + 0.15 + h(x, y, 20 + i) * 0.7, 0.035, 0.08, 0.035, h(x, y, 30 + i) * 6));
          }
          continue;
        }
        const round = roundAt.get(key(x, y));
        if (round) {
          // A rounded lake corner's dry part gets the same lawn dressing as the empty tiles around it, kept clear of the bank.
          const dry = (u: number, v: number) => u * u + v * v > 1.16 * 1.16;
          const spots: [number, number][] = [];
          for (let i = 0; i < 8 && spots.length < 3; i++) {
            const u = 0.55 + tileHash(x, y, 90 + i) * 0.4;
            const v = 0.55 + tileHash(x, y, 100 + i) * 0.4;
            if (dry(u, v)) spots.push([u, v]);
          }
          spots.forEach(([u, v], i) => {
            const [wx, wz] = roundToWorld(x, y, round.f, u, v);
            if (i === 0 && tileHash(x, y, 3) < 0.25) rock.push(m(wx, 0.028, wz, 0.08, 0.07, 0.065, tileHash(x, y, 4) * 6));
            else tuft.push(m(wx, 0.035, wz, 0.03, 0.07, 0.03, tileHash(x, y, 30 + i) * 6));
          });
          continue;
        }
        if (occupied.has(key(x, y))) continue;
        const r = tileHash(x, y);
        const jx = x + 0.2 + tileHash(x, y, 1) * 0.6;
        const jz = y + 0.2 + tileHash(x, y, 2) * 0.6;
        if (r < 0.14) {
          const sc = 0.07 + tileHash(x, y, 3) * 0.08;
          rock.push(m(jx, sc * 0.4, jz, sc * 1.3, sc, sc, tileHash(x, y, 4) * 6));
          if (tileHash(x, y, 5) < 0.5) rock.push(m(jx + 0.12, 0.025, jz + 0.08, 0.05, 0.04, 0.05, 1));
        } else if (r < 0.2) {
          bush.push(m(jx, 0.08, jz, 0.18, 0.13, 0.18, tileHash(x, y, 7) * 6));
        }
        // Grass tufts on most empty tiles.
        const tufts = Math.floor(tileHash(x, y, 6) * 3);
        for (let i = 0; i < tufts; i++) {
          tuft.push(m(x + 0.15 + tileHash(x, y, 10 + i) * 0.7, 0.035, y + 0.15 + tileHash(x, y, 20 + i) * 0.7, 0.03, 0.07, 0.03, tileHash(x, y, 30 + i) * 6));
        }
      }
    }
    return { rock, tuft, bush, trunk, crown, pine, crownC, pineC };
  }, [size, occupied, rounds]);
  useLayoutEffect(() => {
    for (const [ref, list] of [
      [rockRef, parts.rock],
      [tuftRef, parts.tuft],
      [bushRef, parts.bush],
      [trunkRef, parts.trunk],
      [crownRef, parts.crown],
      [pineRef, parts.pine],
    ] as const) {
      const mesh = ref.current;
      if (!mesh) continue;
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      const colors = ref === crownRef ? parts.crownC : ref === pineRef ? parts.pineC : null;
      if (colors) {
        const c = new THREE.Color();
        colors.forEach((hex, i) => mesh.setColorAt(i, c.set(hex)));
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [parts, invalidate]);
  const cap = (n: number) => Math.max(1, n);
  const none = () => null;
  return (
    <>
      <instancedMesh key={`r${cap(parts.rock.length)}`} ref={rockRef} args={[OCTA, WILD.rock, cap(parts.rock.length)]} castShadow raycast={none} />
      <instancedMesh key={`t${cap(parts.tuft.length)}`} ref={tuftRef} args={[GRASS, WILD.tuft, cap(parts.tuft.length)]} raycast={none} />
      <instancedMesh key={`b${cap(parts.bush.length)}`} ref={bushRef} args={[LEAF_BUSH, WILD.bush, cap(parts.bush.length)]} castShadow raycast={none} />
      <instancedMesh key={`k${cap(parts.trunk.length)}`} ref={trunkRef} args={[TRUNK, WILD.trunk, cap(parts.trunk.length)]} raycast={none} />
      <instancedMesh key={`c${cap(parts.crown.length)}`} ref={crownRef} args={[LEAF_CROWN, WILD.crown, cap(parts.crown.length)]} raycast={none} />
      <instancedMesh key={`p${cap(parts.pine.length)}`} ref={pineRef} args={[FIR, WILD.pine, cap(parts.pine.length)]} raycast={none} />
    </>
  );
}


// ---------------------------------------------------------------------------
// Traffic: a few cars wander the road network, keeping to the right-hand lane.
// ---------------------------------------------------------------------------

