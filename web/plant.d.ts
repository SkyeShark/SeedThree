// The types of plant.js; what each thing does stands at the head of that file.
import type { Camera, DirectionalLight, LOD, Matrix4, Vector3 } from 'three/webgpu';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export interface Wind {
  /** 0 to 1 */
  strength: number;
  speed: number;
  heading: Vector3;
}

export interface Plant extends LOD {
  readonly height: number;
  readonly spread: number;
  readonly phone: boolean;
  get wind(): Wind;
  set wind(dials: Partial<Wind>);
  dispose(): void;
}

/** Where a tree of a wood stands: its foot (metres), a turn (radians), its size (1: as it was grown). */
export interface Place {
  x: number;
  z: number;
  y?: number;
  turn?: number;
  size?: number;
}

export interface Wood extends LOD {
  readonly count: number;
  /** The trees at each level, the last of them the impostors, and the triangles they make. */
  readonly stats: { levels: number[]; triangles: number };
  budget: number;
  get wind(): Wind;
  set wind(dials: Partial<Wind>);
  setPlaces(places: ReadonlyArray<Place | Matrix4>): void;
  dispose(): void;
}

export function loadPlant(source: string | URL | ArrayBuffer | ArrayBufferView, options?: { phone?: boolean | 'auto'; loader?: GLTFLoader }): Promise<Plant>;
export function plantForest(plant: Plant, places: ReadonlyArray<Place | Matrix4>, options?: { budget?: number }): Wood;
export function closeShadow(sun: DirectionalLight, camera: Camera, lookAt?: Vector3 | null, options?: { size?: number }): { dispose(): void };
