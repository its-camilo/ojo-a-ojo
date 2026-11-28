import { appState, finishSession, mergeSessionFromPersistence } from '../../domain/sessionState.js';
import {
  amesJudgment,
  balanceChoice,
  balanceImbalanceRatio,
  hasModuleRecord,
  hollowPercept,
  isLegacyPartialRound,
  isModuleComplete,
  rdsDepth,
} from '../../domain/moduleResults.js';
import {
  assessModuleLevel,
  assessScreeningLevel,
  dominancePlain,
  levelHeadline,
  levelShortLabel,
  moduleLevelShortLabel,
  nextStepsText,
  SCREENING_LEVEL,
  stereopsisPlain,
  trafficClassForLevel,
} from '../../domain/summaryScreening.js';
import { clearSessionResults } from '../../services/storage.js';

const MODULE_ORDER = ['balance', 'hollow-mask', 'ames', 'rds'];

export function renderSummary(root, { onNavigate }) {
  mergeSessionFromPersistence();
  finishSession();
  const mods = appState.session.modules || {};
  const assessment = assessScreeningLevel(mods);
  const cards = MODULE_ORDER.map((id) => buildModuleCard(id, mods[id])).join('');

  const trafficClass =
    assessment.level === SCREENING_LEVEL.clear
      ? 'traffic--red'
      : assessment.level === SCREENING_LEVEL.mild
        ? 'traffic--amber'
        : assessment.level === SCREENING_LEVEL.incomplete
          ? 'traffic--gray'
          : 'traffic--green';

  const dominance = dominancePlain(mods);
  const stereo = stereopsisPlain(mods);
  const detailBits = [dominance, stereo].filter(Boolean);

  root.innerHTML = `
    <main class="screen screen--summary">
      <header class="summary-header">
        <h1>Tu resumen fácil</h1>
        <p class="summary-disclaimer" data-testid="summary-disclaimer">
          Esto es un <strong>prototipo de tamizaje</strong> (un primer filtro en casa). 
          <strong>No es un diagnóstico médico.</strong> La app no puede decir que tienes «ojo vago»; solo indica si en estas pruebas aparecen señales o no.
        </p>
      </header>

      <section class="summary-verdict card" aria-label="Conclusión general" data-testid="summary-verdict">
        <h2 class="verdict-title">${escapeHtml(levelHeadline(assessment.level))}</h2>
        <div class="traffic-light ${trafficClass}" data-testid="summary-traffic">
          <span class="traffic-light__bulb traffic-light__bulb--off" aria-hidden="true"></span>
          <span class="traffic-light__bulb traffic-light__bulb--off" aria-hidden="true"></span>
          <span class="traffic-light__bulb traffic-light__bulb--off" aria-hidden="true"></span>
          <p class="traffic-light__label" data-testid="summary-level-label">${escapeHtml(levelShortLabel(assessment.level))}</p>
        </div>
        <p class="verdict-body" data-testid="summary-global">
          ${escapeHtml(buildVerdictParagraph(assessment, detailBits))}
        </p>
        ${assessment.missing > 0 ? `<p class="hint">Faltan ${assessment.missing} prueba(s). La conclusión usa solo lo que sí hiciste.</p>` : ''}
      </section>

      <section class="summary-next card" data-testid="summary-next-steps">
        <h2>¿Y ahora qué?</h2>
        <p>${escapeHtml(nextStepsText(assessment.level))}</p>
      </section>

      <section class="summary-modules" data-testid="summary-table" aria-label="Cada prueba explicada">
        ${cards}
      </section>

      <section class="card actions-row">
        <button type="button" class="btn btn--primary" id="btn-export">Exportar JSON</button>
        <button type="button" class="btn btn--ghost" id="btn-repeat">Repetir sesión</button>
        <button type="button" class="btn btn--ghost" id="btn-home">Inicio</button>
      </section>
    </main>
  `;

  root.querySelector('#btn-export').onclick = () => {
    const blob = new Blob([JSON.stringify(appState.session, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ojo-a-ojo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  root.querySelector('#btn-repeat').onclick = () => {
    clearSessionResults();
    appState.session = { modules: {}, startedAt: null, finishedAt: null };
    onNavigate('modules', { mode: 'cardboard' });
  };
  root.querySelector('#btn-home').onclick = () => onNavigate('home');
}

function buildVerdictParagraph(assessment, detailBits) {
  const parts = [];
  if (assessment.level === SCREENING_LEVEL.clear) {
    parts.push(
      'En esta sesión coincidieron dos cosas: un ojo pareció mandar más que el otro en el balance, y en los puntos 3D no viste relieve.'
    );
  } else if (assessment.level === SCREENING_LEVEL.mild) {
    parts.push('Vimos una sola pista suave (balance distinto o puntos sin relieve), no las dos a la vez.');
  } else if (assessment.level === SCREENING_LEVEL.incomplete) {
    parts.push('Aún no hay suficientes respuestas completas para una lectura global.');
  } else {
    parts.push('No apareció la combinación que usamos como alerta en este tamizaje.');
  }
  if (detailBits.length) parts.push(detailBits.join(' '));
  if (assessment.supportGood >= 1 && assessment.level !== SCREENING_LEVEL.clear) {
    parts.push('En otras pruebas sí hubo buenas pistas de profundidad 3D; eso es un apoyo positivo.');
  }
  return parts.join(' ');
}

function buildModuleCard(id, m) {
  const copy = MODULE_COPY[id];
  if (!hasModuleRecord(m, id)) {
    return `<article class="summary-module-card summary-module-card--pending" data-testid="summary-card-${id}">
      <h3>${copy.title}</h3>
      <p class="summary-card-section--muted" data-testid="summary-missing-${id}">No hiciste esta prueba.</p>
      <p class="hint">${escapeHtml(copy.why)}</p>
    </article>`;
  }

  const incomplete = !isModuleComplete(m, id);
  const verdict = assessModuleLevel(id, m);
  const partialClass = incomplete ? ' summary-module-card--partial' : '';
  const answered = formatAnswerPlain(id, m, incomplete);
  const trafficClass = trafficClassForLevel(verdict.level);

  return `<article class="summary-module-card${partialClass}" data-testid="summary-card-${id}">
    <h3>${copy.title}</h3>
    <section class="module-verdict ${trafficClass}" data-testid="summary-module-verdict-${id}" aria-label="Conclusión de esta prueba">
      <p class="module-verdict__headline">${escapeHtml(verdict.headline)}</p>
      <div class="traffic-light traffic-light--compact ${trafficClass}">
        <span class="traffic-light__bulb" aria-hidden="true"></span>
        <span class="traffic-light__bulb" aria-hidden="true"></span>
        <span class="traffic-light__bulb" aria-hidden="true"></span>
        <span class="traffic-light__label" data-testid="summary-module-level-${id}">${escapeHtml(moduleLevelShortLabel(verdict.level))}</span>
      </div>
      ${verdict.extent ? `<p class="module-verdict__extent"><strong>Qué tanto:</strong> ${escapeHtml(verdict.extent)}</p>` : ''}
      <p class="module-verdict__meaning">${escapeHtml(verdict.meaning)}</p>
    </section>
    <p class="summary-card-section"><strong>Qué hicimos:</strong> ${escapeHtml(copy.what)}</p>
    <p class="summary-card-section"><strong>Lo que dijiste:</strong> ${escapeHtml(answered)}</p>
    ${incomplete ? '<p class="summary-partial-note">Quedó incompleta en una sesión antigua. Hazla otra vez en el visor.</p>' : ''}
    <details class="summary-tech">
      <summary>Dato técnico</summary>
      <p class="metrics-cell" data-testid="summary-metrics-${id}">${escapeHtml(formatMetrics(id, m))}</p>
    </details>
  </article>`;
}

const MODULE_COPY = {
  balance: {
    title: '1. Balance entre ojos',
    what: 'Cada ojo vio una imagen distinta. Tú dijiste cuál se veía más clara o si iban parejas.',
    why: 'Sirve para ver si un ojo lleva más la cuenta que el otro.',
  },
  'hollow-mask': {
    title: '2. Máscara hueca',
    what: 'Con los dos ojos viste una cara y elegiste si salía hacia ti o se veía hueca.',
    why: 'Ayuda a ver si el cerebro usa bien la visión en 3D.',
  },
  ames: {
    title: '3. Cuarto de Ames',
    what: 'Dos figuras en un cuarto trampa: indicaste cuál parecía más grande o si eran iguales.',
    why: 'Complementa las otras pruebas de profundidad.',
  },
  rds: {
    title: '4. Puntos 3D (RDS)',
    what: 'Entre puntos repetidos a veces se esconde una figura en relieve. Dijiste si la veías salir, hundirse o no ver nada.',
    why: 'Es la prueba clásica de estereopsis (visión 3D con ambos ojos).',
  },
};

function formatAnswerPlain(id, m, partial) {
  if (partial && id === 'balance' && m.partial) {
    return 'Empezaste el balance pero no lo terminaste (dato antiguo de varios ensayos).';
  }
  switch (id) {
    case 'balance': {
      const c = balanceChoice(m);
      if (c === 'balanced') return 'Dijiste que ambos ojos se veían igual de claros (Equilibrado).';
      if (c === 'left') return 'Dijiste que el ojo izquierdo se veía más claro (Domina izquierda).';
      if (c === 'right') return 'Dijiste que el ojo derecho se veía más claro (Domina derecha).';
      const ir = balanceImbalanceRatio(m);
      if (ir != null && ir >= 0.85 && ir <= 1.15) return 'El registro indica ojos bastante parejos.';
      if (ir != null && ir < 0.85) return 'El registro sugiere más peso del ojo derecho.';
      if (ir != null) return 'El registro sugiere más peso del ojo izquierdo.';
      return 'Respuesta guardada.';
    }
    case 'hollow-mask': {
      const p = hollowPercept(m);
      if (!p || partial) return 'Sin respuesta completa.';
      if (p === 'concave') return 'Dijiste que la cara se veía hueca por dentro.';
      if (p === 'convex') return 'Dijiste que la cara salía hacia ti.';
      return `Dijiste: ${p}.`;
    }
    case 'ames': {
      const j = amesJudgment(m);
      if (!j || partial) return 'Sin respuesta completa.';
      if (j === 'equal') return 'Dijiste que las dos figuras parecían del mismo tamaño.';
      if (j === 'left') return 'Dijiste que la de la izquierda parecía más grande.';
      if (j === 'right') return 'Dijiste que la de la derecha parecía más grande.';
      return `Dijiste: ${j}.`;
    }
    case 'rds': {
      const d = rdsDepth(m);
      if (!d || partial) return 'Sin respuesta completa.';
      if (d === 'none') return 'Dijiste que no veías relieve (parecía plano).';
      if (d === 'near') return 'Dijiste que la figura salía hacia ti.';
      if (d === 'far') return 'Dijiste que la figura se hundía.';
      return `Dijiste: ${d}.`;
    }
    default:
      return '—';
  }
}

function formatMetrics(id, m) {
  const fmtNum = (n, d = 2) =>
    typeof n === 'number' && Number.isFinite(n) ? n.toFixed(d).replace('.', ',') : '—';
  switch (id) {
    case 'balance': {
      const choice = balanceChoice(m) ?? '—';
      return `Modo: ${m.singleShot ? '1 respuesta' : 'escalera'} · Elección: ${choice} · IR: ${fmtNum(balanceImbalanceRatio(m))}${m.partial ? ' · parcial' : ''}`;
    }
    case 'hollow-mask':
      return `Percepción: ${hollowPercept(m) ?? '—'}`;
    case 'ames':
      return `Tamaño: ${amesJudgment(m) ?? '—'}`;
    case 'rds':
      return `Relieve: ${rdsDepth(m) ?? '—'}`;
    default:
      return '—';
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}