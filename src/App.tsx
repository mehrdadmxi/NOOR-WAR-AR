import { useEffect, useState } from 'react';
import { Volume2, VolumeX, ChevronDown, ChevronUp, Users } from 'lucide-react';
import { Language, LaserColorMode, LodLevel, PlayerInventoryState, WeaponType } from './weapons/types';
import { WEAPONS, WEAPON_ORDER } from './weapons/weaponDatabase';
import {
  attemptFire,
  awardCombatXp,
  createDefaultInventory,
  createWeaponState,
  isWeaponUnlocked,
  setWeaponLaser,
  setWeaponSkin,
  startReload,
  stepWeaponCooldown,
  unlockWeaponWithXp,
} from './weapons/weaponLogic';
import { DICT } from './weapons/i18n';
import { weaponAudio } from './audio/weaponAudio';
import { ArmoryActionSignal, ArmoryViewport } from './components/ArmoryViewport';
import { ArRangeViewport } from './components/ArRangeViewport';
import { InventoryPanel } from './components/InventoryPanel';
import { UnityStudioPanel } from './components/UnityStudioPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  checkPublicM4FbxExists,
  loadPersistedM4Fbx,
  savePersistedM4Fbx,
  uploadM4FbxToServer,
} from './three/m4Assets';

type AppTab = 'armory' | 'range' | 'inventory' | 'unity';

const STORAGE_KEY = 'NOOR_WAR_AR_STATE_V1';

function loadSavedInventory(): PlayerInventoryState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerInventoryState;
      if (parsed && parsed.selectedSkins && parsed.loadout) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return createDefaultInventory();
}

export default function App() {
  const [lang, setLang] = useState<Language>('fa');
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('autostart') === '1' || qs.get('room')) {
        return 'range';
      }
    }
    return 'armory';
  });

  const [inventory, setInventory] = useState<PlayerInventoryState>(() => loadSavedInventory());
  const [activeWeapon, setActiveWeapon] = useState<WeaponType>(() => loadSavedInventory().loadout.primary || 'M4');
  const [lodLevel, setLodLevel] = useState<LodLevel>('LOD0');
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [openMpOnRange, setOpenMpOnRange] = useState(false);

  // Showcase weapon runtime state (for interactive fire/reload/heat testing in 3D Armory)
  const [showcaseState, setShowcaseState] = useState(() => createWeaponState('M4'));
  const [actionSignal, setActionSignal] = useState<ArmoryActionSignal | null>(null);
  const [customM4FbxBuffer, setCustomM4FbxBuffer] = useState<ArrayBuffer | null>(null);
  const [customM4FbxName, setCustomM4FbxName] = useState<string | null>(null);

  const t = DICT[lang];

  const [serverM4FbxReady, setServerM4FbxReady] = useState(false);

  // Hydrate persisted M4.fbx from server or IndexedDB and sync to server disk so it is always usable
  useEffect(() => {
    let active = true;
    Promise.all([checkPublicM4FbxExists(), loadPersistedM4Fbx()]).then(async ([onServer, rec]) => {
      if (!active) return;
      setServerM4FbxReady(onServer);
      if (rec) {
        setCustomM4FbxName(rec.name);
        setCustomM4FbxBuffer(rec.buffer);
        if (!onServer) {
          const uploaded = await uploadM4FbxToServer(rec.buffer);
          if (active && uploaded) setServerM4FbxReady(true);
        }
      } else if (onServer) {
        setCustomM4FbxName('M4.fbx');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePersistM4Fbx = async (name: string, buffer: ArrayBuffer) => {
    setCustomM4FbxName(name);
    setCustomM4FbxBuffer(buffer);
    await savePersistedM4Fbx(buffer, name);
    const ok = await uploadM4FbxToServer(buffer);
    if (ok) setServerM4FbxReady(true);
  };

  // Sync document dir + lang
  useEffect(() => {
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  // Persist inventory changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(inventory));
    } catch {
      // ignore storage quota errors
    }
  }, [inventory]);

  // Reset showcase weapon state when activeWeapon changes
  useEffect(() => {
    setShowcaseState(createWeaponState(activeWeapon));
  }, [activeWeapon]);

  // Gentle showcase thermal cooldown & reload timer
  useEffect(() => {
    if (activeTab !== 'armory') return;
    const timer = window.setInterval(() => {
      setShowcaseState((prev) => {
        if (!prev.isReloading && !prev.isOverheated && prev.heat <= 0) return prev;
        return stepWeaponCooldown(prev, 0.1, performance.now() / 1000, WEAPONS[prev.weaponId]);
      });
    }, 100);
    return () => clearInterval(timer);
  }, [activeTab]);

  // Keyboard shortcut H to toggle Armory bottom dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (activeTab === 'armory' && (e.key === 'h' || e.key === 'H')) {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab]);

  const weaponCfg = WEAPONS[activeWeapon];
  const currentSkinId = inventory.selectedSkins[activeWeapon];
  const currentSkin = weaponCfg.skins.find((s) => s.id === currentSkinId) ?? weaponCfg.skins[0];
  const currentLaser = inventory.selectedLaser[activeWeapon] ?? currentSkin.laserDefault;
  const unlockedList = WEAPON_ORDER.filter((id) => isWeaponUnlocked(inventory, id));

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    weaponAudio.setMuted(next);
  };

  const handleSelectWeapon = (id: WeaponType) => {
    weaponAudio.playSwitch();
    setActiveWeapon(id);
  };

  const handleShowcaseFire = () => {
    const nowSec = performance.now() / 1000;
    const res = attemptFire(showcaseState, nowSec, weaponCfg);
    setShowcaseState(res.state);
    if (res.fired) {
      weaponAudio.playFire(activeWeapon);
      if (res.triggeredOverheat) weaponAudio.playOverheat();
      setActionSignal({ type: 'fire', nonce: Date.now() + Math.random() });
    } else if (res.reason === 'empty') {
      weaponAudio.playEmpty();
      handleShowcaseReload();
    } else if (res.reason === 'overheated') {
      weaponAudio.playOverheat();
    }
  };

  const handleShowcaseReload = () => {
    const nowSec = performance.now() / 1000;
    const next = startReload(showcaseState, nowSec, weaponCfg);
    setShowcaseState(next);
    weaponAudio.playReload();
    setActionSignal({ type: 'reload', nonce: Date.now() + Math.random() });
  };

  const handleShowcaseInspect = () => {
    weaponAudio.playSwitch();
    setActionSignal({ type: 'inspect', nonce: Date.now() + Math.random() });
  };

  const handleUnlockWeapon = (id: WeaponType) => {
    const res = unlockWeaponWithXp(inventory, id);
    if (res.success) {
      weaponAudio.playSwitch();
      setInventory(res.inventory);
    }
  };

  const handleEquipLoadout = (slot: 'primary' | 'secondary', id: WeaponType) => {
    weaponAudio.playSwitch();
    setInventory((prev) => ({
      ...prev,
      loadout: {
        ...prev.loadout,
        [slot]: id,
      },
    }));
  };

  const handleSelectSkin = (wId: WeaponType, skinId: string) => {
    weaponAudio.playSwitch();
    setInventory((prev) => setWeaponSkin(prev, wId, skinId));
  };

  const handleSelectLaser = (wId: WeaponType, laser: LaserColorMode) => {
    setInventory((prev) => setWeaponLaser(prev, wId, laser));
  };

  const polyBudget =
    lodLevel === 'LOD0'
      ? weaponCfg.lod.lod0Triangles
      : lodLevel === 'LOD1'
        ? weaponCfg.lod.lod1Triangles
        : weaponCfg.lod.lod2Triangles;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#060A14] text-slate-100 overflow-hidden">
      {/* Three-Zone Top Bar (hidden during full-viewport AR battle) */}
      {activeTab !== 'range' && (
      <header className="h-14 shrink-0 border-b border-slate-800/90 bg-[#070C18] px-2.5 sm:px-4 md:px-6 flex items-center justify-between gap-1.5 sm:gap-4 md:gap-8 z-30">
        <button
          type="button"
          onClick={() => setActiveTab('armory')}
          className="text-sm sm:text-lg font-display font-bold tracking-wider text-cyan-300 whitespace-nowrap shrink-0"
        >
          {t.brand}
        </button>

        <nav className="hidden md:flex items-center gap-6">
          {(
            [
              ['armory', t.navShowcase],
              ['range', t.navRange],
              ['inventory', t.navInventory],
              ['unity', t.navUnity],
            ] as [AppTab, string][]
          ).map(([tabId, label]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? 'text-white border-cyan-400'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <select
            aria-label="Navigate section"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value as AppTab)}
            className="md:hidden max-w-[104px] bg-slate-900 border border-slate-700 rounded-md px-1.5 py-1.5 text-[11px] font-medium text-slate-100 truncate"
          >
            <option value="armory">{t.navShowcase}</option>
            <option value="range">{t.navRange}</option>
            <option value="inventory">{t.navInventory}</option>
            <option value="unity">{t.navUnity}</option>
          </select>
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'fa' ? 'en' : 'fa'))}
            className="px-2 sm:px-3 py-1.5 rounded-md bg-slate-900 border border-slate-700 hover:border-cyan-500/60 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {lang === 'fa' ? 'EN' : 'فارسی'}
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="p-1.5 sm:p-2 rounded-md bg-slate-900 border border-slate-700 hover:border-cyan-500/60 text-slate-300 transition-colors shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <PWAInstallButton lang={lang} />
          <button
            type="button"
            onClick={() => {
              setOpenMpOnRange(true);
              setActiveTab('range');
            }}
            aria-label={t.playMultiplayer}
            className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-md bg-cyan-500/20 border border-cyan-400/60 hover:bg-cyan-500/30 text-cyan-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.playMultiplayer}</span>
            <span className="sm:hidden">AR</span>
          </button>
          <button
            type="button"
            data-start="true"
            onClick={() => {
              setOpenMpOnRange(false);
              setActiveTab('range');
            }}
            className="hidden sm:inline-flex px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {t.enterRange}
          </button>
        </div>
      </header>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'armory' && (
          <div
            className="relative w-full h-full"
            onDragOver={(e) => {
              if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              const file = e.dataTransfer?.files?.[0];
              if (!file || !file.name.toLowerCase().endsWith('.fbx')) return;
              e.preventDefault();
              file.arrayBuffer().then((buf) => {
                handlePersistM4Fbx(file.name, buf);
                setActiveWeapon('M4');
              });
            }}
          >
            <ArmoryViewport
              weaponId={activeWeapon}
              skin={currentSkin}
              laserMode={currentLaser}
              lodLevel={lodLevel}
              explodeFactor={explodeFactor}
              heatNormalized={showcaseState.heat / 100}
              actionSignal={actionSignal}
              customM4FbxBuffer={customM4FbxBuffer}
            />

            {/* Top-Start Compact Weapon Specification Overlay (zero viewport center occlusion) */}
            <div className="pointer-events-none absolute top-4 start-4 md:top-6 md:start-6 z-10 max-w-sm">
              <div className="bg-[#0B1221]/90 border border-slate-800 rounded-xl px-4 py-3.5 shadow-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-cyan-400">
                  <span>
                    {lang === 'fa' ? weaponCfg.categoryFa : weaponCfg.categoryEn} · {t.rarities[weaponCfg.rarity]}
                  </span>
                  {activeWeapon === 'M4' && (
                    <label
                      dir="ltr"
                      className="pointer-events-auto cursor-pointer text-[11px] font-mono text-slate-300 hover:text-cyan-300 transition-colors"
                    >
                      {serverM4FbxReady || customM4FbxBuffer ? 'M4.FBX ✓' : 'M4.FBX ⬆'}
                      <input
                        type="file"
                        accept=".fbx"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          file.arrayBuffer().then((buf) => handlePersistM4Fbx(file.name, buf));
                        }}
                      />
                    </label>
                  )}
                </div>
                <h1 className="text-xl md:text-2xl font-display font-bold text-white leading-tight">
                  {lang === 'fa' ? weaponCfg.nameFa : weaponCfg.nameEn}
                </h1>
                <div className="grid grid-cols-4 gap-3 pt-1 border-t border-slate-800/80 text-center">
                  <div>
                    <div className="text-[10px] text-slate-400">{t.damage}</div>
                    <div className="text-sm font-bold font-mono-tabular text-white">{weaponCfg.damage}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t.fireRate}</div>
                    <div className="text-sm font-bold font-mono-tabular text-cyan-300">{weaponCfg.fireRate}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t.magazine}</div>
                    <div className="text-sm font-bold font-mono-tabular text-white">
                      {showcaseState.currentAmmo}/{weaponCfg.magazineSize}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">{t.polyCount}</div>
                    <div className="text-sm font-bold font-mono-tabular text-blue-300">
                      {(polyBudget / 1000).toFixed(1)}k
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Unified Collapsible Bottom Control Dock */}
            <div
              className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(1060px,96vw)] transition-transform duration-300 ${
                dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
              }`}
            >
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setDockCollapsed((c) => !c)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0B1221]/95 border border-b-0 border-slate-700/80 text-[11px] font-medium text-slate-300 hover:text-white transition-colors"
                >
                  {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>{dockCollapsed ? t.showControls : t.hideControls} [H]</span>
                </button>
              </div>

              <div className="bg-[#0B1221]/95 border border-slate-800 rounded-xl p-3 md:p-3.5 shadow-2xl space-y-2.5">
                {/* Row 1: 5 Weapons Selector + LOD + Quick Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {WEAPON_ORDER.map((id) => {
                      const active = activeWeapon === id;
                      const unlocked = isWeaponUnlocked(inventory, id);
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleSelectWeapon(id)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#060A14] border border-slate-800 text-slate-300 hover:border-cyan-500/50'
                          }`}
                        >
                          {id}
                          {!unlocked && (
                            <span className="ms-1.5 text-[10px] text-amber-400">★</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-0.5 bg-[#060A14] border border-slate-800 rounded-lg p-0.5">
                      {(['LOD0', 'LOD1', 'LOD2'] as LodLevel[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setLodLevel(lvl)}
                          className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
                            lodLevel === lvl ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleShowcaseFire}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
                    >
                      {t.fireAction}
                    </button>
                    <button
                      type="button"
                      onClick={handleShowcaseReload}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      {t.reloadAction}
                    </button>
                    <button
                      type="button"
                      onClick={handleShowcaseInspect}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      {t.inspectAction}
                    </button>
                  </div>
                </div>

                {/* Row 2: Skins, Laser Beam, Exploded Parts */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
                  {/* Skins */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">{t.skins}:</span>
                    {weaponCfg.skins.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectSkin(activeWeapon, s.id)}
                        className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap ${
                          currentSkin.id === s.id
                            ? 'bg-slate-800 border-cyan-400 text-cyan-200'
                            : 'bg-[#060A14] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {lang === 'fa' ? s.nameFa : s.nameEn}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Laser Color */}
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400">{t.laserBeam}:</span>
                      {(['blue', 'red', 'cyan'] as LaserColorMode[]).map((beam) => (
                        <button
                          key={beam}
                          type="button"
                          aria-label={`Select ${beam} laser`}
                          onClick={() => handleSelectLaser(activeWeapon, beam)}
                          className={`w-5 h-5 rounded-full border-2 transition-transform ${
                            currentLaser === beam ? 'border-white scale-110' : 'border-slate-700 opacity-75'
                          }`}
                          style={{
                            backgroundColor:
                              beam === 'blue' ? '#3B82F6' : beam === 'red' ? '#EF4444' : '#06B6D4',
                          }}
                        />
                      ))}
                    </div>

                    {/* Exploded Slider */}
                    <label className="flex items-center gap-2 text-slate-400">
                      <span className="whitespace-nowrap">{t.explodedView}</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={explodeFactor}
                        onChange={(e) => setExplodeFactor(Number(e.target.value))}
                        className="w-24 accent-cyan-400"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'range' && (
          <ArRangeViewport
            lang={lang}
            activeWeapon={isWeaponUnlocked(inventory, activeWeapon) ? activeWeapon : inventory.loadout.primary}
            skin={currentSkin}
            laserMode={currentLaser}
            unlockedWeapons={unlockedList}
            customM4FbxBuffer={customM4FbxBuffer}
            openMultiplayerOnMount={openMpOnRange}
            onSwitchWeapon={handleSelectWeapon}
            onCombatProgress={(xpGain, hits, elims) =>
              setInventory((prev) => awardCombatXp(prev, xpGain, hits, elims))
            }
            onExitRange={() => {
              setOpenMpOnRange(false);
              setActiveTab('armory');
            }}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryPanel
            lang={lang}
            inventory={inventory}
            activeWeapon={activeWeapon}
            onSelectWeapon={(id) => {
              handleSelectWeapon(id);
              setActiveTab('armory');
            }}
            onUnlockWeapon={handleUnlockWeapon}
            onEquipLoadout={handleEquipLoadout}
            onSelectSkin={handleSelectSkin}
            onSelectLaser={handleSelectLaser}
            onToggleSandbox={() =>
              setInventory((prev) => ({ ...prev, sandboxUnlockAll: !prev.sandboxUnlockAll }))
            }
          />
        )}

        {activeTab === 'unity' && (
          <UnityStudioPanel
            lang={lang}
            customM4FbxName={customM4FbxName}
            onLoadM4Fbx={(name, buffer) => {
              handlePersistM4Fbx(name, buffer);
            }}
          />
        )}
      </main>
      <OfflineIndicator lang={lang} />
    </div>
  );
}
