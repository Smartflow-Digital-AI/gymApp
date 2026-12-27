"use client";

import { useId } from "react";
import POSES from "@/lib/exercise-poses.json";
import { cn } from "@/lib/utils";
import type { MovementPattern } from "@/lib/types";

/**
 * Animated exercise demo — a rigged side-view figure that loops the movement.
 *
 * Why build this rather than lean on the wger GIFs: the GIFs are inconsistent,
 * heavy, often missing, and useless offline. This is ~2 KB of geometry, works
 * with no network, matches the app's palette, and animates on the compositor.
 *
 * How the rig works
 * -----------------
 * Every segment is a capsule drawn from its joint along +y (straight "down"),
 * except the torso, which is drawn along -y. Joints nest, so a child inherits
 * its parent's rotation.
 *
 * Pose angles are stored in WORLD space (0 = pointing down, +90 = forward),
 * because that's how you think about a body. CSS rotation runs the other way,
 * and children inherit, so each joint's local CSS angle is derived in
 * `localAngles()` below. Get that conversion wrong and the limbs detach from
 * the body in ways that are very funny and very wrong.
 *
 * The bar counter-rotates so it stays level while the arms swing.
 *
 * Each joint animates `transform` between two full strings with a matching
 * function list (`translate() rotate()`), so the browser interpolates the
 * rotation only — cheap, and it runs off the main thread.
 */

const L = {
  torso: 62,
  neck: 10,
  head: 15,
  upperArm: 36,
  foreArm: 34,
  thigh: 46,
  shin: 44,
  foot: 16,
};

interface Pose {
  torso: number;
  shoulder: number;
  elbow: number;
  hip: number;
  knee: number;
  bar?: number;
  farHip?: number;
  farKnee?: number;
  farShoulder?: number;
}

type PoseTable = Record<string, { a: Pose; b: Pose }>;
const POSE_TABLE = POSES as PoseTable;

/** World-space pose -> per-joint local CSS rotations. */
function localAngles(p: Pose) {
  const farHip = p.farHip ?? p.hip;
  const farKnee = p.farKnee ?? p.knee;
  const farShoulder = p.farShoulder ?? p.shoulder;
  return {
    torso: p.torso,
    shoulder: -p.shoulder - p.torso,
    elbow: -p.elbow,
    bar: p.shoulder + p.elbow,
    hip: -p.hip,
    knee: -p.knee,
    farShoulder: -farShoulder - p.torso,
    farHip: -farHip,
    farKnee: -farKnee,
  };
}

type Joint = keyof ReturnType<typeof localAngles>;

/** Where each joint sits in its parent's coordinate system. */
const OFFSET: Record<Joint, [number, number]> = {
  torso: [0, 0],
  shoulder: [0, -L.torso],
  elbow: [0, L.upperArm],
  bar: [0, L.foreArm],
  hip: [0, 0],
  knee: [0, L.thigh],
  farShoulder: [-5, -L.torso],
  farHip: [-5, 0],
  farKnee: [0, L.thigh],
};

function transformFor(joint: Joint, deg: number): string {
  const [x, y] = OFFSET[joint];
  return `translate(${x}px, ${y}px) rotate(${deg.toFixed(1)}deg)`;
}

export function ExerciseAnimation({
  pattern,
  playing = true,
  speed = 1,
  className,
  height = 180,
}: {
  pattern: MovementPattern;
  playing?: boolean;
  /** 1 = 1.7s per rep. Lower is slower. */
  speed?: number;
  className?: string;
  height?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const table = POSE_TABLE[pattern] ?? POSE_TABLE.isolation;
  const A = localAngles(table.a);
  const B = localAngles(table.b);
  const joints = Object.keys(A) as Joint[];
  const duration = 1.7 / Math.max(0.2, speed);

  const css = joints
    .map((j) => {
      const name = `${uid}-${j}`;
      return (
        `@keyframes ${name}{` +
        `0%{transform:${transformFor(j, A[j])}}` +
        // Hold briefly at the end of the rep — a real rep has a turnaround.
        `45%{transform:${transformFor(j, B[j])}}` +
        `55%{transform:${transformFor(j, B[j])}}` +
        `100%{transform:${transformFor(j, A[j])}}}`
      );
    })
    .join("");

  const style = (j: Joint): React.CSSProperties => ({
    transform: transformFor(j, A[j]),
    transformBox: "view-box",
    transformOrigin: "0 0",
    animation: `${uid}-${j} ${duration}s cubic-bezier(.45,.05,.55,.95) infinite`,
    animationPlayState: playing ? "running" : "paused",
  });

  const BODY = "hsl(240 6% 22%)";
  const LIMB = "hsl(240 7% 32%)";
  const FAR = "hsl(240 7% 15%)";
  const ACC = "hsl(var(--primary))";

  return (
    <div className={cn("flex items-center justify-center", className)} style={{ height }}>
      <svg viewBox="-110 -215 220 260" className="h-full w-auto" role="img" aria-label={`${pattern.replace(/_/g, " ")} demonstration`}>
        <style>{css}</style>

        {/* far side — dimmer and set back, so the figure reads three-dimensional */}
        <g style={style("farHip")}>
          <line x1="0" y1="0" x2="0" y2={L.thigh} stroke={FAR} strokeWidth="15" strokeLinecap="round" />
          <g style={style("farKnee")}>
            <line x1="0" y1="0" x2="0" y2={L.shin} stroke={FAR} strokeWidth="11" strokeLinecap="round" />
            <line x1="0" y1={L.shin} x2={L.foot} y2={L.shin} stroke={FAR} strokeWidth="6" strokeLinecap="round" />
          </g>
        </g>

        {/* near leg */}
        <g style={style("hip")}>
          <line x1="0" y1="0" x2="0" y2={L.thigh} stroke={BODY} strokeWidth="17" strokeLinecap="round" />
          <g style={style("knee")}>
            <line x1="0" y1="0" x2="0" y2={L.shin} stroke={BODY} strokeWidth="13" strokeLinecap="round" />
            <line x1="0" y1={L.shin} x2={L.foot} y2={L.shin} stroke={BODY} strokeWidth="7" strokeLinecap="round" />
          </g>
        </g>

        {/* torso, head, arms */}
        <g style={style("torso")}>
          <line x1="0" y1="0" x2="0" y2={-L.torso} stroke={BODY} strokeWidth="22" strokeLinecap="round" />
          <circle cx="0" cy={-(L.torso + L.neck + L.head * 0.65)} r="13" fill={BODY} />

          <g style={style("farShoulder")}>
            <line x1="0" y1="0" x2="0" y2={L.upperArm} stroke={FAR} strokeWidth="11" strokeLinecap="round" />
            <g style={style("elbow")}>
              <line x1="0" y1="0" x2="0" y2={L.foreArm} stroke={FAR} strokeWidth="9" strokeLinecap="round" />
            </g>
          </g>

          <g style={style("shoulder")}>
            <line x1="0" y1="0" x2="0" y2={L.upperArm} stroke={LIMB} strokeWidth="12" strokeLinecap="round" />
            <g style={style("elbow")}>
              <line x1="0" y1="0" x2="0" y2={L.foreArm} stroke={LIMB} strokeWidth="10" strokeLinecap="round" />
              {!!table.a.bar && (
                <g style={style("bar")}>
                  <line x1="-24" y1="0" x2="24" y2="0" stroke={ACC} strokeWidth="6" strokeLinecap="round" />
                  <circle cx="-21" cy="0" r="10" fill={ACC} />
                  <circle cx="21" cy="0" r="10" fill={ACC} />
                </g>
              )}
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
