import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ArrowRight } from "lucide-react";

// ============================================================================
// 1. TYPES & ARCHITECTURAL / DARK ATMOSPHERIC PALETTE
// ============================================================================

export interface QueueStats {
  waitingCount: number;
  atCounters: number;
  totalServed: number;
  activeVisitors: number;
}

type CharacterArchetype =
  | "formal_male"
  | "casual_male"
  | "saree_female"
  | "kurti_female"
  | "punjabi_man"
  | "muslim_man"
  | "muslim_woman"
  | "iron_man"
  | "hulk"
  | "thor"
  | "narendra_modi"
  | "spider_man";

type HairStyle = "short_crop" | "side_part" | "bun" | "ponytail" | "covered";

type AccessoryType = "none" | "briefcase" | "handbag" | "folder";

interface CharacterDesign {
  id: number;
  archetype: CharacterArchetype;
  hairStyle: HairStyle;
  accessory: AccessoryType;
  heightScale: number;
  buildScale: number;
  walkSpeed: number;
  idlePhase: number;
  idleFreq: number;
  topShade: string;
  bottomShade: string;
  accentShade: string;
  hairShade: string;
  skinShade: string;
}

type ZoneId = "HALL_A" | "PAVILION_B" | "BOOTH_C";

type VisitorPhase =
  | "ENTERING"
  | "WALKING_TO_QUEUE"
  | "IN_QUEUE"
  | "MOVING_TO_COUNTER"
  | "AT_COUNTER"
  | "EXITING";

interface VisitorRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  handedDoc: THREE.Mesh;
  briefcase: THREE.Group | null;
  shadowDisc: THREE.Mesh;
  fadeMaterials: THREE.MeshStandardMaterial[];
  preserveRightArmProp: boolean;
  preserveLeftArmProp: boolean;
}

interface AmbientPerson {
  rig: VisitorRig;
  posture:
    | "seated_desk"
    | "seated_bench"
    | "standing_reception"
    | "standing_kiosk"
    | "standing_supervisor";
  phase: number;
  freq: number;
}

interface VisitorEntity {
  uid: number;
  zone: ZoneId;
  design: CharacterDesign;
  rig: VisitorRig;
  phase: VisitorPhase;
  x: number;
  z: number;
  rotY: number;
  targetX: number;
  targetZ: number;
  queueIndex: number;
  assignedCounter: number;
  moveDelay: number;
  counterTimer: number;
  counterDuration: number;
  hasDocument: boolean;
  walkCycle: number;
  currentSpeed: number;
  spawnProgress: number;
  despawnProgress: number;
  waypoints: Array<[number, number]>;
}

interface ClerkRig {
  root: THREE.Group;
  head: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  docMesh: THREE.Mesh;
}

interface CounterState {
  index: number;
  zone: ZoneId;
  occupiedByUid: number | null;
  posX: number;
  posZ: number;
  facingRotY: number;
  clerkArmExtend: number;
  clerkHeadTurn: number;
  hasDocReady: boolean;
  clerkRig: ClerkRig;
  statusLed: THREE.Mesh;
}

const PALETTE = {
  bgDark: "#05070B",
  buildingWhite: "#FAF8F5",
  pureWhite: "#FFFFFF",
  surfaceLight: "#F3EFE8",
  surfaceSecondary: "#EAE4DA",
  surfaceMid: "#DDD5C9",
  sagePrimary: "#A8C3B0",
  sageDeep: "#8FB09A",
  terracottaSoft: "#E2A896",
  terracottaDeep: "#D9937E",
  slateBlueSoft: "#9BB6CE",
  slateBlueDeep: "#7E9EB9",
  ochreWarm: "#E6CFA5",
  lavenderGrey: "#C8C2D6",
  detailGrey: "#9E9A93",
  slateGrey: "#676B6E",
  charcoalDark: "#3A3E42",
  outlineArch: "#2B2B2B",
  outlineChar: "#232629",
  inkBlack: "#1E2022",
};

const DIORAMA_SCALE_BOOST = 1.25;

// ============================================================================
// 2. MULTI-BUILDING SPATIAL WAYPOINTS & DEADLOCK-FREE EXIT LANES
// ============================================================================

const HALL_A_SPAWN: [number, number] = [-15.2, 1.8];
const HALL_A_ENTRANCE_DOOR: [number, number] = [-9.2, 1.8];
const HALL_A_ENTRY_TURN: [number, number] = [-7.35, 1.8];
const HALL_A_QUEUE_ENTRY: [number, number] = [-6.35, 1.4];

const HALL_A_QUEUE_SLOTS: Array<[number, number]> = [
  [-0.8, -1.1],
  [-2.0, -1.1],
  [-3.2, -1.1],
  [-4.4, -1.1],
  [-4.8, 0.15],
  [-3.8, 1.4],
  [-2.6, 1.4],
  [-1.4, 1.4],
  [-5.4, 1.4],
];

const HALL_A_EXIT_STEP_BACK: [number, number] = [0.15, -2.85];
const HALL_A_EXIT_LANE_TOP: [number, number] = [1.45, -2.85];
const HALL_A_EXIT_DOOR: [number, number] = [1.45, 2.8];
const HALL_A_EXIT_PROMENADE: [number, number] = [1.45, 4.55];
const HALL_A_DESPAWN: [number, number] = [15.4, 4.55];

const HALL_B_SPAWN: [number, number] = [5.4, 10.6];
const HALL_B_DOOR_IN: [number, number] = [5.4, 2.8];
const HALL_B_QUEUE_ENTRY: [number, number] = [5.2, 1.1];
const HALL_B_QUEUE_SLOTS: Array<[number, number]> = [
  [6.8, -1.45],
  [5.75, -1.45],
  [4.85, -1.2],
  [4.85, 0.2],
];
const HALL_B_EXIT_STEP_BACK: [number, number] = [7.8, -2.85];
const HALL_B_EXIT_LANE_TOP: [number, number] = [9.45, -2.85];
const HALL_B_DOOR_OUT: [number, number] = [9.45, 2.8];
const HALL_B_EXIT_PROMENADE: [number, number] = [9.45, 4.55];
const HALL_B_DESPAWN: [number, number] = [15.4, 4.55];

const BOOTH_C_SPAWN: [number, number] = [-5.8, 10.6];
const BOOTH_C_ENTRY_TURN: [number, number] = [-4.25, 6.95];
const BOOTH_C_QUEUE_SLOTS: Array<[number, number]> = [
  [-1.75, 6.95],
  [-2.9, 6.95],
  [-4.05, 6.95],
];
const BOOTH_C_EXIT_STEP_SOUTH: [number, number] = [-0.6, 8.65];
const BOOTH_C_EXIT_WEST_LANE: [number, number] = [-5.2, 8.65];
const BOOTH_C_DESPAWN: [number, number] = [-15.4, 8.65];

interface CounterDef {
  zone: ZoneId;
  visitor: [number, number];
  clerk: [number, number];
  facingRotY: number;
  clerkRotY: number;
  accent: string;
}

const ALL_COUNTERS: CounterDef[] = [
  {
    zone: "HALL_A",
    visitor: [-4.4, -3.75],
    clerk: [-4.4, -5.35],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.sagePrimary,
  },
  {
    zone: "HALL_A",
    visitor: [-2.2, -3.75],
    clerk: [-2.2, -5.35],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.slateBlueSoft,
  },
  {
    zone: "HALL_A",
    visitor: [0.0, -3.75],
    clerk: [0.0, -5.35],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.terracottaSoft,
  },
  {
    zone: "PAVILION_B",
    visitor: [5.4, -3.65],
    clerk: [5.4, -5.35],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.ochreWarm,
  },
  {
    zone: "PAVILION_B",
    visitor: [7.6, -3.65],
    clerk: [7.6, -5.35],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.lavenderGrey,
  },
  {
    zone: "BOOTH_C",
    visitor: [-0.6, 6.95],
    clerk: [-0.6, 5.1],
    facingRotY: Math.PI,
    clerkRotY: 0,
    accent: PALETTE.sageDeep,
  },
];

// ============================================================================
// 3. CHARACTER ARCHETYPE ROSTER (PRESERVING EXISTING + MODI & SPIDER-MAN)
// ============================================================================

type SpecialKey =
  | "punjabi_man"
  | "muslim_man"
  | "muslim_woman"
  | "iron_man"
  | "hulk"
  | "thor"
  | "narendra_modi"
  | "spider_man";

const SPECIAL_DESIGNS: Record<SpecialKey, CharacterDesign> = {
  punjabi_man: {
    id: 101,
    archetype: "punjabi_man",
    hairStyle: "covered",
    accessory: "folder",
    heightScale: 1.04,
    buildScale: 1.03,
    walkSpeed: 1.96,
    idlePhase: 0.6,
    idleFreq: 1.32,
    topShade: "#F4EFE6",
    bottomShade: "#424A54",
    accentShade: "#D98E4E",
    hairShade: "#231F1E",
    skinShade: "#E8BE9E",
  },
  muslim_man: {
    id: 102,
    archetype: "muslim_man",
    hairStyle: "covered",
    accessory: "none",
    heightScale: 1.02,
    buildScale: 1.0,
    walkSpeed: 1.94,
    idlePhase: 1.7,
    idleFreq: 1.28,
    topShade: "#EAE6DF",
    bottomShade: "#F7F4EE",
    accentShade: "#FAF8F5",
    hairShade: "#26211F",
    skinShade: "#EBC2A4",
  },
  muslim_woman: {
    id: 103,
    archetype: "muslim_woman",
    hairStyle: "covered",
    accessory: "handbag",
    heightScale: 0.96,
    buildScale: 0.96,
    walkSpeed: 1.88,
    idlePhase: 2.5,
    idleFreq: 1.24,
    topShade: "#2C3137",
    bottomShade: "#25292E",
    accentShade: "#3D434B",
    hairShade: "#1E2022",
    skinShade: "#E8BE9E",
  },
  iron_man: {
    id: 104,
    archetype: "iron_man",
    hairStyle: "covered",
    accessory: "none",
    heightScale: 1.08,
    buildScale: 1.12,
    walkSpeed: 1.98,
    idlePhase: 3.3,
    idleFreq: 1.3,
    topShade: "#C92A22",
    bottomShade: "#A9201A",
    accentShade: "#F2C249",
    hairShade: "#C92A22",
    skinShade: "#F2C249",
  },
  hulk: {
    id: 105,
    archetype: "hulk",
    hairStyle: "short_crop",
    accessory: "none",
    heightScale: 1.18,
    buildScale: 1.34,
    walkSpeed: 1.82,
    idlePhase: 1.1,
    idleFreq: 1.15,
    topShade: "#5A9A52",
    bottomShade: "#6B4991",
    accentShade: "#478040",
    hairShade: "#1F2421",
    skinShade: "#5A9A52",
  },
  thor: {
    id: 106,
    archetype: "thor",
    hairStyle: "covered",
    accessory: "none",
    heightScale: 1.1,
    buildScale: 1.14,
    walkSpeed: 1.96,
    idlePhase: 2.2,
    idleFreq: 1.28,
    topShade: "#333F52",
    bottomShade: "#262F3D",
    accentShade: "#C8352E",
    hairShade: "#E9C468",
    skinShade: "#F0CCB0",
  },
  narendra_modi: {
    id: 107,
    archetype: "narendra_modi",
    hairStyle: "short_crop",
    accessory: "none",
    heightScale: 1.01,
    buildScale: 1.0,
    walkSpeed: 1.9,
    idlePhase: 1.45,
    idleFreq: 1.25,
    topShade: "#F5F1E8",
    bottomShade: "#ECE6DA",
    accentShade: "#DF8A3C",
    hairShade: "#F2F4F7",
    skinShade: "#E9C0A2",
  },
  spider_man: {
    id: 108,
    archetype: "spider_man",
    hairStyle: "covered",
    accessory: "none",
    heightScale: 1.0,
    buildScale: 0.98,
    walkSpeed: 2.05,
    idlePhase: 0.85,
    idleFreq: 1.4,
    topShade: "#C82824",
    bottomShade: "#23427A",
    accentShade: "#23427A",
    hairShade: "#C82824",
    skinShade: "#C82824",
  },
};

const DESIGN_ROSTER: CharacterDesign[] = [
  {
    id: 1,
    archetype: "formal_male",
    hairStyle: "side_part",
    accessory: "briefcase",
    heightScale: 1.03,
    buildScale: 1.02,
    walkSpeed: 2.0,
    idlePhase: 0.2,
    idleFreq: 1.4,
    topShade: "#FAF8F5",
    bottomShade: "#49535E",
    accentShade: "#8FB09A",
    hairShade: "#2C2623",
    skinShade: "#F4D5BD",
  },
  SPECIAL_DESIGNS.punjabi_man,
  {
    id: 2,
    archetype: "saree_female",
    hairStyle: "bun",
    accessory: "handbag",
    heightScale: 0.96,
    buildScale: 0.95,
    walkSpeed: 1.88,
    idlePhase: 1.3,
    idleFreq: 1.25,
    topShade: "#A8C3B0",
    bottomShade: "#EFE4D6",
    accentShade: "#E2A896",
    hairShade: "#231F1E",
    skinShade: "#EBC2A4",
  },
  SPECIAL_DESIGNS.muslim_man,
  {
    id: 3,
    archetype: "casual_male",
    hairStyle: "short_crop",
    accessory: "none",
    heightScale: 1.0,
    buildScale: 0.98,
    walkSpeed: 2.12,
    idlePhase: 2.4,
    idleFreq: 1.55,
    topShade: "#9BB6CE",
    bottomShade: "#4A4E54",
    accentShade: "#E6CFA5",
    hairShade: "#362B24",
    skinShade: "#F1CFB6",
  },
  SPECIAL_DESIGNS.muslim_woman,
  {
    id: 4,
    archetype: "kurti_female",
    hairStyle: "ponytail",
    accessory: "folder",
    heightScale: 0.95,
    buildScale: 0.93,
    walkSpeed: 1.96,
    idlePhase: 3.1,
    idleFreq: 1.35,
    topShade: "#E6CFA5",
    bottomShade: "#3E4247",
    accentShade: "#E2A896",
    hairShade: "#26211F",
    skinShade: "#E8BE9E",
  },
  SPECIAL_DESIGNS.iron_man,
  {
    id: 5,
    archetype: "formal_male",
    hairStyle: "short_crop",
    accessory: "folder",
    heightScale: 1.05,
    buildScale: 1.04,
    walkSpeed: 1.92,
    idlePhase: 4.0,
    idleFreq: 1.2,
    topShade: "#DCE4EC",
    bottomShade: "#373C42",
    accentShade: "#A8C3B0",
    hairShade: "#453B35",
    skinShade: "#F5D8C2",
  },
  SPECIAL_DESIGNS.hulk,
  {
    id: 6,
    archetype: "saree_female",
    hairStyle: "bun",
    accessory: "none",
    heightScale: 0.94,
    buildScale: 0.96,
    walkSpeed: 1.84,
    idlePhase: 0.8,
    idleFreq: 1.3,
    topShade: "#E2A896",
    bottomShade: "#F5EFE6",
    accentShade: "#8FB09A",
    hairShade: "#211D1C",
    skinShade: "#E7BC9C",
  },
  SPECIAL_DESIGNS.thor,
  SPECIAL_DESIGNS.narendra_modi,
  SPECIAL_DESIGNS.spider_man,
  {
    id: 7,
    archetype: "casual_male",
    hairStyle: "side_part",
    accessory: "briefcase",
    heightScale: 0.99,
    buildScale: 1.0,
    walkSpeed: 2.06,
    idlePhase: 1.9,
    idleFreq: 1.45,
    topShade: "#A8C3B0",
    bottomShade: "#DED6C8",
    accentShade: "#5C646B",
    hairShade: "#2B2420",
    skinShade: "#F2D1B8",
  },
  {
    id: 8,
    archetype: "kurti_female",
    hairStyle: "bun",
    accessory: "handbag",
    heightScale: 0.97,
    buildScale: 0.94,
    walkSpeed: 1.98,
    idlePhase: 2.7,
    idleFreq: 1.38,
    topShade: "#C8C2D6",
    bottomShade: "#494D52",
    accentShade: "#EFE7DC",
    hairShade: "#241F1D",
    skinShade: "#EFC9AC",
  },
];

// ============================================================================
// 4. PROCEDURAL THREE.JS MESH & OUTLINE BUILDERS
// ============================================================================

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const lineMatCache = new Map<string, THREE.LineBasicMaterial>();

function getStandardMat(
  color: string,
  roughness = 0.86,
  metalness = 0.04,
  transparent = false,
  opacity = 1
): THREE.MeshStandardMaterial {
  const key = `${color}_${roughness}_${metalness}_${transparent}_${opacity}`;
  let mat = materialCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      transparent,
      opacity,
    });
    materialCache.set(key, mat);
  }
  return mat;
}

function getLineMat(color: string): THREE.LineBasicMaterial {
  let mat = lineMatCache.get(color);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({ color });
    lineMatCache.set(color, mat);
  }
  return mat;
}

function addOutlines(
  mesh: THREE.Mesh,
  outlineColor: string,
  thresholdAngle = 18
): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(edges, getLineMat(outlineColor));
  mesh.add(line);
}

function createBox(
  size: [number, number, number],
  color: string,
  options: {
    position?: [number, number, number];
    rotation?: [number, number, number];
    outlineColor?: string | null;
    castShadow?: boolean;
    receiveShadow?: boolean;
    transparent?: boolean;
    opacity?: number;
    threshold?: number;
    roughness?: number;
    metalness?: number;
  } = {}
): THREE.Mesh {
  const {
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    outlineColor = PALETTE.outlineArch,
    castShadow = true,
    receiveShadow = true,
    transparent = false,
    opacity = 1,
    threshold = 15,
    roughness = 0.88,
    metalness = 0.04,
  } = options;

  const geom = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const mesh = new THREE.Mesh(
    geom,
    getStandardMat(color, roughness, metalness, transparent, opacity)
  );
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  if (outlineColor) {
    addOutlines(mesh, outlineColor, threshold);
  }
  return mesh;
}

function createCylinder(
  args: [number, number, number, number],
  color: string,
  options: {
    position?: [number, number, number];
    rotation?: [number, number, number];
    outlineColor?: string | null;
    castShadow?: boolean;
    receiveShadow?: boolean;
    threshold?: number;
    roughness?: number;
    metalness?: number;
  } = {}
): THREE.Mesh {
  const {
    position = [0, 0, 0],
    rotation = [0, 0, 0],
    outlineColor = PALETTE.outlineArch,
    castShadow = true,
    receiveShadow = true,
    threshold = 24,
    roughness = 0.85,
    metalness = 0.04,
  } = options;

  const geom = new THREE.CylinderGeometry(args[0], args[1], args[2], args[3]);
  const mesh = new THREE.Mesh(
    geom,
    getStandardMat(color, roughness, metalness)
  );
  mesh.position.set(position[0], position[1], position[2]);
  mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;

  if (outlineColor) {
    addOutlines(mesh, outlineColor, threshold);
  }
  return mesh;
}

function createFloorChevron(
  x: number,
  y: number,
  z: number,
  rotY: number,
  color: string
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const bar1 = createBox([0.24, 0.004, 0.055], color, {
    position: [-0.07, 0, 0],
    rotation: [0, 0.55, 0],
    outlineColor: null,
    castShadow: false,
    receiveShadow: false,
  });
  const bar2 = createBox([0.24, 0.004, 0.055], color, {
    position: [0.07, 0, 0],
    rotation: [0, -0.55, 0],
    outlineColor: null,
    castShadow: false,
    receiveShadow: false,
  });
  g.add(bar1, bar2);
  return g;
}

function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry.dispose();
    }
  });
}

// ============================================================================
// 5. DEDICATED CHARACTER RIG BUILDERS
// ============================================================================

interface RigSharedParts {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  handedDoc: THREE.Mesh;
  briefcase: THREE.Group | null;
  shadowDisc: THREE.Mesh;
}

function finalizeVisitorRig(
  parts: RigSharedParts,
  includeShadowDisc: boolean,
  preserveRightArmProp = false,
  preserveLeftArmProp = false
): VisitorRig {
  const fadeMaterials: THREE.MeshStandardMaterial[] = [];
  if (includeShadowDisc) {
    const matMap = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
    parts.root.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        let cloned = matMap.get(child.material);
        if (!cloned) {
          cloned = child.material.clone();
          cloned.transparent = true;
          cloned.opacity = 1;
          matMap.set(child.material, cloned);
          fadeMaterials.push(cloned);
        }
        child.material = cloned;
      }
    });
  }

  return {
    ...parts,
    fadeMaterials,
    preserveRightArmProp,
    preserveLeftArmProp,
  };
}

function createArticulatedLimbs(
  pelvis: THREE.Group,
  torso: THREE.Group,
  options: {
    shoulderWidth: number;
    torsoHeight: number;
    hipSpread: number;
    upperLegColor: string;
    lowerLegColor: string;
    bootColor: string;
    upperArmColor: string;
    forearmColor: string;
    handColor: string;
    upperLegRadiusTop: number;
    upperLegRadiusBot: number;
    lowerLegRadiusTop: number;
    lowerLegRadiusBot: number;
    upperArmRadiusTop: number;
    upperArmRadiusBot: number;
    forearmRadiusTop: number;
    forearmRadiusBot: number;
    handRadius: number;
    roughness: number;
    metalness: number;
    accessory: AccessoryType;
    handbagColor: string;
    outline: string;
  }
) {
  const {
    shoulderWidth,
    torsoHeight,
    hipSpread,
    upperLegColor,
    lowerLegColor,
    bootColor,
    upperArmColor,
    forearmColor,
    handColor,
    upperLegRadiusTop,
    upperLegRadiusBot,
    lowerLegRadiusTop,
    lowerLegRadiusBot,
    upperArmRadiusTop,
    upperArmRadiusBot,
    forearmRadiusTop,
    forearmRadiusBot,
    handRadius,
    roughness,
    metalness,
    accessory,
    handbagColor,
    outline,
  } = options;

  const buildLeg = (xOffset: number) => {
    const hip = new THREE.Group();
    hip.position.set(xOffset, -0.02, 0);
    hip.add(
      createCylinder(
        [upperLegRadiusTop, upperLegRadiusBot, 0.34, 10],
        upperLegColor,
        {
          position: [0, -0.17, 0],
          outlineColor: outline,
          receiveShadow: false,
          threshold: 28,
          roughness,
          metalness,
        }
      )
    );

    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    knee.add(
      createCylinder(
        [lowerLegRadiusTop, lowerLegRadiusBot, 0.34, 10],
        lowerLegColor,
        {
          position: [0, -0.17, 0],
          outlineColor: outline,
          receiveShadow: false,
          threshold: 28,
          roughness,
          metalness,
        }
      )
    );
    knee.add(
      createBox(
        [lowerLegRadiusBot * 2.35, 0.046, 0.145],
        bootColor,
        {
          position: [0, -0.355, 0.035],
          outlineColor: outline,
          receiveShadow: false,
          roughness,
          metalness,
        }
      )
    );
    hip.add(knee);
    pelvis.add(hip);
    return { hip, knee };
  };

  const { hip: leftHip, knee: leftKnee } = buildLeg(-hipSpread);
  const { hip: rightHip, knee: rightKnee } = buildLeg(hipSpread);

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(-shoulderWidth, torsoHeight - 0.04, 0);
  torso.add(leftShoulder);
  leftShoulder.add(
    createCylinder(
      [upperArmRadiusTop, upperArmRadiusBot, 0.24, 10],
      upperArmColor,
      {
        position: [0, -0.12, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 28,
        roughness,
        metalness,
      }
    )
  );

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.24, 0);
  leftShoulder.add(leftElbow);
  leftElbow.add(
    createCylinder(
      [forearmRadiusTop, forearmRadiusBot, 0.22, 10],
      forearmColor,
      {
        position: [0, -0.11, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 28,
        roughness,
        metalness,
      }
    )
  );
  const leftHand = new THREE.Mesh(
    new THREE.SphereGeometry(handRadius, 10, 10),
    getStandardMat(handColor, roughness, metalness)
  );
  leftHand.position.set(0, -0.23, 0);
  addOutlines(leftHand, outline, 26);
  leftElbow.add(leftHand);

  let briefcase: THREE.Group | null = null;
  if (accessory === "briefcase") {
    briefcase = new THREE.Group();
    briefcase.position.set(0, -0.26, 0.02);
    briefcase.add(
      createBox([0.08, 0.035, 0.018], PALETTE.inkBlack, {
        position: [0, 0.015, 0],
        outlineColor: outline,
        castShadow: false,
        receiveShadow: false,
      })
    );
    briefcase.add(
      createBox([0.075, 0.2, 0.28], PALETTE.charcoalDark, {
        position: [0, -0.095, 0],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    briefcase.add(
      createBox([0.008, 0.024, 0.09], PALETTE.ochreWarm, {
        position: [-0.04, -0.03, 0],
        outlineColor: null,
        castShadow: false,
        receiveShadow: false,
      })
    );
    leftElbow.add(briefcase);
  } else if (accessory === "handbag") {
    leftElbow.add(
      createBox([0.065, 0.13, 0.17], handbagColor, {
        position: [0, -0.315, 0.01],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  }

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(shoulderWidth, torsoHeight - 0.04, 0);
  torso.add(rightShoulder);
  rightShoulder.add(
    createCylinder(
      [upperArmRadiusTop, upperArmRadiusBot, 0.24, 10],
      upperArmColor,
      {
        position: [0, -0.12, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 28,
        roughness,
        metalness,
      }
    )
  );

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.24, 0);
  rightShoulder.add(rightElbow);
  rightElbow.add(
    createCylinder(
      [forearmRadiusTop, forearmRadiusBot, 0.22, 10],
      forearmColor,
      {
        position: [0, -0.11, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 28,
        roughness,
        metalness,
      }
    )
  );
  const rightHand = new THREE.Mesh(
    new THREE.SphereGeometry(handRadius, 10, 10),
    getStandardMat(handColor, roughness, metalness)
  );
  rightHand.position.set(0, -0.23, 0);
  addOutlines(rightHand, outline, 26);
  rightElbow.add(rightHand);

  if (accessory === "folder") {
    rightElbow.add(
      createBox([0.025, 0.18, 0.24], PALETTE.sagePrimary, {
        position: [0, -0.23, 0.06],
        rotation: [0.3, 0, 0],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  }

  const handedDoc = createBox([0.17, 0.008, 0.23], "#FFFDF9", {
    position: [0, -0.23, 0.12],
    rotation: [0.25, 0.15, 0],
    outlineColor: PALETTE.inkBlack,
    receiveShadow: false,
  });
  handedDoc.visible = false;
  rightElbow.add(handedDoc);

  return {
    leftHip,
    rightHip,
    leftKnee,
    rightKnee,
    leftShoulder,
    rightShoulder,
    leftElbow,
    rightElbow,
    handedDoc,
    briefcase,
  };
}

function buildOrdinaryAndCulturalRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const {
    archetype,
    hairStyle,
    accessory,
    heightScale,
    buildScale,
    topShade,
    bottomShade,
    accentShade,
    hairShade,
    skinShade,
  } = design;

  const isFemale =
    archetype === "saree_female" ||
    archetype === "kurti_female" ||
    archetype === "muslim_woman";
  const outline = PALETTE.outlineChar;

  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.13 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const shoulderWidth = isFemale ? 0.165 : 0.195;
  const torsoHeight = isFemale ? 0.44 : 0.48;
  const torsoWidth = isFemale ? 0.25 : 0.3;
  const torsoDepth = isFemale ? 0.15 : 0.17;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([torsoWidth * 0.92, 0.13, torsoDepth * 0.94], bottomShade, {
      position: [0, 0.02, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );

  if (archetype === "saree_female") {
    const sareeWrap = new THREE.Group();
    sareeWrap.position.set(0, -0.26, 0);
    sareeWrap.add(
      createCylinder([0.125, 0.165, 0.56, 12], bottomShade, {
        outlineColor: outline,
        receiveShadow: false,
        threshold: 25,
      })
    );
    sareeWrap.add(
      createBox([0.07, 0.55, 0.03], accentShade, {
        position: [0.02, 0, 0.13],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    pelvis.add(sareeWrap);
  }

  if (
    archetype === "kurti_female" ||
    archetype === "muslim_man" ||
    archetype === "punjabi_man"
  ) {
    const hemHeight = archetype === "muslim_man" ? 0.38 : 0.33;
    const hemTopR = isFemale ? 0.125 : 0.145;
    const hemBotR = isFemale ? 0.155 : 0.168;
    pelvis.add(
      createCylinder([hemTopR, hemBotR, hemHeight, 12], topShade, {
        position: [0, -hemHeight * 0.45, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 25,
      })
    );
  }

  if (archetype === "muslim_woman") {
    const abayaSkirt = new THREE.Group();
    abayaSkirt.position.set(0, -0.31, 0);
    abayaSkirt.add(
      createCylinder([0.13, 0.19, 0.66, 14], topShade, {
        outlineColor: outline,
        receiveShadow: false,
        threshold: 26,
      })
    );
    abayaSkirt.add(
      createBox([0.065, 0.65, 0.025], accentShade, {
        position: [0, 0, 0.145],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    pelvis.add(abayaSkirt);
  }

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  torso.add(
    createBox([torsoWidth, torsoHeight, torsoDepth], topShade, {
      position: [0, torsoHeight * 0.5, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );

  if (archetype === "saree_female") {
    torso.add(
      createBox([0.095, torsoHeight * 1.08, 0.02], bottomShade, {
        position: [-0.01, torsoHeight * 0.52, torsoDepth * 0.5 + 0.014],
        rotation: [0, 0, 0.44],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    torso.add(
      createBox([0.022, torsoHeight * 1.08, 0.012], accentShade, {
        position: [0.025, torsoHeight * 0.52, torsoDepth * 0.5 + 0.022],
        rotation: [0, 0, 0.44],
        outlineColor: null,
        castShadow: false,
        receiveShadow: false,
      })
    );
    torso.add(
      createBox([0.11, 0.44, 0.022], bottomShade, {
        position: [-0.085, torsoHeight * 0.38, -torsoDepth * 0.5 - 0.018],
        rotation: [0.08, 0, -0.06],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  }

  if (archetype === "kurti_female") {
    torso.add(
      createBox([0.075, torsoHeight * 0.95, 0.016], accentShade, {
        position: [0, torsoHeight * 0.46, torsoDepth * 0.5 + 0.012],
        rotation: [0, 0, -0.35],
        outlineColor: outline,
        castShadow: false,
        receiveShadow: false,
      })
    );
    torso.add(
      createBox([0.07, 0.36, 0.016], accentShade, {
        position: [0.09, torsoHeight * 0.35, -torsoDepth * 0.5 - 0.014],
        rotation: [0.06, 0, 0.04],
        outlineColor: outline,
        castShadow: false,
        receiveShadow: false,
      })
    );
  }

  if (archetype === "muslim_woman") {
    torso.add(
      createCylinder([0.135, 0.175, 0.24, 14], accentShade, {
        position: [0, torsoHeight - 0.08, 0],
        outlineColor: outline,
        receiveShadow: false,
        threshold: 25,
      })
    );
  }

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.034, 0.038, 0.07, 8], skinShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.098, 14, 12),
    getStandardMat(skinShade, 0.86)
  );
  skull.position.set(0, 0.145, 0);
  skull.scale.set(0.92, 1.08, 0.96);
  skull.castShadow = true;
  addOutlines(skull, outline, 28);
  head.add(skull);

  if (archetype === "punjabi_man") {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.096,
        12,
        10,
        0,
        Math.PI * 2,
        Math.PI * 0.48,
        Math.PI * 0.45
      ),
      getStandardMat(hairShade, 0.9)
    );
    beard.position.set(0, 0.132, 0.012);
    beard.scale.set(0.94, 1.05, 0.98);
    addOutlines(beard, outline, 26);
    head.add(beard);

    const turbanBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 16, 12),
      getStandardMat(accentShade, 0.85)
    );
    turbanBase.position.set(0, 0.215, -0.005);
    turbanBase.scale.set(1.04, 0.92, 1.08);
    turbanBase.castShadow = true;
    addOutlines(turbanBase, outline, 22);
    head.add(turbanBase);

    head.add(
      createBox([0.125, 0.068, 0.195], accentShade, {
        position: [-0.044, 0.215, 0.012],
        rotation: [0.16, 0.24, 0.36],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    head.add(
      createBox([0.125, 0.068, 0.195], accentShade, {
        position: [0.044, 0.215, 0.012],
        rotation: [0.16, -0.24, -0.36],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
    head.add(
      createCylinder([0.068, 0.088, 0.065, 12], accentShade, {
        position: [0, 0.295, -0.005],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  } else if (archetype === "muslim_man") {
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.1,
        12,
        10,
        0,
        Math.PI * 2,
        Math.PI * 0.25,
        Math.PI * 0.35
      ),
      getStandardMat(hairShade, 0.9)
    );
    hairBack.position.set(0, 0.16, -0.015);
    hairBack.scale.set(0.95, 0.9, 0.98);
    head.add(hairBack);

    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.094,
        12,
        10,
        0,
        Math.PI * 2,
        Math.PI * 0.54,
        Math.PI * 0.38
      ),
      getStandardMat(hairShade, 0.9)
    );
    beard.position.set(0, 0.132, 0.012);
    beard.scale.set(0.92, 1.0, 0.96);
    addOutlines(beard, outline, 26);
    head.add(beard);

    const topiCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.102, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      getStandardMat(accentShade, 0.82)
    );
    topiCrown.position.set(0, 0.195, -0.004);
    topiCrown.scale.set(0.96, 0.82, 1.0);
    topiCrown.castShadow = true;
    addOutlines(topiCrown, outline, 24);
    head.add(topiCrown);

    head.add(
      createCylinder([0.098, 0.1, 0.036, 16], accentShade, {
        position: [0, 0.205, -0.004],
        outlineColor: outline,
        castShadow: false,
        receiveShadow: false,
      })
    );
  } else if (archetype === "muslim_woman") {
    const hijabHood = new THREE.Mesh(
      new THREE.SphereGeometry(0.114, 16, 14),
      getStandardMat(accentShade, 0.88)
    );
    hijabHood.position.set(0, 0.155, -0.018);
    hijabHood.scale.set(0.98, 1.08, 1.05);
    hijabHood.castShadow = true;
    addOutlines(hijabHood, outline, 24);
    head.add(hijabHood);

    head.add(
      createCylinder([0.078, 0.105, 0.095, 14], accentShade, {
        position: [0, 0.055, -0.008],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.102, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      getStandardMat(hairShade, 0.9)
    );
    hairCap.position.set(0, 0.175, -0.012);
    hairCap.scale.set(0.96, 0.86, 1.0);
    addOutlines(hairCap, outline, 25);
    head.add(hairCap);

    if (hairStyle === "side_part") {
      head.add(
        createBox([0.11, 0.032, 0.09], hairShade, {
          position: [0.025, 0.22, 0.035],
          rotation: [0.1, 0, -0.2],
          outlineColor: outline,
          castShadow: false,
          receiveShadow: false,
        })
      );
    } else if (hairStyle === "bun") {
      const bun = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 10, 10),
        getStandardMat(hairShade, 0.9)
      );
      bun.position.set(0, 0.165, -0.115);
      bun.castShadow = true;
      addOutlines(bun, outline, 25);
      head.add(bun);
    } else if (hairStyle === "ponytail") {
      head.add(
        createCylinder([0.026, 0.016, 0.16, 8], hairShade, {
          position: [0, 0.11, -0.115],
          rotation: [0.28, 0, 0],
          outlineColor: outline,
          receiveShadow: false,
        })
      );
    }
  }

  const forearmColor =
    archetype === "muslim_woman" ||
    archetype === "muslim_man" ||
    archetype === "punjabi_man"
      ? topShade
      : skinShade;

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.075,
    upperLegColor: bottomShade,
    lowerLegColor: bottomShade,
    bootColor: PALETTE.inkBlack,
    upperArmColor: topShade,
    forearmColor,
    handColor: skinShade,
    upperLegRadiusTop: 0.042,
    upperLegRadiusBot: 0.036,
    lowerLegRadiusTop: 0.034,
    lowerLegRadiusBot: 0.028,
    upperArmRadiusTop: 0.032,
    upperArmRadiusBot: 0.028,
    forearmRadiusTop: 0.026,
    forearmRadiusBot: 0.022,
    handRadius: 0.026,
    roughness: 0.86,
    metalness: 0.04,
    accessory,
    handbagColor:
      archetype === "muslim_woman" ? PALETTE.ochreWarm : PALETTE.terracottaSoft,
    outline,
  });

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc
  );
}

function buildIronManRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const { heightScale, buildScale, topShade, bottomShade, accentShade } = design;
  const outline = PALETTE.outlineChar;
  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.14 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const torsoHeight = 0.49;
  const torsoWidth = 0.34;
  const torsoDepth = 0.2;
  const shoulderWidth = 0.22;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([torsoWidth * 0.94, 0.13, torsoDepth * 0.95], bottomShade, {
      position: [0, 0.02, 0],
      outlineColor: outline,
      roughness: 0.28,
      metalness: 0.62,
      receiveShadow: false,
    })
  );
  pelvis.add(
    createBox([torsoWidth * 0.98, 0.055, torsoDepth * 1.02], accentShade, {
      position: [0, 0.06, 0.006],
      outlineColor: outline,
      roughness: 0.24,
      metalness: 0.72,
      receiveShadow: false,
    })
  );

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  torso.add(
    createBox([torsoWidth, torsoHeight, torsoDepth], topShade, {
      position: [0, torsoHeight * 0.5, 0],
      outlineColor: outline,
      roughness: 0.28,
      metalness: 0.62,
      receiveShadow: false,
    })
  );

  torso.add(
    createBox([torsoWidth * 1.04, 0.16, 0.036], accentShade, {
      position: [0, torsoHeight * 0.74, torsoDepth * 0.5 + 0.015],
      outlineColor: outline,
      roughness: 0.22,
      metalness: 0.75,
      receiveShadow: false,
    })
  );
  [-0.095, 0.095].forEach((px) => {
    torso.add(
      createBox([0.13, 0.14, 0.042], topShade, {
        position: [px, torsoHeight * 0.74, torsoDepth * 0.5 + 0.022],
        outlineColor: outline,
        roughness: 0.26,
        metalness: 0.65,
        receiveShadow: false,
      })
    );
  });
  [0.36, 0.24].forEach((ay, idx) => {
    torso.add(
      createBox([torsoWidth * (0.76 - idx * 0.07), 0.075, 0.03], accentShade, {
        position: [0, torsoHeight * ay, torsoDepth * 0.5 + 0.012],
        outlineColor: outline,
        roughness: 0.26,
        metalness: 0.7,
        receiveShadow: false,
      })
    );
  });
  torso.add(
    createBox([torsoWidth * 0.72, 0.28, 0.035], accentShade, {
      position: [0, torsoHeight * 0.55, -torsoDepth * 0.5 - 0.015],
      outlineColor: outline,
      roughness: 0.25,
      metalness: 0.72,
      receiveShadow: false,
    })
  );

  torso.add(
    createCylinder([0.048, 0.048, 0.022, 16], PALETTE.charcoalDark, {
      position: [0, torsoHeight * 0.62, torsoDepth * 0.5 + 0.028],
      rotation: [Math.PI * 0.5, 0, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );
  const reactorCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.026, 16),
    new THREE.MeshStandardMaterial({
      color: "#6CE8FF",
      emissive: "#38BDF8",
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.1,
    })
  );
  reactorCore.rotation.x = Math.PI * 0.5;
  reactorCore.position.set(0, torsoHeight * 0.62, torsoDepth * 0.5 + 0.032);
  torso.add(reactorCore);

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.04, 0.044, 0.07, 10], topShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      roughness: 0.28,
      metalness: 0.62,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.106, 16, 14),
    getStandardMat(topShade, 0.25, 0.65)
  );
  helmetShell.position.set(0, 0.15, -0.005);
  helmetShell.scale.set(0.96, 1.12, 1.04);
  helmetShell.castShadow = true;
  addOutlines(helmetShell, outline, 26);
  head.add(helmetShell);

  head.add(
    createBox([0.142, 0.148, 0.052], accentShade, {
      position: [0, 0.145, 0.084],
      outlineColor: outline,
      roughness: 0.22,
      metalness: 0.75,
      receiveShadow: false,
    })
  );
  head.add(
    createBox([0.056, 0.052, 0.058], topShade, {
      position: [0, 0.205, 0.086],
      outlineColor: outline,
      roughness: 0.25,
      metalness: 0.68,
      castShadow: false,
      receiveShadow: false,
    })
  );
  [-0.036, 0.036].forEach((ex) => {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.015, 0.014),
      new THREE.MeshStandardMaterial({
        color: "#99F6FF",
        emissive: "#38BDF8",
        emissiveIntensity: 1.5,
        roughness: 0.1,
      })
    );
    visor.position.set(ex, 0.165, 0.109);
    visor.rotation.z = ex < 0 ? -0.14 : 0.14;
    head.add(visor);
  });

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.082,
    upperLegColor: bottomShade,
    lowerLegColor: topShade,
    bootColor: accentShade,
    upperArmColor: topShade,
    forearmColor: topShade,
    handColor: accentShade,
    upperLegRadiusTop: 0.048,
    upperLegRadiusBot: 0.042,
    lowerLegRadiusTop: 0.04,
    lowerLegRadiusBot: 0.035,
    upperArmRadiusTop: 0.038,
    upperArmRadiusBot: 0.034,
    forearmRadiusTop: 0.034,
    forearmRadiusBot: 0.03,
    handRadius: 0.03,
    roughness: 0.26,
    metalness: 0.66,
    accessory: "none",
    handbagColor: accentShade,
    outline,
  });

  [-1, 1].forEach((side) => {
    const shGroup = side < 0 ? limbs.leftShoulder : limbs.rightShoulder;
    shGroup.add(
      createBox([0.11, 0.095, 0.125], accentShade, {
        position: [side * 0.018, -0.015, 0],
        rotation: [0, 0, -side * 0.22],
        outlineColor: outline,
        roughness: 0.22,
        metalness: 0.75,
        receiveShadow: false,
      })
    );
    shGroup.add(
      createBox([0.115, 0.055, 0.13], topShade, {
        position: [side * 0.022, -0.058, 0],
        rotation: [0, 0, -side * 0.15],
        outlineColor: outline,
        roughness: 0.26,
        metalness: 0.65,
        receiveShadow: false,
      })
    );
  });

  [limbs.leftElbow, limbs.rightElbow].forEach((elGroup) => {
    elGroup.add(
      createBox([0.074, 0.145, 0.078], accentShade, {
        position: [0, -0.11, 0],
        outlineColor: outline,
        roughness: 0.24,
        metalness: 0.72,
        receiveShadow: false,
      })
    );
  });
  [limbs.leftHip, limbs.rightHip].forEach((hipGroup) => {
    hipGroup.add(
      createBox([0.092, 0.21, 0.105], accentShade, {
        position: [0, -0.16, 0.012],
        outlineColor: outline,
        roughness: 0.24,
        metalness: 0.72,
        receiveShadow: false,
      })
    );
  });
  [limbs.leftKnee, limbs.rightKnee].forEach((kneeGroup) => {
    kneeGroup.add(
      createBox([0.078, 0.22, 0.088], topShade, {
        position: [0, -0.17, 0.008],
        outlineColor: outline,
        roughness: 0.26,
        metalness: 0.65,
        receiveShadow: false,
      })
    );
    kneeGroup.add(
      createBox([0.082, 0.068, 0.092], accentShade, {
        position: [0, -0.01, 0.024],
        outlineColor: outline,
        roughness: 0.22,
        metalness: 0.75,
        receiveShadow: false,
      })
    );
  });

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc
  );
}

function buildHulkRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const { heightScale, buildScale, topShade, bottomShade, accentShade, hairShade, skinShade } =
    design;
  const outline = PALETTE.outlineChar;
  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.15 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const torsoHeight = 0.52;
  const shoulderWidth = 0.265;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([0.34, 0.17, 0.21], bottomShade, {
      position: [0, -0.02, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  [-0.095, 0.095].forEach((sx) => {
    pelvis.add(
      createCylinder([0.072, 0.078, 0.14, 10], bottomShade, {
        position: [sx, -0.09, 0],
        outlineColor: outline,
        threshold: 25,
        receiveShadow: false,
      })
    );
  });

  const torso = new THREE.Group();
  torso.position.set(0, 0.07, 0);
  pelvis.add(torso);

  const taperedTorso = createCylinder([0.23, 0.155, torsoHeight, 10], topShade, {
    position: [0, torsoHeight * 0.5, 0],
    outlineColor: outline,
    threshold: 24,
    receiveShadow: false,
  });
  taperedTorso.scale.set(1.05, 1.0, 0.76);
  torso.add(taperedTorso);

  [-0.125, 0.125].forEach((tx) => {
    const trap = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 12, 10),
      getStandardMat(accentShade, 0.85)
    );
    trap.position.set(tx, torsoHeight * 0.94, -0.01);
    trap.scale.set(1.25, 0.78, 0.95);
    addOutlines(trap, outline, 24);
    torso.add(trap);

    const pec = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 12, 10),
      getStandardMat(topShade, 0.85)
    );
    pec.position.set(tx * 0.82, torsoHeight * 0.71, 0.115);
    pec.scale.set(1.12, 0.88, 0.72);
    addOutlines(pec, outline, 24);
    torso.add(pec);
  });

  [-0.045, 0.045].forEach((ax) => {
    [0.44, 0.31].forEach((ay) => {
      torso.add(
        createBox([0.068, 0.075, 0.032], accentShade, {
          position: [ax, torsoHeight * ay, 0.128],
          outlineColor: outline,
          castShadow: false,
          receiveShadow: false,
        })
      );
    });
  });

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.055, 0.065, 0.075, 10], skinShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 14, 12),
    getStandardMat(skinShade, 0.86)
  );
  skull.position.set(0, 0.145, 0.005);
  skull.scale.set(1.02, 1.04, 1.02);
  skull.castShadow = true;
  addOutlines(skull, outline, 28);
  head.add(skull);

  head.add(
    createBox([0.145, 0.032, 0.045], accentShade, {
      position: [0, 0.172, 0.088],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.108, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    getStandardMat(hairShade, 0.9)
  );
  hairCap.position.set(0, 0.175, -0.008);
  addOutlines(hairCap, outline, 25);
  head.add(hairCap);

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.098,
    upperLegColor: bottomShade,
    lowerLegColor: skinShade,
    bootColor: accentShade,
    upperArmColor: topShade,
    forearmColor: skinShade,
    handColor: skinShade,
    upperLegRadiusTop: 0.068,
    upperLegRadiusBot: 0.058,
    lowerLegRadiusTop: 0.056,
    lowerLegRadiusBot: 0.046,
    upperArmRadiusTop: 0.062,
    upperArmRadiusBot: 0.054,
    forearmRadiusTop: 0.052,
    forearmRadiusBot: 0.044,
    handRadius: 0.048,
    roughness: 0.85,
    metalness: 0.04,
    accessory: "none",
    handbagColor: bottomShade,
    outline,
  });

  [-1, 1].forEach((side) => {
    const shGroup = side < 0 ? limbs.leftShoulder : limbs.rightShoulder;
    const deltoid = new THREE.Mesh(
      new THREE.SphereGeometry(0.078, 12, 10),
      getStandardMat(topShade, 0.85)
    );
    deltoid.position.set(side * 0.015, -0.025, 0);
    deltoid.scale.set(1.12, 1.05, 1.05);
    addOutlines(deltoid, outline, 24);
    shGroup.add(deltoid);

    const bicep = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 10),
      getStandardMat(accentShade, 0.85)
    );
    bicep.position.set(side * 0.01, -0.13, 0.022);
    bicep.scale.set(0.95, 1.25, 0.95);
    addOutlines(bicep, outline, 24);
    shGroup.add(bicep);
  });

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc
  );
}

function buildThorRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const { heightScale, buildScale, topShade, bottomShade, accentShade, hairShade, skinShade } =
    design;
  const outline = PALETTE.outlineChar;
  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.14 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const torsoHeight = 0.49;
  const torsoWidth = 0.34;
  const torsoDepth = 0.195;
  const shoulderWidth = 0.215;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([torsoWidth * 0.94, 0.13, torsoDepth * 0.95], bottomShade, {
      position: [0, 0.02, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  pelvis.add(
    createBox([0.095, 0.075, 0.03], "#D5DCE3", {
      position: [0, 0.055, torsoDepth * 0.48 + 0.01],
      outlineColor: outline,
      roughness: 0.3,
      metalness: 0.6,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  torso.add(
    createBox([torsoWidth, torsoHeight, torsoDepth], topShade, {
      position: [0, torsoHeight * 0.5, 0],
      outlineColor: outline,
      roughness: 0.45,
      metalness: 0.32,
      receiveShadow: false,
    })
  );

  torso.add(
    createBox([torsoWidth * 0.92, 0.22, 0.028], "#475569", {
      position: [0, torsoHeight * 0.64, torsoDepth * 0.5 + 0.01],
      outlineColor: outline,
      roughness: 0.35,
      metalness: 0.5,
      receiveShadow: false,
    })
  );
  [
    [-0.082, torsoHeight * 0.72],
    [0.082, torsoHeight * 0.72],
    [-0.072, torsoHeight * 0.46],
    [0.072, torsoHeight * 0.46],
  ].forEach(([dx, dy]) => {
    torso.add(
      createCylinder([0.034, 0.034, 0.018, 12], "#DCE3EA", {
        position: [dx, dy, torsoDepth * 0.5 + 0.014],
        rotation: [Math.PI * 0.5, 0, 0],
        outlineColor: outline,
        roughness: 0.25,
        metalness: 0.7,
        castShadow: false,
        receiveShadow: false,
      })
    );
  });

  torso.add(
    createBox([torsoWidth * 1.24, 0.82, 0.03], accentShade, {
      position: [0, torsoHeight * 0.14, -torsoDepth * 0.5 - 0.024],
      rotation: [0.12, 0, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  [-0.135, 0.135].forEach((cx) => {
    torso.add(
      createCylinder([0.032, 0.032, 0.024, 12], "#E6C265", {
        position: [cx, torsoHeight * 0.88, torsoDepth * 0.5 + 0.008],
        rotation: [Math.PI * 0.5, 0, 0],
        outlineColor: outline,
        roughness: 0.28,
        metalness: 0.65,
        castShadow: false,
        receiveShadow: false,
      })
    );
  });

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.038, 0.042, 0.07, 10], skinShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.102, 14, 12),
    getStandardMat(skinShade, 0.85)
  );
  skull.position.set(0, 0.148, 0);
  skull.scale.set(0.95, 1.08, 0.98);
  skull.castShadow = true;
  addOutlines(skull, outline, 28);
  head.add(skull);

  const blondeCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.64),
    getStandardMat(hairShade, 0.82)
  );
  blondeCrown.position.set(0, 0.175, -0.012);
  blondeCrown.scale.set(1.02, 0.94, 1.06);
  addOutlines(blondeCrown, outline, 24);
  head.add(blondeCrown);

  head.add(
    createBox([0.215, 0.19, 0.12], hairShade, {
      position: [0, 0.085, -0.062],
      outlineColor: outline,
      receiveShadow: false,
    })
  );

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.082,
    upperLegColor: bottomShade,
    lowerLegColor: bottomShade,
    bootColor: "#4A3525",
    upperArmColor: topShade,
    forearmColor: skinShade,
    handColor: skinShade,
    upperLegRadiusTop: 0.048,
    upperLegRadiusBot: 0.042,
    lowerLegRadiusTop: 0.04,
    lowerLegRadiusBot: 0.035,
    upperArmRadiusTop: 0.04,
    upperArmRadiusBot: 0.035,
    forearmRadiusTop: 0.034,
    forearmRadiusBot: 0.03,
    handRadius: 0.03,
    roughness: 0.48,
    metalness: 0.25,
    accessory: "none",
    handbagColor: accentShade,
    outline,
  });

  [-1, 1].forEach((side) => {
    const shGroup = side < 0 ? limbs.leftShoulder : limbs.rightShoulder;
    shGroup.add(
      createBox([0.1, 0.075, 0.115], "#C8D1DA", {
        position: [side * 0.015, -0.01, 0],
        rotation: [0, 0, -side * 0.2],
        outlineColor: outline,
        roughness: 0.28,
        metalness: 0.65,
        receiveShadow: false,
      })
    );
  });
  [limbs.leftKnee, limbs.rightKnee].forEach((kneeGroup) => {
    kneeGroup.add(
      createBox([0.082, 0.15, 0.095], "#4A3525", {
        position: [0, -0.24, 0.01],
        outlineColor: outline,
        receiveShadow: false,
      })
    );
  });

  const mjolnirGroup = new THREE.Group();
  mjolnirGroup.position.set(0.02, -0.22, 0.08);
  mjolnirGroup.rotation.set(-0.28, 0.45, 0.15);

  mjolnirGroup.add(
    createCylinder([0.02, 0.022, 0.26, 10], "#5C3A21", {
      position: [0, 0, 0.06],
      rotation: [Math.PI * 0.5, 0, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  mjolnirGroup.add(
    createBox([0.145, 0.12, 0.21], "#D5DEE7", {
      position: [0, 0.01, 0.21],
      outlineColor: outline,
      roughness: 0.24,
      metalness: 0.72,
      receiveShadow: false,
    })
  );
  mjolnirGroup.add(
    createBox([0.152, 0.032, 0.04], "#8FA0B2", {
      position: [0, 0.01, 0.21],
      outlineColor: outline,
      roughness: 0.25,
      metalness: 0.75,
      castShadow: false,
      receiveShadow: false,
    })
  );
  limbs.rightElbow.add(mjolnirGroup);

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc,
    true,
    false
  );
}

function buildNarendraModiRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const { heightScale, buildScale, topShade, bottomShade, accentShade, hairShade, skinShade } =
    design;
  const outline = PALETTE.outlineChar;
  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.13 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const torsoHeight = 0.48;
  const torsoWidth = 0.305;
  const torsoDepth = 0.175;
  const shoulderWidth = 0.198;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([torsoWidth * 0.92, 0.13, torsoDepth * 0.94], bottomShade, {
      position: [0, 0.02, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  pelvis.add(
    createCylinder([0.145, 0.165, 0.34, 12], topShade, {
      position: [0, -0.15, 0],
      outlineColor: outline,
      threshold: 25,
      receiveShadow: false,
    })
  );

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  torso.add(
    createBox([torsoWidth, torsoHeight, torsoDepth], topShade, {
      position: [0, torsoHeight * 0.5, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );

  torso.add(
    createBox([torsoWidth * 1.05, torsoHeight * 0.86, torsoDepth * 1.06], accentShade, {
      position: [0, torsoHeight * 0.56, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  torso.add(
    createBox([0.042, torsoHeight * 0.82, 0.016], topShade, {
      position: [0, torsoHeight * 0.56, torsoDepth * 0.53 + 0.006],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );
  torso.add(
    createCylinder([0.068, 0.072, 0.042, 12], accentShade, {
      position: [0, torsoHeight + 0.015, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.035, 0.04, 0.07, 10], skinShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 14, 12),
    getStandardMat(skinShade, 0.86)
  );
  skull.position.set(0, 0.146, 0);
  skull.scale.set(0.94, 1.08, 0.98);
  skull.castShadow = true;
  addOutlines(skull, outline, 28);
  head.add(skull);

  const whiteHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.105, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    getStandardMat(hairShade, 0.88)
  );
  whiteHair.position.set(0, 0.172, -0.012);
  whiteHair.scale.set(0.98, 0.88, 1.02);
  addOutlines(whiteHair, outline, 25);
  head.add(whiteHair);

  const whiteBeard = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.098,
      14,
      10,
      0,
      Math.PI * 2,
      Math.PI * 0.5,
      Math.PI * 0.44
    ),
    getStandardMat(hairShade, 0.9)
  );
  whiteBeard.position.set(0, 0.132, 0.014);
  whiteBeard.scale.set(0.95, 1.04, 1.0);
  addOutlines(whiteBeard, outline, 26);
  head.add(whiteBeard);

  head.add(
    createBox([0.076, 0.022, 0.028], hairShade, {
      position: [0, 0.125, 0.094],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.076,
    upperLegColor: bottomShade,
    lowerLegColor: bottomShade,
    bootColor: "#3B2D24",
    upperArmColor: topShade,
    forearmColor: topShade,
    handColor: skinShade,
    upperLegRadiusTop: 0.042,
    upperLegRadiusBot: 0.036,
    lowerLegRadiusTop: 0.034,
    lowerLegRadiusBot: 0.028,
    upperArmRadiusTop: 0.032,
    upperArmRadiusBot: 0.028,
    forearmRadiusTop: 0.026,
    forearmRadiusBot: 0.022,
    handRadius: 0.026,
    roughness: 0.86,
    metalness: 0.04,
    accessory: "none",
    handbagColor: accentShade,
    outline,
  });

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc
  );
}

function buildSpiderManRig(
  design: CharacterDesign,
  includeShadowDisc: boolean
): VisitorRig {
  const { heightScale, buildScale, topShade, bottomShade, accentShade } = design;
  const outline = PALETTE.outlineChar;
  const root = new THREE.Group();
  root.scale.set(buildScale, heightScale, buildScale);

  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 18),
    new THREE.MeshBasicMaterial({ color: "#232629", transparent: true, opacity: 0.13 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.005;
  if (includeShadowDisc) {
    root.add(shadowDisc);
  }

  const torsoHeight = 0.48;
  const torsoWidth = 0.295;
  const torsoDepth = 0.165;
  const shoulderWidth = 0.192;

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.74, 0);
  root.add(pelvis);

  pelvis.add(
    createBox([torsoWidth * 0.9, 0.13, torsoDepth * 0.92], bottomShade, {
      position: [0, 0.02, 0],
      outlineColor: outline,
      roughness: 0.65,
      metalness: 0.08,
      receiveShadow: false,
    })
  );

  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  torso.add(
    createBox([torsoWidth, torsoHeight, torsoDepth], topShade, {
      position: [0, torsoHeight * 0.5, 0],
      outlineColor: outline,
      roughness: 0.65,
      metalness: 0.08,
      receiveShadow: false,
    })
  );

  // Blue side/rib panels
  [-1, 1].forEach((side) => {
    torso.add(
      createBox([0.055, torsoHeight * 0.62, torsoDepth * 0.86], accentShade, {
        position: [side * (torsoWidth * 0.44), torsoHeight * 0.36, 0],
        outlineColor: outline,
        roughness: 0.65,
        metalness: 0.08,
        castShadow: false,
        receiveShadow: false,
      })
    );
  });

  // Subtle web-pattern accents on chest
  torso.add(
    createBox([0.012, torsoHeight * 0.56, 0.012], outline, {
      position: [0, torsoHeight * 0.62, torsoDepth * 0.5 + 0.006],
      outlineColor: null,
      castShadow: false,
      receiveShadow: false,
    })
  );
  torso.add(
    createBox([torsoWidth * 0.72, 0.012, 0.012], outline, {
      position: [0, torsoHeight * 0.72, torsoDepth * 0.5 + 0.006],
      outlineColor: null,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0);
  torso.add(head);

  head.add(
    createCylinder([0.034, 0.038, 0.07, 8], topShade, {
      position: [0, 0.03, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const maskHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.098, 14, 12),
    getStandardMat(topShade, 0.65, 0.08)
  );
  maskHead.position.set(0, 0.145, 0);
  maskHead.scale.set(0.92, 1.08, 0.96);
  maskHead.castShadow = true;
  addOutlines(maskHead, outline, 26);
  head.add(maskHead);

  // White eye lenses
  [-0.035, 0.035].forEach((ex) => {
    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.022, 0.016),
      getStandardMat("#FFFFFF", 0.3, 0.05)
    );
    lens.position.set(ex, 0.152, 0.092);
    lens.rotation.z = ex < 0 ? -0.18 : 0.18;
    addOutlines(lens, outline, 20);
    head.add(lens);
  });

  const limbs = createArticulatedLimbs(pelvis, torso, {
    shoulderWidth,
    torsoHeight,
    hipSpread: 0.074,
    upperLegColor: bottomShade,
    lowerLegColor: topShade,
    bootColor: topShade,
    upperArmColor: topShade,
    forearmColor: topShade,
    handColor: topShade,
    upperLegRadiusTop: 0.041,
    upperLegRadiusBot: 0.035,
    lowerLegRadiusTop: 0.033,
    lowerLegRadiusBot: 0.027,
    upperArmRadiusTop: 0.031,
    upperArmRadiusBot: 0.027,
    forearmRadiusTop: 0.025,
    forearmRadiusBot: 0.021,
    handRadius: 0.025,
    roughness: 0.65,
    metalness: 0.08,
    accessory: "none",
    handbagColor: accentShade,
    outline,
  });

  return finalizeVisitorRig(
    {
      root,
      pelvis,
      torso,
      head,
      ...limbs,
      shadowDisc,
    },
    includeShadowDisc
  );
}

function buildVisitorRig(design: CharacterDesign, includeShadowDisc = true): VisitorRig {
  switch (design.archetype) {
    case "iron_man":
      return buildIronManRig(design, includeShadowDisc);
    case "hulk":
      return buildHulkRig(design, includeShadowDisc);
    case "thor":
      return buildThorRig(design, includeShadowDisc);
    case "narendra_modi":
      return buildNarendraModiRig(design, includeShadowDisc);
    case "spider_man":
      return buildSpiderManRig(design, includeShadowDisc);
    default:
      return buildOrdinaryAndCulturalRig(design, includeShadowDisc);
  }
}

function buildClerkRig(def: CounterDef, variant: number): ClerkRig {
  const outline = PALETTE.outlineChar;
  const jacketShades = [
    PALETTE.sageDeep,
    PALETTE.slateBlueDeep,
    PALETTE.terracottaDeep,
    "#677A8C",
    "#8B7894",
    PALETTE.sageDeep,
  ];
  const jacketShade = jacketShades[variant % jacketShades.length];

  const root = new THREE.Group();
  root.position.set(def.clerk[0], 0, def.clerk[1]);
  root.rotation.y = def.clerkRotY;

  const chair = new THREE.Group();
  chair.position.set(0, 0, -0.22);
  chair.add(createCylinder([0.03, 0.03, 0.44, 8], PALETTE.charcoalDark, { position: [0, 0.22, 0] }));
  chair.add(createBox([0.38, 0.05, 0.38], def.accent, { position: [0, 0.44, 0] }));
  chair.add(createBox([0.36, 0.42, 0.05], def.accent, { position: [0, 0.72, -0.17] }));
  root.add(chair);

  const body = new THREE.Group();
  body.position.set(0, 0.56, -0.12);
  root.add(body);

  body.add(
    createBox([0.31, 0.46, 0.17], jacketShade, {
      position: [0, 0.25, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  body.add(
    createBox([0.1, 0.24, 0.01], PALETTE.pureWhite, {
      position: [0, 0.34, 0.088],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const head = new THREE.Group();
  head.position.set(0, 0.51, 0);
  body.add(head);

  head.add(
    createCylinder([0.034, 0.038, 0.06, 8], "#F2D1B8", {
      position: [0, 0.03, 0],
      outlineColor: null,
      castShadow: false,
      receiveShadow: false,
    })
  );
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 14, 12),
    getStandardMat("#F2D1B8", 0.85)
  );
  skull.position.set(0, 0.14, 0);
  skull.scale.set(0.92, 1.06, 0.96);
  skull.castShadow = true;
  addOutlines(skull, outline, 28);
  head.add(skull);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.099, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    getStandardMat("#2A231F", 0.9)
  );
  hair.position.set(0, 0.175, -0.01);
  hair.scale.set(0.96, 0.85, 1.0);
  addOutlines(hair, outline, 25);
  head.add(hair);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.19, 0.43, 0);
  leftArm.rotation.x = -0.45;
  leftArm.add(
    createCylinder([0.032, 0.028, 0.22, 8], jacketShade, {
      position: [0, -0.11, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );
  const leftForearm = new THREE.Group();
  leftForearm.position.set(0, -0.22, 0);
  leftForearm.rotation.x = -0.65;
  leftForearm.add(
    createCylinder([0.025, 0.022, 0.2, 8], "#F2D1B8", {
      position: [0, -0.1, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );
  leftArm.add(leftForearm);
  body.add(leftArm);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(0.19, 0.43, 0);
  body.add(rightShoulder);

  rightShoulder.add(
    createCylinder([0.032, 0.028, 0.22, 8], jacketShade, {
      position: [0, -0.11, 0],
      outlineColor: outline,
      receiveShadow: false,
    })
  );

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.22, 0);
  rightShoulder.add(rightElbow);

  rightElbow.add(
    createCylinder([0.025, 0.022, 0.2, 8], "#F2D1B8", {
      position: [0, -0.1, 0],
      outlineColor: outline,
      castShadow: false,
      receiveShadow: false,
    })
  );

  const docMesh = createBox([0.18, 0.008, 0.24], "#FFFDF9", {
    position: [0, -0.21, 0.13],
    rotation: [0.15, 0, 0],
    outlineColor: PALETTE.inkBlack,
    receiveShadow: false,
  });
  docMesh.visible = false;
  rightElbow.add(docMesh);

  return { root, head, rightShoulder, rightElbow, docMesh };
}

function buildAmbientPeople(): { group: THREE.Group; people: AmbientPerson[] } {
  const group = new THREE.Group();
  const people: AmbientPerson[] = [];

  const poseSeated = (rig: VisitorRig, armTiltX = -0.55, elbowTiltX = -0.75) => {
    rig.pelvis.position.y = 0.46;
    rig.leftHip.rotation.x = -Math.PI * 0.48;
    rig.rightHip.rotation.x = -Math.PI * 0.48;
    rig.leftKnee.rotation.x = Math.PI * 0.48;
    rig.rightKnee.rotation.x = Math.PI * 0.48;
    rig.leftShoulder.rotation.x = armTiltX;
    rig.rightShoulder.rotation.x = armTiltX;
    rig.leftElbow.rotation.x = elbowTiltX;
    rig.rightElbow.rotation.x = elbowTiltX;
  };

  const adminStaffSpecs: Array<{ pos: [number, number, number]; designIdx: number; phase: number }> = [
    { pos: [11.3, 0.04, -3.85], designIdx: 8, phase: 0.4 },
    { pos: [11.3, 0.04, -1.05], designIdx: 12, phase: 2.1 },
  ];

  adminStaffSpecs.forEach((spec) => {
    const design: CharacterDesign = {
      ...DESIGN_ROSTER[spec.designIdx],
      accessory: "none",
    };
    const rig = buildVisitorRig(design, false);
    rig.root.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    rig.root.rotation.y = Math.PI;
    poseSeated(rig, -0.52, -0.82);
    group.add(rig.root);
    people.push({ rig, posture: "seated_desk", phase: spec.phase, freq: 1.5 });
  });

  const supervisorDesign: CharacterDesign = {
    ...DESIGN_ROSTER[0],
    topShade: PALETTE.lavenderGrey,
    bottomShade: "#3E4247",
    accessory: "folder",
  };
  const supervisorRig = buildVisitorRig(supervisorDesign, true);
  supervisorRig.root.position.set(12.2, 0.04, 1.3);
  supervisorRig.root.rotation.y = -Math.PI * 0.35;
  supervisorRig.rightShoulder.rotation.x = -0.55;
  supervisorRig.rightElbow.rotation.x = -0.68;
  group.add(supervisorRig.root);
  people.push({ rig: supervisorRig, posture: "standing_supervisor", phase: 0.9, freq: 1.25 });

  const receptionistDesign: CharacterDesign = {
    ...DESIGN_ROSTER[2],
    topShade: PALETTE.slateBlueSoft,
    bottomShade: "#F6F1E8",
    accentShade: PALETTE.ochreWarm,
    accessory: "none",
  };
  const receptionistRig = buildVisitorRig(receptionistDesign, true);
  receptionistRig.root.position.set(-8.62, 0.04, -3.5);
  receptionistRig.root.rotation.y = Math.PI * 0.5;
  receptionistRig.leftShoulder.rotation.x = -0.35;
  receptionistRig.rightShoulder.rotation.x = -0.45;
  receptionistRig.leftElbow.rotation.x = -0.55;
  receptionistRig.rightElbow.rotation.x = -0.6;
  group.add(receptionistRig.root);
  people.push({ rig: receptionistRig, posture: "standing_reception", phase: 1.1, freq: 1.3 });

  const kioskVisitorDesign: CharacterDesign = {
    ...DESIGN_ROSTER[4],
    topShade: PALETTE.terracottaSoft,
    bottomShade: "#3E4348",
    accessory: "none",
  };
  const kioskVisitorRig = buildVisitorRig(kioskVisitorDesign, true);
  kioskVisitorRig.root.position.set(-7.68, 0.04, -0.35);
  kioskVisitorRig.root.rotation.y = -Math.PI * 0.72;
  kioskVisitorRig.rightShoulder.rotation.x = -0.72;
  kioskVisitorRig.rightElbow.rotation.x = -0.45;
  kioskVisitorRig.leftShoulder.rotation.x = -0.12;
  kioskVisitorRig.leftElbow.rotation.x = -0.25;
  group.add(kioskVisitorRig.root);
  people.push({ rig: kioskVisitorRig, posture: "standing_kiosk", phase: 0.7, freq: 1.4 });

  const benchPeopleSpecs: Array<{
    pos: [number, number, number];
    rotY: number;
    designIdx: number;
    hasDoc: boolean;
    phase: number;
  }> = [
    { pos: [-5.95, 0.04, 2.22], rotY: Math.PI, designIdx: 0, hasDoc: true, phase: 0.3 },
    { pos: [-5.22, 0.04, 2.22], rotY: Math.PI, designIdx: 2, hasDoc: false, phase: 1.8 },
    { pos: [-2.85, 0.04, 2.22], rotY: Math.PI, designIdx: 6, hasDoc: true, phase: 2.9 },
    { pos: [3.85, 0.0, 6.92], rotY: Math.PI, designIdx: 4, hasDoc: true, phase: 1.2 },
    { pos: [4.55, 0.0, 6.92], rotY: Math.PI, designIdx: 2, hasDoc: false, phase: 2.5 },
    { pos: [11.4, 0.0, 6.92], rotY: Math.PI, designIdx: 6, hasDoc: true, phase: 0.6 },
  ];

  benchPeopleSpecs.forEach((spec) => {
    const design: CharacterDesign = {
      ...DESIGN_ROSTER[spec.designIdx],
      accessory: "none",
    };
    const rig = buildVisitorRig(design, false);
    rig.root.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    rig.root.rotation.y = spec.rotY;
    poseSeated(rig, spec.hasDoc ? -0.45 : -0.22, spec.hasDoc ? -0.78 : -0.45);
    rig.handedDoc.visible = spec.hasDoc;
    group.add(rig.root);
    people.push({ rig, posture: "seated_bench", phase: spec.phase, freq: 1.25 });
  });

  return { group, people };
}

// ============================================================================
// 6. MULTI-BUILDING CUTAWAY CAMPUS ARCHITECTURE BUILDER
// ============================================================================

function buildCampusArchitecture(): {
  root: THREE.Group;
  counterLeds: THREE.Mesh[];
} {
  const root = new THREE.Group();
  const counterLeds: THREE.Mesh[] = [];

  root.add(
    createBox([30.4, 0.46, 21.2], PALETTE.buildingWhite, {
      position: [0, -0.23, 0],
      castShadow: false,
    })
  );
  root.add(
    createBox([29.6, 0.16, 20.4], PALETTE.sagePrimary, {
      position: [0, -0.54, 0],
      castShadow: false,
    })
  );

  const paving = new THREE.Mesh(
    new THREE.PlaneGeometry(30.2, 21.0),
    getStandardMat(PALETTE.surfaceLight, 0.94)
  );
  paving.rotation.x = -Math.PI / 2;
  paving.position.y = 0.002;
  paving.receiveShadow = true;
  root.add(paving);

  root.add(
    createBox([6.2, 0.03, 1.65], PALETTE.pureWhite, {
      position: [-12.2, 0.015, 1.8],
      castShadow: false,
    })
  );
  root.add(
    createBox([1.55, 0.03, 7.6], PALETTE.pureWhite, {
      position: [1.45, 0.015, 0.85],
      castShadow: false,
    })
  );
  root.add(
    createBox([14.4, 0.03, 1.65], PALETTE.pureWhite, {
      position: [8.2, 0.015, 4.55],
      castShadow: false,
    })
  );
  root.add(
    createBox([1.65, 0.03, 8.0], PALETTE.pureWhite, {
      position: [5.4, 0.015, 6.7],
      castShadow: false,
    })
  );
  root.add(
    createBox([1.55, 0.03, 7.6], PALETTE.pureWhite, {
      position: [9.45, 0.015, 0.85],
      castShadow: false,
    })
  );
  root.add(
    createBox([15.0, 0.03, 2.75], PALETTE.pureWhite, {
      position: [-7.7, 0.015, 7.8],
      castShadow: false,
    })
  );

  root.add(createFloorChevron(-12.2, 0.034, 1.8, Math.PI * 0.5, PALETTE.sageDeep));
  root.add(createFloorChevron(-10.4, 0.034, 1.8, Math.PI * 0.5, PALETTE.sageDeep));
  root.add(createFloorChevron(1.45, 0.044, -0.5, 0, PALETTE.terracottaDeep));
  root.add(createFloorChevron(1.45, 0.044, 1.8, 0, PALETTE.terracottaDeep));
  root.add(createFloorChevron(4.5, 0.034, 4.55, Math.PI * 0.5, PALETTE.terracottaDeep));
  root.add(createFloorChevron(12.2, 0.034, 4.55, Math.PI * 0.5, PALETTE.terracottaDeep));
  root.add(createFloorChevron(5.4, 0.034, 6.5, Math.PI, PALETTE.sageDeep));
  root.add(createFloorChevron(9.45, 0.044, -0.5, 0, PALETTE.terracottaDeep));
  root.add(createFloorChevron(9.45, 0.044, 1.8, 0, PALETTE.terracottaDeep));
  root.add(createFloorChevron(-8.5, 0.034, 8.65, -Math.PI * 0.5, PALETTE.terracottaDeep));

  // HALL A
  root.add(
    createBox([11.5, 0.04, 9.6], PALETTE.buildingWhite, {
      position: [-3.45, 0.02, -2.0],
      castShadow: false,
    })
  );
  root.add(
    createBox([5.3, 0.006, 3.0], PALETTE.surfaceSecondary, {
      position: [-3.1, 0.042, 0.15],
      outlineColor: PALETTE.detailGrey,
      castShadow: false,
    })
  );

  root.add(createBox([11.5, 2.9, 0.26], PALETTE.buildingWhite, { position: [-3.45, 1.45, -6.8] }));
  root.add(createBox([11.7, 0.14, 0.34], PALETTE.sagePrimary, { position: [-3.45, 2.95, -6.8] }));

  [-6.2, -3.4, -0.6].forEach((wx) => {
    root.add(createBox([1.8, 0.85, 0.3], PALETTE.slateBlueSoft, { position: [wx, 2.15, -6.78] }));
    root.add(createBox([0.05, 0.85, 0.32], PALETTE.outlineArch, { position: [wx, 2.15, -6.78] }));
  });

  root.add(createBox([0.26, 2.7, 7.8], PALETTE.buildingWhite, { position: [-9.2, 1.35, -2.9] }));
  root.add(createBox([0.26, 2.35, 0.35], PALETTE.buildingWhite, { position: [-9.2, 1.175, 2.75] }));
  root.add(createBox([0.95, 0.22, 2.15], PALETTE.sagePrimary, { position: [-9.45, 2.35, 1.8] }));
  root.add(createBox([0.32, 0.24, 2.0], PALETTE.charcoalDark, { position: [-9.2, 2.55, 1.8] }));

  root.add(createBox([9.75, 0.44, 0.22], PALETTE.buildingWhite, { position: [-4.2, 0.22, 2.8] }));
  root.add(createBox([9.79, 0.06, 0.26], PALETTE.surfaceMid, { position: [-4.2, 0.46, 2.8] }));

  root.add(createBox([0.22, 1.1, 9.7], PALETTE.buildingWhite, { position: [2.3, 0.55, -2.0] }));
  root.add(createBox([0.2, 2.2, 0.24], PALETTE.buildingWhite, { position: [0.68, 1.1, 2.8] }));
  root.add(createBox([0.22, 2.2, 0.26], PALETTE.buildingWhite, { position: [2.3, 1.1, 2.8] }));
  root.add(createBox([1.85, 0.22, 0.34], PALETTE.terracottaSoft, { position: [1.49, 2.28, 2.8] }));

  root.add(createBox([0.14, 1.45, 3.4], PALETTE.surfaceSecondary, { position: [0.76, 0.725, -5.1] }));

  HALL_A_QUEUE_SLOTS.forEach((slot, idx) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 24),
      new THREE.MeshBasicMaterial({
        color: idx === 0 ? PALETTE.sageDeep : PALETTE.terracottaSoft,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(slot[0], 0.048, slot[1]);
    root.add(ring);
  });

  [
    [-5.0, -0.48],
    [-2.9, -0.48],
    [-0.8, -0.48],
  ].forEach(([sx, sz]) => {
    root.add(createCylinder([0.11, 0.12, 0.04, 14], PALETTE.charcoalDark, { position: [sx, 0.06, sz] }));
    root.add(createCylinder([0.022, 0.022, 0.8, 10], PALETTE.charcoalDark, { position: [sx, 0.46, sz] }));
  });
  root.add(createBox([4.2, 0.05, 0.024], PALETTE.terracottaSoft, { position: [-2.9, 0.78, -0.48] }));

  [-5.6, -2.8].forEach((bx) => {
    const bench = new THREE.Group();
    bench.position.set(bx, 0.04, 2.25);
    bench.add(createBox([1.65, 0.06, 0.48], PALETTE.ochreWarm, { position: [0, 0.26, 0] }));
    bench.add(createBox([0.08, 0.26, 0.42], PALETTE.charcoalDark, { position: [-0.68, 0.13, 0] }));
    bench.add(createBox([0.08, 0.26, 0.42], PALETTE.charcoalDark, { position: [0.68, 0.13, 0] }));
    bench.add(createBox([1.65, 0.24, 0.05], PALETTE.ochreWarm, { position: [0, 0.48, 0.21] }));
    root.add(bench);
  });

  const kiosk = new THREE.Group();
  kiosk.position.set(-8.2, 0.04, -0.55);
  kiosk.rotation.y = 0.55;
  kiosk.add(createBox([0.48, 0.06, 0.48], PALETTE.charcoalDark, { position: [0, 0.03, 0] }));
  kiosk.add(createBox([0.14, 1.24, 0.14], PALETTE.surfaceSecondary, { position: [0, 0.65, 0] }));
  kiosk.add(
    createBox([0.42, 0.34, 0.06], PALETTE.charcoalDark, {
      position: [0, 1.24, 0.04],
      rotation: [-0.35, 0, 0],
    })
  );
  kiosk.add(
    createBox([0.36, 0.28, 0.008], PALETTE.sagePrimary, {
      position: [0, 1.24, 0.072],
      rotation: [-0.35, 0, 0],
    })
  );
  root.add(kiosk);

  const reception = new THREE.Group();
  reception.position.set(-8.0, 0.04, -3.5);
  reception.add(createBox([0.75, 0.92, 1.8], PALETTE.slateBlueSoft, { position: [0, 0.46, 0] }));
  reception.add(createBox([0.82, 0.05, 1.88], PALETTE.pureWhite, { position: [0.04, 0.94, 0] }));
  root.add(reception);

  // HALL B
  root.add(
    createBox([9.2, 0.04, 9.6], PALETTE.buildingWhite, {
      position: [8.8, 0.02, -2.0],
      castShadow: false,
    })
  );
  root.add(createBox([9.2, 2.8, 0.26], PALETTE.buildingWhite, { position: [8.8, 1.4, -6.8] }));
  root.add(createBox([9.4, 0.14, 0.34], PALETTE.slateBlueSoft, { position: [8.8, 2.85, -6.8] }));
  root.add(createBox([0.24, 1.6, 9.6], PALETTE.buildingWhite, { position: [13.4, 0.8, -2.0] }));
  root.add(createBox([0.22, 1.1, 9.6], PALETTE.buildingWhite, { position: [4.2, 0.55, -2.0] }));

  root.add(createBox([0.4, 0.55, 0.22], PALETTE.buildingWhite, { position: [4.4, 0.275, 2.8] }));
  root.add(createBox([2.45, 0.55, 0.22], PALETTE.buildingWhite, { position: [7.425, 0.275, 2.8] }));
  root.add(createBox([3.15, 0.55, 0.22], PALETTE.buildingWhite, { position: [11.825, 0.275, 2.8] }));

  root.add(createBox([1.75, 0.2, 0.32], PALETTE.slateBlueSoft, { position: [5.4, 2.25, 2.8] }));
  root.add(createBox([1.75, 0.2, 0.32], PALETTE.ochreWarm, { position: [9.45, 2.25, 2.8] }));

  HALL_B_QUEUE_SLOTS.forEach((slot, idx) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 24),
      new THREE.MeshBasicMaterial({
        color: idx === 0 ? PALETTE.slateBlueDeep : PALETTE.ochreWarm,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(slot[0], 0.048, slot[1]);
    root.add(ring);
  });

  root.add(createBox([0.14, 1.35, 3.4], PALETTE.surfaceSecondary, { position: [10.25, 0.675, -5.1] }));

  [-4.4, -1.6].forEach((dz, dIdx) => {
    const desk = new THREE.Group();
    desk.position.set(11.4, 0.04, dz);
    desk.add(createBox([1.65, 0.05, 0.76], PALETTE.surfaceSecondary, { position: [0, 0.42, 0] }));
    desk.add(createBox([0.06, 0.42, 0.68], PALETTE.charcoalDark, { position: [-0.74, 0.21, 0] }));
    desk.add(createBox([0.06, 0.42, 0.68], PALETTE.charcoalDark, { position: [0.74, 0.21, 0] }));
    desk.add(createBox([0.42, 0.26, 0.03], PALETTE.charcoalDark, { position: [-0.22, 0.58, -0.12] }));
    desk.add(createBox([0.38, 0.22, 0.006], PALETTE.slateBlueSoft, { position: [-0.22, 0.58, -0.102] }));
    desk.add(createBox([0.38, 0.24, 0.03], PALETTE.charcoalDark, { position: [0.24, 0.57, -0.1] }));
    desk.add(createBox([0.34, 0.2, 0.006], PALETTE.sagePrimary, { position: [0.24, 0.57, -0.082] }));
    const chairCol = dIdx === 0 ? PALETTE.sagePrimary : PALETTE.terracottaSoft;
    desk.add(createBox([0.38, 0.05, 0.38], chairCol, { position: [-0.1, 0.28, 0.52] }));
    desk.add(createBox([0.36, 0.4, 0.05], chairCol, { position: [-0.1, 0.52, 0.69] }));
    root.add(desk);
  });

  const bookColors = [PALETTE.sagePrimary, PALETTE.terracottaSoft, PALETTE.ochreWarm, PALETTE.slateBlueSoft];
  const shelf = new THREE.Group();
  shelf.position.set(11.7, 0.04, 1.9);
  shelf.add(createBox([2.1, 1.85, 0.45], PALETTE.surfaceSecondary, { position: [0, 0.925, 0] }));
  [0.42, 0.9, 1.38].forEach((sy, bIdx) => {
    shelf.add(
      createBox([1.45, 0.28, 0.34], bookColors[bIdx % bookColors.length], {
        position: [-0.15 + bIdx * 0.14, sy, 0.04],
      })
    );
  });
  root.add(shelf);

  // COUNTERS FOR HALL A & HALL B
  ALL_COUNTERS.filter((c) => c.zone !== "BOOTH_C").forEach((c) => {
    const cg = new THREE.Group();
    cg.position.set(c.visitor[0], 0, -4.6);

    cg.add(createBox([1.8, 0.96, 0.72], PALETTE.pureWhite, { position: [0, 0.48, 0] }));
    cg.add(createBox([1.74, 0.14, 0.64], c.accent, { position: [0, 0.07, 0.02] }));
    cg.add(createBox([1.9, 0.06, 0.82], PALETTE.surfaceSecondary, { position: [0, 0.98, 0.03] }));

    cg.add(
      createBox([1.7, 0.52, 0.03], "#FFFFFF", {
        position: [0, 1.38, 0.14],
        transparent: true,
        opacity: 0.35,
      })
    );
    cg.add(createBox([0.05, 0.64, 0.05], PALETTE.charcoalDark, { position: [-0.82, 1.32, 0.14] }));
    cg.add(createBox([0.05, 0.64, 0.05], PALETTE.charcoalDark, { position: [0.82, 1.32, 0.14] }));
    cg.add(createBox([0.62, 0.2, 0.05], c.accent, { position: [0, 1.72, 0.14] }));

    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.07, 0.07),
      new THREE.MeshStandardMaterial({
        color: PALETTE.sageDeep,
        roughness: 0.4,
      })
    );
    led.position.set(0, 1.88, 0.14);
    addOutlines(led, PALETTE.outlineArch, 20);
    cg.add(led);
    counterLeds.push(led);

    const mon = new THREE.Group();
    mon.position.set(-0.45, 1.01, -0.12);
    mon.rotation.y = 0.25;
    mon.add(createBox([0.14, 0.06, 0.12], PALETTE.charcoalDark, { position: [0, 0.03, 0] }));
    mon.add(createBox([0.42, 0.28, 0.03], PALETTE.charcoalDark, { position: [0, 0.2, 0] }));
    mon.add(createBox([0.38, 0.24, 0.005], PALETTE.slateBlueSoft, { position: [0, 0.2, 0.018] }));
    cg.add(mon);

    cg.add(createBox([0.24, 0.04, 0.3], PALETTE.ochreWarm, { position: [0.42, 1.03, -0.08] }));
    root.add(cg);
  });

  // BOOTH C
  const booth = new THREE.Group();
  booth.position.set(-0.6, 0, 5.8);
  booth.add(createBox([2.4, 0.06, 2.2], PALETTE.surfaceSecondary, { position: [0, 0.03, 0] }));
  booth.add(createBox([0.18, 1.1, 2.2], PALETTE.buildingWhite, { position: [-1.1, 0.55, 0] }));
  booth.add(createBox([0.18, 1.1, 2.2], PALETTE.buildingWhite, { position: [1.1, 0.55, 0] }));
  booth.add(createBox([2.4, 1.1, 0.18], PALETTE.buildingWhite, { position: [0, 0.55, -1.0] }));
  booth.add(createBox([2.2, 0.98, 0.52], PALETTE.pureWhite, { position: [0, 0.49, 0.85] }));
  booth.add(createBox([2.3, 0.06, 0.6], PALETTE.sagePrimary, { position: [0, 0.99, 0.85] }));

  [
    [-1.08, -0.98],
    [-1.08, 0.98],
    [1.08, -0.98],
    [1.08, 0.98],
  ].forEach(([cx, cz]) => {
    booth.add(createBox([0.12, 2.3, 0.12], PALETTE.charcoalDark, { position: [cx, 1.15, cz] }));
  });
  booth.add(createBox([2.7, 0.16, 2.5], PALETTE.sagePrimary, { position: [0, 2.35, 0] }));
  booth.add(createBox([2.3, 0.14, 2.1], PALETTE.pureWhite, { position: [0, 2.5, 0] }));

  const boothLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.08, 0.08),
    new THREE.MeshStandardMaterial({
      color: PALETTE.sageDeep,
      roughness: 0.4,
    })
  );
  boothLed.position.set(0, 2.62, 0.95);
  addOutlines(boothLed, PALETTE.outlineArch, 20);
  booth.add(boothLed);
  counterLeds.push(boothLed);

  root.add(booth);

  BOOTH_C_QUEUE_SLOTS.forEach((slot, idx) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.14, 0.19, 24),
      new THREE.MeshBasicMaterial({
        color: idx === 0 ? PALETTE.sageDeep : PALETTE.terracottaSoft,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(slot[0], 0.036, slot[1]);
    root.add(ring);
  });

  [4.2, 11.4].forEach((bx) => {
    const bench = new THREE.Group();
    bench.position.set(bx, 0, 6.95);
    bench.add(createBox([1.65, 0.06, 0.48], PALETTE.ochreWarm, { position: [0, 0.26, 0] }));
    bench.add(createBox([0.08, 0.26, 0.42], PALETTE.charcoalDark, { position: [-0.68, 0.13, 0] }));
    bench.add(createBox([0.08, 0.26, 0.42], PALETTE.charcoalDark, { position: [0.68, 0.13, 0] }));
    bench.add(createBox([1.65, 0.24, 0.05], PALETTE.ochreWarm, { position: [0, 0.48, 0.21] }));
    root.add(bench);
  });

  [
    [-8.4, 0.04, -5.8, 0.45],
    [-12.2, 0.0, 0.2, 0.65],
    [-12.2, 0.0, 3.6, 0.58],
    [3.2, 0.0, -5.5, 0.65],
    [3.2, 0.0, -0.5, 0.62],
    [14.0, 0.0, 2.2, 0.62],
    [-8.2, 0.0, 5.2, 0.55],
    [7.8, 0.0, 6.9, 0.55],
  ].forEach(([px, py, pz, scale]) => {
    const planter = new THREE.Group();
    planter.position.set(px, py, pz);
    planter.scale.set(scale, scale, scale);
    planter.add(createCylinder([0.34, 0.26, 0.56, 10], PALETTE.terracottaSoft, { position: [0, 0.28, 0] }));

    const shrub1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42, 0),
      getStandardMat(PALETTE.sagePrimary, 0.9)
    );
    shrub1.position.set(0, 0.72, 0);
    shrub1.castShadow = true;
    addOutlines(shrub1, PALETTE.outlineArch, 18);
    planter.add(shrub1);

    const shrub2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.26, 0),
      getStandardMat(PALETTE.sageDeep, 0.9)
    );
    shrub2.position.set(0.18, 0.96, 0.1);
    shrub2.castShadow = true;
    addOutlines(shrub2, PALETTE.outlineArch, 18);
    planter.add(shrub2);

    root.add(planter);
  });

  [
    [-10.4, 0.4, PALETTE.sagePrimary],
    [3.1, 2.5, PALETTE.slateBlueSoft],
    [1.8, 5.5, PALETTE.terracottaSoft],
  ].forEach(([px, pz, badgeCol]) => {
    const pylon = new THREE.Group();
    pylon.position.set(px as number, 0, pz as number);
    pylon.add(createBox([0.16, 1.9, 0.58], PALETTE.charcoalDark, { position: [0, 0.95, 0] }));
    pylon.add(createBox([0.18, 0.38, 0.5], badgeCol as string, { position: [0, 1.55, 0] }));
    root.add(pylon);
  });

  return { root, counterLeds };
}

// ============================================================================
// 7. KINEMATICS, ANIMATION & ROTATION-AWARE CAMERA FITTING HELPERS
// ============================================================================

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function updateVisitorRigPose(v: VisitorEntity, elapsed: number, dt: number): void {
  const { rig, design } = v;
  rig.root.position.set(v.x, 0, v.z);
  rig.root.rotation.y = v.rotY;

  const rawVis = Math.max(0, Math.min(1, v.spawnProgress * v.despawnProgress));
  const easedVis = smoothstep(rawVis);
  const scaleFactor = 0.72 + 0.28 * easedVis;

  rig.root.scale.set(
    design.buildScale * scaleFactor,
    design.heightScale * scaleFactor,
    design.buildScale * scaleFactor
  );
  rig.root.visible = easedVis > 0.01;

  for (let m = 0; m < rig.fadeMaterials.length; m++) {
    rig.fadeMaterials[m].opacity = easedVis;
  }
  const shadowMat = rig.shadowDisc.material as THREE.MeshBasicMaterial;
  shadowMat.opacity = 0.13 * easedVis;

  const isMoving = v.currentSpeed > 0.08;
  const t = elapsed * design.idleFreq + design.idlePhase;

  if (isMoving) {
    const cycle = v.walkCycle;
    const stride = Math.sin(cycle);
    const oppStride = Math.sin(cycle + Math.PI);

    rig.pelvis.position.y = 0.74 + Math.abs(Math.cos(cycle)) * 0.032;
    rig.pelvis.rotation.z = stride * 0.035;

    rig.torso.rotation.x = 0.05;
    rig.torso.rotation.y = -stride * 0.06;

    rig.leftHip.rotation.x = stride * 0.52;
    rig.rightHip.rotation.x = oppStride * 0.52;
    rig.leftKnee.rotation.x = Math.max(0, -stride) * 0.68;
    rig.rightKnee.rotation.x = Math.max(0, -oppStride) * 0.68;

    const leftAmp =
      design.accessory === "briefcase" ||
      design.accessory === "handbag" ||
      rig.preserveLeftArmProp
        ? 0.12
        : 0.42;
    const rightAmp =
      v.hasDocument || design.accessory === "folder" || rig.preserveRightArmProp
        ? 0.12
        : 0.42;

    rig.leftShoulder.rotation.x = oppStride * leftAmp;
    rig.rightShoulder.rotation.x = rig.preserveRightArmProp
      ? -0.28 + stride * 0.08
      : v.hasDocument
        ? -0.45 + stride * 0.08
        : stride * rightAmp;

    rig.leftElbow.rotation.x =
      design.accessory === "briefcase" ? -0.15 : -0.22 - Math.max(0, oppStride) * 0.2;
    rig.rightElbow.rotation.x = rig.preserveRightArmProp
      ? -0.45 + Math.max(0, stride) * 0.1
      : v.hasDocument
        ? -0.65
        : -0.22 - Math.max(0, stride) * 0.2;

    if (rig.briefcase) {
      rig.briefcase.rotation.x = oppStride * 0.12;
    }

    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, 0, dt * 6);
    rig.head.rotation.x = 0.03;
  } else {
    const breathe = Math.sin(t) * 0.012;
    const weightShift = Math.sin(t * 0.5) * 0.025;

    rig.pelvis.position.y = 0.74 + breathe * 0.4;
    rig.pelvis.rotation.z = weightShift;

    rig.torso.rotation.x = breathe;
    rig.torso.rotation.y = Math.sin(t * 0.4) * 0.04;

    rig.leftHip.rotation.x = THREE.MathUtils.lerp(rig.leftHip.rotation.x, 0, dt * 8);
    rig.rightHip.rotation.x = THREE.MathUtils.lerp(rig.rightHip.rotation.x, 0, dt * 8);
    rig.leftKnee.rotation.x = THREE.MathUtils.lerp(rig.leftKnee.rotation.x, 0, dt * 8);
    rig.rightKnee.rotation.x = THREE.MathUtils.lerp(rig.rightKnee.rotation.x, 0, dt * 8);

    if (rig.preserveRightArmProp) {
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
        rig.rightShoulder.rotation.x,
        -0.32 + Math.sin(t * 0.6) * 0.03,
        dt * 6
      );
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
        rig.rightElbow.rotation.x,
        -0.48,
        dt * 6
      );
    } else if (v.phase === "AT_COUNTER") {
      const reach = v.counterTimer > v.counterDuration * 0.45 ? 1 : 0.25;
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
        rig.rightShoulder.rotation.x,
        -0.68 * reach,
        dt * 6
      );
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
        rig.rightElbow.rotation.x,
        -0.55 * reach,
        dt * 6
      );
    } else {
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
        rig.rightShoulder.rotation.x,
        v.hasDocument ? -0.45 : -Math.sin(t * 0.7) * 0.03,
        dt * 6
      );
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
        rig.rightElbow.rotation.x,
        v.hasDocument ? -0.65 : -0.16,
        dt * 6
      );
    }

    rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(
      rig.leftShoulder.rotation.x,
      Math.sin(t * 0.7) * 0.03,
      dt * 6
    );
    rig.leftElbow.rotation.x = THREE.MathUtils.lerp(rig.leftElbow.rotation.x, -0.14, dt * 6);

    const glance = v.phase === "IN_QUEUE" ? Math.max(0, Math.sin(t * 0.45)) * 0.28 : 0;
    rig.head.rotation.y = THREE.MathUtils.lerp(rig.head.rotation.y, glance, dt * 3);
    rig.head.rotation.x = Math.sin(t * 0.6) * 0.03;
  }

  rig.handedDoc.visible = v.hasDocument;
}

function updateAmbientPeople(people: AmbientPerson[], elapsed: number): void {
  for (const p of people) {
    const t = elapsed * p.freq + p.phase;
    const { rig, posture } = p;

    if (posture === "seated_desk") {
      rig.torso.rotation.x = 0.08 + Math.sin(t) * 0.015;
      rig.head.rotation.y = Math.sin(t * 0.45) * 0.14;
      rig.head.rotation.x = 0.08 + Math.cos(t * 0.7) * 0.03;
      rig.leftElbow.rotation.x = -0.82 + Math.sin(t * 4.2) * 0.06;
      rig.rightElbow.rotation.x = -0.82 + Math.cos(t * 4.2) * 0.06;
    } else if (posture === "seated_bench") {
      rig.torso.rotation.x = Math.sin(t) * 0.018;
      rig.head.rotation.y = Math.sin(t * 0.4) * 0.24;
      rig.head.rotation.x = Math.sin(t * 0.6) * 0.04;
    } else if (posture === "standing_reception") {
      rig.pelvis.rotation.z = Math.sin(t * 0.5) * 0.02;
      rig.head.rotation.y = Math.sin(t * 0.55) * 0.25;
      rig.rightElbow.rotation.x = -0.6 + Math.sin(t * 1.4) * 0.08;
    } else if (posture === "standing_kiosk") {
      rig.pelvis.rotation.z = Math.sin(t * 0.5) * 0.018;
      rig.head.rotation.x = 0.12 + Math.sin(t * 0.8) * 0.03;
      rig.rightShoulder.rotation.x = -0.72 + Math.sin(t * 1.6) * 0.05;
    } else if (posture === "standing_supervisor") {
      rig.pelvis.rotation.z = Math.sin(t * 0.45) * 0.016;
      rig.head.rotation.y = Math.sin(t * 0.5) * 0.22;
      rig.head.rotation.x = 0.08 + Math.cos(t * 0.7) * 0.04;
    }
  }
}

function computeRotationSafeFrustumHalf(
  scene: THREE.Scene,
  target: THREE.Vector3,
  radius: number,
  polarAngle: number,
  minAzimuth: number,
  maxAzimuth: number,
  aspect: number
): number {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);

  const boundaryPoints: Array<[number, number, number]> = [
    [HALL_A_SPAWN[0], 1.2, HALL_A_SPAWN[1]],
    [HALL_B_SPAWN[0], 1.2, HALL_B_SPAWN[1]],
    [BOOTH_C_SPAWN[0], 1.2, BOOTH_C_SPAWN[1]],
    [HALL_A_DESPAWN[0], 1.2, HALL_A_DESPAWN[1]],
    [BOOTH_C_DESPAWN[0], 1.2, BOOTH_C_DESPAWN[1]],
  ];
  for (const [bx, by, bz] of boundaryPoints) {
    box.expandByPoint(new THREE.Vector3(bx, by, bz));
  }

  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];

  const sampleAzimuths = [
    minAzimuth,
    (minAzimuth + maxAzimuth) * 0.5,
    maxAzimuth,
  ];

  const probeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 240);
  const upVec = new THREE.Vector3(0, 1, 0);
  const sinPhi = Math.sin(polarAngle);
  const cosPhi = Math.cos(polarAngle);

  let maxHalfY = 10;
  let maxHalfX = 10 * Math.max(aspect, 0.5);

  for (const az of sampleAzimuths) {
    const camPos = new THREE.Vector3(
      target.x + radius * sinPhi * Math.sin(az),
      target.y + radius * cosPhi,
      target.z + radius * sinPhi * Math.cos(az)
    );
    probeCam.position.copy(camPos);
    probeCam.up.copy(upVec);
    probeCam.lookAt(target);
    probeCam.updateMatrixWorld(true);
    probeCam.matrixWorldInverse.copy(probeCam.matrixWorld).invert();

    for (const c of corners) {
      const viewPt = c.clone().applyMatrix4(probeCam.matrixWorldInverse);
      maxHalfX = Math.max(maxHalfX, Math.abs(viewPt.x));
      maxHalfY = Math.max(maxHalfY, Math.abs(viewPt.y));
    }
  }

  const safeAspect = Math.max(aspect, 0.52);
  const margin = 1.12;
  return (Math.max(maxHalfY, maxHalfX / safeAspect) * margin) / DIORAMA_SCALE_BOOST;
}

// ============================================================================
// 8. REUSABLE <SmartQCampusDiorama /> THREE.JS COMPONENT
// ============================================================================

const FIXED_VISITOR_LOAD = 16;
const FIXED_ANIMATION_SPEED = 0.8;

export const SmartQCampusDiorama: React.FC<{
  className?: string;
  onStatsUpdate?: (stats: QueueStats) => void;
}> = ({ className = "", onStatsUpdate }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const statsCbRef = useRef(onStatsUpdate);
  statsCbRef.current = onStatsUpdate;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const isMobileViewport = window.innerWidth < 768;

    const preventGesture = (e: Event) => e.preventDefault();
    container.addEventListener("gesturestart", preventGesture);
    container.addEventListener("gesturechange", preventGesture);

    const scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);

    const minAzimuth = -Math.PI * 0.45;
    const maxAzimuth = Math.PI * 0.12;
    const polarAngle = Math.atan2(Math.hypot(-21.0, 22.5), 19.5);
    const orbitRadius = Math.hypot(-21.0, 19.5, 22.5);
    const defaultTarget = new THREE.Vector3(-0.2, 0.35, 0.55);
    const defaultCamPos = new THREE.Vector3(
      defaultTarget.x + orbitRadius * Math.sin(polarAngle) * Math.sin(-Math.PI * 0.24),
      defaultTarget.y + orbitRadius * Math.cos(polarAngle),
      defaultTarget.z + orbitRadius * Math.sin(polarAngle) * Math.cos(-Math.PI * 0.24)
    );

    const initialHalf = computeRotationSafeFrustumHalf(
      scene,
      defaultTarget,
      orbitRadius,
      polarAngle,
      minAzimuth,
      maxAzimuth,
      aspect
    );

    const camera = new THREE.OrthographicCamera(
      -initialHalf * aspect,
      initialHalf * aspect,
      initialHalf,
      -initialHalf,
      0.1,
      240
    );
    camera.position.copy(defaultCamPos);
    camera.lookAt(defaultTarget);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    const maxPixelRatio = isMobileViewport ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = false;
    controls.minZoom = 1;
    controls.maxZoom = 1;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.38;
    controls.minAzimuthAngle = minAzimuth;
    controls.maxAzimuthAngle = maxAzimuth;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.update();

    const ambientLight = new THREE.AmbientLight("#FAF8F5", 0.9);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight("#FAF8F5", "#EAE4DA", 0.45);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight("#FAF8F5", 0.95);
    dirLight.position.set(-14, 26, 16);
    dirLight.castShadow = true;
    const shadowMapDim = isMobileViewport ? 1024 : 2048;
    dirLight.shadow.mapSize.width = shadowMapDim;
    dirLight.shadow.mapSize.height = shadowMapDim;
    dirLight.shadow.camera.left = -20;
    dirLight.shadow.camera.right = 20;
    dirLight.shadow.camera.top = 20;
    dirLight.shadow.camera.bottom = -20;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 65;
    dirLight.shadow.bias = -0.0004;
    scene.add(dirLight);

    const plinthShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(31.2, 22.0),
      new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.14 })
    );
    plinthShadow.rotation.x = -Math.PI / 2;
    plinthShadow.position.set(0.35, -0.62, 0.35);
    scene.add(plinthShadow);

    const { root: archRoot, counterLeds } = buildCampusArchitecture();
    scene.add(archRoot);

    const { group: ambientPeopleGroup, people: ambientPeople } = buildAmbientPeople();
    scene.add(ambientPeopleGroup);

    const counters: CounterState[] = ALL_COUNTERS.map((def, idx) => {
      const clerkRig = buildClerkRig(def, idx);
      scene.add(clerkRig.root);
      return {
        index: idx,
        zone: def.zone,
        occupiedByUid: null,
        posX: def.visitor[0],
        posZ: def.visitor[1],
        facingRotY: def.facingRotY,
        clerkArmExtend: 0,
        clerkHeadTurn: 0,
        hasDocReady: false,
        clerkRig,
        statusLed: counterLeds[idx],
      };
    });

    const MAX_POOL = 22;
    const visitorPool: VisitorEntity[] = [];
    let nextUid = 100;
    let designCursor = 0;
    let spawnCooldown = 0.4;
    let totalServed = 65;
    let statsTimer = 0;
    let zoneSpawnRoundRobin = 0;

    const getQueueSlotsForZone = (zone: ZoneId): Array<[number, number]> => {
      if (zone === "HALL_A") return HALL_A_QUEUE_SLOTS;
      if (zone === "PAVILION_B") return HALL_B_QUEUE_SLOTS;
      return BOOTH_C_QUEUE_SLOTS;
    };

    const createVisitorEntity = (
      zone: ZoneId,
      phase: VisitorPhase,
      x: number,
      z: number,
      rotY: number,
      waypoints: Array<[number, number]>,
      overrides: Partial<VisitorEntity> = {},
      explicitDesign?: CharacterDesign
    ): VisitorEntity => {
      const design =
        explicitDesign ?? DESIGN_ROSTER[designCursor++ % DESIGN_ROSTER.length];
      const uid = nextUid++;
      const rig = buildVisitorRig(design);
      const initialSpawnProgress = overrides.spawnProgress ?? 1;
      const initialDespawnProgress = overrides.despawnProgress ?? 1;
      rig.root.position.set(x, 0, z);
      rig.root.rotation.y = rotY;
      scene.add(rig.root);

      const entity: VisitorEntity = {
        uid,
        zone,
        design,
        rig,
        phase,
        x,
        z,
        rotY,
        targetX: x,
        targetZ: z,
        queueIndex: -1,
        assignedCounter: -1,
        moveDelay: 0,
        counterTimer: 0,
        counterDuration: 4.6 + ((uid * 7) % 10) * 0.22,
        hasDocument: false,
        walkCycle: uid * 0.9,
        currentSpeed: 0,
        spawnProgress: initialSpawnProgress,
        despawnProgress: initialDespawnProgress,
        waypoints,
        ...overrides,
      };
      updateVisitorRigPose(entity, 0, 0.016);
      return entity;
    };

    // Seed Hall A queue including Spider-Man near the queue/counter flow
    for (let q = 0; q < 5; q++) {
      const [qx, qz] = HALL_A_QUEUE_SLOTS[q];
      const nextPt = q === 0 ? ALL_COUNTERS[2].visitor : HALL_A_QUEUE_SLOTS[q - 1];
      const facing = Math.atan2(nextPt[0] - qx, nextPt[1] - qz);
      const customDesign =
        q === 0
          ? SPECIAL_DESIGNS.iron_man
          : q === 1
            ? SPECIAL_DESIGNS.punjabi_man
            : q === 2
              ? SPECIAL_DESIGNS.spider_man
              : q === 3
                ? SPECIAL_DESIGNS.hulk
                : q === 4
                  ? SPECIAL_DESIGNS.muslim_woman
                  : undefined;
      visitorPool.push(
        createVisitorEntity(
          "HALL_A",
          "IN_QUEUE",
          qx,
          qz,
          facing,
          [],
          { queueIndex: q },
          customDesign
        )
      );
    }

    // Seed Pavilion B queue including Narendra Modi
    for (let q = 0; q < HALL_B_QUEUE_SLOTS.length; q++) {
      const [qx, qz] = HALL_B_QUEUE_SLOTS[q];
      const nextPt = q === 0 ? ALL_COUNTERS[4].visitor : HALL_B_QUEUE_SLOTS[q - 1];
      const facing = Math.atan2(nextPt[0] - qx, nextPt[1] - qz);
      const customDesign =
        q === 1
          ? SPECIAL_DESIGNS.muslim_man
          : q === 2
            ? SPECIAL_DESIGNS.thor
            : q === 3
              ? SPECIAL_DESIGNS.narendra_modi
              : undefined;
      visitorPool.push(
        createVisitorEntity(
          "PAVILION_B",
          "IN_QUEUE",
          qx,
          qz,
          facing,
          [],
          { queueIndex: q },
          customDesign
        )
      );
    }

    for (let q = 0; q < 2; q++) {
      const [qx, qz] = BOOTH_C_QUEUE_SLOTS[q];
      const nextPt = q === 0 ? ALL_COUNTERS[5].visitor : BOOTH_C_QUEUE_SLOTS[q - 1];
      const facing = Math.atan2(nextPt[0] - qx, nextPt[1] - qz);
      visitorPool.push(
        createVisitorEntity("BOOTH_C", "IN_QUEUE", qx, qz, facing, [], { queueIndex: q })
      );
    }

    visitorPool.push(
      createVisitorEntity(
        "HALL_A",
        "ENTERING",
        -11.2,
        1.8,
        Math.PI * 0.5,
        [HALL_A_ENTRANCE_DOOR, HALL_A_ENTRY_TURN, HALL_A_QUEUE_ENTRY],
        { currentSpeed: 1.8, spawnProgress: 1 }
      )
    );

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const asp = w / Math.max(h, 1);
      const half = computeRotationSafeFrustumHalf(
        scene,
        defaultTarget,
        orbitRadius,
        polarAngle,
        minAzimuth,
        maxAzimuth,
        asp
      );
      camera.left = -half * asp;
      camera.right = half * asp;
      camera.top = half;
      camera.bottom = -half;
      camera.zoom = 1;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => handleResize())
        : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    }
    window.addEventListener("resize", handleResize);

    const isBlockedAhead = (self: VisitorEntity, stepX: number, stepZ: number): boolean => {
      for (const other of visitorPool) {
        if (other.uid === self.uid) continue;
        if (other.phase === "IN_QUEUE" || other.phase === "AT_COUNTER") continue;
        if (self.phase === "EXITING" && other.phase !== "EXITING") continue;

        const dNow = Math.hypot(other.x - self.x, other.z - self.z);
        const dNext = Math.hypot(other.x - stepX, other.z - stepZ);
        if (dNext < 0.68 && dNext < dNow) {
          return true;
        }
      }
      return false;
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedSim = 0;
    const speedFactor = prefersReducedMotion ? 0.35 : FIXED_ANIMATION_SPEED;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const rawDelta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const dt = rawDelta * speedFactor;
      elapsedSim += dt;

      updateAmbientPeople(ambientPeople, elapsedSim);

      const zones: ZoneId[] = ["HALL_A", "PAVILION_B", "BOOTH_C"];
      for (const zone of zones) {
        const slots = getQueueSlotsForZone(zone);
        const zoneQueued = visitorPool
          .filter((v) => v.zone === zone && v.phase === "IN_QUEUE")
          .sort((a, b) => a.queueIndex - b.queueIndex);

        zoneQueued.forEach((v, idx) => {
          if (v.queueIndex !== idx) {
            v.queueIndex = idx;
            v.moveDelay = idx * 0.16;
          }
          const [sx, sz] = slots[Math.min(idx, slots.length - 1)];
          v.targetX = sx;
          v.targetZ = sz;
        });

        const frontVisitor = zoneQueued[0];
        if (frontVisitor) {
          const distToSlot0 = Math.hypot(
            frontVisitor.x - slots[0][0],
            frontVisitor.z - slots[0][1]
          );
          if (distToSlot0 < 0.25) {
            const openCounter = counters.find(
              (c) => c.zone === zone && c.occupiedByUid === null
            );
            if (openCounter) {
              openCounter.occupiedByUid = frontVisitor.uid;
              frontVisitor.phase = "MOVING_TO_COUNTER";
              frontVisitor.assignedCounter = openCounter.index;
              frontVisitor.queueIndex = -1;
              frontVisitor.waypoints = [[openCounter.posX, openCounter.posZ]];
            }
          }
        }
      }

      const activeNonExiting = visitorPool.filter((v) => v.phase !== "EXITING").length;
      spawnCooldown -= dt;
      if (
        activeNonExiting < FIXED_VISITOR_LOAD &&
        visitorPool.length < MAX_POOL &&
        spawnCooldown <= 0
      ) {
        const candidateZones: ZoneId[] = ["HALL_A", "PAVILION_B", "BOOTH_C"];
        const chosenZone = candidateZones[zoneSpawnRoundRobin++ % candidateZones.length];
        const slots = getQueueSlotsForZone(chosenZone);
        const zoneCount = visitorPool.filter(
          (v) => v.zone === chosenZone && v.phase !== "EXITING"
        ).length;

        if (zoneCount < slots.length + 2) {
          if (chosenZone === "HALL_A") {
            const clear = !visitorPool.some(
              (v) => Math.hypot(v.x - HALL_A_SPAWN[0], v.z - HALL_A_SPAWN[1]) < 2.1
            );
            if (clear) {
              visitorPool.push(
                createVisitorEntity(
                  "HALL_A",
                  "ENTERING",
                  HALL_A_SPAWN[0],
                  HALL_A_SPAWN[1],
                  Math.PI * 0.5,
                  [HALL_A_ENTRANCE_DOOR, HALL_A_ENTRY_TURN, HALL_A_QUEUE_ENTRY],
                  { currentSpeed: 1.35, spawnProgress: 0.0 }
                )
              );
              spawnCooldown = 1.35;
            }
          } else if (chosenZone === "PAVILION_B") {
            const clear = !visitorPool.some(
              (v) => Math.hypot(v.x - HALL_B_SPAWN[0], v.z - HALL_B_SPAWN[1]) < 2.1
            );
            if (clear) {
              visitorPool.push(
                createVisitorEntity(
                  "PAVILION_B",
                  "ENTERING",
                  HALL_B_SPAWN[0],
                  HALL_B_SPAWN[1],
                  Math.PI,
                  [HALL_B_DOOR_IN, HALL_B_QUEUE_ENTRY],
                  { currentSpeed: 1.35, spawnProgress: 0.0 }
                )
              );
              spawnCooldown = 1.35;
            }
          } else {
            const clear = !visitorPool.some(
              (v) => Math.hypot(v.x - BOOTH_C_SPAWN[0], v.z - BOOTH_C_SPAWN[1]) < 2.1
            );
            if (clear) {
              visitorPool.push(
                createVisitorEntity(
                  "BOOTH_C",
                  "ENTERING",
                  BOOTH_C_SPAWN[0],
                  BOOTH_C_SPAWN[1],
                  Math.PI * 0.35,
                  [BOOTH_C_ENTRY_TURN],
                  { currentSpeed: 1.35, spawnProgress: 0.0 }
                )
              );
              spawnCooldown = 1.35;
            }
          }
        }
      }

      counters.forEach((c) => {
        if (c.occupiedByUid === null) {
          c.clerkArmExtend = 0;
          c.clerkHeadTurn = 0;
          c.hasDocReady = false;
        }
        if (c.statusLed) {
          const mat = c.statusLed.material as THREE.MeshStandardMaterial;
          mat.color.set(c.occupiedByUid !== null ? PALETTE.ochreWarm : PALETTE.sageDeep);
        }
      });

      for (let i = visitorPool.length - 1; i >= 0; i--) {
        const v = visitorPool[i];
        const slots = getQueueSlotsForZone(v.zone);

        if (v.spawnProgress < 1) {
          v.spawnProgress = Math.min(1, v.spawnProgress + dt * 0.72);
        }

        if (v.phase === "ENTERING") {
          const wp = v.waypoints[0];
          if (wp) {
            const dx = wp[0] - v.x;
            const dz = wp[1] - v.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.14) {
              v.waypoints.shift();
            } else {
              const blocked = isBlockedAhead(
                v,
                v.x + (dx / dist) * 0.35,
                v.z + (dz / dist) * 0.35
              );
              const desiredSpeed = blocked ? 0 : v.design.walkSpeed;
              v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, desiredSpeed, dt * 6.5);
              const step = Math.min(dist, v.currentSpeed * dt);
              v.x += (dx / dist) * step;
              v.z += (dz / dist) * step;
              v.walkCycle += dt * Math.max(0.4, v.currentSpeed) * 4.4;
              v.rotY = lerpAngle(v.rotY, Math.atan2(dx, dz), dt * 7.5);
            }
          } else {
            const zoneQueuedLen = visitorPool.filter(
              (item) => item.zone === v.zone && item.phase === "IN_QUEUE"
            ).length;
            v.phase = "WALKING_TO_QUEUE";
            v.queueIndex = Math.min(zoneQueuedLen, slots.length - 1);
          }
        } else if (v.phase === "WALKING_TO_QUEUE") {
          const currentTailIdx = Math.min(
            visitorPool.filter((item) => item.zone === v.zone && item.phase === "IN_QUEUE")
              .length,
            slots.length - 1
          );
          const [tx, tz] = slots[currentTailIdx];
          const dx = tx - v.x;
          const dz = tz - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.1) {
            v.x = tx;
            v.z = tz;
            v.phase = "IN_QUEUE";
            v.queueIndex = currentTailIdx;
            v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, 0, dt * 8);
          } else {
            const blocked = isBlockedAhead(
              v,
              v.x + (dx / dist) * 0.35,
              v.z + (dz / dist) * 0.35
            );
            const approachScale = Math.min(1, Math.max(0.45, dist * 1.4));
            const desiredSpeed = blocked ? 0 : v.design.walkSpeed * approachScale;
            v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, desiredSpeed, dt * 6.5);
            const step = Math.min(dist, v.currentSpeed * dt);
            v.x += (dx / dist) * step;
            v.z += (dz / dist) * step;
            v.walkCycle += dt * Math.max(0.4, v.currentSpeed) * 4.4;
            v.rotY = lerpAngle(v.rotY, Math.atan2(dx, dz), dt * 7.5);
          }
        } else if (v.phase === "IN_QUEUE") {
          if (v.moveDelay > 0) {
            v.moveDelay -= dt;
            v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, 0, dt * 9);
          } else {
            const dx = v.targetX - v.x;
            const dz = v.targetZ - v.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.03) {
              const desiredSpeed = Math.min(
                v.design.walkSpeed * 0.85,
                Math.max(0.45, dist * 2.1)
              );
              v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, desiredSpeed, dt * 7.5);
              const step = Math.min(dist, v.currentSpeed * dt);
              v.x += (dx / dist) * step;
              v.z += (dz / dist) * step;
              v.walkCycle += dt * Math.max(0.4, v.currentSpeed) * 4.5;
              v.rotY = lerpAngle(v.rotY, Math.atan2(dx, dz), dt * 8);
            } else {
              v.x = v.targetX;
              v.z = v.targetZ;
              v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, 0, dt * 10);
              const defaultLook =
                v.zone === "HALL_A"
                  ? ALL_COUNTERS[1].visitor
                  : v.zone === "PAVILION_B"
                    ? ALL_COUNTERS[3].visitor
                    : ALL_COUNTERS[5].visitor;
              const lookTarget = v.queueIndex === 0 ? defaultLook : slots[v.queueIndex - 1];
              const desiredRot = Math.atan2(lookTarget[0] - v.x, lookTarget[1] - v.z);
              v.rotY = lerpAngle(v.rotY, desiredRot, dt * 5.5);
            }
          }
        } else if (v.phase === "MOVING_TO_COUNTER") {
          const wp = v.waypoints[0];
          if (wp) {
            const dx = wp[0] - v.x;
            const dz = wp[1] - v.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.07) {
              v.x = wp[0];
              v.z = wp[1];
              v.phase = "AT_COUNTER";
              v.counterTimer = 0;
              v.currentSpeed = 0;
            } else {
              const approachScale = Math.min(1, Math.max(0.45, dist * 1.5));
              const desiredSpeed = v.design.walkSpeed * 0.92 * approachScale;
              v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, desiredSpeed, dt * 7.5);
              const step = Math.min(dist, v.currentSpeed * dt);
              v.x += (dx / dist) * step;
              v.z += (dz / dist) * step;
              v.walkCycle += dt * Math.max(0.4, v.currentSpeed) * 4.5;
              v.rotY = lerpAngle(v.rotY, Math.atan2(dx, dz), dt * 8);
            }
          }
        } else if (v.phase === "AT_COUNTER") {
          const cState = counters[v.assignedCounter];
          v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, 0, dt * 10);
          v.rotY = lerpAngle(v.rotY, cState ? cState.facingRotY : Math.PI, dt * 7);
          v.counterTimer += dt;

          if (cState) {
            const progress = v.counterTimer / v.counterDuration;
            cState.clerkHeadTurn = 0.06;

            if (progress > 0.35 && progress < 0.78) {
              cState.clerkArmExtend = 1;
              cState.hasDocReady = true;
            } else if (progress >= 0.78) {
              cState.clerkArmExtend = 0.25;
              cState.hasDocReady = false;
              v.hasDocument = true;
            }
          }

          if (v.counterTimer >= v.counterDuration) {
            if (cState) {
              cState.occupiedByUid = null;
              cState.clerkArmExtend = 0;
              cState.hasDocReady = false;
            }
            v.hasDocument = true;
            v.assignedCounter = -1;
            v.phase = "EXITING";

            if (v.zone === "HALL_A") {
              v.waypoints = [
                [v.x, -2.85],
                HALL_A_EXIT_STEP_BACK,
                HALL_A_EXIT_LANE_TOP,
                HALL_A_EXIT_DOOR,
                HALL_A_EXIT_PROMENADE,
                HALL_A_DESPAWN,
              ];
            } else if (v.zone === "PAVILION_B") {
              v.waypoints = [
                [v.x, -2.85],
                HALL_B_EXIT_STEP_BACK,
                HALL_B_EXIT_LANE_TOP,
                HALL_B_DOOR_OUT,
                HALL_B_EXIT_PROMENADE,
                HALL_B_DESPAWN,
              ];
            } else {
              v.waypoints = [
                BOOTH_C_EXIT_STEP_SOUTH,
                BOOTH_C_EXIT_WEST_LANE,
                BOOTH_C_DESPAWN,
              ];
            }
            totalServed += 1;
          }
        } else if (v.phase === "EXITING") {
          const wp = v.waypoints[0];
          if (wp) {
            const dx = wp[0] - v.x;
            const dz = wp[1] - v.z;
            const dist = Math.hypot(dx, dz);
            if (v.waypoints.length === 1 && dist < 2.6) {
              v.despawnProgress = Math.max(0, dist / 2.6);
            }
            if (dist < 0.14) {
              v.waypoints.shift();
            } else {
              const blocked = isBlockedAhead(
                v,
                v.x + (dx / dist) * 0.35,
                v.z + (dz / dist) * 0.35
              );
              const desiredSpeed = blocked ? 0.35 : v.design.walkSpeed * 1.04;
              v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, desiredSpeed, dt * 6.5);
              const step = Math.min(dist, v.currentSpeed * dt);
              v.x += (dx / dist) * step;
              v.z += (dz / dist) * step;
              v.walkCycle += dt * Math.max(0.45, v.currentSpeed) * 4.4;
              v.rotY = lerpAngle(v.rotY, Math.atan2(dx, dz), dt * 7.5);
            }
          } else {
            v.despawnProgress = Math.max(0, v.despawnProgress - dt * 1.4);
            v.currentSpeed = THREE.MathUtils.lerp(v.currentSpeed, 0, dt * 8);
            if (v.despawnProgress <= 0.01) {
              scene.remove(v.rig.root);
              disposeGroup(v.rig.root);
              visitorPool.splice(i, 1);
              continue;
            }
          }
        }

        updateVisitorRigPose(v, elapsedSim, dt);
      }

      counters.forEach((c) => {
        const { clerkRig } = c;
        clerkRig.head.rotation.y = THREE.MathUtils.lerp(
          clerkRig.head.rotation.y,
          c.clerkHeadTurn,
          dt * 6
        );
        const targetShoulderX = c.clerkArmExtend > 0.1 ? -0.95 * c.clerkArmExtend : -0.15;
        const targetElbowX = c.clerkArmExtend > 0.1 ? -0.35 * c.clerkArmExtend : -0.45;
        clerkRig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
          clerkRig.rightShoulder.rotation.x,
          targetShoulderX,
          dt * 7
        );
        clerkRig.rightElbow.rotation.x = THREE.MathUtils.lerp(
          clerkRig.rightElbow.rotation.x,
          targetElbowX,
          dt * 7
        );
        clerkRig.docMesh.visible = c.hasDocReady;
      });

      statsTimer += rawDelta;
      if (statsTimer > 0.4 && statsCbRef.current) {
        statsTimer = 0;
        const waitingCount = visitorPool.filter(
          (v) => v.phase === "IN_QUEUE" || v.phase === "WALKING_TO_QUEUE"
        ).length;
        const atCounters = counters.filter((c) => c.occupiedByUid !== null).length;
        statsCbRef.current({
          waitingCount,
          atCounters,
          totalServed,
          activeVisitors: visitorPool.length,
        });
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("gesturestart", preventGesture);
      container.removeEventListener("gesturechange", preventGesture);
      controls.dispose();
      visitorPool.forEach((v) => disposeGroup(v.rig.root));
      ambientPeople.forEach((p) => disposeGroup(p.rig.root));
      counters.forEach((c) => disposeGroup(c.clerkRig.root));
      disposeGroup(archRoot);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      style={{ touchAction: "pan-y" }}
      className={`relative block h-full w-full select-none ${className}`}
    />
  );
};

// ============================================================================
// 9. SMART-Q LANDING PAGE
// ============================================================================

export default function WelcomeLanding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [stats, setStats] = useState<QueueStats>({
    waitingCount: 2,
    atCounters: 3,
    totalServed: 65,
    activeVisitors: 16,
  });


  return (
    <div className="relative min-h-screen w-full overflow-hidden font-sans antialiased selection:bg-[#999AC6]/25 selection:text-[#262A28]">
      <style>{`
        @keyframes sqFadeUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .sq-animate-1 {
          animation: sqFadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .sq-animate-2 {
          animation: sqFadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
        }
        .sq-animate-3 {
          animation: sqFadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.16s both;
        }
        .sq-animate-4 {
          animation: sqFadeUp 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.22s both;
        }
        @media (prefers-reduced-motion: reduce) {
          .sq-animate-1,
          .sq-animate-2,
          .sq-animate-3,
          .sq-animate-4 {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="relative z-20 mx-auto flex min-h-[100dvh] w-full max-w-[1680px] flex-col px-4 py-4 sm:px-8 sm:py-6 lg:px-12 lg:py-8">
        <header className="flex w-full shrink-0 items-center justify-between">
          <div className="inline-flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/10 bg-black/[0.035] smartq-home-mark">
              <img src="/smart-q-logo.webp" alt="SMART-Q logo" className="h-full w-full object-contain" />
            </span>
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-[#454A44] smartq-home-brand">
              SMART-Q
            </span>
          </div>

          <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide text-[#62685F] smartq-home-status">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#999AC6] opacity-70 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#999AC6]" />
            </span>
            <span>Citizen Service Center</span>
          </div>
        </header>

        <main className="my-auto flex flex-1 flex-col justify-center gap-6 py-4 sm:gap-8 sm:py-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-6">
          <section
            aria-label="3D service hall queue preview"
            className="sq-animate-1 relative order-1 w-full lg:order-1 lg:col-span-7"
          >
            <div className="relative h-[340px] w-full sm:h-[440px] md:h-[500px] lg:h-[620px] xl:h-[680px]">
              <SmartQCampusDiorama onStatsUpdate={setStats} />
            </div>
          </section>

          <section className="order-2 flex flex-col justify-center lg:order-2 lg:col-span-5 lg:pl-4 xl:pl-6">
            <div className="max-w-xl">
              <h1
                style={{ fontSize: "clamp(3.25rem, 5.5vw, 5.5rem)" }}
                className="sq-animate-1 smartq-home-title leading-[1.02] tracking-[-0.055em]"
              >
                Welcome to <span className="lg:block">Smart-Q</span>
              </h1>

              <p
                style={{ fontSize: "clamp(1.125rem, 1.3vw, 1.3125rem)" }}
                className="sq-animate-2 mt-4 font-normal leading-relaxed tracking-[-0.01em] text-[#62685F] sm:mt-5"
              >
                Your service. Your turn. No unnecessary waiting.
              </p>

              <div className="sq-animate-3 mt-7 sm:mt-8">
                <button
                  type="button"
                  onClick={() => {
                    const query = searchParams.toString();
                    navigate(`/citizen/login${query ? `?${query}` : ""}`);
                  }}
                  className="group inline-flex min-h-[56px] w-full items-center justify-center gap-3 rounded-full border border-black/10 bg-[#999AC6] px-8 py-4 text-base font-semibold tracking-wide text-[#25263A] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#8586B5] hover:shadow-md active:translate-y-0 active:scale-[0.99] sm:w-auto sm:px-9 sm:text-[17px]"
                >
                  <span>Continue to Citizen Portal</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#41435B] transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
            </div>

            <div
              aria-label="Live queue statistics"
              className="smartq-home-statistics sq-animate-4 mt-9 border-t border-black/15 pt-6 sm:mt-11 sm:pt-7 lg:mt-12"
            >
              <div className="grid grid-cols-3 divide-x divide-black/15">
                <div className="pr-3 sm:pr-6">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-[#262A28] smartq-stat-number sm:text-4xl">
                      {String(stats.waitingCount).padStart(2, "0")}
                    </span>
                    <span
                      title="Live queue count"
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-[#999AC6]"
                    />
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#798071] smartq-stat-label sm:text-xs sm:tracking-[0.16em]">
                    WAITING NOW
                  </div>
                </div>

                <div className="px-3 sm:px-6">
                  <div className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-[#262A28] smartq-stat-number sm:text-4xl">
                    {stats.atCounters}
                    <span className="text-lg font-normal text-[#798071] smartq-stat-subvalue sm:text-xl">/6</span>
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#798071] smartq-stat-label sm:text-xs sm:tracking-[0.16em]">
                    COUNTERS OPEN
                  </div>
                </div>

                <div className="pl-3 sm:pl-6">
                  <div className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-[#262A28] smartq-stat-number sm:text-4xl">
                    {stats.totalServed}
                  </div>
                  <div className="mt-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#798071] smartq-stat-label sm:text-xs sm:tracking-[0.16em]">
                    SERVED TODAY
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>

    </div>
  );
}