import { Language, WeaponRarity } from './types';

export interface Dictionary {
  brand: string;
  navShowcase: string;
  navRange: string;
  navInventory: string;
  navUnity: string;
  damage: string;
  fireRate: string;
  range: string;
  magazine: string;
  reloadTime: string;
  heat: string;
  shotsPerSec: string;
  meters: string;
  seconds: string;
  fireAction: string;
  reloadAction: string;
  inspectAction: string;
  equipPrimary: string;
  equippedPrimary: string;
  equipSecondary: string;
  equippedSecondary: string;
  unlockWithXp: string;
  sandboxAll: string;
  explodedView: string;
  lodLevel: string;
  laserBeam: string;
  blueLaser: string;
  redLaser: string;
  cyanPlasma: string;
  skins: string;
  hideControls: string;
  showControls: string;
  enterRange: string;
  score: string;
  hits: string;
  eliminations: string;
  wave: string;
  ammo: string;
  reloading: string;
  overheated: string;
  adsHint: string;
  arCameraOn: string;
  arCameraOff: string;
  pause: string;
  resume: string;
  restart: string;
  exitToArmory: string;
  exportUnityZip: string;
  copyCode: string;
  copied: string;
  level: string;
  xp: string;
  loadout: string;
  primarySlot: string;
  secondarySlot: string;
  locked: string;
  unlocked: string;
  polyCount: string;
  texRes: string;
  aimBtn: string;
  fireBtn: string;
  swapWeapon: string;
  flashlight: string;
  gyroToggle: string;
  plusOneMag: string;
  reloadWarn: string;
  fragLabel: string;
  empLabel: string;
  cryoLabel: string;
  magsLeft: string;
  gameOverTitle: string;
  tryAgain: string;
  multiplayer: string;
  roomCode: string;
  joinRoom: string;
  createRoom: string;
  leaveRoom: string;
  copyInvite: string;
  inviteCopied: string;
  playersOnline: string;
  playerName: string;
  connected: string;
  connecting: string;
  offlineSolo: string;
  playMultiplayer: string;
  activeRooms: string;
  noActiveRooms: string;
  installApp: string;
  installModalTitle: string;
  installNow: string;
  scanQrTitle: string;
  qrDirectAr: string;
  qrArmory: string;
  copyLink: string;
  iosTitle: string;
  iosSteps: string;
  androidTitle: string;
  androidSteps: string;
  offlineBanner: string;
  standaloneNote: string;
  close: string;
  rarities: Record<WeaponRarity, string>;
}

export const DICT: Record<Language, Dictionary> = {
  en: {
    brand: 'NOOR WAR AR',
    navShowcase: '3D Armory',
    navRange: 'AR Range',
    navInventory: 'Inventory',
    navUnity: 'Unity & Blender',
    damage: 'Damage',
    fireRate: 'Fire Rate',
    range: 'Range',
    magazine: 'Magazine',
    reloadTime: 'Reload',
    heat: 'Thermal Heat',
    shotsPerSec: 'rds/s',
    meters: 'm',
    seconds: 's',
    fireAction: 'Test Fire',
    reloadAction: 'Reload',
    inspectAction: 'Inspect',
    equipPrimary: 'Equip Primary',
    equippedPrimary: 'Primary Equipped',
    equipSecondary: 'Set Secondary',
    equippedSecondary: 'Secondary Equipped',
    unlockWithXp: 'Unlock',
    sandboxAll: 'Unlock All (Sandbox)',
    explodedView: 'Exploded Parts',
    lodLevel: 'LOD',
    laserBeam: 'Beam',
    blueLaser: 'Blue Laser',
    redLaser: 'Red Laser',
    cyanPlasma: 'Cyan Plasma',
    skins: 'Finishes',
    hideControls: 'Hide Controls',
    showControls: 'Show Controls',
    enterRange: 'Test in AR Range',
    score: 'Score',
    hits: 'Hits',
    eliminations: 'Elims',
    wave: 'Wave',
    ammo: 'Energy Cell',
    reloading: 'RECHARGING...',
    overheated: 'OVERHEATED',
    adsHint: 'Click to Fire · Right-Click Aim · R Reload · 1-5 Switch · P Pause',
    arCameraOn: 'Live AR Camera',
    arCameraOff: 'Tactical AR Grid',
    pause: 'Pause',
    resume: 'Resume Range',
    restart: 'Reset Wave',
    exitToArmory: 'Return to Armory',
    exportUnityZip: 'Download Unity + Blender Pack (.zip)',
    copyCode: 'Copy File',
    copied: 'Copied',
    level: 'Level',
    xp: 'XP',
    loadout: 'Active Loadout',
    primarySlot: 'Primary Weapon',
    secondarySlot: 'Secondary Weapon',
    locked: 'Locked',
    unlocked: 'Unlocked',
    polyCount: 'Triangles',
    texRes: 'Textures',
    aimBtn: 'AIM',
    fireBtn: 'FIRE',
    swapWeapon: 'Swap Weapon',
    flashlight: 'Torch',
    gyroToggle: 'AR Gyro',
    plusOneMag: '+1 MAGAZINE',
    reloadWarn: 'RELOAD',
    fragLabel: 'Frag',
    empLabel: 'EMP',
    cryoLabel: 'Cryo',
    magsLeft: 'Mags',
    gameOverTitle: 'Downed in AR Combat',
    tryAgain: 'Deploy Again',
    multiplayer: 'Multiplayer',
    roomCode: 'Room Code',
    joinRoom: 'Join Room',
    createRoom: 'New Room',
    leaveRoom: 'Go Solo',
    copyInvite: 'Copy Mobile AR Link',
    inviteCopied: 'Link Copied',
    playersOnline: 'Players',
    playerName: 'Callsign',
    connected: 'Live Room',
    connecting: 'Connecting...',
    offlineSolo: 'Solo Mode',
    playMultiplayer: 'Multiplayer AR',
    activeRooms: 'Active Rooms',
    noActiveRooms: 'No active rooms yet — create one!',
    installApp: 'Install App',
    installModalTitle: 'Install NOOR WAR AR on Mobile',
    installNow: 'Install Directly on This Device',
    scanQrTitle: 'Scan with your phone camera to open & install',
    qrDirectAr: 'Launch Straight to AR',
    qrArmory: 'Open 3D Armory',
    copyLink: 'Copy',
    iosTitle: 'iPhone / iPad (Safari)',
    iosSteps: 'Open the link in Safari, tap Share (□↑), then choose "Add to Home Screen". Launch from the home screen icon for fullscreen AR.',
    androidTitle: 'Android (Chrome)',
    androidSteps: 'Open the link in Chrome, tap the menu (⋮), then choose "Install app" or "Add to Home screen".',
    offlineBanner: 'Offline — showing cached armory. Live multiplayer needs internet.',
    standaloneNote: 'Use the HTTPS link above so your phone grants live camera and gyroscope permissions for AR combat.',
    close: 'Close',
    rarities: {
      Common: 'Common',
      Rare: 'Rare',
      Epic: 'Epic',
      Legendary: 'Legendary',
      Mythic: 'Mythic',
    },
  },
  fa: {
    brand: 'نور وار AR',
    navShowcase: 'اسلحه‌خانه سه‌بعدی',
    navRange: 'میدان تیر AR',
    navInventory: 'تجهیزات و لوداوت',
    navUnity: 'فایل‌های یونیتی و بلندر',
    damage: 'قدرت آسیب',
    fireRate: 'سرعت شلیک',
    range: 'برد مفید',
    magazine: 'ظرفیت خشاب',
    reloadTime: 'زمان تعویض',
    heat: 'دمای لیزر',
    shotsPerSec: 'تیر/ث',
    meters: 'متر',
    seconds: 'ثانیه',
    fireAction: 'تست شلیک',
    reloadAction: 'تعویض خشاب',
    inspectAction: 'بررسی سلاح',
    equipPrimary: 'انتخاب سلاح اصلی',
    equippedPrimary: 'سلاح اصلی فعال',
    equipSecondary: 'انتخاب سلاح دوم',
    equippedSecondary: 'سلاح دوم فعال',
    unlockWithXp: 'بازگشایی',
    sandboxAll: 'باز کردن همه (آزمایشی)',
    explodedView: 'نمای انفجاری قطعات',
    lodLevel: 'سطح LOD',
    laserBeam: 'پرتو لیزر',
    blueLaser: 'لیزر آبی',
    redLaser: 'لیزر قرمز',
    cyanPlasma: 'پلاسمای فیروزه‌ای',
    skins: 'اسکین و متریال',
    hideControls: 'بستن پنل',
    showControls: 'نمایش پنل',
    enterRange: 'تست در میدان تیر AR',
    score: 'امتیاز',
    hits: 'اصابت',
    eliminations: 'حذف هدف',
    wave: 'موج',
    ammo: 'سلول انرژی',
    reloading: 'در حال شارژ...',
    overheated: 'داغ شدن بیش از حد',
    adsHint: 'کلیک شلیک · کلیک‌راست نشانه‌گیری · R شارژ · 1-5 تعویض سلاح · P توقف',
    arCameraOn: 'دوربین زنده AR',
    arCameraOff: 'شبکه تاکتیکی AR',
    pause: 'توقف',
    resume: 'ادامه تمرین',
    restart: 'شروع مجدد موج',
    exitToArmory: 'بازگشت به اسلحه‌خانه',
    exportUnityZip: 'دانلود پکیج کامل یونیتی و بلندر (.zip)',
    copyCode: 'کپی کد',
    copied: 'کپی شد',
    level: 'سطح',
    xp: 'امتیاز تجربه',
    loadout: 'چیدمان فعال نبرد',
    primarySlot: 'سلاح اصلی',
    secondarySlot: 'سلاح کمکی',
    locked: 'قفل',
    unlocked: 'باز شده',
    polyCount: 'تعداد مثلث',
    texRes: 'رزولوشن بافت',
    aimBtn: 'AIM',
    fireBtn: 'FIRE',
    swapWeapon: 'تعویض سلاح',
    flashlight: 'چراغ‌قوه',
    gyroToggle: 'ژیروسکوپ AR',
    plusOneMag: '+۱ خشاب جدید',
    reloadWarn: 'RELOAD',
    fragLabel: 'نارنجک',
    empLabel: 'شوکر EMP',
    cryoLabel: 'یخ‌ساز',
    magsLeft: 'خشاب ذخیره',
    gameOverTitle: 'پایان نبرد AR',
    tryAgain: 'شروع مجدد نبرد',
    multiplayer: 'شبکه چندنفره',
    roomCode: 'کد اتاق',
    joinRoom: 'ورود به اتاق',
    createRoom: 'اتاق جدید',
    leaveRoom: 'خروج به تک‌نفره',
    copyInvite: 'کپی لینک دعوت موبایل',
    inviteCopied: 'لینک کپی شد',
    playersOnline: 'بازیکنان',
    playerName: 'نام بازیکن',
    connected: 'متصل به شبکه',
    connecting: 'در حال اتصال...',
    offlineSolo: 'حالت تک‌نفره',
    playMultiplayer: 'چندنفره AR',
    activeRooms: 'اتاق‌های فعال',
    noActiveRooms: 'هنوز اتاق فعالی نیست — یک اتاق جدید بسازید!',
    installApp: 'نصب روی موبایل',
    installModalTitle: 'نصب بازی روی موبایل (Android / iPhone)',
    installNow: 'نصب مستقیم روی این دستگاه',
    scanQrTitle: 'با دوربین گوشی اسکن کنید تا باز و نصب شود',
    qrDirectAr: 'ورود مستقیم به AR',
    qrArmory: 'اسلحه‌خانه سه‌بعدی',
    copyLink: 'کپی',
    iosTitle: 'آیفون و آیپد (مرورگر Safari)',
    iosSteps: 'لینک را در Safari باز کنید، دکمه اشتراک‌گذاری (Share) را بزنید و گزینه «Add to Home Screen» را انتخاب کنید.',
    androidTitle: 'اندروید (مرورگر Chrome)',
    androidSteps: 'لینک را در Chrome باز کنید، منوی سه‌نقطه (⋮) را بزنید و «Install app» یا «افزودن به صفحه اصلی» را بزنید.',
    offlineBanner: 'آفلاین هستید — اسلحه‌خانه ذخیره شده فعال است. بازی چندنفره اینترنت می‌خواهد.',
    standaloneNote: 'برای فعال شدن دوربین و ژیروسکوپ AR، حتماً بازی را با لینک HTTPS بالا روی گوشی باز کنید.',
    close: 'بستن',
    rarities: {
      Common: 'معمولی',
      Rare: 'کمیاب',
      Epic: 'حماسی',
      Legendary: 'افسانه‌ای',
      Mythic: 'اسطوره‌ای',
    },
  },
};
