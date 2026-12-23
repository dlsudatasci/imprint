/* eslint-disable react/no-unknown-property */
/**
 * The login page's scene: three obstructions with faces that follow the cursor, while a
 * virtual mouse draws a box around each, as in the annotation task.
 *
 *   - Every timing is in seconds on one shared clock, which keeps the cursor and the boxes in step.
 *     Changing one means changing its partner.
 *   - The faces look away while the password is shown (`showPassword`).
 */
import { useRef, useMemo, useState, useEffect, useLayoutEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Outlines } from '@react-three/drei';
import * as THREE from 'three';
import CrayonFilters from './CrayonFilters';
import { quietClockDeprecation } from '@/util/threeConsole';

// Before the <Canvas> below mounts and fiber makes its THREE.Clock
quietClockDeprecation();

/**
 * The palette, from SidewalkLoader. The scene has no light, so shape comes from the color
 * given to each neighbouring mesh.
 */
const OUTLINE = '#4a3b28';    // loader prop outline — brown, never black
/* Concrete: grey, but not neutral, which would be the one cold color here. */
const CONCRETE = '#9c9891';
const CONCRETE_DARK = '#7a766f';
const WOOD = '#ad8f60';       // loader pole shaft
const WOOD_DARK = '#7c6238';  // loader crossarm
const DARK = '#3b3126';       // loader insulators — the darkest value in the set
const TRUNK = '#96693f';      // loader tree trunk
const TERRACOTTA = '#d2551a'; // loader cone base
const LEAF = '#4fae5c';       // loader canopy
const LEAF_LIGHT = '#6cc06b'; // loader canopy highlight
const LEAF_DARK = '#3f9a4f';  // loader canopy shadow
const PAPER = '#fffdf6';      // loader cone reflective band

/** The boxes' colors, from the annotation tool (Shape.ts) and not the loader. */
const BOX_PRIMARY = '#004aad';
const BOX_WARNING = '#d97706';
const BOX_SUCCESS = '#16a34a';

/** Outline recipe. `thickness` is in pixels — drei's `screenspace` flag is the
 *  inverse of what its name suggests, and the default gives constant pixel
 *  width, which is what matches the loader's fixed 2.2 strokeWidth. */
const OUTLINE_PROPS = { thickness: 2.2, color: OUTLINE, toneMapped: false };

/** Whether the viewer asked for reduced motion. False at first, so the server agrees. */
function useReducedMotion() {
    const [reduced, setReduced] = useState(false);
    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        setReduced(mq.matches);
        const onChange = (e) => setReduced(e.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);
    return reduced;
}

/**
 * The space the scene takes, from each prop's position and size. `nearZ` is the closest
 * it comes to the camera. Update these if you move a prop or resize a box.
 */
const SCENE_BOUNDS = {
    minX: -1.85, maxX: 2.8,
    minY: -1.6, maxY: 3.05,
    nearZ: 1.3,
};

/**
 * Lifts the scene in the frame, in world units. Its top third is only thin box lines, so
 * centred by its edges it looks low.
 *
 * Keep it under about 0.7, the room above the scene, and check that again if PADDING or
 * nearZ change.
 */
const FRAME_LIFT = 0.45;

/**
 * Keeps the whole scene in frame at any panel size. three.js measures the field of view
 * vertically, so a narrow panel would cut off the sides. This moves the camera back far
 * enough for both.
 */
function FitCamera({ padding = 1.1 }) {
    const camera = useThree((s) => s.camera);
    const size = useThree((s) => s.size);

    useLayoutEffect(() => {
        const { minX, maxX, minY, maxY, nearZ } = SCENE_BOUNDS;
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2 - FRAME_LIFT;
        const halfW = ((maxX - minX) / 2) * padding;
        const halfH = ((maxY - minY) / 2) * padding;

        const aspect = size.width / Math.max(size.height, 1);
        const halfFov = (camera.fov * Math.PI) / 360;

        // Distance at which each extent just fits, measured from the near plane
        // of the geometry. Whichever needs more distance wins.
        const distV = nearZ + halfH / Math.tan(halfFov);
        const distH = nearZ + halfW / (Math.tan(halfFov) * aspect);

        camera.position.set(cx, cy, Math.max(distV, distH));
        camera.lookAt(cx, cy, 0);
        camera.updateProjectionMatrix();
    }, [camera, size, padding]);

    return null;
}

/**
 * Turns a reaction into rotation and bob offsets. Its `id` goes up each time, so the same
 * reaction can repeat. Returns a function, since the clock exists only inside useFrame.
 * `delay` makes the three props react one after another.
 */
function useReactionOffsets(reaction, delay = 0) {
    const active = useRef({ id: 0, type: null, start: -1 });
    const NONE = { pitch: 0, yaw: 0, bob: 0 };

    return (t) => {
        const id = reaction?.id ?? 0;
        if (id !== active.current.id) {
            active.current = { id, type: reaction?.type ?? null, start: t + delay };
        }

        const { type, start } = active.current;
        if (!type || start < 0 || t < start) return NONE;
        const e = t - start;

        if (type === 'nod') {
            // Yes: a quick double dip that settles, plus a small hop so it reads
            // as pleased rather than merely agreeing.
            const DUR = 0.7;
            if (e > DUR) return NONE;
            const decay = 1 - e / DUR;
            return {
                pitch: Math.sin(e * Math.PI * 4) * 0.30 * decay,
                yaw: 0,
                bob: Math.abs(Math.sin(e * Math.PI * 4)) * 0.10 * decay,
            };
        }

        if (type === 'shake') {
            // No: faster and wider than the nod, and on the other axis.
            const DUR = 0.9;
            if (e > DUR) return NONE;
            const decay = 1 - e / DUR;
            return { pitch: 0, yaw: Math.sin(e * Math.PI * 6) * 0.38 * decay, bob: 0 };
        }

        return NONE;
    };
}

function easeOutCubic(x) {
    return 1 - Math.pow(1 - x, 3);
}

/** Blinking, at random intervals per face, so the three never blink together. */
function useBlink(eyesRef, mouthRef, effectType = 'scale', reduced = false) {
    const blinkState = useRef({ nextBlink: Math.random() * 3, blinkEnd: -1 });

    useFrame(({ clock }) => {
        if (!eyesRef.current || reduced) return;
        const t = clock.getElapsedTime();
        if (t > blinkState.current.nextBlink && blinkState.current.blinkEnd < 0) {
            blinkState.current.blinkEnd = t + 0.1 + Math.random() * 0.15;
        }
        const isBlinking = blinkState.current.blinkEnd > 0 && t < blinkState.current.blinkEnd;
        if (blinkState.current.blinkEnd > 0 && t > blinkState.current.blinkEnd) {
            blinkState.current.nextBlink = t + 1 + Math.random() * 4;
            blinkState.current.blinkEnd = -1;
        }
        eyesRef.current.scale.y = THREE.MathUtils.lerp(eyesRef.current.scale.y, isBlinking ? 0.05 : 1, 0.4);
        if (mouthRef && mouthRef.current) {
            if (effectType === 'scale') {
                mouthRef.current.scale.x = THREE.MathUtils.lerp(mouthRef.current.scale.x, isBlinking ? 1.6 : 1, 0.4);
                mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, isBlinking ? 1.6 : 1, 0.4);
            } else if (effectType === 'subtle') {
                mouthRef.current.scale.x = THREE.MathUtils.lerp(mouthRef.current.scale.x, isBlinking ? 1.15 : 1, 0.4);
                mouthRef.current.scale.y = THREE.MathUtils.lerp(mouthRef.current.scale.y, isBlinking ? 0.9 : 1, 0.4);
            }
        }
    });
}

/**
 * Position along a path of (time, position) points at time `t`. The same position at two
 * times in a row is a pause.
 */
function interpolatePath(t, waypoints) {
    if (t <= waypoints[0].t) return waypoints[0].p;
    if (t >= waypoints[waypoints.length - 1].t) return waypoints[waypoints.length - 1].p;

    for (let i = 0; i < waypoints.length - 1; i++) {
        if (t >= waypoints[i].t && t < waypoints[i + 1].t) {
            const start = waypoints[i];
            const end = waypoints[i + 1];
            const progress = (t - start.t) / (end.t - start.t);
            // Smooth ease in/out for mouse movement
            const ease = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
            return [
                THREE.MathUtils.lerp(start.p[0], end.p[0], ease),
                THREE.MathUtils.lerp(start.p[1], end.p[1], ease),
                THREE.MathUtils.lerp(start.p[2], end.p[2], ease),
            ];
        }
    }
    return waypoints[0].p;
}

// Virtual 3D Cursor
function VirtualMouse() {
    const mouseRef = useRef();
    const mat1 = useRef();
    const mat2 = useRef();

    // Choreography
    const waypoints = [
        { t: 0, p: [4, -4, 2] },             // Start offscreen
        { t: 2.0, p: [4, -4, 2] },           // Wait for entrance
        { t: 2.5, p: [-2.45, 2.2, 0.2] },    // Pole Top-Left
        { t: 3.2, p: [-0.95, -1.0, 0.2] },   // Pole Bottom-Right
        { t: 3.5, p: [-0.95, -1.0, 0.2] },   // Wait
        { t: 3.8, p: [-0.95, 0.2, 1.2] },    // Bench Top-Left
        { t: 4.5, p: [1.35, -1.6, 1.2] },    // Bench Bottom-Right
        { t: 4.8, p: [1.35, -1.6, 1.2] },    // Wait
        { t: 5.1, p: [0.6, 3.05, 0.5] },     // Plant Top-Left
        { t: 5.8, p: [2.2, 0.55, 0.5] },     // Plant Bottom-Right
        { t: 6.3, p: [2.2, 0.55, 0.5] }      // Hold position during fade
    ];

    /*
     * Arrow pointer, clockwise from the tip. The left edge is 1 unit, scaled by CURSOR_H.
     * The wing at x 0.72 puts the right edge at about 45 degrees, which makes it read as
     * a cursor.
     */
    const cursorShape = useMemo(() => {
        const CURSOR_H = 1.4;
        const points = [
            [0, 0],        // tip
            [0, -1.00],    // bottom of the left edge
            [0.26, -0.76], // heel, tucked under the head
            [0.42, -1.14], // tail, bottom left
            [0.57, -1.07], // tail, bottom right
            [0.41, -0.70], // tail, top right
            [0.72, -0.70], // wing tip
        ];
        const shape = new THREE.Shape();
        shape.moveTo(points[0][0] * CURSOR_H, points[0][1] * CURSOR_H);
        for (let i = 1; i < points.length; i++) {
            shape.lineTo(points[i][0] * CURSOR_H, points[i][1] * CURSOR_H);
        }
        shape.closePath();
        return shape;
    }, []);

    useFrame((state) => {
        if (!mouseRef.current || !mat1.current || !mat2.current) return;
        const t = state.clock.elapsedTime;

        // Smooth fade out after drawing the final box
        if (t > 5.8) {
            const fade = Math.max(0, 1 - (t - 5.8) * 2.5); // Fades from 1 to 0 over 0.4 seconds
            mat1.current.opacity = fade;
            mat2.current.opacity = fade * 0.6; // Black border scales relative to fade

            if (fade === 0) {
                mouseRef.current.visible = false;
                return;
            }
        } else {
            mouseRef.current.visible = true;
            mat1.current.opacity = 1;
            mat2.current.opacity = 0.6;
        }

        const pos = interpolatePath(t, waypoints);
        mouseRef.current.position.set(pos[0], pos[1], pos[2]);
        mouseRef.current.rotation.z = 0;
    });

    return (
        <group ref={mouseRef} scale={0.25}>
            {/* 2D Flat Cursor Shape */}
            <mesh>
                <shapeGeometry args={[cursorShape]} />
                <meshBasicMaterial ref={mat1} color={PAPER} side={THREE.DoubleSide} transparent />
            </mesh>
            {/* Outline: a slightly larger copy behind. The offset centres it, since scaling is about the
                tip. */}
            <mesh position={[-0.057, 0.129, -0.01]} scale={1.12}>
                <shapeGeometry args={[cursorShape]} />
                <meshBasicMaterial ref={mat2} color={OUTLINE} side={THREE.DoubleSide} transparent />
            </mesh>
        </group>
    );
}

/**
 * A box that draws itself between `drawStart` and `drawEnd`, as someone dragging it
 * would: it grows from its top-left corner, then pulses slowly.
 */
function BoundingBox({ args, color = BOX_SUCCESS, position = [0, 0, 0], drawStart = 0, drawEnd = 0, reduced = false }) {
    const boxRef = useRef();
    const w = args[0], h = args[1];

    useFrame((state) => {
        if (!boxRef.current) return;
        const t = state.clock.elapsedTime;

        // Reduced motion: skip the drag-out and the pulse, show the finished box.
        // The point of the box is what it encloses, not the gesture that made it.
        if (reduced) {
            boxRef.current.visible = true;
            boxRef.current.scale.set(1, 1, 1);
            boxRef.current.position.set(...position);
            return;
        }

        // Wait to show up
        if (t < drawStart) {
            boxRef.current.visible = false;
            return;
        }

        boxRef.current.visible = true;

        if (t >= drawStart && t <= drawEnd) {
            // Drag out from Top-Left corner exactly matching mouse
            const progress = (t - drawStart) / (drawEnd - drawStart);
            boxRef.current.scale.set(progress, progress, 1);

            boxRef.current.position.x = position[0] - (w / 2) + (w * progress) / 2;
            boxRef.current.position.y = position[1] + (h / 2) - (h * progress) / 2;
            boxRef.current.position.z = position[2];
        } else {
            // Fully drawn, subtle pulse
            const pulse = 1 + Math.sin(t * 3) * 0.015;
            boxRef.current.scale.set(pulse, pulse, 1);
            boxRef.current.position.set(...position);
        }
    });

    return (
        <mesh ref={boxRef} position={position}>
            <boxGeometry args={args} />
            <meshBasicMaterial color={color} wireframe={true} transparent opacity={0.6} />
        </mesh>
    );
}

// Reused on every frame, so nothing new is allocated 60 times a second. Safe to share,
// since each use writes before it reads.
const globalDummy = new THREE.Object3D();
const globalTarget = new THREE.Vector3();

/**
 * Turns a face to the pointer, or away while the password is shown. Forward with
 * reduced motion.
 */
function useGaze(group, { awayX, awayY, showPassword, reduced }) {
    useFrame((state) => {
        if (!group.current) return;
        const x = showPassword ? awayX : (reduced ? 0 : (state.pointer.x * state.viewport.width) / 6);
        const y = showPassword ? awayY : (reduced ? 0 : (state.pointer.y * state.viewport.height) / 6);
        globalTarget.set(x, y, 5);

        globalDummy.position.copy(group.current.position);
        globalDummy.lookAt(globalTarget);
        group.current.quaternion.slerp(globalDummy.quaternion, 0.05);
    });
}

function FaceStandard({ position, showPassword = false, reduced = false }) {
    const group = useRef();
    const eyes = useRef();
    const mouth = useRef();

    // Pole: upper left
    useGaze(group, { awayX: -12, awayY: 12, showPassword, reduced });

    useBlink(eyes, mouth, "scale", reduced);

    return (
        <group ref={group} position={position}>
            <group ref={eyes}>
                {/* Left Eye */}
                <mesh position={[-0.2, 0.1, 0.51]}>
                    <sphereGeometry args={[0.08, 16, 16]} />
                    <meshBasicMaterial color={PAPER} />
                    <mesh position={[0, 0, 0.07]}>
                        <sphereGeometry args={[0.04, 16, 16]} />
                        <meshBasicMaterial color={DARK} />
                    </mesh>
                </mesh>
                {/* Right Eye */}
                <mesh position={[0.2, 0.1, 0.51]}>
                    <sphereGeometry args={[0.08, 16, 16]} />
                    <meshBasicMaterial color={PAPER} />
                    <mesh position={[0, 0, 0.07]}>
                        <sphereGeometry args={[0.04, 16, 16]} />
                        <meshBasicMaterial color={DARK} />
                    </mesh>
                </mesh>
            </group>
            {/* Mouth */}
            <mesh ref={mouth} position={[0, -0.12, 0.51]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.02, 0.08, 4, 16]} />
                <meshBasicMaterial color={DARK} />
            </mesh>
        </group>
    );
}

function FaceHalfMoons({ position, showPassword = false, reduced = false }) {
    const group = useRef();
    const eyes = useRef();
    const mouth = useRef();

    // Potted Plant: lower left
    useGaze(group, { awayX: -12, awayY: -12, showPassword, reduced });

    useBlink(eyes, mouth, "subtle", reduced);

    return (
        <group ref={group} position={position}>
            <group ref={eyes}>
                {/* Left Happy Eye (Torus segment) */}
                <mesh position={[-0.2, 0.1, 0.51]} rotation={[0, 0, 0]}>
                    <torusGeometry args={[0.06, 0.02, 8, 24, Math.PI]} />
                    <meshBasicMaterial color={DARK} />
                </mesh>
                {/* Right Happy Eye */}
                <mesh position={[0.2, 0.1, 0.51]} rotation={[0, 0, 0]}>
                    <torusGeometry args={[0.06, 0.02, 8, 24, Math.PI]} />
                    <meshBasicMaterial color={DARK} />
                </mesh>
            </group>
            {/* Wide Mouth */}
            <mesh ref={mouth} position={[0, -0.1, 0.51]} rotation={[0, 0, Math.PI]}>
                <circleGeometry args={[0.08, 32, 0, Math.PI]} />
                <meshBasicMaterial color={DARK} side={THREE.DoubleSide} />
            </mesh>
        </group>
    );
}

function FaceDots({ position, showPassword = false, reduced = false }) {
    const group = useRef();
    const eyes = useRef();
    const mouth = useRef();

    // Bench: just left
    useGaze(group, { awayX: -12, awayY: 0, showPassword, reduced });

    useBlink(eyes, mouth, "scale", reduced);

    return (
        <group ref={group} position={position}>
            <group ref={eyes}>
                {/* Left Dot Eye */}
                <mesh position={[-0.15, 0.1, 0.51]}>
                    <sphereGeometry args={[0.04, 16, 16]} />
                    <meshBasicMaterial color={DARK} />
                </mesh>
                {/* Right Dot Eye */}
                <mesh position={[0.15, 0.1, 0.51]}>
                    <sphereGeometry args={[0.04, 16, 16]} />
                    <meshBasicMaterial color={DARK} />
                </mesh>
            </group>
            {/* Circle Mouth */}
            <mesh ref={mouth} position={[0, -0.05, 0.51]}>
                <torusGeometry args={[0.025, 0.015, 8, 24]} />
                <meshBasicMaterial color={DARK} />
            </mesh>
        </group>
    );
}

/**
 * How far a prop is into its entrance, 0 to 1. Null, with the prop already in place,
 * before its turn and with reduced motion.
 */
function entranceEase(prop, elapsed, { position, delay, reduced }) {
    if (reduced) {
        prop.scale.setScalar(1);
        prop.position.set(...position);
        prop.rotation.set(0, 0, 0);
        return null;
    }
    if (elapsed <= delay) {
        prop.scale.set(0.01, 0.01, 0.01);
        prop.position.set(...position);
        return null;
    }
    return easeOutCubic(Math.min(elapsed - delay, 1));
}

function UtilityPole({ position, delay = 0, showPassword = false, reduced = false, reaction }) {
    const group = useRef();
    const react = useReactionOffsets(reaction, 0);

    useFrame((state) => {
        if (!group.current) return;

        const ease = entranceEase(group.current, state.clock.elapsedTime, { position, delay, reduced });
        if (ease === null) return;

        const sway = Math.sin(state.clock.elapsedTime * 1.5) * 0.05;
        group.current.scale.setScalar(ease);

        const targetX = position[0] + state.pointer.x * 0.2;
        const targetY = position[1] + state.pointer.y * 0.2;

        group.current.position.x = THREE.MathUtils.lerp(position[0], targetX, ease);
        group.current.position.y = THREE.MathUtils.lerp(position[1], targetY, ease);
        group.current.position.z = position[2];

        // Gentle idle sway, plus any nod/shake reacting to the form
        const r = react(state.clock.elapsedTime);
        group.current.position.y += r.bob;
        group.current.rotation.z = sway * ease;
        group.current.rotation.y = state.pointer.x * 0.15 * ease + r.yaw;
        group.current.rotation.x = -state.pointer.y * 0.15 * ease + r.pitch;
    });

    return (
        <group ref={group} position={position} scale={reduced ? 1 : [0.01, 0.01, 0.01]}>
            {/* Main Pole */}
            <mesh position={[0, 0, 0]}>
                <cylinderGeometry args={[0.25, 0.25, 3, 16]} />
                <meshBasicMaterial color={CONCRETE} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Crossbeam */}
            <mesh position={[0, 1.2, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.08, 0.08, 1.5, 16]} />
                <meshBasicMaterial color={CONCRETE_DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>

            {/* Power Line Details */}
            <mesh position={[-0.6, 1.3, 0]}>
                <cylinderGeometry args={[0.05, 0.05, 0.2, 8]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            <mesh position={[0.6, 1.3, 0]}>
                <cylinderGeometry args={[0.05, 0.05, 0.2, 8]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>

            {/* Pole Face */}
            <FaceStandard position={[0, 0.5, 0.25]} showPassword={showPassword} reduced={reduced} />

            {/* Annotation Box drags out: 2.5s -> 3.2s */}
            <BoundingBox args={[1.5, 3.2, 0.8]} position={[0, 0.1, 0]} drawStart={2.5} drawEnd={3.2} color={BOX_PRIMARY} reduced={reduced} />
        </group>
    );
}

function Bench({ position, delay = 0, showPassword = false, reduced = false, reaction }) {
    const group = useRef();
    const react = useReactionOffsets(reaction, 0.07);

    useFrame((state) => {
        if (!group.current) return;

        const ease = entranceEase(group.current, state.clock.elapsedTime, { position, delay, reduced });
        if (ease === null) return;

        const breatheY = 1 + Math.sin(state.clock.elapsedTime * 2) * 0.03;
        const breatheXZ = 1 - Math.sin(state.clock.elapsedTime * 2) * 0.015;
        group.current.scale.set(ease * breatheXZ, ease * breatheY, ease * breatheXZ);

        const targetX = position[0] + state.pointer.x * 0.15;
        const targetY = position[1] + state.pointer.y * 0.15;

        group.current.position.x = THREE.MathUtils.lerp(position[0], targetX, ease);
        group.current.position.y = THREE.MathUtils.lerp(position[1], targetY, ease);
        group.current.position.z = position[2];

        // Gentle idle rocking, plus any nod/shake reacting to the form
        const rock = Math.sin(state.clock.elapsedTime * 1.2) * 0.02;
        const r = react(state.clock.elapsedTime);
        group.current.position.y += r.bob;
        group.current.rotation.x = -state.pointer.y * 0.1 * ease + r.pitch;
        group.current.rotation.y = state.pointer.x * 0.1 * ease + r.yaw;
        group.current.rotation.z = rock * ease;
    });

    return (
        <group ref={group} position={position} scale={reduced ? 1 : [0.01, 0.01, 0.01]}>
            {/* Seat */}
            <mesh position={[0, 0, 0]}>
                <boxGeometry args={[2, 0.15, 0.8]} />
                <meshBasicMaterial color={WOOD} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Backrest */}
            <mesh position={[0, 0.5, -0.35]} rotation={[-0.1, 0, 0]}>
                <boxGeometry args={[2, 0.6, 0.1]} />
                <meshBasicMaterial color={WOOD_DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Legs */}
            <mesh position={[-0.8, -0.4, 0.2]}>
                <boxGeometry args={[0.1, 0.8, 0.1]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            <mesh position={[0.8, -0.4, 0.2]}>
                <boxGeometry args={[0.1, 0.8, 0.1]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            <mesh position={[-0.8, -0.4, -0.2]}>
                <boxGeometry args={[0.1, 0.8, 0.1]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            <mesh position={[0.8, -0.4, -0.2]}>
                <boxGeometry args={[0.1, 0.8, 0.1]} />
                <meshBasicMaterial color={DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>

            {/* Bench Face */}
            <FaceDots position={[0, 0.5, -0.25]} showPassword={showPassword} reduced={reduced} />

            {/* Annotation Box drags out: 3.8s -> 4.5s */}
            <BoundingBox args={[2.3, 1.8, 1.2]} position={[0, 0.1, -0.1]} drawStart={3.8} drawEnd={4.5} color={BOX_WARNING} reduced={reduced} />
        </group>
    );
}

function PottedPlant({ position, delay = 0, showPassword = false, reduced = false, reaction }) {
    const group = useRef();
    const react = useReactionOffsets(reaction, 0.14);

    useFrame((state) => {
        if (!group.current) return;

        const ease = entranceEase(group.current, state.clock.elapsedTime, { position, delay, reduced });
        if (ease === null) return;

        group.current.scale.setScalar(ease);

        const hop = Math.abs(Math.sin(state.clock.elapsedTime * 3)) * 0.05;
        const targetX = position[0] + state.pointer.x * 0.1;
        const targetY = position[1] + state.pointer.y * 0.1 + hop;

        group.current.position.x = THREE.MathUtils.lerp(position[0], targetX, ease);
        group.current.position.y = THREE.MathUtils.lerp(position[1], targetY, ease);
        group.current.position.z = position[2];

        // Gentle idle wiggle, plus any nod/shake reacting to the form
        const wiggle = Math.cos(state.clock.elapsedTime * 6) * 0.03;
        const r = react(state.clock.elapsedTime);
        group.current.position.y += r.bob;
        group.current.rotation.z = wiggle * ease;
        group.current.rotation.y = state.pointer.x * 0.05 * ease + r.yaw;
        group.current.rotation.x = -state.pointer.y * 0.05 * ease + r.pitch;
    });

    return (
        <group ref={group} position={position} scale={reduced ? 1 : [0.01, 0.01, 0.01]}>
            {/* Terra Cotta Pot Base */}
            <mesh position={[0, -0.2, 0]}>
                <cylinderGeometry args={[0.35, 0.25, 0.6, 16]} />
                <meshBasicMaterial color={TERRACOTTA} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            <mesh position={[0, 0.1, 0]}>
                <cylinderGeometry args={[0.42, 0.42, 0.1, 16]} />
                <meshBasicMaterial color={TRUNK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>

            {/* Canopy: light upper right and dark left, by hand, since there is no light. */}
            {/* Central core */}
            <mesh position={[0, 0.6, 0]}>
                <sphereGeometry args={[0.55, 32, 32]} />
                <meshBasicMaterial color={LEAF} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Left lump — shadow side */}
            <mesh position={[-0.4, 0.5, 0.2]}>
                <sphereGeometry args={[0.35, 32, 32]} />
                <meshBasicMaterial color={LEAF_DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Right lump — lit side */}
            <mesh position={[0.4, 0.6, 0.2]}>
                <sphereGeometry args={[0.4, 32, 32]} />
                <meshBasicMaterial color={LEAF_LIGHT} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Top lump — lit side */}
            <mesh position={[-0.1, 1.0, 0]}>
                <sphereGeometry args={[0.4, 32, 32]} />
                <meshBasicMaterial color={LEAF_LIGHT} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Back lump — shadow side */}
            <mesh position={[0.2, 0.5, -0.3]}>
                <sphereGeometry args={[0.35, 32, 32]} />
                <meshBasicMaterial color={LEAF_DARK} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>
            {/* Additional front-right filler */}
            <mesh position={[0.2, 0.4, 0.4]}>
                <sphereGeometry args={[0.25, 32, 32]} />
                <meshBasicMaterial color={LEAF} />
                <Outlines {...OUTLINE_PROPS} />
            </mesh>

            {/* Plant Face perfectly pushed out to prevent clipping */}
            <FaceHalfMoons position={[-0.2, 0.5, 0.65]} showPassword={showPassword} reduced={reduced} />

            {/* Annotation Box drags out: 5.1s -> 5.8s */}
            <BoundingBox args={[1.6, 2.5, 1.4]} position={[0, 0.8, 0.1]} drawStart={5.1} drawEnd={5.8} color={BOX_SUCCESS} reduced={reduced} />
        </group>
    );
}

export default function InteractiveObstructions({ showPassword = false, reaction }) {
    const reduced = useReducedMotion();

    /*
     * The panel has no background or grain of its own: the canvas is see-through, so the
     * page's shows and no edge is visible. Another layer could never line up with the
     * page's.
     */
    return (
        <div className="w-full h-full min-h-[500px] lg:min-h-full overflow-hidden relative">
            <CrayonFilters />

            {/* The loader's uneven-line filter, which works on a <canvas> too. Left out with reduced
                motion, since it trembles all the time. */}
            <div
                className="absolute inset-0"
                style={reduced ? undefined : { filter: 'url(#cr-rough)' }}
            >
                <Canvas
                    camera={{ position: [0, 0, 8], fov: 45 }}
                    gl={{ alpha: true }}
                    style={{ background: 'transparent' }}
                >
                    {/* No lights, on purpose: they would give the flat colors a plastic shine. */}
                    <FitCamera />

                    <group position={[0.6, 0.0, 0]}>
                        {/* 3 Interactive Environment Obstructions */}
                        <UtilityPole reaction={reaction} position={[-1.7, 0.5, -1.0]} delay={0.2} showPassword={showPassword} reduced={reduced} />
                        <Bench reaction={reaction} position={[0.2, -0.8, 0.8]} delay={0.4} showPassword={showPassword} reduced={reduced} />
                        <PottedPlant reaction={reaction} position={[1.4, 1.0, -0.7]} delay={0.6} showPassword={showPassword} reduced={reduced} />

                        {/* The cursor demonstrates where the boxes come from. Under
                            reduced motion the boxes are already drawn, so it has
                            nothing left to demonstrate. */}
                        {!reduced && <VirtualMouse />}
                    </group>
                </Canvas>
            </div>
        </div>
    );
}
