import React from 'react';
import { Trash2, Eye } from 'lucide-react';
import { t } from '../i18n';
import type { RecommendationReport } from '../types';

interface HistoryPageProps {
  history: RecommendationReport[];
  onSelect: (report: RecommendationReport) => void;
  onDelete: (id: string) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ history, onSelect, onDelete }) => {
  const dict = t();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 940 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700 }}>{dict.history.heading}</h1>

      {history.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: 40 }}>
          {dict.history.empty}
        </div>
      ) : (
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>DPI / 视角</th>
                <th>常规 / 红点 / 3× / 6×</th>
                <th>垂直倍率</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontSize: 13 }}>
                    {new Date(item.createdAt).toLocaleString('zh-CN')}
                  </td>
                  <td className="mono" style={{ fontSize: 13 }}>
                    {item.profile?.dpi ?? 800} · {item.profile?.perspective ?? 'FPP'} ({item.profile?.fov ?? 90})
                  </td>
                  <td className="mono" style={{ color: 'var(--accent-bright)' }}>
                    {item.scopes?.general?.slider ?? '-'} / {item.scopes?.scoping?.slider ?? '-'} /{' '}
                    {item.scopes?.scope3x?.slider ?? '-'} / {item.scopes?.scope6x?.slider ?? '-'}
                  </td>
                  <td className="mono">{Number(item.verticalMultiplier ?? 1).toFixed(2)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        className="btn btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => onSelect(item)}
                      >
                        <Eye size={13} /> {dict.history.view}
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '5px 10px', fontSize: 12, color: '#f87171' }}
                        onClick={() => onDelete(item.id)}
                      >
                        <Trash2 size={13} /> {dict.history.delete}
                      </button>
                    </div>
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
