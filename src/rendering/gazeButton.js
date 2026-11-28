import * as THREE from 'three';
import { LAYER_BOTH } from './StereoRenderer.js';
import { applyHighQualityTexture, getMaxAnisotropy } from './renderQuality.js';

const CANVAS_W = 2048;
const CANVAS_H = 640;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const VARIANT_STYLES = {
  default: { fill: '#1b2d47', stroke: '#68b5eb', title: '#ffffff', sub: '#e2f0ff' },
  reset: { fill: '#242830', stroke: '#d4a054', title: '#f5e6c8', sub: '#c8b8a0' },
};

function drawLabelTexture(label, renderer = null, variant = 'default') {
  const palette = VARIANT_STYLES[variant] ?? VARIANT_STYLES.default;
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  const pad = 36;
  const rx = 28;
  ctx.fillStyle = palette.fill;
  roundRect(ctx, pad / 2, pad / 2, CANVAS_W - pad, CANVAS_H - pad, rx);
  ctx.fill();

  ctx.strokeStyle = palette.stroke;
  ctx.lineWidth = variant === 'reset' ? 8 : 10;
  roundRect(ctx, pad / 2, pad / 2, CANVAS_W - pad, CANVAS_H - pad, rx);
  ctx.stroke();

  const lines = String(label)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const primary = lines[0] ?? label;
  const secondary = lines.slice(1).join(' ');

  const maxW = CANVAS_W - pad * 3.5;
  let titleSize =
    variant === 'reset'
      ? primary.length > 18
        ? 132
        : 152
      : primary.length > 22
        ? 136
        : primary.length > 16
          ? 152
          : 168;
  let subSize = secondary ? (variant === 'reset' ? 96 : 108) : 0;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${titleSize}px "DM Sans", system-ui, sans-serif`;
  while (titleSize > 88 && ctx.measureText(primary).width > maxW) {
    titleSize -= 2;
    ctx.font = `700 ${titleSize}px "DM Sans", system-ui, sans-serif`;
  }

  if (secondary) {
    ctx.font = `600 ${subSize}px "DM Sans", system-ui, sans-serif`;
    while (subSize > 78 && ctx.measureText(secondary).width > maxW) {
      subSize -= 2;
      ctx.font = `600 ${subSize}px "DM Sans", system-ui, sans-serif`;
    }
  }

  const lineGap = 28;
  const blockH = titleSize + (secondary ? subSize + lineGap : 0);
  const cy = CANVAS_H / 2;
  const titleY = secondary ? cy - blockH / 2 + titleSize / 2 : cy;

  ctx.font = `700 ${titleSize}px "DM Sans", system-ui, sans-serif`;
  ctx.fillStyle = palette.title;
  ctx.fillText(primary, CANVAS_W / 2, titleY);

  if (secondary) {
    ctx.font = `600 ${subSize}px "DM Sans", system-ui, sans-serif`;
    ctx.fillStyle = palette.sub;
    ctx.fillText(secondary, CANVAS_W / 2, titleY + titleSize / 2 + lineGap + subSize / 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  applyHighQualityTexture(tex, renderer);
  if (!renderer) {
    tex.anisotropy = getMaxAnisotropy();
  }
  return tex;
}

export function createGazeButton(label, position, onSelect, options = {}) {
  const width = options.width ?? 1.16;
  const height = options.height ?? 0.39;
  const variant = options.variant ?? 'default';
  const tex = drawLabelTexture(label, options.renderer ?? null, variant);

  const geo = new THREE.PlaneGeometry(width, height);
  const uiOverlay = options.uiOverlay === true || variant === 'reset';
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthTest: uiOverlay ? false : true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(position);
  mesh.rotation.set(0, 0, 0);
  mesh.renderOrder = variant === 'reset' ? 210 : uiOverlay ? 180 : 120;
  mesh.userData.gazeButton = true;
  mesh.userData.label = label;
  mesh.userData.onSelect = onSelect;
  mesh.layers.enable(LAYER_BOTH);
  return mesh;
}