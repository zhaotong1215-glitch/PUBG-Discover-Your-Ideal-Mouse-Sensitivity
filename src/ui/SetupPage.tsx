import React, { useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Crosshair, Monitor, Mouse, SlidersHorizontal } from 'lucide-react';
import { t } from '../i18n';
import type { CurrentSensConfig, Perspective, ScopeId, UserProfile } from '../types';

interface SetupPageProps {
  profile: UserProfile;
  onChange: (next: UserProfile) => void;
  onNext: () => void;
}

const DPI_PRESETS = [400, 800, 1200, 1600, 3200];

const DEFAULT_CURRENT_SENS: CurrentSensConfig = {
  enabled: false,
  scopes: {
    general: 50,
    targeting: 50,
    scoping: 45,
    scope2x: 42,
    scope3x: 40,
    scope4x: 38,
    scope6x: 36,
    scope8x: 35,
  },
  verticalMultiplier: 1.0,
};

const SENS_INPUT_FIELDS: Array<{ id: ScopeId; label: string }> = [
  { id: 'general', label: '常规' },
  { id: 'targeting', label: '瞄准(腰射)' },
  { id: 'scoping', label: '红点/全息' },
  { id: 'scope2x', label: '2 倍镜' },
  { id: 'scope3x', label: '3 倍镜' },
  { id: 'scope4x', label: '4 倍镜' },
  { id: 'scope6x', label: '6 倍镜' },
  { id: 'scope8x', label: '8 倍镜' },
];

export const SetupPage: React.FC<SetupPageProps> = ({ profile, onChange, onNext }) => {
  const dict = t();
  const [detectedMice, setDetectedMice] = useState<string[]>([]);
  const currentSens = profile.currentSens ?? DEFAULT_CURRENT_SENS;
  const [showCurrentSens, setShowCurrentSens] = useState(Boolean(currentSens.enabled));

  useEffect(() => {
    window.electronAPI?.detectMouse?.().then((list) => {
      if (Array.isArray(list) && list.length > 0) {
        setDetectedMice(list);
      }
    }).catch(() => {});
  }, []);

  const setDpi = (val: number) => {
    const clean = Math.max(100, Math.min(25600, Math.round(val) || 800));
    onChange({ ...profile, dpi: clean });
  };

  const setPerspective = (perspective: Perspective) => {
    onChange({
      ...profile,
      perspective,
      fov: perspective === 'TPP' ? 80 : Math.max(80, Math.min(103, profile.fov || 90)),
    });
  };

  const setFov = (fov: number) => {
    const clamped = Math.max(80, Math.min(103, Math.round(fov) || 90));
    onChange({ ...profile, fov: clamped });
  };

  const updateCurrentSens = (patch: Partial<CurrentSensConfig>) => {
    onChange({
      ...profile,
      currentSens: {
        ...currentSens,
        ...patch,
      },
    });
  };

  const updateCurrentScope = (scopeId: ScopeId, val: number) => {
    const clean = Math.max(1, Math.min(100, Math.round(val) || 40));
    updateCurrentSens({
      scopes: {
        ...currentSens.scopes,
        [scopeId]: clean,
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 880, paddingBottom: 20 }}>
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>{dict.setup.heading}</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: 6, fontSize: 14 }}>
          配置你的鼠标 DPI 与 PUBG 视角参数，软件将据此精确还原游戏内的物理转动距离（cm/360）。
        </p>
      </div>

      <div className="tip-banner">
        <AlertTriangle size={18} style={{ flexShrink: 0 }} />
        <span>{dict.app.pointerPrecisionTip}</span>
      </div>

      {/* Mouse DPI Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Mouse size={20} color="var(--accent)" />
            <h2 style={{ fontSize: 16, fontWeight: 600 }}>{dict.setup.dpiLabel}</h2>
          </div>
          {detectedMice.length > 0 && (
            <span className="badge badge-muted">
              {dict.setup.detectedMouse}：{detectedMice[0]}
            </span>
          )}
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{dict.setup.dpiHint}</p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {DPI_PRESETS.map((preset) => (
            <button
              key={preset}
              className={`btn ${profile.dpi === preset ? 'btn-primary' : 'btn-secondary'}`}
              style={{ minWidth: 74, padding: '8px 14px' }}
              onClick={() => setDpi(preset)}
            >
              {preset}
            </button>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8 }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>自定义：</span>
            <input
              type="number"
              className="input mono"
              style={{ width: 110 }}
              min={100}
              max={25600}
              step={50}
              value={profile.dpi}
              onChange={(e) => setDpi(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      {/* Perspective & FOV Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Monitor size={20} color="var(--accent)" />
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{dict.setup.perspectiveLabel}</h2>
        </div>

        <div className="grid-2">
          <button
            className={`selectable-card ${profile.perspective === 'TPP' ? 'selected' : ''}`}
            onClick={() => setPerspective('TPP')}
          >
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>TPP（第三人称）</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{dict.setup.tppDesc}</div>
          </button>

          <button
            className={`selectable-card ${profile.perspective === 'FPP' ? 'selected' : ''}`}
            onClick={() => setPerspective('FPP')}
          >
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>FPP（第一人称）</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{dict.setup.fppDesc}</div>
          </button>
        </div>

        {profile.perspective === 'FPP' && (
          <div
            style={{
              marginTop: 6,
              padding: 16,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-base)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Crosshair size={16} color="var(--accent)" />
                <span style={{ fontWeight: 600, fontSize: 14 }}>{dict.setup.fovLabel}</span>
              </div>
              <input
                type="number"
                className="input mono"
                style={{ width: 84, textAlign: 'center' }}
                min={80}
                max={103}
                value={profile.fov}
                onChange={(e) => setFov(Number(e.target.value))}
              />
            </div>
            <input
              type="range"
              min={80}
              max={103}
              value={profile.fov}
              onChange={(e) => setFov(Number(e.target.value))}
              style={{ accentColor: 'var(--accent)', width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
              <span>80（最窄 / 远目标更大）</span>
              <span>90（默认）</span>
              <span>103（最宽 / 职业常用）</span>
            </div>
          </div>
        )}
      </div>

      {/* Optional Current PUBG Sensitivity Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <SlidersHorizontal size={19} color="var(--accent)" />
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>
                可选：输入我当前的 PUBG 游戏灵敏度作为基准
              </h2>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                不填写也能正常测试；开启后将以你当前的设置作为阶梯采样中心，并在结果页生成新旧对比。
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={currentSens.enabled}
                onChange={(e) => {
                  const en = e.target.checked;
                  updateCurrentSens({ enabled: en });
                  if (en) setShowCurrentSens(true);
                }}
              />
              启用基准
            </label>
            <button
              className="btn btn-ghost"
              style={{ padding: '4px 8px' }}
              onClick={() => setShowCurrentSens((v) => !v)}
            >
              {showCurrentSens ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>

        {showCurrentSens && (
          <div
            style={{
              padding: 14,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-base)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              opacity: currentSens.enabled ? 1 : 0.65,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>当前垂直灵敏度倍率（0.50–2.00）：</span>
              <input
                type="number"
                className="input mono"
                style={{ width: 92 }}
                min={0.5}
                max={2.0}
                step={0.05}
                value={currentSens.verticalMultiplier}
                onChange={(e) =>
                  updateCurrentSens({
                    verticalMultiplier: Math.max(0.5, Math.min(2.0, Number(e.target.value) || 1.0)),
                  })
                }
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
              {SENS_INPUT_FIELDS.map((f) => (
                <div key={f.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{f.label}</span>
                  <input
                    type="number"
                    className="input mono"
                    min={1}
                    max={100}
                    value={currentSens.scopes[f.id] ?? 40}
                    onChange={(e) => updateCurrentScope(f.id, Number(e.target.value))}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" onClick={onNext}>
          {dict.setup.nextWeapons} →
        </button>
      </div>
    </div>
  );
};
