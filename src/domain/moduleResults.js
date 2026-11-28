/** Lectura unificada de resultados (ronda única + compatibilidad con sesiones antiguas). */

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
      return m.imbalanceRatio != null || m.valid != null;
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

/** Sesión antigua: solo ronda mono guardada como incompleta. */
export function isLegacyPartialRound(m, id) {
  if (id === 'balance') return Boolean(m?.partial);
  if (!m) return false;
  if (m.partial) return true;
  switch (id) {
    case 'hollow-mask':
      return Boolean(m.monoPercept) && !m.stereoPercept && !m.percept;
    case 'ames':
      return Boolean(m.monoJudgment) && !m.stereoJudgment && !m.judgment;
    case 'rds':
      return Boolean(m.monoDepth) && !m.stereoDepth && !m.depth;
    default:
      return false;
  }
}

export function isModuleComplete(m, id) {
  if (!hasModuleRecord(m, id)) return false;
  if (id === 'balance') return !m.partial;
  return !isLegacyPartialRound(m, id);
}