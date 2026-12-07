import React from 'react';
import { Sparkles, Wrench } from 'lucide-react';
import { computeEffectiveWeaponStats } from '../engine/RecoilSim';
import { t } from '../i18n';
import {
  getAttachmentById,
  getBareLoadout,
  getFullLoadout,
  getWeaponById,
  getWeaponLoadout,
  getWeapons,
  resolveWeaponAttachments,
} from '../tests/moduleConfigs';
import type { AttachmentSlot, UserProfile, WeaponCategory, WeaponLoadout } from '../types';

interface WeaponsPageProps {
  profile: UserProfile;
  onChange: (next: UserProfile) => void;
  onBack: () => void;
  onNext: () => void;
}

const CATEGORIES: WeaponCategory[] = ['ar', 'smg', 'dmr', 'sr'];

const FIRE_MODE_LABEL: Record<string, string> = {
  auto: '全自动',
  burst: '连发/单发',
  single: '单发',
};

const SLOT_LABELS: Array<{ slot: AttachmentSlot; label: string }> = [
  { slot: 'muzzle', label: '枪口' },
  { slot: 'grip', label: '握把' },
  { slot: 'mag', label: '弹匣' },
  { slot: 'stock', label: '枪托' },
];

export const WeaponsPage: React.FC<WeaponsPageProps> = ({
  profile,
  onChange,
  onBack,
  onNext,
}) => {
  const dict = t();
  const weapons = getWeapons();
  const selected = new Set(profile.selectedWeapons);

  const toggleWeapon = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) {
      next.delete(id);
    } else {
      if (next.size >= 4) return;
      next.add(id);
    }
    onChange({ ...profile, selectedWeapons: Array.from(next) });
  };

  const updateLoadout = (weaponId: string, loadout: WeaponLoadout) => {
    onChange({
      ...profile,
      weaponLoadouts: {
        ...(profile.weaponLoadouts ?? {}),
        [weaponId]: loadout,
      },
    });
  };

  const selectedWeaponObjs = profile.selectedWeapons.map(getWeaponById);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 980, paddingBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>{dict.weapons.heading}</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 6, fontSize: 14 }}>
            {dict.weapons.hint}
          </p>
        </div>
        <span className="badge badge-amber" style={{ fontSize: 13, padding: '5px 12px' }}>
          {dict.weapons.selectedCount}：{selected.size} / 4（建议 2–4 把）
        </span>
      </div>

      {/* Selected Weapons Loadout & Attachment Panel */}
      {selectedWeaponObjs.length > 0 && (
        <div
          className="card"
          style={{
            borderColor: 'var(--border-strong)',
            background: 'rgba(242, 169, 0, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Wrench size={17} color="var(--accent)" />
            <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>
              已选主力枪械配件配置（影响压枪减免与综合实战弹匣上限）
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {selectedWeaponObjs.map((w) => {
              const loadout = getWeaponLoadout(w, profile);
              const resolved = resolveWeaponAttachments(w, profile);
              const eff = computeEffectiveWeaponStats(w, resolved);
              const vertPct = Math.round((1 - eff.effVertDeg / w.verticalRecoilDeg) * 100);
              const horizPct = Math.round((1 - eff.effHorizDeg / w.horizontalRecoilDeg) * 100);

              return (
                <div
                  key={w.id}
                  style={{
                    padding: 14,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15 }}>{w.nameZh}</strong>
                      <span className="badge badge-amber mono">
                        弹匣容量：{eff.effectiveMagSize} 发
                      </span>
                      <span className="badge badge-muted mono">
                        有效垂直 {eff.effVertDeg.toFixed(2)}°{vertPct > 0 ? ` (-${vertPct}%)` : ''}
                      </span>
                      <span className="badge badge-muted mono">
                        有效水平 {eff.effHorizDeg.toFixed(2)}°{horizPct > 0 ? ` (-${horizPct}%)` : ''}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => updateLoadout(w.id, getFullLoadout(w))}
                      >
                        <Sparkles size={12} /> 一键满配（含扩容）
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => updateLoadout(w.id, getBareLoadout(w))}
                      >
                        一键裸枪
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
                    {SLOT_LABELS.map(({ slot, label }) => {
                      const supported = w.supportedAttachments[slot];
                      const disabled = supported.length <= 1;
                      return (
                        <div key={slot} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{label}</span>
                          <select
                            className="input"
                            disabled={disabled}
                            value={loadout[slot]}
                            style={{
                              opacity: disabled ? 0.5 : 1,
                              cursor: disabled ? 'not-allowed' : 'pointer',
                            }}
                            onChange={(e) =>
                              updateLoadout(w.id, {
                                ...loadout,
                                [slot]: e.target.value,
                              })
                            }
                          >
                            {disabled ? (
                              <option value={supported[0]}>自带 / 无槽位</option>
                            ) : (
                              supported.map((attId) => {
                                const att = getAttachmentById(attId);
                                return (
                                  <option key={attId} value={attId}>
                                    {att ? att.nameZh : attId}
                                  </option>
                                );
                              })
                            )}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {CATEGORIES.map((cat) => {
        const list = weapons.filter((w) => w.category === cat);
        return (
          <div key={cat} className="card" style={{ padding: '16px 20px' }}>
            <h3 style={{ fontSize: 14, color: 'var(--accent)', marginBottom: 12, fontWeight: 700 }}>
              {dict.weapons.categories[cat]}
            </h3>
            <div className="grid-3">
              {list.map((w) => {
                const isSel = selected.has(w.id);
                return (
                  <button
                    key={w.id}
                    className={`selectable-card ${isSel ? 'selected' : ''}`}
                    style={{ padding: '12px 14px' }}
                    onClick={() => toggleWeapon(w.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14 }}>{w.nameZh}</strong>
                      <span className="badge badge-muted">{FIRE_MODE_LABEL[w.fireMode]}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                      初速 {w.bulletSpeedMs} m/s · 裸枪垂直 {w.verticalRecoilDeg.toFixed(2)}° · {w.magSize}/{w.extendedMagSize}发
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 16 }}>
        <button className="btn btn-secondary" onClick={onBack}>
          ← 上一步
        </button>
        <button className="btn btn-primary" disabled={selected.size < 1} onClick={onNext}>
          {dict.weapons.nextModules} →
        </button>
      </div>
    </div>
  );
};
