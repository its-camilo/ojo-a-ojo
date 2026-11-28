import * as THREE from 'three';
import { createGazeButton } from '../rendering/gazeButton.js';

/** Z legado (estímulo); botones en {@link UI_FRONT_Z}. */
export const UI_RING_Z = -2.08;

/** Plano UI delante de la geometría del escenario. */
export const UI_FRONT_Z = -2.02;

/** Hueco mínimo entre bordes internos de botones adyacentes (unidades mundo). */
export const ANSWER_BUTTON_GAP = 0.08;

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = Math.sin(Math.PI / 6);

/**
 * Radios anillo (v1 del PR × 1,1): hollow 0.66→0.73, balance 0.54→0.59, etc.
 */
const PRESETS = {
  hollow: { R: 0.73, uiZ: UI_FRONT_Z, width: 0.98, height: 0.36 },
  balance: { R: 0.59, uiZ: UI_FRONT_Z, width: 0.94, height: 0.36 },
  rds: { R: 0.57, uiZ: UI_FRONT_Z, width: 0.9, height: 0.36 },
  ames: { R: 0.53, uiZ: UI_FRONT_Z, width: 0.82, height: 0.34 },
};

function circularTripletPositions(R, z) {
  return [
    new THREE.Vector3(-R * COS30, -R * SIN30, z),
    new THREE.Vector3(R * COS30, -R * SIN30, z),
    new THREE.Vector3(0, R, z),
  ];
}

/** Dos botones diametrales en y = 0. */
function circularPairPositions(R, z) {
  return [new THREE.Vector3(-R, 0, z), new THREE.Vector3(R, 0, z)];
}

function lowestAnswerEdge(preset, presetName) {
  const { R, height, uiZ } = preset;
  if (presetName === 'hollow') {
    return { y: -height / 2, z: uiZ };
  }
  return { y: -R * SIN30 - height / 2, z: uiZ };
}

/**
 * Posición del botón Reiniciar: debajo del anillo de respuestas.
 * @param {keyof typeof PRESETS} presetName
 */
export function getResetPosition(presetName) {
  const preset = PRESETS[presetName];
  if (!preset) {
    return new THREE.Vector3(0, -0.95, UI_FRONT_Z);
  }
  const resetH = RESET_BUTTON_SIZE.height;
  const gap = 0.12;
  const { y, z } = lowestAnswerEdge(preset, presetName);
  const resetY = y - gap - resetH / 2;
  return new THREE.Vector3(0, resetY, z + 0.02);
}

export const RESET_BUTTON_SIZE = { width: 1.05, height: 0.36 };

function maxPairWidth(R) {
  return 2 * R - ANSWER_BUTTON_GAP;
}

function maxTripletWidth(R) {
  return R * Math.sqrt(3) - ANSWER_BUTTON_GAP;
}

/**
 * Botones en anillo alrededor del centro (layout v1, radio × 1,1).
 */
export function createButtonRow(specs, layout = {}) {
  const presetKey = layout.preset;
  const preset = presetKey ? PRESETS[presetKey] ?? {} : {};
  const R = layout.R ?? preset.R ?? 0.59;
  const z = layout.uiZ ?? preset.uiZ ?? UI_FRONT_Z;
  let width = layout.width ?? preset.width ?? 0.94;
  const height = layout.height ?? preset.height ?? 0.36;

  const n = specs.length;
  if (n === 2) {
    width = Math.min(width, maxPairWidth(R));
  } else if (n === 3) {
    width = Math.min(width, maxTripletWidth(R));
  }

  let positions;
  if (n === 2) {
    positions = circularPairPositions(R, z);
  } else if (n === 3) {
    positions = circularTripletPositions(R, z);
  } else {
    positions = [];
    const step = (Math.PI * 2) / n;
    for (let i = 0; i < n; i++) {
      const theta = Math.PI / 2 + i * step;
      positions.push(new THREE.Vector3(R * Math.cos(theta), R * Math.sin(theta), z));
    }
  }

  return specs.map((s, i) =>
    createGazeButton(s.label, positions[i], s.onSelect, {
      width,
      height,
      uiOverlay: true,
      ...s.options,
    })
  );
}