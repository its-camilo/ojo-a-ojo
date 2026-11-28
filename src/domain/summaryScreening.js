/**
 * Reglas de síntesis para el resumen «para dummies» (tamizaje exploratorio, no diagnóstico).
 *
 * Señales principales (a partir de los datos guardados):
 * - balanceDesequilibrado: el usuario no dijo «Equilibrado» (IR fuera de ~0,85–1,15 o choice left/right).
 * - estereoFloja: RDS «no veo relieve» (depth === 'none').
 *
 * Nivel global:
 * - 'clear' (Señales claras): balanceDesequilibrado AND estereoFloja.
 * - 'mild' (Señales leves): exactamente uno de los dos.
 * - 'none' (Sin señales): ninguno de los dos (aunque falten pruebas, si lo hecho no activa señales).
 *
 * Apoyo (no suben el nivel por sí solos):
 * - Máscara cóncava → buen apoyo de profundidad 3D.
 * - Máscara convexa → ilusión habitual.
 * - Ames: registro de si el usuario vio tamaños distintos o iguales.
 */

import {
  amesJudgment,
  balanceChoice,
  balanceImbalanceRatio,
  hasModuleRecord,
  hollowPercept,
  isLegacyPartialRound,
  isModuleComplete,
  rdsDepth,
} from './moduleResults.js';

export const SCREENING_LEVEL = {
  none: 'none',
  mild: 'mild',
  clear: 'clear',
  incomplete: 'incomplete',
};

const IR_BALANCED_MIN = 0.85;
const IR_BALANCED_MAX = 1.15;

export function balanceIsUneven(m) {
  if (!m) return false;
  const choice = balanceChoice(m);
  if (choice === 'left' || choice === 'right') return true;
  if (choice === 'balanced') return false;
  const ir = balanceImbalanceRatio(m);
  if (typeof ir !== 'number' || !Number.isFinite(ir)) return false;
  return ir < IR_BALANCED_MIN || ir > IR_BALANCED_MAX;
}

export function stereopsisWeak(mods) {
  const rds = mods.rds;
  if (!hasModuleRecord(rds, 'rds')) return false;
  return rdsDepth(rds) === 'none';
}

export function stereopsisGood(mods) {
  let good = 0;
  const hm = mods['hollow-mask'];
  if (hollowPercept(hm) === 'concave') good += 1;
  const rd = rdsDepth(mods.rds);
  if (rd === 'near' || rd === 'far') good += 1;
  return good;
}

export function countIncomplete(mods) {
  const ids = ['balance', 'hollow-mask', 'ames', 'rds'];
  return ids.filter((id) => hasModuleRecord(mods[id], id) && !isModuleComplete(mods[id], id)).length;
}

export function countMissing(mods) {
  const ids = ['balance', 'hollow-mask', 'ames', 'rds'];
  return ids.filter((id) => !hasModuleRecord(mods[id], id)).length;
}

/**
 * @returns {{ level: string, balanceUneven: boolean, stereoWeak: boolean, supportGood: number, missing: number, incomplete: number }}
 */
export function assessScreeningLevel(mods) {
  const missing = countMissing(mods);
  const incomplete = countIncomplete(mods);
  const balanceUneven = balanceIsUneven(mods.balance);
  const stereoWeak = stereopsisWeak(mods);
  const supportGood = stereopsisGood(mods);

  if (missing === 4) {
    return { level: SCREENING_LEVEL.incomplete, balanceUneven, stereoWeak, supportGood, missing, incomplete };
  }

  let level = SCREENING_LEVEL.none;
  if (balanceUneven && stereoWeak) level = SCREENING_LEVEL.clear;
  else if (balanceUneven || stereoWeak) level = SCREENING_LEVEL.mild;

  return { level, balanceUneven, stereoWeak, supportGood, missing, incomplete };
}

export function levelHeadline(level) {
  switch (level) {
    case SCREENING_LEVEL.clear:
      return '¿Podría haber señales de ojo vago?';
    case SCREENING_LEVEL.mild:
      return '¿Alguna señal leve?';
    case SCREENING_LEVEL.incomplete:
      return 'Aún no podemos resumir todo';
    default:
      return 'Sin señales claras en este tamizaje';
  }
}

export function levelShortLabel(level) {
  switch (level) {
    case SCREENING_LEVEL.clear:
      return 'Señales claras';
    case SCREENING_LEVEL.mild:
      return 'Señales leves';
    case SCREENING_LEVEL.incomplete:
      return 'Faltan pruebas';
    default:
      return 'Sin señales';
  }
}

export function dominancePlain(mods) {
  const m = mods.balance;
  if (!hasModuleRecord(m, 'balance')) return null;
  const choice = balanceChoice(m);
  if (choice === 'left') return 'Parece que tu cerebro le hace más caso al ojo izquierdo.';
  if (choice === 'right') return 'Parece que tu cerebro le hace más caso al ojo derecho.';
  if (choice === 'balanced') return 'En el balance, dijiste que ambos ojos se veían parejos.';
  const eye =
    typeof balanceImbalanceRatio(m) === 'number'
      ? imbalanceToEye(balanceImbalanceRatio(m))
      : null;
  if (eye === 'left') return 'En el balance, un lado pidió más luz que el otro; puede ser el ojo izquierdo el que guía.';
  if (eye === 'right') return 'En el balance, un lado pidió más luz que el otro; puede ser el ojo derecho el que guía.';
  if (eye === 'balanced') return 'En el balance, ambos ojos parecieron parejos.';
  return null;
}

export function stereopsisPlain(mods) {
  const rd = rdsDepth(mods.rds);
  if (!hasModuleRecord(mods.rds, 'rds')) return null;
  if (rd === 'none') return 'En los puntos 3D no viste relieve: la visión en profundidad con ambos ojos fue floja en esta prueba.';
  if (rd === 'near' || rd === 'far') return 'En los puntos 3D sí viste una figura en relieve: buena pista de que los dos ojos combinan bien.';
  return null;
}

function imbalanceToEye(ir) {
  if (ir >= IR_BALANCED_MIN && ir <= IR_BALANCED_MAX) return 'balanced';
  if (ir < IR_BALANCED_MIN) return 'right';
  return 'left';
}

/**
 * Nivel por módulo (tamizaje, no diagnóstico).
 *
 * balance: equilibrado → none; domina un ojo → mild.
 * hollow: cóncava → none; convexa → mild (ilusión habitual con dos ojos).
 * ames: iguales → none; distinto tamaño → mild (cuarto engaña).
 * rds: relieve visto → none; no relieve → clear (señal fuerte en esta prueba).
 */
export function assessModuleLevel(id, m) {
  if (!hasModuleRecord(m, id) || !isModuleComplete(m, id)) {
    return {
      level: SCREENING_LEVEL.incomplete,
      headline: 'Sin conclusión aún',
      extent: '',
      meaning: 'No hiciste esta prueba o quedó a medias en una sesión muy antigua.',
    };
  }

  switch (id) {
    case 'balance': {
      const uneven = balanceIsUneven(m);
      const choice = balanceChoice(m);
      let extent = 'Ambos ojos parecieron parejos en esta prueba.';
      if (choice === 'left' || imbalanceToEye(balanceImbalanceRatio(m) ?? 1) === 'left') {
        extent = 'Dijiste que el ojo izquierdo mandaba un poco más (más claro).';
      } else if (choice === 'right' || imbalanceToEye(balanceImbalanceRatio(m) ?? 1) === 'right') {
        extent = 'Dijiste que el ojo derecho mandaba un poco más (más claro).';
      }
      return {
        level: uneven ? SCREENING_LEVEL.mild : SCREENING_LEVEL.none,
        headline: uneven ? '¿Un ojo lleva más peso?' : 'Parejo entre ojos',
        extent,
        meaning: uneven
          ? 'En este tamizaje es una señal leve: tu cerebro pudo favorecer un ojo. No significa que tengas ojo vago.'
          : 'En esta prueba ningún ojo pareció mandar claramente sobre el otro.',
      };
    }
    case 'hollow-mask': {
      const p = hollowPercept(m);
      if (p === 'concave') {
        return {
          level: SCREENING_LEVEL.none,
          headline: 'Buena pista con dos ojos',
          extent: 'Viste la cara hueca por dentro.',
          meaning:
            'Con ambos ojos juntos pudiste ver el hueco real. Eso apoya que la visión en 3D funcionó aquí; no es un diagnóstico.',
        };
      }
      return {
        level: SCREENING_LEVEL.mild,
        headline: 'Ilusión habitual',
        extent: 'Viste la cara saliendo hacia ti.',
        meaning:
          'Con ambos ojos mucha gente ve la cara convexa aunque sea hueca; el cerebro prefiere caras que «salen». Es común y, sola, no indica enfermedad.',
      };
    }
    case 'ames': {
      const j = amesJudgment(m);
      if (j === 'equal') {
        return {
          level: SCREENING_LEVEL.none,
          headline: 'Tamaños parejos',
          extent: 'Las dos figuras te parecieron del mismo tamaño.',
          meaning:
            'Con ambos ojos pudiste juzgar el tamaño sin que una dominara; el cuarto engaña, así que esto es solo una pista más del tamizaje.',
        };
      }
      const side = j === 'left' ? 'izquierda' : 'derecha';
      return {
        level: SCREENING_LEVEL.mild,
        headline: 'Una figura pareció más grande',
        extent: `La figura de la ${side} te pareció más grande.`,
        meaning:
          'Con ambos ojos el cuarto de Ames trata de engañarte con el tamaño. Esta respuesta es apoyo, no prueba de ojo vago por sí sola.',
      };
    }
    case 'rds': {
      const d = rdsDepth(m);
      if (d === 'none') {
        return {
          level: SCREENING_LEVEL.clear,
          headline: '¿No ves relieve aquí?',
          extent: 'No diste a ver figura en relieve entre los puntos.',
          meaning:
            'Con ambos ojos esta prueba busca profundidad fina. No verla es una señal clara en este filtro casero; puede ser cansancio o algo que un profesional debe revisar.',
        };
      }
      return {
        level: SCREENING_LEVEL.none,
        headline: 'Sí hubo relieve',
        extent: d === 'near' ? 'Viste la figura saliendo hacia ti.' : 'Viste la figura más atrás.',
        meaning:
          'Con ambos ojos sacaste una figura oculta entre puntos: buena pista de estereopsis (visión 3D) en este tamizaje.',
      };
    }
    default:
      return {
        level: SCREENING_LEVEL.none,
        headline: 'Registrado',
        extent: '',
        meaning: '',
      };
  }
}

export function moduleLevelShortLabel(level) {
  return levelShortLabel(level);
}

export function trafficClassForLevel(level) {
  switch (level) {
    case SCREENING_LEVEL.clear:
      return 'traffic--red';
    case SCREENING_LEVEL.mild:
      return 'traffic--amber';
    case SCREENING_LEVEL.incomplete:
      return 'traffic--gray';
    default:
      return 'traffic--green';
  }
}

export function nextStepsText(level) {
  switch (level) {
    case SCREENING_LEVEL.clear:
      return 'En este primer filtro salieron varias pistas juntas. Lo sensato es contárselo a un optómetra u oftalmólogo para una revisión completa.';
    case SCREENING_LEVEL.mild:
      return 'Solo vimos una pista suave. Si te preocupa o se repite en otro día, pide una valoración profesional.';
    case SCREENING_LEVEL.incomplete:
      return 'Termina las pruebas que faltan en el visor; luego vuelve aquí para una lectura más útil.';
    default:
      return 'En esta sesión no vimos combinaciones preocupantes. Si igual tienes molestias o ves doble, consulta igual con un profesional.';
  }
}