import React from 'react';
import { CheckCircle2, Clock, Play } from 'lucide-react';
import { t } from '../i18n';
import type { ModuleId, ModuleResult, UserProfile } from '../types';

interface ModulesPageProps {
  profile: UserProfile;
  completedModules: Partial<Record<ModuleId | 'scope4x', ModuleResult>>;
  onChange: (next: UserProfile) => void;
  onBack: () => void;
  onStart: (modules: ModuleId[]) => void;
}

const ALL_MODULES: ModuleId[] = ['flick', 'tracking', 'reddot', 'spray', 'sniper', 'mixed'];

export const ModulesPage: React.FC<ModulesPageProps> = ({
  profile,
  completedModules,
  onChange,
  onBack,
  onStart,
}) => {
  const dict = t();
  const validSelected = profile.selectedModules.filter((m): m is ModuleId =>
    ALL_MODULES.includes(m)
  );
  const selected = new Set(validSelected);

  const toggle = (id: ModuleId) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const ordered = ALL_MODULES.filter((m) => next.has(m));
    onChange({ ...profile, selectedModules: ordered });
  };

  const selectAll = () => onChange({ ...profile, selectedModules: [...ALL_MODULES] });

  const totalMin = validSelected.reduce(
    (sum, id) => sum + dict.modules.items[id].durationMin,
    0
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 960 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>{dict.modules.heading}</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: 6, fontSize: 14 }}>
            {dict.modules.hint}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={selectAll}>
            全选（推荐）
          </button>
          <span className="badge badge-amber" style={{ fontSize: 13, padding: '6px 12px', gap: 6 }}>
            <Clock size={14} />
            {dict.modules.estimatedTime}：约 {totalMin} {dict.modules.minutes}
          </span>
        </div>
      </div>

      <div className="grid-2">
        {ALL_MODULES.map((id) => {
          const item = dict.modules.items[id];
          const isSel = selected.has(id);
          const done = Boolean(completedModules[id]);
          return (
            <button
              key={id}
              className={`selectable-card ${isSel ? 'selected' : ''}`}
              onClick={() => toggle(id)}
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15 }}>{item.title}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {done && (
                    <span className="badge badge-green" style={{ gap: 4 }}>
                      <CheckCircle2 size={12} /> 已测
                    </span>
                  )}
                  <span className="badge badge-muted">~{item.durationMin} 分钟</span>
                </div>
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {item.desc}
              </p>
              <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 'auto' }}>
                覆盖参数：{item.scopes}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <button className="btn btn-secondary" onClick={onBack}>
          ← 上一步
        </button>
        <button
          className="btn btn-primary"
          disabled={validSelected.length === 0}
          onClick={() => onStart(validSelected)}
          style={{ padding: '12px 28px', fontSize: 15 }}
        >
          <Play size={16} />
          {dict.modules.startTest}（{validSelected.length} 个模块）
        </button>
      </div>
    </div>
  );
};
