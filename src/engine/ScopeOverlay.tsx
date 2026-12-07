import React from 'react';
import type { ScopeId } from '../types';
import { getScopeData } from '../algo/sensitivity';

interface ScopeOverlayProps {
  scopeId: ScopeId;
  hitFlash: 'none' | 'body' | 'head';
}

export const ScopeOverlay: React.FC<ScopeOverlayProps> = ({ scopeId, hitFlash }) => {
  const scope = getScopeData(scopeId);
  const reticle = scope.reticle;
  const isMagnified = reticle === '4x' || reticle === '6x' || reticle === '8x';

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {/* Scope vignette for 4x / 6x / 8x */}
      {isMagnified && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at center, transparent 36%, rgba(0,0,0,0.92) 41%, rgba(0,0,0,0.98) 100%)',
          }}
        />
      )}

      <svg
        width="360"
        height="360"
        viewBox="-180 -180 360 360"
        style={{ position: 'relative', zIndex: 2 }}
      >
        {reticle === 'hipfire' && (
          <g stroke="#ffffff" strokeWidth="1.8" opacity="0.9">
            <line x1="-16" y1="0" x2="-6" y2="0" />
            <line x1="6" y1="0" x2="16" y2="0" />
            <line x1="0" y1="-16" x2="0" y2="-6" />
            <line x1="0" y1="6" x2="0" y2="16" />
            <circle cx="0" cy="0" r="1.5" fill="#f2a900" stroke="none" />
          </g>
        )}

        {reticle === 'reddot' && (
          <g>
            <circle cx="0" cy="0" r="46" fill="none" stroke="rgba(20,24,30,0.75)" strokeWidth="4" />
            <circle cx="0" cy="0" r="2.6" fill="#ef4444" />
            <circle cx="0" cy="0" r="5" fill="rgba(239,68,68,0.28)" />
          </g>
        )}

        {reticle === '2x' && (
          <g>
            <circle cx="0" cy="0" r="68" fill="none" stroke="rgba(16,20,26,0.8)" strokeWidth="5" />
            <circle cx="0" cy="0" r="18" fill="none" stroke="#22c55e" strokeWidth="1.5" opacity="0.85" />
            <circle cx="0" cy="0" r="2.2" fill="#22c55e" />
            <line x1="-42" y1="0" x2="-22" y2="0" stroke="#22c55e" strokeWidth="1.4" />
            <line x1="22" y1="0" x2="42" y2="0" stroke="#22c55e" strokeWidth="1.4" />
            <line x1="0" y1="22" x2="0" y2="42" stroke="#22c55e" strokeWidth="1.4" />
          </g>
        )}

        {reticle === '3x' && (
          <g>
            <circle cx="0" cy="0" r="95" fill="none" stroke="rgba(12,15,20,0.85)" strokeWidth="6" />
            <line x1="-90" y1="0" x2="-12" y2="0" stroke="#0f172a" strokeWidth="2" />
            <line x1="12" y1="0" x2="90" y2="0" stroke="#0f172a" strokeWidth="2" />
            <line x1="0" y1="12" x2="0" y2="90" stroke="#0f172a" strokeWidth="2" />
            <path d="M -8 6 L 0 -1 L 8 6" fill="none" stroke="#ef4444" strokeWidth="1.8" />
            <circle cx="0" cy="0" r="1.8" fill="#ef4444" />
          </g>
        )}

        {reticle === '4x' && (
          <g>
            <line x1="-175" y1="0" x2="-16" y2="0" stroke="#111827" strokeWidth="1.8" />
            <line x1="16" y1="0" x2="175" y2="0" stroke="#111827" strokeWidth="1.8" />
            <line x1="0" y1="16" x2="0" y2="175" stroke="#111827" strokeWidth="1.8" />
            <path d="M -8 8 L 0 0 L 8 8" fill="none" stroke="#ef4444" strokeWidth="2" />
            {[28, 52, 78, 108].map((y, idx) => (
              <line key={y} x1={-(10 - idx * 1.5)} y1={y} x2={10 - idx * 1.5} y2={y} stroke="#111827" strokeWidth="1.5" />
            ))}
          </g>
        )}

        {(reticle === '6x' || reticle === '8x') && (
          <g>
            <line x1="-175" y1="0" x2="175" y2="0" stroke="#0f172a" strokeWidth="1.2" />
            <line x1="0" y1="-175" x2="0" y2="175" stroke="#0f172a" strokeWidth="1.2" />
            {[-90, -60, -30, 30, 60, 90].map((v) => (
              <React.Fragment key={v}>
                <line x1={v} y1="-4" x2={v} y2="4" stroke="#0f172a" strokeWidth="1.4" />
                <line x1="-4" y1={v} x2="4" y2={v} stroke="#0f172a" strokeWidth="1.4" />
              </React.Fragment>
            ))}
            <circle cx="0" cy="0" r="2" fill="#ef4444" />
          </g>
        )}

        {/* Hitmarker X */}
        {hitFlash !== 'none' && (
          <g
            stroke={hitFlash === 'head' ? '#ef4444' : '#f2a900'}
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            <line x1="-12" y1="-12" x2="-5" y2="-5" />
            <line x1="12" y1="-12" x2="5" y2="-5" />
            <line x1="-12" y1="12" x2="-5" y2="5" />
            <line x1="12" y1="12" x2="5" y2="5" />
          </g>
        )}
      </svg>
    </div>
  );
};
