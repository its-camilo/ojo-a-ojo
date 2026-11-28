/** Lectura unificada de resultados (ronda única + compatibilidad con sesiones antiguas). */

/** Respuesta única en Balance (modo por defecto). */
export function balanceChoice(m) {
  return m?.balanceChoice ?? null;
}

export function balanceImbalanceRatio(m) {
  return typeof m?.imbalanceRatio === 'number' ? m.imbalanceRatio : null;
}

export function hollowPercept(m) {
  return m?.stereoPercept ?? m?.percept ?? m?.monoPercept ?? null;
}

export function amesJudgment(m) {
  return m?.stereoJudgment ?? m?.judgment ?? m?.monoJudgment ?? null;
}

export function rdsDepth(m) {
  return m?.stereoDepth ?? m?.depth ?? m?.monoDepth ?? null;
}

export function hasModuleRecord(m, id) {
  if (!m) return false;
  switch (id) {
    case 'balance':
      return m.imbalanceRatio != null || m.valid != null || balanceChoice(m) != null;
    case 'hollow-mask':
      return Boolean(hollowPercept(m));
    case 'ames':
      return Boolean(amesJudgment(m));
    case 'rds':
      return Boolean(rdsDepth(m));
    default:
      return false;
  }
}

/**
 * Normaliza entradas al cargar o guardar: una respuesta con dato usable cuenta como completa.
 */
export function normalizeModuleEntry(id, raw) {
  if (!raw || typeof raw !== 'object') return raw;
  const m = { ...raw };

  switch (id) {
    case 'balance': {
      if (m.balanceChoice || m.singleShot) {
        m.partial = false;
        m.singleShot = true;
      } else if (m.partial && hasModuleRecord(m, id) && (m.trials === 1 || m.balanceChoice)) {
        m.partial = false;
        m.singleShot = true;
      }
      break;
    }
    case 'hollow-mask':
    case 'ames':
    case 'rds': {
      if (hasModuleRecord(m, id)) {
        const stereo =
          id === 'hollow-mask'
            ? m.stereoPercept || m.percept
            : id === 'ames'
              ? m.stereoJudgment || m.judgment
              : m.stereoDepth || m.depth;
        if (stereo) {
          m.partial = false;
          m.singleShot = m.singleShot !== false;
        }
      }
      break;
    }
    default:
      break;
  }
  return m;
}

export function normalizeAllModules(modules) {
  if (!modules || typeof modules !== 'object') return {};
  const ids = ['balance', 'hollow-mask', 'ames', 'rds'];
  const out = { ...modules };
  for (const id of ids) {
    if (out[id]) out[id] = normalizeModuleEntry(id, out[id]);
  }
  return out;
}

/** Sesión antigua: ronda mono sin respuesta estéreo, o balance en escalera cortada. */
export function isLegacyPartialRound(m, id) {
  if (!m) return false;
  if (id === 'balance') {
    if (m.singleShot === true || balanceChoice(m)) return false;
    if (!m.partial) return false;
    return !hasModuleRecord(m, id) || (m.trials != null && m.trials > 1);
  }
  if (!m.partial) return false;
  switch (id) {
    case 'hollow-mask':
      return Boolean(m.monoPercept) && !m.stereoPercept && !m.percept;
    case 'ames':
      return Boolean(m.monoJudgment) && !m.stereoJudgment && !m.judgment;
    case 'rds':
      return Boolean(m.monoDepth) && !m.stereoDepth && !m.depth;
    default:
      return Boolean(m.partial);
  }
}

export function isModuleComplete(m, id) {
  if (!hasModuleRecord(m, id)) return false;
  return !isLegacyPartialRound(m, id);
}