import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = '/opt/cursor/artifacts/playwright-screenshots';
const ARTIFACTS = '/opt/cursor/artifacts';

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  fs.mkdirSync(ARTIFACTS, { recursive: true });
});

async function completeSequentialModule(page, moduleId, maxSteps = 48) {
  const isRecorded = () =>
    page.evaluate((id) => {
      const raw = localStorage.getItem('ojo-a-ojo-results-v1');
      const m = raw ? JSON.parse(raw).modules?.[id] : null;
      if (!m) return false;
      switch (id) {
        case 'balance':
          return (
            (m.imbalanceRatio != null || m.balanceChoice) &&
            m.partial !== true &&
            m.singleShot === true
          );
        case 'hollow-mask':
          return Boolean(m.stereoPercept);
        case 'ames':
          return Boolean(m.stereoJudgment);
        case 'rds':
          return Boolean(m.stereoDepth);
        default:
          return false;
      }
    }, moduleId);

  if (await isRecorded()) return;

  for (let i = 0; i < maxSteps; i++) {
    if (await isRecorded()) return;
    await page.evaluate(() => {
      const mod = window.__OJO_A_OJO__?.viewerSession?.activeModule;
      if (!mod) return;
      const buttons = mod.getInteractables?.() ?? [];
      if (!buttons.length) return;
      const terminate = buttons.find((b) => {
        const label = String(b.userData?.label ?? '');
        return label.includes('Equilibrado') || label.includes('Terminar');
      });
      mod.onGazeSelect?.(terminate ?? buttons[0]);
    });
    await page.waitForTimeout(140);
  }
  if (!(await isRecorded())) {
    throw new Error(`El módulo ${moduleId} no registró resultados tras ${maxSteps} pasos`);
  }
}

const MODULE_IDS = ['balance', 'hollow-mask', 'ames', 'rds'];

async function hideGyroOverlay(page) {
  await page.evaluate(() => {
    const overlay = document.getElementById('gyro-overlay');
    if (overlay) overlay.hidden = true;
    const vs = window.__OJO_A_OJO__?.viewerSession;
    if (vs) vs.onGyroOverlayNeeded = () => {};
  });
}

async function answerCurrentModuleOnce(page, labelHint = null) {
  await page.evaluate((hint) => {
    const mod = window.__OJO_A_OJO__?.viewerSession?.activeModule;
    if (!mod) return;
    const buttons = mod.getInteractables?.() ?? [];
    const pick =
      (hint &&
        buttons.find((b) => String(b.userData?.label ?? '').includes(hint))) ||
      buttons.find((b) => {
        const label = String(b.userData?.label ?? '');
        return (
          label.includes('Equilibrado') ||
          label.includes('Convexa') ||
          label.includes('Cóncava') ||
          label.includes('iguales') ||
          label.includes('Sobresale') ||
          label.includes('No veo')
        );
      }) ||
      buttons[0];
    if (pick) mod.onGazeSelect?.(pick);
  }, labelHint);
}

async function openModuleAndAnswerOnce(page, index, labelHint = null) {
  await page.getByRole('button', { name: 'Abrir módulo' }).nth(index).click();
  await expect(page.locator('canvas.viewer-canvas')).toBeVisible({ timeout: 15000 });
  await hideGyroOverlay(page);
  await answerCurrentModuleOnce(page, labelHint);
  await expect(page.getByRole('heading', { name: /Pruebas 3D/i })).toBeVisible({ timeout: 15000 });
}

async function startCardboardFlow(page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.removeItem('ojo-a-ojo-results-v1');
    localStorage.removeItem('ojo-a-ojo-calibration-v1');
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: /Ojo a Ojo/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Calibración/i })).toHaveCount(0);
  await page.screenshot({ path: path.join(ARTIFACTS, 'home.png'), fullPage: true });
  await page.getByRole('button', { name: /Comenzar con Cardboard/i }).click();
  await expect(page).toHaveURL(/\/calibracion\/?$/);
  await page.getByRole('button', { name: /Guardar y continuar/i }).click();
  await expect(page).toHaveURL(/\/sesion\/?$/);
  await expect(page.getByRole('heading', { name: /Pruebas 3D/i })).toBeVisible();
}

test('Ojo a Ojo — flujo Cardboard completo sin errores WebGL', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await startCardboardFlow(page);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-calibration-modules.png'), fullPage: true });

  const moduleShots = [
    '03-modulo-balance.png',
    '04-modulo-hollow.png',
    '05-modulo-ames.png',
    '06-modulo-rds.png',
  ];

  for (let i = 0; i < moduleShots.length; i++) {
    await page.getByRole('button', { name: 'Abrir módulo' }).nth(i).click();
    const canvas = page.locator('canvas.viewer-canvas');
    await expect(canvas).toBeVisible({ timeout: 15000 });
    const dwellMs = await page.evaluate(
      () => window.__OJO_A_OJO__?.viewerSession?.gaze?.dwellMs ?? 0
    );
    expect(dwellMs).toBe(3000);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, moduleShots[i]), fullPage: true });
    await page.evaluate(() => window.__OJO_A_OJO__?.viewerSession?.completeForE2e());
    await expect(page.getByRole('heading', { name: /Pruebas 3D/i })).toBeVisible({ timeout: 15000 });
  }

  const saved = await page.evaluate(() => {
    const raw = localStorage.getItem('ojo-a-ojo-results-v1');
    return raw ? JSON.parse(raw) : null;
  });
  expect(saved?.modules?.balance?.imbalanceRatio).toBeDefined();
  expect(saved?.modules?.['hollow-mask']?.stereoPercept).toBeTruthy();
  expect(saved?.modules?.ames?.stereoJudgment).toBeTruthy();
  expect(saved?.modules?.rds?.stereoDepth).toBeTruthy();

  await page.getByRole('button', { name: /Finalizar y ver resumen/i }).click();
  await expect(page).toHaveURL(/\/resumen\/?$/);
  await expect(page.getByRole('heading', { name: /Tu resumen fácil/i })).toBeVisible();

  const summary = page.getByTestId('summary-table');
  await expect(summary).not.toContainText('No hiciste esta prueba');
  await expect(summary).not.toContainText(/incomplet/i);
  await expect(page.getByTestId('summary-card-balance')).toBeVisible();
  await expect(page.getByTestId('summary-card-hollow-mask')).toBeVisible();
  await expect(page.getByTestId('summary-card-ames')).toBeVisible();
  await expect(page.getByTestId('summary-card-rds')).toBeVisible();
  await expect(page.getByTestId('summary-metrics-balance')).toContainText(/1 respuesta/);
  await expect(page.getByTestId('summary-metrics-rds')).toContainText(/Relieve:/);
  await expect(page.getByTestId('summary-global')).toContainText(/.+/);

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-resumen.png'), fullPage: true });

  const webglOk = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(webglOk).toBeTruthy();

  const severe = [...consoleErrors, ...pageErrors].filter(
    (t) => !t.includes('Fullscreen') && !t.includes('requestFullscreen')
  );
  expect(severe, `Errores de consola/página: ${severe.join('\n')}`).toHaveLength(0);
});

test('Recorrido secuencial — 4 módulos, tarjetas y JSON completos', async ({ page }) => {
  await startCardboardFlow(page);
  await page.getByRole('button', { name: /Recorrido secuencial/i }).click();

  const moduleOrder = ['balance', 'hollow-mask', 'ames', 'rds'];
  for (let m = 0; m < moduleOrder.length; m++) {
    await expect(page.locator('canvas.viewer-canvas')).toBeVisible({ timeout: 20000 });
    await completeSequentialModule(page, moduleOrder[m]);
    if (m < moduleOrder.length - 1) {
      await expect
        .poll(async () => page.locator('canvas.viewer-canvas').isVisible(), { timeout: 20000 })
        .toBeTruthy();
    }
  }

  await expect(page).toHaveURL(/\/resumen\/?$/);
  await expect(page.getByRole('heading', { name: /Tu resumen fácil/i })).toBeVisible();

  const summary = page.getByTestId('summary-table');
  await expect(summary).not.toContainText('No hiciste esta prueba');
  await expect(summary).not.toContainText(/incomplet/i);
  for (const id of moduleOrder) {
    await expect(page.getByTestId(`summary-card-${id}`)).toBeVisible();
    await expect(page.getByTestId(`summary-metrics-${id}`)).toContainText(/.+/);
  }

  const parsed = await page.evaluate(() => {
    const raw = localStorage.getItem('ojo-a-ojo-results-v1');
    return raw ? JSON.parse(raw) : null;
  });
  expect(parsed?.modules?.balance?.imbalanceRatio).toBeDefined();
  expect(parsed?.modules?.['hollow-mask']?.stereoPercept).toBeTruthy();
  expect(parsed?.modules?.ames?.stereoJudgment).toBeTruthy();
  expect(parsed?.modules?.rds?.stereoDepth).toBeTruthy();

  const exportOk = await page.evaluate(() => {
    const snap = JSON.parse(JSON.stringify(window.__OJO_A_OJO__.appState.session));
    return ['balance', 'hollow-mask', 'ames', 'rds'].every((id) => Boolean(snap.modules?.[id]));
  });
  expect(exportOk).toBeTruthy();
});

test.describe('Una respuesta por módulo — completo en sesión y resumen', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test('los 4 módulos quedan completos tras una sola respuesta', async ({ page }) => {
    await startCardboardFlow(page);
    const hints = ['Equilibrado', 'Cóncava', 'iguales', 'Sobresale'];
    for (let i = 0; i < 4; i++) {
      await openModuleAndAnswerOnce(page, i, hints[i]);
      await expect(page.getByTestId(`module-saved-${MODULE_IDS[i]}`)).toBeVisible();
    }

    const mods = await page.evaluate(() => {
      const raw = localStorage.getItem('ojo-a-ojo-results-v1');
      return raw ? JSON.parse(raw).modules ?? {} : {};
    });
    for (const id of MODULE_IDS) {
      expect(mods[id]).toBeTruthy();
      expect(mods[id].partial).not.toBe(true);
      expect(mods[id].singleShot).toBe(true);
    }

    await page.getByRole('button', { name: /Finalizar y ver resumen/i }).click();
    await expect(page.getByRole('heading', { name: /Tu resumen fácil/i })).toBeVisible();
    const table = page.getByTestId('summary-table');
    await expect(table).not.toContainText(/incomplet/i);
    for (const id of MODULE_IDS) {
      await expect(page.getByTestId(`summary-module-verdict-${id}`)).toBeVisible();
    }
  });

  test('Balance: una respuesta guarda resultado completo (no parcial)', async ({ page }) => {
    await startCardboardFlow(page);
    await openModuleAndAnswerOnce(page, 0, 'Domina Izquierda');
    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem('ojo-a-ojo-results-v1');
      const m = raw ? JSON.parse(raw).modules?.balance : null;
      return m;
    });
    expect(stored?.balanceChoice).toBe('left');
    expect(stored?.partial).toBe(false);
    expect(stored?.singleShot).toBe(true);
  });
});

test.describe('Resumen — conclusiones globales y por módulo', () => {
  test.use({ viewport: { width: 844, height: 390 } });

  async function seedAndOpenSummary(page, modules) {
    await page.goto('/');
    const now = new Date().toISOString();
    await page.evaluate(
      ({ modules: mods, now: t }) => {
        localStorage.setItem(
          'ojo-a-ojo-results-v1',
          JSON.stringify({ modules: mods, startedAt: t, finishedAt: t })
        );
      },
      { modules, now }
    );
    await page.goto('/resumen');
    await expect(page.getByRole('heading', { name: /Tu resumen fácil/i })).toBeVisible();
  }

  test('sin señales — global y módulos', async ({ page }) => {
    await seedAndOpenSummary(page, {
      balance: {
        moduleId: 'balance',
        balanceChoice: 'balanced',
        imbalanceRatio: 1,
        partial: false,
        singleShot: true,
        trials: 1,
      },
      'hollow-mask': { stereoPercept: 'concave', partial: false, singleShot: true },
      ames: { stereoJudgment: 'equal', partial: false, singleShot: true },
      rds: { stereoDepth: 'near', partial: false, singleShot: true },
    });
    await expect(page.getByTestId('summary-level-label')).toHaveText('Sin señales');
    await expect(page.getByTestId('summary-module-level-balance')).toHaveText('Sin señales');
    await expect(page.getByTestId('summary-module-level-rds')).toHaveText('Sin señales');
    await page.screenshot({ path: path.join(ARTIFACTS, 'summary-no-signs.png'), fullPage: true });
  });

  test('señales claras — global y módulos', async ({ page }) => {
    await seedAndOpenSummary(page, {
      balance: {
        moduleId: 'balance',
        balanceChoice: 'left',
        imbalanceRatio: 1.35,
        partial: false,
        singleShot: true,
        trials: 1,
      },
      'hollow-mask': { stereoPercept: 'concave', partial: false, singleShot: true },
      ames: { stereoJudgment: 'equal', partial: false, singleShot: true },
      rds: { stereoDepth: 'none', partial: false, singleShot: true },
    });
    await expect(page.getByTestId('summary-level-label')).toHaveText('Señales claras');
    await expect(page.getByTestId('summary-module-level-balance')).toHaveText('Señales leves');
    await expect(page.getByTestId('summary-module-level-rds')).toHaveText('Señales claras');
    await page.screenshot({ path: path.join(ARTIFACTS, 'summary-clear-signs.png'), fullPage: true });
  });
});

test('Empezar medición de 0 — borra los cuatro módulos en /sesion', async ({ page }) => {
  await startCardboardFlow(page);
  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem(
      'ojo-a-ojo-results-v1',
      JSON.stringify({
        modules: {
          balance: {
            moduleId: 'balance',
            balanceChoice: 'right',
            imbalanceRatio: 0.65,
            partial: false,
            singleShot: true,
            trials: 1,
          },
          'hollow-mask': { stereoPercept: 'convex' },
          ames: { stereoJudgment: 'equal' },
          rds: { stereoDepth: 'near' },
        },
        startedAt: now,
        finishedAt: null,
      })
    );
  });
  await page.reload();
  await expect(page.getByTestId('module-saved-balance')).toBeVisible();
  await expect(page.getByTestId('module-saved-rds')).toBeVisible();

  page.once('dialog', (d) => d.accept());
  await page.getByTestId('btn-clear-all').click();
  await expect(page.getByTestId('module-saved-balance')).toHaveCount(0);
  await expect(page.getByTestId('module-saved-hollow-mask')).toHaveCount(0);

  const empty = await page.evaluate(() => {
    const raw = localStorage.getItem('ojo-a-ojo-results-v1');
    const data = raw ? JSON.parse(raw) : null;
    return Object.keys(data?.modules ?? {}).length;
  });
  expect(empty).toBe(0);

  await page.getByRole('button', { name: /Finalizar y ver resumen/i }).click();
  await expect(page).toHaveURL(/\/?$/);
});

test('Router SPA — resumen sin sesión redirige a inicio', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('ojo-a-ojo-results-v1'));
  await page.goto('/resumen');
  await expect(page).toHaveURL(/\/?$/);
  await expect(page.getByRole('heading', { name: /Ojo a Ojo/i })).toBeVisible();
});

test('Capturas de entrega en artifacts', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.removeItem('ojo-a-ojo-results-v1');
    localStorage.removeItem('ojo-a-ojo-calibration-v1');
  });
  await page.reload();
  await page.screenshot({ path: path.join(ARTIFACTS, 'home.png'), fullPage: true });
  await page.screenshot({ path: path.join(ARTIFACTS, 'landing-desktop.png'), fullPage: true });

  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await page.screenshot({ path: path.join(ARTIFACTS, 'landing-mobile-landscape.png'), fullPage: true });

  await page.evaluate(() => {
    localStorage.setItem(
      'ojo-a-ojo-calibration-v1',
      JSON.stringify({
        ppi: 400,
        ppiManual: true,
        ipdMm: 63.9,
        k1: 0.33582564,
        k2: 0.55348791,
        lensEyeDistanceMm: 39.3,
        noniusOffsetPx: 0,
        gyroEnabled: true,
      })
    );
  });
  await page.getByRole('button', { name: /Comenzar con Cardboard/i }).click();
  await page.screenshot({ path: path.join(ARTIFACTS, 'calibration-landscape.png'), fullPage: true });
  await page.getByRole('button', { name: /Guardar y continuar/i }).click();

  await page.evaluate(() => {
    const now = new Date().toISOString();
    localStorage.setItem(
      'ojo-a-ojo-results-v1',
      JSON.stringify({
        modules: {
          balance: {
            moduleId: 'balance',
            balanceChoice: 'balanced',
            imbalanceRatio: 1,
            partial: false,
            singleShot: true,
            trials: 1,
          },
          'hollow-mask': { stereoPercept: 'concave' },
          ames: { stereoJudgment: 'right' },
          rds: { stereoDepth: 'near', disparityPx: 6 },
        },
        startedAt: now,
        finishedAt: null,
      })
    );
  });
  await page.reload();
  await expect(page.getByTestId('module-saved-balance')).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACTS, 'session-hub.png'), fullPage: true });
  await page.evaluate(() => localStorage.removeItem('ojo-a-ojo-results-v1'));
  await page.reload();

  const sceneNames = [
    ['scene-dicoptic.png', 0],
    ['scene-hollow-mask.png', 1],
    ['scene-ames-room.png', 2],
    ['scene-rds.png', 3],
  ];

  for (const [file, index] of sceneNames) {
    await page.getByRole('button', { name: 'Abrir módulo' }).nth(index).click();
    await expect(page.locator('canvas.viewer-canvas')).toBeVisible({ timeout: 15000 });
    await page.evaluate(() => {
      const overlay = document.getElementById('gyro-overlay');
      if (overlay) overlay.hidden = true;
      const vs = window.__OJO_A_OJO__?.viewerSession;
      if (vs) {
        vs.onGyroOverlayNeeded = () => {};
        void vs.activateGyro({ assumeGranted: true });
      }
      window.dispatchEvent(
        new DeviceOrientationEvent('deviceorientation', { alpha: 200, beta: 45, gamma: 8 })
      );
    });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(ARTIFACTS, file), fullPage: true });
    await page.evaluate(() => window.__OJO_A_OJO__?.viewerSession?.completeForE2e());
    await expect(page.getByRole('heading', { name: /Pruebas 3D/i })).toBeVisible({ timeout: 15000 });
  }

  await page.getByRole('button', { name: /Finalizar y ver resumen/i }).click();
  await expect(page.getByRole('heading', { name: /Tu resumen fácil/i })).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACTS, 'summary.png'), fullPage: true });
});