import React, { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_ATTACHMENTS,
  DEFAULT_WEAPONS,
  getAttachments,
  getWeapons,
} from '../tests/moduleConfigs';
import type { AttachmentData, WeaponData } from '../types';

interface DataEditorPageProps {
  onSave: (weapons: WeaponData[], attachments: AttachmentData[]) => void;
  onReset: () => void;
}

export const DataEditorPage: React.FC<DataEditorPageProps> = ({ onSave, onReset }) => {
  const [subTab, setSubTab] = useState<'weapons' | 'attachments'>('weapons');
  const [weapons, setWeapons] = useState<WeaponData[]>(() => structuredClone(getWeapons()));
  const [attachments, setAttachments] = useState<AttachmentData[]>(() =>
    structuredClone(getAttachments())
  );
  const [savedTip, setSavedTip] = useState('');

  const updateWeaponField = (idx: number, patch: Partial<WeaponData>) => {
    setWeapons((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const updateWeaponStage = (
    idx: number,
    key: keyof WeaponData['recoilStages'],
    val: number
  ) => {
    setWeapons((prev) => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        recoilStages: {
          ...next[idx].recoilStages,
          [key]: val,
        },
      };
      return next;
    });
  };

  const updateAttachmentField = (idx: number, patch: Partial<AttachmentData>) => {
    setAttachments((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const handleSave = () => {
    onSave(weapons, attachments);
    setSavedTip('已保存并在下次测试中生效');
    window.setTimeout(() => setSavedTip(''), 2200);
  };

  const handleReset = () => {
    setWeapons(structuredClone(DEFAULT_WEAPONS));
    setAttachments(structuredClone(DEFAULT_ATTACHMENTS));
    onReset();
    setSavedTip('已恢复蓝洞最新默认数据');
    window.setTimeout(() => setSavedTip(''), 2200);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1080, paddingBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>枪械与配件数据（可手动校准）</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            默认已填入当前蓝洞正式服参考数值；如游戏版本更新，可在此直接微调并保存，或一键恢复默认。
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {savedTip && <span className="badge badge-green">{savedTip}</span>}
          <button className="btn btn-secondary" onClick={handleReset}>
            <RotateCcw size={15} /> 一键恢复默认
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            <Save size={15} /> 保存修改
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          className={`btn ${subTab === 'weapons' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubTab('weapons')}
        >
          枪械参数表（{weapons.length} 把）
        </button>
        <button
          className={`btn ${subTab === 'attachments' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubTab('attachments')}
        >
          配件属性表（{attachments.length} 项）
        </button>
      </div>

      {subTab === 'weapons' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>枪械</th>
                <th>初速(m/s)</th>
                <th>基础弹匣</th>
                <th>扩容弹匣</th>
                <th>裸枪垂直(°)</th>
                <th>裸枪水平(°)</th>
                <th>首射倍率</th>
                <th>2~10发纵</th>
                <th>2~10发横</th>
                <th>11~25发纵</th>
                <th>11~25发横</th>
                <th>26+发纵</th>
                <th>26+发横</th>
              </tr>
            </thead>
            <tbody>
              {weapons.map((w, i) => (
                <tr key={w.id}>
                  <td>
                    <strong>{w.nameZh}</strong>
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 76 }}
                      value={w.bulletSpeedMs}
                      onChange={(e) => updateWeaponField(i, { bulletSpeedMs: Number(e.target.value) || 700 })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      value={w.magSize}
                      onChange={(e) => updateWeaponField(i, { magSize: Number(e.target.value) || 30 })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      value={w.extendedMagSize}
                      onChange={(e) =>
                        updateWeaponField(i, { extendedMagSize: Number(e.target.value) || 40 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 72 }}
                      step={0.02}
                      value={w.verticalRecoilDeg}
                      onChange={(e) =>
                        updateWeaponField(i, { verticalRecoilDeg: Number(e.target.value) || 0.5 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 72 }}
                      step={0.02}
                      value={w.horizontalRecoilDeg}
                      onChange={(e) =>
                        updateWeaponField(i, { horizontalRecoilDeg: Number(e.target.value) || 0.2 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 68 }}
                      step={0.05}
                      value={w.firstShotMultiplier}
                      onChange={(e) =>
                        updateWeaponField(i, { firstShotMultiplier: Number(e.target.value) || 1.2 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage2VertMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage2VertMult', Number(e.target.value) || 1.0)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage2HorizMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage2HorizMult', Number(e.target.value) || 0.9)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage3VertMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage3VertMult', Number(e.target.value) || 1.15)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage3HorizMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage3HorizMult', Number(e.target.value) || 1.2)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage4VertMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage4VertMult', Number(e.target.value) || 1.25)
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 64 }}
                      step={0.05}
                      value={w.recoilStages.stage4HorizMult}
                      onChange={(e) =>
                        updateWeaponStage(i, 'stage4HorizMult', Number(e.target.value) || 1.35)
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'attachments' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>配件名称</th>
                <th>槽位</th>
                <th>垂直后坐乘数</th>
                <th>水平后坐乘数</th>
                <th>首射乘数</th>
                <th>恢复乘数</th>
              </tr>
            </thead>
            <tbody>
              {attachments.map((att, i) => (
                <tr key={att.id}>
                  <td>
                    <strong>{att.nameZh}</strong>
                  </td>
                  <td className="mono">{att.slot}</td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 82 }}
                      step={0.02}
                      value={att.vertRecoilMult}
                      onChange={(e) =>
                        updateAttachmentField(i, { vertRecoilMult: Number(e.target.value) || 1.0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 82 }}
                      step={0.02}
                      value={att.horizRecoilMult}
                      onChange={(e) =>
                        updateAttachmentField(i, { horizRecoilMult: Number(e.target.value) || 1.0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 82 }}
                      step={0.02}
                      value={att.firstShotMult ?? 1.0}
                      onChange={(e) =>
                        updateAttachmentField(i, { firstShotMult: Number(e.target.value) || 1.0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input mono"
                      style={{ width: 82 }}
                      step={0.02}
                      value={att.recoveryMult ?? 1.0}
                      onChange={(e) =>
                        updateAttachmentField(i, { recoveryMult: Number(e.target.value) || 1.0 })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
