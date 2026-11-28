import * as THREE from 'three';
import { createGazeButton } from '../rendering/gazeButton.js';
import { clearModuleResult } from '../domain/sessionState.js';
import { getResetPosition, RESET_BUTTON_SIZE, UI_FRONT_Z } from './uiLayout.js';
import { enableSharedStereoLayers } from '../rendering/stereoLayers.js';

const FEEDBACK_POSITION = new THREE.Vector3(0, 0.78, UI_FRONT_Z + 0.02);
const FEEDBACK_MS = 1500;

function drawFeedbackTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(20, 28, 40, 0.88)';
  ctx.strokeStyle = '#e8a84a';
  ctx.lineWidth = 6;
  const pad = 12;
  const r = 18;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.arcTo(pad + w, pad, pad + w, pad + h, r);
  ctx.arcTo(pad + w, pad + h, pad, pad + h, r);
  ctx.arcTo(pad, pad + h, pad, pad, r);
  ctx.arcTo(pad, pad, pad + w, pad, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff8ec';
  ctx.font = '700 72px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Medición reiniciada', canvas.width / 2, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function showResetFeedback(group, resetBtn) {
  if (group.userData._resetFeedback) {
    group.remove(group.userData._resetFeedback);
    group.userData._resetFeedback.material?.map?.dispose();
    group.userData._resetFeedback.material?.dispose();
    group.userData._resetFeedback = null;
  }

  const tex = drawFeedbackTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.28), mat);
  mesh.position.copy(FEEDBACK_POSITION);
  mesh.renderOrder = 220;
  mesh.userData.gazeButton = false;
  enableSharedStereoLayers(mesh);
  group.add(mesh);
  group.userData._resetFeedback = mesh;

  if (resetBtn?.userData?._baseScale != null) {
    const base = resetBtn.userData._baseScale;
    resetBtn.scale.setScalar(base * 1.14);
    setTimeout(() => {
      if (resetBtn.parent) resetBtn.scale.setScalar(base);
    }, 220);
  }

  setTimeout(() => {
    if (!group.userData._resetFeedback) return;
    group.remove(group.userData._resetFeedback);
    group.userData._resetFeedback.material?.map?.dispose();
    group.userData._resetFeedback.material?.dispose();
    group.userData._resetFeedback = null;
  }, FEEDBACK_MS);
}

/**
 * Botón discreto de reinicio de estadísticas del módulo actual.
 * @param {THREE.Group} parentGroup
 * @param {{ moduleId: string, preset: string, onReset: () => void }} opts
 */
export function createModuleResetControl(parentGroup, { moduleId, preset, onReset }) {
  const pos = getResetPosition(preset);
  const btn = createGazeButton(
    'Reiniciar\n(empezar medición de 0)',
    pos,
    () => {
      clearModuleResult(moduleId);
      onReset();
      showResetFeedback(parentGroup, btn);
    },
    {
      width: RESET_BUTTON_SIZE.width,
      height: RESET_BUTTON_SIZE.height,
      variant: 'reset',
      uiOverlay: true,
    }
  );
  btn.userData._baseScale = 1;
  parentGroup.add(btn);
  enableSharedStereoLayers(btn);
  return btn;
}

/** Incluye botones de respuesta y el de reinicio en el raycast de mirada. */
export function moduleInteractables(ui, resetBtn) {
  const list = ui ? [...ui.children] : [];
  if (resetBtn) list.push(resetBtn);
  return list;
}