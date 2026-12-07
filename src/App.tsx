import React, { useEffect, useState } from 'react';
import { BarChart3, Crosshair, Database, History, Layers, Sliders, Target } from 'lucide-react';
import { computeRecommendation } from './algo';
import { t } from './i18n';
import { setCustomGameData } from './tests/moduleConfigs';
import { TestRunner } from './tests/TestRunner';
import type {
  AttachmentData,
  ModuleId,
  ModuleResult,
  RecommendationReport,
  UserProfile,
  WeaponData,
} from './types';
import { DataEditorPage } from './ui/DataEditorPage';
import { HistoryPage } from './ui/HistoryPage';
import { ModulesPage } from './ui/ModulesPage';
import { ResultsPage } from './ui/ResultsPage';
import { SetupPage } from './ui/SetupPage';
import { WeaponsPage } from './ui/WeaponsPage';

type Tab = 'setup' | 'weapons' | 'modules' | 'results' | 'history' | 'dataEditor';

const VALID_MODULE_IDS = new Set<ModuleId>(['flick', 'tracking', 'reddot', 'spray', 'sniper', 'mixed']);

const DEFAULT_PROFILE: UserProfile = {
  dpi: 800,
  perspective: 'FPP',
  fov: 90,
  selectedWeapons: ['m416', 'beryl_m762', 'mini14', 'kar98k'],
  selectedModules: ['flick', 'tracking', 'reddot', 'spray', 'sniper', 'mixed'],
};

function normalizeProfile(raw: UserProfile): UserProfile {
  const mods = (raw.selectedModules ?? []).map((m) =>
    (m as string) === 'scope4x' ? 'reddot' : m
  );
  const filtered = Array.from(new Set(mods.filter((m): m is ModuleId => VALID_MODULE_IDS.has(m))));
  return {
    ...DEFAULT_PROFILE,
    ...raw,
    selectedModules: filtered.length > 0 ? filtered : DEFAULT_PROFILE.selectedModules,
  };
}

export const App: React.FC = () => {
  const dict = t();
  const [tab, setTab] = useState<Tab>('setup');
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [moduleResults, setModuleResults] = useState<Partial<Record<ModuleId | 'scope4x', ModuleResult>>>({});
  const [activeQueue, setActiveQueue] = useState<ModuleId[]>([]);
  const [queueIdx, setQueueIdx] = useState(0);
  const [currentReport, setCurrentReport] = useState<RecommendationReport | null>(null);
  const [history, setHistory] = useState<RecommendationReport[]>([]);
  const [customDataVersion, setCustomDataVersion] = useState(0);

  useEffect(() => {
    window.electronAPI
      ?.loadStore?.()
      .then((data) => {
        if (data?.customWeapons || data?.customAttachments) {
          setCustomGameData(data.customWeapons, data.customAttachments);
          setCustomDataVersion((v) => v + 1);
        }
        if (data?.profile) setProfile(normalizeProfile(data.profile));
        if (Array.isArray(data?.history)) {
          setHistory(data.history);
          if (data.history.length > 0) setCurrentReport(data.history[0]);
        }
      })
      .catch(() => {});
  }, []);

  const updateProfile = (next: UserProfile) => {
    setProfile(next);
    window.electronAPI?.saveProfile?.(next).catch(() => {});
  };

  const startModules = (modules: ModuleId[]) => {
    if (modules.length === 0) return;
    setActiveQueue(modules);
    setQueueIdx(0);
  };

  const handleModuleComplete = (result: ModuleResult) => {
    const nextResults: Partial<Record<ModuleId | 'scope4x', ModuleResult>> = {
      ...moduleResults,
      [result.moduleId]: result,
    };
    setModuleResults(nextResults);

    if (queueIdx + 1 < activeQueue.length) {
      setQueueIdx(queueIdx + 1);
    } else {
      setActiveQueue([]);
      setQueueIdx(0);
      const report = computeRecommendation(profile, nextResults);
      setCurrentReport(report);
      setTab('results');
      if (window.electronAPI?.saveHistory) {
        window.electronAPI.saveHistory(report).then(setHistory).catch(() => {});
      } else {
        setHistory((prev) => [report, ...prev]);
      }
    }
  };

  const handleDeleteHistory = (id: string) => {
    if (window.electronAPI?.deleteHistory) {
      window.electronAPI.deleteHistory(id).then(setHistory).catch(() => {});
    } else {
      setHistory((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const handleSaveCustomData = (weapons: WeaponData[], attachments: AttachmentData[]) => {
    setCustomGameData(weapons, attachments);
    window.electronAPI?.saveCustomData?.({ customWeapons: weapons, customAttachments: attachments }).catch(() => {});
  };

  const handleResetCustomData = () => {
    setCustomGameData(null, null);
    window.electronAPI?.resetCustomData?.().catch(() => {});
  };

  const isRunningTest = activeQueue.length > 0;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">
            <Crosshair size={20} />
            {dict.app.title}
          </div>
          <div className="brand-sub">{dict.app.subtitle}</div>
        </div>

        <button className={`nav-item ${tab === 'setup' ? 'active' : ''}`} onClick={() => setTab('setup')}>
          <Sliders size={17} /> {dict.nav.setup}
        </button>
        <button className={`nav-item ${tab === 'weapons' ? 'active' : ''}`} onClick={() => setTab('weapons')}>
          <Target size={17} /> {dict.nav.weapons}
        </button>
        <button className={`nav-item ${tab === 'modules' ? 'active' : ''}`} onClick={() => setTab('modules')}>
          <Layers size={17} /> {dict.nav.modules}
        </button>
        <button className={`nav-item ${tab === 'results' ? 'active' : ''}`} onClick={() => setTab('results')}>
          <BarChart3 size={17} /> {dict.nav.results}
        </button>
        <button className={`nav-item ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          <History size={17} /> {dict.nav.history}
        </button>
        <button className={`nav-item ${tab === 'dataEditor' ? 'active' : ''}`} onClick={() => setTab('dataEditor')}>
          <Database size={17} /> {dict.nav.dataEditor}
        </button>

        <div
          style={{
            marginTop: 'auto',
            padding: '12px 10px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 12,
            color: 'var(--text-muted)',
            lineHeight: 1.6,
          }}
        >
          <div>
            当前配置：<span className="mono" style={{ color: 'var(--text-secondary)' }}>{profile.dpi} DPI</span>
          </div>
          <div>
            视角：<span className="mono" style={{ color: 'var(--text-secondary)' }}>{profile.perspective} · FOV {profile.fov}</span>
          </div>
          <div>完全离线运行</div>
        </div>
      </aside>

      <main className="main-content">
        {tab === 'setup' && (
          <SetupPage
            profile={profile}
            onChange={updateProfile}
            onNext={() => setTab('weapons')}
          />
        )}
        {tab === 'weapons' && (
          <WeaponsPage
            profile={profile}
            onChange={updateProfile}
            onBack={() => setTab('setup')}
            onNext={() => setTab('modules')}
          />
        )}
        {tab === 'modules' && (
          <ModulesPage
            profile={profile}
            completedModules={moduleResults}
            onChange={updateProfile}
            onBack={() => setTab('weapons')}
            onStart={startModules}
          />
        )}
        {tab === 'results' && (
          <ResultsPage
            report={currentReport}
            onRetestModule={(m) => startModules([m])}
            onStartNew={() => setTab('modules')}
          />
        )}
        {tab === 'history' && (
          <HistoryPage
            history={history}
            onSelect={(rep) => {
              setCurrentReport(rep);
              setModuleResults(rep.moduleResults ?? {});
              setTab('results');
            }}
            onDelete={handleDeleteHistory}
          />
        )}
        {tab === 'dataEditor' && (
          <DataEditorPage
            key={customDataVersion}
            onSave={handleSaveCustomData}
            onReset={handleResetCustomData}
          />
        )}
      </main>

      {isRunningTest && (
        <TestRunner
          key={`${activeQueue[queueIdx]}-${queueIdx}`}
          moduleId={activeQueue[queueIdx]}
          profile={profile}
          moduleIndex={queueIdx}
          totalModules={activeQueue.length}
          onComplete={handleModuleComplete}
          onExit={() => {
            setActiveQueue([]);
            setQueueIdx(0);
          }}
        />
      )}
    </div>
  );
};
