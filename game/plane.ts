import * as THREE from 'three';
import { createABSColoredMaterial, makeABSBrickGeometry } from './brick-material';

const COLORS = {
  red: 0xd6382c,
  white: 0xf4f4f2,
  dark: 0x33363c,
  blue: 0x2c6bd6,
  glass: 0x9fd6ff,
  tire: 0x1c1d21
};

const PLANE_STUD_PITCH = 1.7;
const PLANE_BRICK_H = PLANE_STUD_PITCH / 1.6;
const PLANE_STUD_R = (PLANE_STUD_PITCH * 0.6) / 2;
const PLANE_STUD_H = PLANE_BRICK_H * 0.3;

// Seconds for the gear to travel fully up or down.
const GEAR_TIME = 1.1;

export type GearState = 'up' | 'down' | 'moving';

const matCache = new Map<number, THREE.ShaderMaterial>();

function mat(color: number, opts: { transparent?: boolean; opacity?: number } = {}): THREE.Material {
  if (!opts.transparent && matCache.has(color)) return matCache.get(color)!;
  if (opts.transparent) {
    return new THREE.MeshPhongMaterial({
      color,
      specular: 0xddeeff,
      shininess: 100,
      transparent: true,
      opacity: opts.opacity ?? 1
    });
  }
  const material = createABSColoredMaterial(color);
  matCache.set(color, material);
  return material;
}

const boxGeo = makeABSBrickGeometry();

function box(
  parent: THREE.Object3D,
  color: number,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  opts: { transparent?: boolean; opacity?: number } = {}
): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo, mat(color, opts));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = !opts.transparent;
  mesh.receiveShadow = !opts.transparent;
  parent.add(mesh);
  return mesh;
}

/**
 * The player's toy-brick aircraft. Forward is -Z. Control surfaces animate
 * with input; the propeller spins with throttle.
 */
export class BrickPlane {
  readonly group = new THREE.Group();

  private propeller: THREE.Group;
  private aileronL: THREE.Group;
  private aileronR: THREE.Group;
  private elevator: THREE.Group;
  private rudder: THREE.Group;
  private gear = new THREE.Group();
  private gearLegs: THREE.Group[] = [];
  private gearDown = false;
  private gearT = 0;

  constructor() {
    const g = this.group;

    // Fuselage
    box(g, COLORS.red, 2.8, 2.6, 9, 0, 0, 0.5);
    box(g, COLORS.white, 2.9, 0.9, 9.2, 0, -1, 0.5);
    box(g, COLORS.red, 2.2, 2, 2, 0, -0.1, -4.9);
    box(g, COLORS.dark, 2.5, 2.5, 0.8, 0, -0.1, -6);
    box(g, COLORS.glass, 1.8, 1.3, 2.6, 0, 1.75, -1.1, { transparent: true, opacity: 0.55 });

    // Propeller
    this.propeller = new THREE.Group();
    this.propeller.position.set(0, -0.1, -6.6);
    box(this.propeller, COLORS.dark, 0.7, 0.7, 0.6, 0, 0, 0);
    box(this.propeller, COLORS.dark, 0.55, 7.4, 0.18, 0, 0, -0.2);
    box(this.propeller, COLORS.dark, 7.4, 0.55, 0.18, 0, 0, -0.2);
    g.add(this.propeller);

    // Wings with dihedral
    for (const side of [-1, 1]) {
      const wing = box(g, COLORS.white, 7, 0.8, 3.6, side * 4.8, 0.85, -0.6);
      wing.rotation.z = side * -0.05;
      box(g, COLORS.red, 1, 0.85, 3.6, side * 8.3, 1, -0.6);
    }

    // Ailerons (hinged at their leading edge)
    this.aileronL = this.makeSurface(COLORS.white, 3, 0.5, 1.1, -6.4, 0.85, 1.35);
    this.aileronR = this.makeSurface(COLORS.white, 3, 0.5, 1.1, 6.4, 0.85, 1.35);

    // Tail
    box(g, COLORS.white, 6.4, 0.6, 2, 0, 0.5, 4.6);
    this.elevator = this.makeSurface(COLORS.white, 6, 0.45, 0.9, 0, 0.5, 5.85);
    box(g, COLORS.red, 0.7, 2.8, 2.2, 0, 1.9, 4.5);
    this.rudder = this.makeSurface(COLORS.red, 0.55, 2.4, 0.9, 0, 2, 5.85);

    // Engine accents
    box(g, COLORS.blue, 3, 0.5, 1.4, 0, 1.45, 1.6);

    this.addStuds();
    this.addGear();
  }

  private makeSurface(color: number, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    box(pivot, color, w, h, d, 0, 0, d / 2);
    this.group.add(pivot);
    return pivot;
  }

  private addStuds(): void {
    const spots: [number, number, number][] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        spots.push([side * (3.4 + i * PLANE_STUD_PITCH), 1.25 + PLANE_STUD_H / 2, -1.2]);
        spots.push([side * (3.4 + i * PLANE_STUD_PITCH), 1.25 + PLANE_STUD_H / 2, 0]);
      }
    }
    for (let i = 0; i < 3; i++) spots.push([0, 1.3 + PLANE_STUD_H / 2, 1.6 + i * 1.2]);

    const geo = new THREE.CylinderGeometry(PLANE_STUD_R, PLANE_STUD_R, PLANE_STUD_H, 16);
    const studs = new THREE.InstancedMesh(geo, mat(COLORS.white), spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => {
      m.makeTranslation(s[0], s[1], s[2]);
      studs.setMatrixAt(i, m);
    });
    studs.castShadow = true;
    studs.receiveShadow = true;
    this.group.add(studs);
  }

  /**
   * Two main legs and a tail wheel, each hinged at the top so it folds
   * forward into the fuselage. Wheels stay above the 2.4 crash radius.
   */
  private addGear(): void {
    // x, y, z of the hinge, leg length, wheel radius
    const legs: [number, number, number, number, number][] = [
      [-1, -0.5, -1.4, 1.4, 0.45],
      [1, -0.5, -1.4, 1.4, 0.45],
      [0, -0.3, 4.3, 1.4, 0.35]
    ];
    for (const [x, y, z, len, r] of legs) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      box(pivot, COLORS.dark, 0.4, len, 0.4, 0, -len / 2, 0);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.5, 20), mat(COLORS.tire));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.y = -len;
      wheel.castShadow = true;
      wheel.receiveShadow = true;
      pivot.add(wheel);
      this.gear.add(pivot);
      this.gearLegs.push(pivot);
    }
    this.gear.visible = false;
    this.setGearPose();
    this.group.add(this.gear);
  }

  private setGearPose(): void {
    const t = this.gearT;
    const fold = (1 - t * t * (3 - 2 * t)) * (Math.PI / 2);
    for (const leg of this.gearLegs) leg.rotation.x = fold;
    this.gear.visible = t > 0;
  }

  get gearState(): GearState {
    if (this.gearT === 0 && !this.gearDown) return 'up';
    if (this.gearT === 1 && this.gearDown) return 'down';
    return 'moving';
  }

  get gearLeverDown(): boolean {
    return this.gearDown;
  }

  /** Reversing mid-travel picks up from the current position. */
  setGear(down: boolean, instant = false): void {
    this.gearDown = down;
    if (instant) {
      this.gearT = down ? 1 : 0;
      this.setGearPose();
    }
  }

  update(dt: number, input: { pitch: number; roll: number; yaw: number }, throttle: number): void {
    this.propeller.rotation.z += dt * (6 + throttle * 46);
    const ease = 1 - Math.exp(-12 * dt);
    this.aileronL.rotation.x += (input.roll * 0.55 - this.aileronL.rotation.x) * ease;
    this.aileronR.rotation.x += (-input.roll * 0.55 - this.aileronR.rotation.x) * ease;
    this.elevator.rotation.x += (-input.pitch * 0.5 - this.elevator.rotation.x) * ease;
    this.rudder.rotation.y += (input.yaw * 0.6 - this.rudder.rotation.y) * ease;

    const target = this.gearDown ? 1 : 0;
    if (this.gearT !== target) {
      const step = dt / GEAR_TIME;
      this.gearT = this.gearDown ? Math.min(1, this.gearT + step) : Math.max(0, this.gearT - step);
      this.setGearPose();
    }
  }
}
