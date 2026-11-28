import * as THREE from 'three';
import { createGazeButton } from '../rendering/gazeButton.js';

/** Z heredado; los botones usan {@link UI_FRONT_Z} para quedar delante del estímulo. */
export const UI_RING_Z = -2.08;

/** Plano de UI delante del estímulo (~-2.35) pero sin dominar todo el FOV (no -1.7). */
export const UI_FRONT_Z = -2.02;

/** Hueco mínimo entre bordes internos de botones adyacentes (unidades mundo). */
export const ANSWER_BUTTON_GAP = 0.16;

const PRESETS = {
  /**
   * Par bajo la cara (no atraviesa el busto a y=0).
   */
  hollow: {
    uiZ: UI_FRONT_Z,
    width: 0.84,
    height: 0.28,
    pairY: -0.5,
  },
  balance: {
    uiZ: UI_FRONT_Z,
    width: 0.64,
    height: 0.22,
    bottomY: -0.78,
    topY: 0.84,
  },
  rds: {
    uiZ: UI_FRONT_Z,
    width: 0.64,
    height: 0.22,
    bottomY: -0.74,
    topY: 0.82,
  },
  ames: {
    uiZ: UI_FRONT_Z,
    width: 0.64,
    height: 0.22,
    bottomY: -0.78,
    topY: 0.78,
  },
};

function halfSpanForGap(width) {
  return (width + ANSWER_BUTTON_GAP) / 2;
}

function hollowPairPositions(preset) {
  const half = halfSpanForGap(preset.width);
  const y = preset.pairY;
  const z = preset.uiZ;
  return [new THREE.Vector3(-half, y, z), new THREE.Vector3(half, y, z)];
}

function tripletPositions(preset) {
  const half = halfSpanForGap(preset.width);
  const z = preset.uiZ;
  return [
    new THREE.Vector3(-half, preset.bottomY, z),
    new THREE.Vector3(half, preset.bottomY, z),
    new THREE.Vector3(0, preset.topY, z),
  ];
}

/**
 * Posición del botón Reiniciar: debajo del anillo de respuestas, mismo plano frontal.
 * @param {keyof typeof PRESETS} presetName
 */
export function getResetPosition(presetName) {
  const preset = PRESETS[presetName];
  if (!preset) {
    return new THREE.Vector3(0, -0.95, UI_FRONT_Z);
  }
  const resetH = 0.36;
  const gap = 0.12;
  const lowestCenter =
    preset.pairY !== undefined ? preset.pairY : preset.bottomY;
  const lowestEdge = lowestCenter - preset.height / 2;
  const y = lowestEdge - gap - resetH / 2;
  return new THREE.Vector3(0, y, preset.uiZ + 0.02);
}

export const RESET_BUTTON_SIZE = { width: 1.05, height: 0.36 };

/**
 * Distribuye botones alrededor del estímulo dejando libre la zona central.
 * @param {Array<{ label: string, onSelect: () => void, options?: object }>} specs
 * @param {{ preset?: keyof typeof PRESETS, R?: number, ringZ?: number, width?: number, height?: number }} [layout]
 */
export function createButtonRow(specs, layout = {}) {
  const presetKey = layout.preset;
  const preset = presetKey ? PRESETS[presetKey] ?? {} : {};
  const width = layout.width ?? preset.width ?? 0.82;
  const height = layout.height ?? preset.height ?? 0.26;
  const uiPreset = { ...preset, width, height };

  const n = specs.length;
  let positions;

  if (n === 2 && presetKey === 'hollow') {
    positions = hollowPairPositions(uiPreset);
  } else if (n === 2) {
    const half = halfSpanForGap(width);
    const y = layout.pairY ?? preset.pairY ?? 0;
    const z = layout.uiZ ?? preset.uiZ ?? UI_FRONT_Z;
    positions = [new THREE.Vector3(-half, y, z), new THREE.Vector3(half, y, z)];
  } else if (n === 3 && preset.bottomY != null) {
    positions = tripletPositions(uiPreset);
  } else if (n === 3) {
    const R = layout.R ?? preset.R ?? 0.58;
    const z = layout.uiZ ?? preset.uiZ ?? UI_FRONT_Z;
    const half = halfSpanForGap(width);
    positions = [
      new THREE.Vector3(-half, -R * 0.85, z),
      new THREE.Vector3(half, -R * 0.85, z),
      new THREE.Vector3(0, R, z),
    ];
  } else {
    positions = [];
    const R = layout.R ?? 0.58;
    const z = layout.uiZ ?? UI_FRONT_Z;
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