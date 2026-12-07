import scopesRaw from '../data/scopes.json';
import type { Perspective, ScopeData, ScopeId } from '../types';

export const SCOPES: ScopeData[] = scopesRaw as ScopeData[];

const SCOPE_MAP = new Map<ScopeId, ScopeData>(SCOPES.map((s) => [s.id, s]));

export function getScopeData(scopeId: ScopeId): ScopeData {
  const s = SCOPE_MAP.get(scopeId);
  if (!s) throw new Error(`Unknown scopeId: ${scopeId}`);
  return s;
}

/** PUBG GameUserSettings.ini LastConvertedSensitivity = 0.002 * 10^(S / 50) */
export function sliderToLastConverted(slider: number): number {
  return 0.002 * Math.pow(10, slider / 50);
}

export function lastConvertedToSlider(lastConverted: number): number {
  return 50 * Math.log10(Math.max(lastConverted, 1e-6) / 0.002);
}

export function getBaseHfovDeg(perspective: Perspective, fppFov: number): number {
  if (perspective === 'TPP') return 80;
  return Math.max(80, Math.min(103, fppFov));
}

export function getEffectiveHfovDeg(
  scopeId: ScopeId,
  perspective: Perspective,
  fppFov: number
): number {
  const base = getBaseHfovDeg(perspective, fppFov);
  const scope = getScopeData(scopeId);
  if (scope.fixedHfovDeg !== null) {
    return scope.fixedHfovDeg;
  }
  return base / scope.magnification;
}

/**
 * Tangent-ratio zoom scaling relative to base HFOV.
 * General = 1.0; higher-magnification scopes scale down angular speed proportionally to tan(fov/2).
 */
export function getScopeZoomFactor(
  scopeId: ScopeId,
  perspective: Perspective,
  fppFov: number
): number {
  if (scopeId === 'general') return 1.0;
  const baseHfov = getBaseHfovDeg(perspective, fppFov);
  const scopeHfov = getEffectiveHfovDeg(scopeId, perspective, fppFov);
  const toRad = Math.PI / 180;
  return Math.tan((scopeHfov / 2) * toRad) / Math.tan((baseHfov / 2) * toRad);
}

/** Degrees of camera yaw per raw mouse count */
export function degreesPerCount(
  slider: number,
  scopeId: ScopeId,
  perspective: Perspective,
  fppFov: number
): number {
  const lastConv = sliderToLastConverted(slider);
  const zoom = getScopeZoomFactor(scopeId, perspective, fppFov);
  return 2.5 * lastConv * zoom;
}

/** Physical centimeters of mouse travel for a 360-degree turn */
export function sliderToCm360(
  slider: number,
  dpi: number,
  scopeId: ScopeId,
  perspective: Perspective,
  fppFov: number
): number {
  const degPerCount = degreesPerCount(slider, scopeId, perspective, fppFov);
  return (360 / (degPerCount * dpi)) * 2.54;
}

/** Inverse of sliderToCm360 */
export function cm360ToSlider(
  cm360: number,
  dpi: number,
  scopeId: ScopeId,
  perspective: Perspective,
  fppFov: number
): number {
  const zoom = getScopeZoomFactor(scopeId, perspective, fppFov);
  const degPerCount = (360 * 2.54) / (cm360 * dpi);
  const lastConv = degPerCount / (2.5 * zoom);
  return lastConvertedToSlider(lastConv);
}

/** Convert an 800-DPI reference slider value to the equivalent slider at targetDpi */
export function equivalentSliderAtDpi(sliderAt800: number, targetDpi: number): number {
  return sliderAt800 - 50 * Math.log10(Math.max(targetDpi, 100) / 800);
}

/** Convert a linear speed multiplier k (e.g. 0.7..1.4) to slider offset */
export function speedMultiplierToDeltaSlider(k: number): number {
  return 50 * Math.log10(Math.max(k, 0.1));
}

export function deltaSliderToSpeedMultiplier(deltaSlider: number): number {
  return Math.pow(10, deltaSlider / 50);
}

export function clampSlider(slider: number): number {
  return Math.max(1, Math.min(100, Math.round(slider)));
}

/** Convert horizontal FOV (degrees) + viewport aspect ratio into Three.js vertical FOV (degrees) */
export function hfovToVfovDeg(hfovDeg: number, aspect: number): number {
  const toRad = Math.PI / 180;
  const hRad = hfovDeg * toRad;
  const vRad = 2 * Math.atan(Math.tan(hRad / 2) / Math.max(aspect, 0.5));
  return vRad / toRad;
}
