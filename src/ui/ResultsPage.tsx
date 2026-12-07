import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { Check, Compass, Copy, Download, RotateCcw } from 'lucide-react';
import { SCOPES, cm360ToSlider } from '../algo';
import { t } from '../i18n';
import type { ModuleId, RecommendationReport } from '../types';

interface ResultsPageProps {
  report: RecommendationReport | null;
  onRetestModule: (moduleId: ModuleId) => void;
  onStartNew: () => void;
}

const ALL_MODULES: ModuleId[] = ['flick', 'tracking', 'reddot', 'spray', 'sniper', 'mixed'];

export const ResultsPage: React.FC<ResultsPageProps> = ({
  report,
  onRetestModule,
  onStartNew,
}) => {
  const dict = t();
  const radarRef = useRef<HTMLDivElement | null>(null);
  const curveRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCalib, setShowCalib] = useState(false);
  const [measuredCm, setMeasuredCm] = useState<string>('');

  useEffect(() => {
    if (!report || !radarRef.current) return;
    const chart = echarts.init(radarRef.current);
    const r = report.radarScores ?? {
      flick: 60,
      tracking: 60,
      spray: 60,
      midRange: 60,
      sniper: 60,
      transition: 60,
    };
    chart.setOption({
      backgroundColor: 'transparent',
      radar: {
        indicator: [
          { name: '常规/180°转身', max: 100 },
          { name: '腰射拉枪', max: 100 },
          { name: '红点压枪', max: 100 },
          { name: '2×/3× 扫射', max: 100 },
          { name: '4×–8× 狙击', max: 100 },
          { name: '实战满弹匣', max: 100 },
        ],
        axisName: { color: '#94a3b8', fontSize: 12 },
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
        splitArea: { areaStyle: { color: ['rgba(255,255,255,0.02)', 'rgba(255,255,255,0.04)'] } },
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: [r.flick, r.tracking, r.spray, r.midRange, r.sniper, r.transition],
              name: '测试表现',
              areaStyle: { color: 'rgba(242, 169, 0, 0.25)' },
              lineStyle: { color: '#f2a900', width: 2 },
              itemStyle: { color: '#ffbe26' },
            },
          ],
        },
      ],
    });

    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.dispose();
    };
  }, [report]);

  useEffect(() => {
    if (!report || !curveRef.current) return;
    const measuredSeries = SCOPES.filter(
      (s) => (report.scopes?.[s.id]?.curvePoints?.length ?? 0) >= 2
    );
    if (measuredSeries.length === 0) return;

    const chart = echarts.init(curveRef.current);
    chart.setOption({
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis' },
      legend: { textStyle: { color: '#94a3b8', fontSize: 11 }, top: 0 },
      grid: { left: 38, right: 16, top: 34, bottom: 28 },
      xAxis: {
        type: 'value',
        name: '滑块值',
        nameTextStyle: { color: '#64748b', fontSize: 11 },
        axisLabel: { color: '#94a3b8' },
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        axisLabel: { color: '#94a3b8' },
        splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
      },
      series: measuredSeries.map((s) => ({
        name: s.shortNameZh,
        type: 'line',
        smooth: true,
        data: (report.scopes[s.id]?.curvePoints ?? []).map((p) => [p.slider, p.score]),
      })),
    });

    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.dispose();
    };
  }, [report]);

  if (!report) {
    return (
      <div className="card" style={{ maxWidth: 620, textAlign: 'center', padding: 40 }}>
        <h2 style={{ fontSize: 18, marginBottom: 10 }}>尚未生成推荐结果</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 20 }}>
          请先完成至少一个测试模块，软件将结合你的实测数据与职业选手先验生成完整的 PUBG 灵敏度参数表。
        </p>
        <button className="btn btn-primary" onClick={onStartNew}>
          前往选择测试
        </button>
      </div>
    );
  }

  const formatCopyText = () => {
    const lines = [
      `【MouseSense PUBG 灵敏度推荐】`,
      `DPI: ${report.profile.dpi} | 视角: ${report.profile.perspective} (FOV ${report.profile.fov})`,
      `垂直灵敏度倍率: ${report.verticalMultiplier.toFixed(2)}`,
      `---`,
      ...SCOPES.map((s) => {
        const rec = report.scopes?.[s.id];
        return `${s.nameZh}: ${rec?.slider ?? '-'} (${rec?.cm360 ?? '-'} cm/360)`;
      }),
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formatCopyText());
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleExportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0d1015';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#f2a900';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.fillStyle = '#f2a900';
    ctx.font = 'bold 26px "Microsoft YaHei", sans-serif';
    ctx.fillText('MouseSense — PUBG 灵敏度推荐方案', 40, 62);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '15px "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `DPI: ${report.profile.dpi}   视角: ${report.profile.perspective} (FOV ${report.profile.fov})   生成时间: ${new Date(report.createdAt).toLocaleString('zh-CN')}`,
      40,
      94
    );

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
    ctx.fillText(`垂直灵敏度倍率：${report.verticalMultiplier.toFixed(2)}`, 40, 134);

    let y = 176;
    ctx.font = '15px "Microsoft YaHei", sans-serif';
    for (const s of SCOPES) {
      const rec = report.scopes?.[s.id];
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(s.nameZh, 40, y);
      ctx.fillStyle = '#ffbe26';
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.fillText(String(rec?.slider ?? '-'), 340, y);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '14px Consolas, monospace';
      ctx.fillText(`${rec?.cm360 ?? '-'} cm/360`, 430, y);
      ctx.fillText(rec?.source === 'measured' ? '实测拟合' : '公式推导', 590, y);
      ctx.font = '15px "Microsoft YaHei", sans-serif';
      y += 36;
    }

    const link = document.createElement('a');
    link.download = `MouseSense_PUBG_${report.profile.dpi}DPI.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const targetGeneralCm = report.scopes?.general?.cm360 ?? 30;
  const generalSliderVal = report.scopes?.general?.slider ?? 45;
  const parsedMeasured = Number(measuredCm);
  const adjustedGeneral =
    parsedMeasured > 5 && parsedMeasured < 150
      ? Math.round(
          cm360ToSlider(
            (targetGeneralCm * targetGeneralCm) / parsedMeasured,
            report.profile.dpi,
            'general',
            report.profile.perspective,
            report.profile.fov
          )
        )
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1060, paddingBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>{dict.results.heading}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 4 }}>
            DPI {report.profile.dpi} · {report.profile.perspective} (FOV {report.profile.fov}) ·
            已直接换算为 PUBG 游戏内滑块整数值
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={handleCopy}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? dict.results.copied : dict.results.copyText}
          </button>
          <button className="btn btn-secondary" onClick={handleExportPng}>
            <Download size={16} />
            {dict.results.exportImage}
          </button>
          <button className="btn btn-secondary" onClick={() => setShowCalib((v) => !v)}>
            <Compass size={16} />
            {dict.results.calibrationGuide}
          </button>
        </div>
      </div>

      {showCalib && (
        <div className="card" style={{ borderColor: 'var(--border-strong)', background: 'rgba(242,169,0,0.06)' }}>
          <h3 style={{ fontSize: 15, color: 'var(--accent)', marginBottom: 8 }}>
            游戏内 360° 校验引导
          </h3>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            1. 将下表中的「常规灵敏度 = <strong>{generalSliderVal}</strong>」填入 PUBG 设置并进入训练场。<br />
            2. 准星对准一根柱子，在鼠标垫上记录起点，水平匀速移动鼠标直到角色刚好转满一圈回到同一根柱子。<br />
            3. 理论移动距离应为 <strong className="mono">{targetGeneralCm} cm</strong>。如果实测偏差超过 2 cm，可在下方输入实测距离自动微调：
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
            <span style={{ fontSize: 13 }}>游戏内实测 360° 距离（cm）：</span>
            <input
              type="number"
              className="input mono"
              style={{ width: 100 }}
              placeholder={String(targetGeneralCm)}
              value={measuredCm}
              onChange={(e) => setMeasuredCm(e.target.value)}
            />
            {adjustedGeneral !== null && (
              <span className="badge badge-amber" style={{ fontSize: 13, padding: '5px 12px' }}>
                建议将常规微调为：{adjustedGeneral}（各倍镜同幅调整 {adjustedGeneral - generalSliderVal >= 0 ? '+' : ''}
                {adjustedGeneral - generalSliderVal}）
              </span>
            )}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 18 }}>
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-dim)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>全局参数</div>
              <strong style={{ fontSize: 16 }}>垂直灵敏度倍率（Vertical Sensitivity Multiplier）</strong>
            </div>
            <span className="mono" style={{ fontSize: 28, fontWeight: 800, color: 'var(--accent-bright)' }}>
              {report.verticalMultiplier.toFixed(2)}
            </span>
          </div>

          <table className="data-table">
            <thead>
              <tr>
                <th>游戏内设置项</th>
                <th>推荐滑块值</th>
                <th>cm/360</th>
                <th>来源</th>
              </tr>
            </thead>
            <tbody>
              {SCOPES.map((s) => {
                const rec = report.scopes?.[s.id];
                return (
                  <tr key={s.id}>
                    <td>{s.nameZh}</td>
                    <td className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--accent-bright)' }}>
                      {rec?.slider ?? '-'}
                    </td>
                    <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                      {rec?.cm360 ?? '-'} cm
                    </td>
                    <td>
                      <span className={rec?.source === 'measured' ? 'badge badge-green' : 'badge badge-muted'}>
                        {rec?.source === 'measured' ? dict.results.measured : dict.results.derived}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>六维能力评估</h3>
            <div ref={radarRef} style={{ width: '100%', height: 240 }} />
          </div>

          {SCOPES.some((s) => (report.scopes?.[s.id]?.curvePoints?.length ?? 0) >= 2) && (
            <div className="card">
              <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>灵敏度得分拟合曲线</h3>
              <div ref={curveRef} style={{ width: '100%', height: 190 }} />
            </div>
          )}

          {report.comparisonWithCurrent && (
            <div className="card" style={{ borderColor: 'var(--border-strong)', background: 'rgba(34, 197, 94, 0.06)' }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, color: '#4ade80', marginBottom: 6 }}>
                新旧设置等效垂直速度对比
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                {report.comparisonWithCurrent.summaryText}
              </p>
            </div>
          )}

          {report.weaponAttachmentAdvice && report.weaponAttachmentAdvice.length > 0 && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--accent)' }}>主力枪械配件推荐</h3>
              {report.weaponAttachmentAdvice.map((item) => (
                <div
                  key={item.weaponId}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-base)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700 }}>
                    {item.weaponNameZh}：<span style={{ color: '#fde047' }}>{item.recommendedText}</span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {item.reason}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>分析建议</h3>
            {(report.notes ?? []).map((n, i) => (
              <p key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                • {n}
              </p>
            ))}
          </div>

          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>{dict.results.retestModule}</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {ALL_MODULES.map((m) => (
                <button
                  key={m}
                  className="btn btn-secondary"
                  style={{ fontSize: 12, padding: '6px 10px' }}
                  onClick={() => onRetestModule(m)}
                >
                  <RotateCcw size={13} />
                  {dict.modules.items[m].title}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
