import { Language, LaserColorMode, PlayerInventoryState, WeaponType } from '../weapons/types';
import { WEAPONS, WEAPON_ORDER } from '../weapons/weaponDatabase';
import { isWeaponUnlocked } from '../weapons/weaponLogic';
import { DICT } from '../weapons/i18n';

interface InventoryPanelProps {
  lang: Language;
  inventory: PlayerInventoryState;
  activeWeapon: WeaponType;
  onSelectWeapon: (id: WeaponType) => void;
  onUnlockWeapon: (id: WeaponType) => void;
  onEquipLoadout: (slot: 'primary' | 'secondary', id: WeaponType) => void;
  onSelectSkin: (weaponId: WeaponType, skinId: string) => void;
  onSelectLaser: (weaponId: WeaponType, laser: LaserColorMode) => void;
  onToggleSandbox: () => void;
}

export function InventoryPanel({
  lang,
  inventory,
  activeWeapon,
  onSelectWeapon,
  onUnlockWeapon,
  onEquipLoadout,
  onSelectSkin,
  onSelectLaser,
  onToggleSandbox,
}: InventoryPanelProps) {
  const t = DICT[lang];

  return (
    <div className="h-full overflow-y-auto px-4 md:px-8 py-6 max-w-6xl mx-auto space-y-6">
      {/* Progression & Active Loadout Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-[#0B1221] border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-400">{t.level} · {t.xp}</div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-3xl font-display font-bold font-mono-tabular text-cyan-300">
                {inventory.level}
              </span>
              <span className="text-sm font-mono-tabular text-slate-400">
                {inventory.xp} {t.xp}
              </span>
            </div>
            <div className="mt-3 h-2 w-full bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{ width: `${((inventory.xp % 250) / 250) * 100}%` }}
              />
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {t.hits}: <strong className="font-mono-tabular text-slate-200">{inventory.totalHits}</strong> ·{' '}
              {t.eliminations}: <strong className="font-mono-tabular text-slate-200">{inventory.totalEliminations}</strong>
            </span>
            <button
              type="button"
              onClick={onToggleSandbox}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                inventory.sandboxUnlockAll
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              {t.sandboxAll}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 bg-[#0B1221] border border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-200 mb-3">{t.loadout}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(['primary', 'secondary'] as const).map((slot) => {
              const slotWeapon = WEAPONS[inventory.loadout[slot]];
              return (
                <div
                  key={slot}
                  className="bg-[#060A14] border border-slate-800/90 rounded-lg p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-cyan-400">
                      {slot === 'primary' ? t.primarySlot : t.secondarySlot}
                    </div>
                    <div className="text-base font-display font-bold text-white mt-0.5">
                      {lang === 'fa' ? slotWeapon.nameFa : slotWeapon.nameEn}
                    </div>
                    <div className="text-xs text-slate-400 mt-1 font-mono-tabular">
                      {slotWeapon.damage} DMG · {slotWeapon.fireRate} {t.shotsPerSec} · {slotWeapon.magazineSize} MAG
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectWeapon(slotWeapon.id)}
                    className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors whitespace-nowrap"
                  >
                    {t.inspectAction}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* All 5 Weapons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {WEAPON_ORDER.map((id) => {
          const cfg = WEAPONS[id];
          const unlocked = isWeaponUnlocked(inventory, id);
          const isPrimary = inventory.loadout.primary === id;
          const isSecondary = inventory.loadout.secondary === id;
          const selectedSkinId = inventory.selectedSkins[id];
          const selectedLaser = inventory.selectedLaser[id];
          const isSelected = activeWeapon === id;

          return (
            <div
              key={id}
              className={`bg-[#0B1221] border rounded-xl p-5 space-y-4 transition-colors ${
                isSelected ? 'border-cyan-500/60' : 'border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {lang === 'fa' ? cfg.categoryFa : cfg.categoryEn} · {t.rarities[cfg.rarity]} · {cfg.lod.textureResolution}
                  </div>
                  <h3 className="text-lg font-display font-bold text-white mt-0.5">
                    {lang === 'fa' ? cfg.nameFa : cfg.nameEn}
                  </h3>
                </div>
                <span
                  className={`text-xs font-medium ${
                    unlocked ? 'text-cyan-400' : 'text-amber-400'
                  }`}
                >
                  {unlocked ? t.unlocked : `${t.locked} (${cfg.unlockCostXp} ${t.xp})`}
                </span>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {lang === 'fa' ? cfg.descriptionFa : cfg.descriptionEn}
              </p>

              {/* Tabular Stats Row */}
              <div className="grid grid-cols-4 gap-2 border-y border-slate-800/80 py-3 text-center">
                <div>
                  <div className="text-[11px] text-slate-400">{t.damage}</div>
                  <div className="text-sm font-bold font-mono-tabular text-white">{cfg.damage}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">{t.fireRate}</div>
                  <div className="text-sm font-bold font-mono-tabular text-cyan-300">{cfg.fireRate}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">{t.magazine}</div>
                  <div className="text-sm font-bold font-mono-tabular text-white">{cfg.magazineSize}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">{t.range}</div>
                  <div className="text-sm font-bold font-mono-tabular text-blue-300">{cfg.range}{t.meters}</div>
                </div>
              </div>

              {/* Skin & Laser Selectors */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-400 me-1">{t.skins}:</span>
                  {cfg.skins.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectSkin(id, s.id)}
                      className={`px-2.5 py-1 rounded-md text-xs border transition-colors whitespace-nowrap ${
                        selectedSkinId === s.id
                          ? 'bg-slate-800 border-cyan-400 text-cyan-200'
                          : 'bg-[#060A14] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lang === 'fa' ? s.nameFa : s.nameEn}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {(['blue', 'red', 'cyan'] as LaserColorMode[]).map((beam) => (
                    <button
                      key={beam}
                      type="button"
                      aria-label={`${id} ${beam} laser`}
                      onClick={() => onSelectLaser(id, beam)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        selectedLaser === beam ? 'border-white scale-110' : 'border-slate-700 opacity-70 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor:
                          beam === 'blue' ? '#3B82F6' : beam === 'red' ? '#EF4444' : '#06B6D4',
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                {!unlocked ? (
                  <button
                    type="button"
                    disabled={inventory.xp < cfg.unlockCostXp}
                    onClick={() => onUnlockWeapon(id)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white transition-colors whitespace-nowrap"
                  >
                    {t.unlockWithXp} ({cfg.unlockCostXp} {t.xp})
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEquipLoadout('primary', id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        isPrimary
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {isPrimary ? t.equippedPrimary : t.equipPrimary}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEquipLoadout('secondary', id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        isSecondary
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300'
                      }`}
                    >
                      {isSecondary ? t.equippedSecondary : t.equipSecondary}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectWeapon(id)}
                      className="ms-auto px-3.5 py-2 rounded-lg text-xs font-medium text-cyan-300 hover:bg-cyan-500/10 transition-colors whitespace-nowrap"
                    >
                      {t.inspectAction}
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
