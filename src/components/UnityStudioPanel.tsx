import { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { UNITY_PROJECT_FILES } from '../data/unityProjectFiles';
import { Language } from '../weapons/types';
import { DICT } from '../weapons/i18n';
import { createZipBlob } from '../utils/zipBuilder';

interface UnityStudioPanelProps {
  lang: Language;
  customM4FbxName?: string | null;
  onLoadM4Fbx?: (name: string, buffer: ArrayBuffer) => void;
}

export function UnityStudioPanel({ lang, customM4FbxName, onLoadM4Fbx }: UnityStudioPanelProps) {
  const t = DICT[lang];
  const [selectedPath, setSelectedPath] = useState(UNITY_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);

  const activeFile = UNITY_PROJECT_FILES.find((f) => f.path === selectedPath) ?? UNITY_PROJECT_FILES[0];

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeFile.content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };

  const handleExportZip = () => {
    const blob = createZipBlob(
      UNITY_PROJECT_FILES.map((f) => ({ path: f.path, content: f.content })),
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NOOR_WAR_AR_Unity6_ARCore_Android.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div dir="ltr" className="h-full flex flex-col max-w-7xl mx-auto px-4 md:px-8 py-5 gap-4 overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0B1221] border border-slate-800 rounded-xl px-5 py-4 shrink-0">
        <div>
          <h2 className="text-lg font-display font-bold text-white">
            NOOR WAR AR — Unity 6 Android (ARCore) & 3D Weapon Pipeline
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {UNITY_PROJECT_FILES.length} production files · Unity 6 LTS + URP + AR Foundation 6 + Google ARCore XR Plugin + Shared AR 4-Player
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onLoadM4Fbx && (
            <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-medium transition-colors whitespace-nowrap">
              <span>{customM4FbxName ? `FBX: ${customM4FbxName}` : 'Attach M4.fbx'}</span>
              <input
                type="file"
                accept=".fbx"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.arrayBuffer().then((buf) => onLoadM4Fbx(file.name, buf));
                }}
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleExportZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{t.exportUnityZip}</span>
          </button>
        </div>
      </div>

      {/* File Tree + Code Viewer */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <aside className="lg:col-span-4 bg-[#0B1221] border border-slate-800 rounded-xl p-3 overflow-y-auto space-y-1">
          {UNITY_PROJECT_FILES.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center gap-2.5 ${
                  active
                    ? 'bg-blue-600/20 border border-blue-500/40 text-cyan-200'
                    : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <FileCode2 className="w-4 h-4 shrink-0 text-cyan-400" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{file.name}</div>
                  <div className="text-[10px] text-slate-500 truncate">{file.category}</div>
                </div>
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-8 bg-[#0B1221] border border-slate-800 rounded-xl flex flex-col min-h-0 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-[#080E1B] shrink-0">
            <span className="text-xs font-mono text-slate-300 truncate">{activeFile.path}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-cyan-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.copied : t.copyCode}</span>
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-4 text-xs leading-relaxed font-mono text-slate-200 bg-[#060A14]">
            <code>{activeFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
