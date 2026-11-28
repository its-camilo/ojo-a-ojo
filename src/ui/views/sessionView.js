import { ViewerSession, MODULE_IDS } from '../../rendering/ViewerSession.js';
import { DeviceOrientationController } from '../../services/deviceOrientation.js';
import {
  appState,
  clearAllModuleResults,
  mergeSessionFromPersistence,
  setState,
} from '../../domain/sessionState.js';

const MODULE_META = [
  { id: 'balance', n: 1, title: 'Balance dicóptico 3D', desc: 'Supresión / dominancia (Martín et al., 2020)' },
  { id: 'hollow-mask', n: 2, title: 'Máscara hueca 3D', desc: 'Disparidad vs prior convexidad (Hill & Bruce, 1993)' },
  { id: 'ames', n: 3, title: 'Cuarto de Ames 3D', desc: 'Perspectiva vs estereopsis (Gehringer & Engel, 1986)' },
  { id: 'rds', n: 4, title: 'RDS 3D grueso', desc: 'Estereopsis global (Julesz, 1960; Bonfanti et al., 2015)' },
];

export function renderSession(root, state, { onNavigate }) {
  let viewer = null;
  let sequenceIndex = null;
  const cal = state.calibration;
  const mode = state.mode || 'cardboard';

  const exitFullscreenIfNeeded = () => {
    if (typeof document === 'undefined' || !document.fullscreenElement) return;
    void document.exitFullscreen().catch(() => {});
  };

  const teardownViewer = () => {
    exitFullscreenIfNeeded();
    if (viewer) {
      viewer.dispose();
      viewer = null;
    }
    setState({ viewerActive: false });
  };

  const paintHub = () => {
    mergeSessionFromPersistence();
    const savedMods = { ...(appState.session?.modules ?? {}) };
    root.innerHTML = `
      <main class="screen screen--modules">
        <header>
          <h1>Pruebas 3D en el visor</h1>
          <p class="lead">Coloque el teléfono en el Cardboard y mire al centro del visor para elegir con <strong>3 s</strong> de fijación; también puede tocar o pulsar Enter.</p>
          <div class="toolbar">
            <label>Modo vista
              <select id="view-mode">
                <option value="0">Estéreo SBS + barril</option>
                <option value="1">Estéreo SBS sin distorsión</option>
                <option value="2">Monocular (depuración)</option>
              </select>
            </label>
            <button type="button" class="btn btn--primary" id="countdown">Entrar al visor (3 s)</button>
          </div>
        </header>
        <ol class="module-list">
          ${MODULE_META.map(
            (m) => `
            <li class="card module-card${savedMods[m.id] ? ' module-card--saved' : ''}">
              <h2>Módulo ${m.n}: ${m.title}
                ${savedMods[m.id] ? `<span class="module-saved-badge" data-testid="module-saved-${m.id}">✓ Registrado</span>` : ''}
              </h2>
              <p>${m.desc}</p>
              <button type="button" class="btn btn--primary" data-module="${m.id}">Abrir módulo</button>
            </li>`
          ).join('')}
        </ol>
        <div class="session-reset-bar">
          <button type="button" class="btn btn--ghost" id="btn-clear-all" data-testid="btn-clear-all">
            Empezar medición de 0
          </button>
          <p class="hint">Borra los resultados de los cuatro módulos de esta sesión.</p>
        </div>
        <div class="actions-row">
          <button type="button" class="btn btn--ghost" id="btn-calib">Calibración</button>
          <button type="button" class="btn btn--ghost" id="btn-seq">Recorrido secuencial</button>
          <button type="button" class="btn btn--secondary" id="btn-summary">Finalizar y ver resumen</button>
        </div>
      </main>
    `;

    root.querySelector('#btn-calib').onclick = () => onNavigate('calibration', { mode });
    root.querySelector('#btn-summary').onclick = () => onNavigate('summary');
    root.querySelectorAll('[data-module]').forEach((btn) => {
      btn.onclick = () => beginModuleFromGesture(btn.dataset.module);
    });
    root.querySelector('#btn-seq')?.addEventListener('click', () => beginModuleFromGesture(MODULE_IDS[0], 0));

    let clearArmed = false;
    const btnClear = root.querySelector('#btn-clear-all');
    btnClear?.addEventListener('click', () => {
      const msg =
        '¿Borrar los resultados de los cuatro módulos? No se puede deshacer.';
      if (!clearArmed && !window.confirm(msg)) {
        clearArmed = true;
        btnClear.textContent = 'Toca otra vez para confirmar';
        setTimeout(() => {
          clearArmed = false;
          btnClear.textContent = 'Empezar medición de 0';
        }, 5000);
        return;
      }
      clearArmed = false;
      btnClear.textContent = 'Empezar medición de 0';
      clearAllModuleResults();
      showHub();
    });
    root.querySelector('#countdown')?.addEventListener('click', () => {
      let n = 3;
      const btn = root.querySelector('#countdown');
      btn.disabled = true;
      const tick = () => {
        btn.textContent = n > 0 ? `Coloque el celular… ${n}` : 'Listo';
        if (n-- > 0) setTimeout(tick, 1000);
        else btn.disabled = false;
      };
      tick();
    });
  };

  const showHub = () => {
    sequenceIndex = null;
    teardownViewer();
    paintHub();
  };

  const exitViewerToHub = () => {
    sequenceIndex = null;
    viewer?.stopModule();
    mergeSessionFromPersistence();
    teardownViewer();
    paintHub();
  };

  const runSequence = (index = 0) => {
    sequenceIndex = index;
    if (index >= MODULE_IDS.length) {
      mergeSessionFromPersistence();
      teardownViewer();
      sequenceIndex = null;
      onNavigate('summary');
      return;
    }
    beginModuleFromGesture(MODULE_IDS[index], index);
  };

  const beginModuleFromGesture = (moduleId, seqIndex = null) => {
    const permissionPromise = DeviceOrientationController.capturePermissionFromGesture();
    if (seqIndex !== null) sequenceIndex = seqIndex;
    else sequenceIndex = null;
    void launchModule(moduleId, { permissionPromise });
  };

  const launchModule = async (moduleId, { permissionPromise = null } = {}) => {
    const viewMode = parseInt(root.querySelector('#view-mode')?.value ?? state.viewMode ?? 0, 10);
    root.innerHTML = `
      <div class="viewer-shell" style="height:100dvh;width:100vw;">
        <div id="viewer-mount" class="viewer-mount" tabindex="0"></div>
        <div id="gyro-overlay" class="gyro-overlay" hidden>
          <p id="gyro-overlay-msg">Tocar para activar giroscopio</p>
          <button type="button" class="btn btn--primary" id="btn-activate-gyro">Tocar para activar giroscopio</button>
        </div>
        <div class="viewer-hud">
          <button type="button" id="btn-recenter" class="btn btn--ghost btn--sm">Recentrar</button>
          <button type="button" class="btn btn--ghost" id="exit-viewer">Salir del módulo</button>
        </div>
      </div>
    `;

    const overlay = root.querySelector('#gyro-overlay');
    const overlayMsg = root.querySelector('#gyro-overlay-msg');
    const btnActivateGyro = root.querySelector('#btn-activate-gyro');
    const btnRecenter = root.querySelector('#btn-recenter');

    const mount = root.querySelector('#viewer-mount');
    setState({ viewerActive: true });
    teardownViewer();

    viewer = new ViewerSession(mount, {
      calibration: cal,
      viewMode,
      mode,
      onGyroOverlayNeeded: (reason) => {
        overlay.hidden = false;
        overlayMsg.textContent =
          reason === 'permission'
            ? 'Se necesita permiso de giroscopio para mover la vista.'
            : 'No hay señal del giroscopio — puede arrastrar con el dedo o toque abajo.';
      },
    });

    if (typeof window !== 'undefined' && window.__OJO_A_OJO__) {
      window.__OJO_A_OJO__.viewerSession = viewer;
    }

    viewer.stereo.setViewMode(viewMode);

    const gyroOpts = {
      permissionPromise,
      assumeGranted: Boolean(cal.gyroEnabled),
    };
    const activated = await viewer.activateGyro(gyroOpts);
    if (activated) {
      overlay.hidden = true;
    }

    btnActivateGyro.onclick = () => {
      const perm = DeviceOrientationController.capturePermissionFromGesture();
      void (async () => {
        const ok = await viewer.activateGyro({ permissionPromise: perm, assumeGranted: true });
        if (ok) overlay.hidden = true;
      })();
    };

    const onRecenter = (e) => {
      e.preventDefault();
      e.stopPropagation();
      viewer.recenterGyro();
    };
    btnRecenter.addEventListener('pointerdown', onRecenter);
    btnRecenter.addEventListener('click', (e) => e.stopPropagation());

    viewer.startModule(moduleId, () => {
      if (sequenceIndex !== null) {
        runSequence(sequenceIndex + 1);
      } else {
        showHub();
      }
    });

    root.querySelector('#exit-viewer').onclick = () => exitViewerToHub();
    mount.focus();
  };

  showHub();

  return teardownViewer;
}