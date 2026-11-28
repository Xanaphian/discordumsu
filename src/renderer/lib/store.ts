import type { NoiseMode } from './ses/gurultu';
import { mobilIcerik } from './mobil';
import { create } from 'zustand';
import {
  type AvatarLook,
  type AvatarModel,
  Attachment, ChannelType, ClientFrame, Community, ID, Message, ServerFrame, Status, UserPublic, VoiceMember,
  decodeInvite, encodeInvite, makeId, isVoiceLike, encodeHostToken, parseShortInvite, Perm,
  type AuditEntry, type Ban, type DmInfo, type FriendInfo, type DmPrivacy,
} from '../../shared/protocol';
import { IS_POPOUT } from './popout';
import { sanitizeProfile, type ProfileExtra } from '../../shared/profile';
import { FEAT_TAGS, parseTag, customCodeError } from '../../shared/etiket';
import { HostConn, probeHost, ConnStatus, httpBase } from './net';
import { debounce } from './util';
import { playSound } from './sound';
import { mediaLabel } from './medya';
import { cardSummary } from './cards';
import { toolSummary } from './tools';
import type { Blueprint } from '../../shared/topluluk';
import { FEAT_DM_QUIET } from '../../shared/ekler';
import { OFFICIAL_SERVER, FEAT_REKEY } from '../../shared/guvenlik';
import { FEAT_GIRIS } from '../../shared/giris';
import { FEAT_LINKMETA } from '../../shared/onizleme';
import { FEAT_INVITES, inviteCodeOfLink, inviteLink, type Invite, type InviteInfo } from '../../shared/davetBaglanti';

export interface Profile {
  id: ID;
  name: string;
  color: string;
  avatar?: string;
  bio?: string;
  extra?: ProfileExtra;
  status: Status;
  /** v1.50 etiket kodu (ad#kod); merkezi sunucu atar, yalnız bellekte tutulur */
  tag?: string;
  /** v1.70 merkezi sunucuda misafir hesap (e-posta doğrulanmamış; bazı şeyler kısıtlı) */
  misafir?: boolean;
}

export interface Settings {
  /** xanaphian.com temaları: destan = Gece */
  theme: 'destan' | 'kagit' | 'tozpembe' | 'siyah' | 'bej' | 'bordo' | 'koyuyesil';
  accent: string;
  fontSize: number;
  compact: boolean;
  notify: 'all' | 'mentions' | 'none';
  sounds: boolean;
  closeToTray: boolean;
  openAtLogin: boolean;
  publicAddress: string;
  inviteHost: string; // kısa davette kullanılacak adres ("" = otomatik)
  serverUrl: string; // merkezi sunucu ("" = varsayılan)
  railOrder: ID[];
  collapsed: ID[];
  membersOpen: boolean;
  reduceMotion: boolean;
  micId: string;
  speakerId: string;
  noiseSuppression: boolean;
  /** v1.35 gürültü engelleme modu (yoksa noiseSuppression'dan türetilir) */
  noiseMode?: NoiseMode;
  enterToSend: boolean;
  showLinkPreviews: boolean;
  avatarHat: AvatarLook['hat'];
  avatarColor: string;
  /** 3D karakter; boşsa kişiye göre sabit bir karakter */
  avatarModel?: AvatarModel;
  spaceNight: boolean;
  spaceQuality: 'low' | 'high';
  // ses
  echoCancellation: boolean;
  autoGainControl: boolean;
  voiceBitrate: number; // kbps
  inputVolume: number; // %
  outputVolume: number; // %
  inputMode: 'vad' | 'ptt';
  vadThreshold: number; // 0-100, 0 = otomatik
  pttKey: string; // KeyboardEvent.code
  pttRelease: number; // ms
  /** genel sustur / sağırlaştır tuşları ("Ctrl+Shift+KeyM" biçiminde, boş = atanmadı) */
  globalMuteKey: string;
  globalDeafKey: string;
  /** arayüz yakınlaştırması, yüzde */
  uiZoom: number;
  userVolumes: Record<ID, number>; // %
  joinMuted: boolean;
  // kamera
  camId: string;
  camRes: 360 | 720 | 1080;
  camFps: 15 | 30 | 60;
  camMirror: boolean;
  // ses odası ana görünümü (v1.45)
  voiceLayout: 'liste' | 'klasik';
  voiceDemo: boolean; // odaya yalnız sende görünen örnek kişiler
  // ekran paylaşımı
  screenRes: 720 | 1080 | 1440 | 2160 | 0; // 0 = kaynak
  screenFps: 15 | 30 | 60;
  screenHint: 'motion' | 'detail';
  screenAudio: boolean;
  videoCodec: 'auto' | 'h264' | 'vp9' | 'vp8' | 'av1';
  // sohbet, gizlilik, bildirim istisnaları (v1.3)
  notifyOverrides: Record<ID, NotifyLevel>; // topluluk ya da kanal kimliği -> seviye
  mutedIds: ID[]; // sessize alınan topluluk / kanallar
  suppressEveryone: ID[]; // @everyone/@here bildirimi bastırılan topluluklar
  notifyPreview: boolean; // bildirimde mesaj içeriğini göster
  sendTyping: boolean;
  blocked: ID[];
  devMode: boolean;
  confirmLinks: boolean;
  spoilers: 'click' | 'always';
  emojiConvert: boolean;
  showJoinMessages: boolean;
  inlineMedia: boolean;
  showRoleIcons: boolean;
  msgStyle: 'petek' | 'balon' | 'duz';
  layout: 'float' | 'flush';
  backdrop: boolean;
  /** pil dostu mod (v1.50): güçlü ekran kartını zorlama, doku ve bulanıklığı kapat */
  powerSaver: boolean;
  // etkinlik (v1.18)
  /** anlık etkinliğimi paylaş (ana anahtar) */
  actShare: boolean;
  actGames: boolean;
  actMusic: boolean;
  /** tarayıcıda çalan müzik/videolar */
  actBrowser: boolean;
  /** Kick / Twitch'te yayındayken göster */
  actStream: boolean;
  /** profilde son 30 günün etkinliği */
  actRecent: boolean;
  /** elle eklenen oyunlar: süreç adı -> görünen ad */
  customGames: { exe: string; name: string }[];
  /** gösterilmeyecek oyunlar (görünen ad) */
  hiddenGames: string[];
  // v1.26: yayıncı modu, özel mesaj gizliliği ve sabitleme
  /** off = kapalı, auto = OBS açılınca, on = hep açık */
  streamerMode: 'off' | 'auto' | 'on';
  streamerHideNotifs: boolean;
  streamerHideInvites: boolean;
  streamerHidePersonal: boolean;
  streamerMuteSounds: boolean;
  /** kimler yeni özel mesaj yazabilir */
  dmPrivacy: DmPrivacy;
  /** listenin üstüne sabitlenen özel mesajlar (sanal topluluk kimliği) */
  pinnedDms: ID[];
  /** v1.75: sol panelin (kanallar / özel mesajlar) sürüklenerek seçilen genişliği; 0 = varsayılan */
  sideWidth: number;
  /** görünüm göçü: 2 = Destan teması varsayılan oldu (v1.7), 3 = site altını (v1.14), 4 = site temaları (v1.16) */
  lookRev: number;
}

export type NotifyLevel = 'all' | 'mentions' | 'none';

/** xanaphian.com altını */
export const DESTAN_GOLD = '#c8aa6e';
/** sitedeki her temanın vurgu rengi (--gold) */
export const SITE_GOLD: Record<string, string> = {
  destan: '#c8aa6e',
  kagit: '#6f5318',
  tozpembe: '#b0446a',
  siyah: '#c9ccd6',
  bej: '#7a5a1e',
  bordo: '#d6a86e',
  koyuyesil: '#c8b06a',
};
/** 1.16 öncesi temalar → en yakın site teması */
const THEME_MOVE: Record<string, string> = { kor: 'bordo', buzul: 'siyah', zumrut: 'koyuyesil', alaca: 'bordo', dark: 'destan', midnight: 'siyah', ocean: 'destan', forest: 'koyuyesil', rose: 'tozpembe', light: 'kagit' };

export const DEFAULT_SETTINGS: Settings = {
  theme: 'destan',
  accent: DESTAN_GOLD,
  fontSize: 15,
  compact: false,
  notify: 'all',
  sounds: true,
  closeToTray: true,
  openAtLogin: false,
  publicAddress: '',
  inviteHost: '',
  serverUrl: '',
  railOrder: [],
  collapsed: [],
  membersOpen: true,
  reduceMotion: false,
  micId: 'default',
  speakerId: 'default',
  noiseSuppression: true,
  enterToSend: true,
  showLinkPreviews: true,
  avatarHat: 'antenna',
  avatarColor: '',
  spaceNight: false,
  spaceQuality: 'high',
  echoCancellation: true,
  autoGainControl: true,
  voiceBitrate: 96,
  inputVolume: 100,
  outputVolume: 100,
  inputMode: 'vad',
  vadThreshold: 0,
  pttKey: 'KeyV',
  pttRelease: 200,
  globalMuteKey: '',
  globalDeafKey: '',
  uiZoom: 100,
  userVolumes: {},
  joinMuted: false,
  camId: 'default',
  camRes: 720,
  camFps: 30,
  camMirror: true,
  voiceLayout: 'liste',
  voiceDemo: false,
  screenRes: 1080,
  screenFps: 30,
  screenHint: 'motion',
  screenAudio: false,
  videoCodec: 'auto',
  notifyOverrides: {},
  mutedIds: [],
  suppressEveryone: [],
  notifyPreview: true,
  sendTyping: true,
  blocked: [],
  devMode: false,
  confirmLinks: false,
  spoilers: 'click',
  emojiConvert: true,
  showJoinMessages: true,
  inlineMedia: true,
  showRoleIcons: true,
  msgStyle: 'petek',
  layout: 'float',
  backdrop: true,
  powerSaver: false,
  actShare: true,
  actGames: true,
  actMusic: true,
  actBrowser: false,
  actStream: true,
  actRecent: true,
  customGames: [],
  hiddenGames: [],
  streamerMode: 'auto',
  streamerHideNotifs: true,
  streamerHideInvites: true,
  streamerHidePersonal: true,
  streamerMuteSounds: false,
  dmPrivacy: 'all',
  pinnedDms: [],
  sideWidth: 0,
  lookRev: 4,
};

/** after: gönderildiği anda kanalda bilinen son mesaj (bağlantı koptuysa mesajın sunucuya ulaşıp ulaşmadığını anlamak için) */
export type CMessage = Message & { pending?: boolean; failed?: boolean; nonce?: string; after?: ID };

export interface ChanState {
  items: CMessage[];
  more: boolean;
  loaded: boolean;
  loading: boolean;
  prepended: number;
  epoch?: number;
  detached?: boolean; // en yeni mesajlar yüklü değil (eski bir mesaja atlandı)
}

export type Modal =
  | { type: 'createCommunity' }
  | { type: 'join'; code?: string }
  | { type: 'invite'; cid: ID }
  | { type: 'settings'; tab?: string }
  | { type: 'commSettings'; cid: ID; tab?: string }
  | { type: 'commProfile'; cid: ID }
  | { type: 'stats'; cid: ID }
  | { type: 'createChannel'; cid: ID; categoryId: ID | null; kind?: ChannelType }
  | { type: 'editChannel'; cid: ID; chId: ID; tab?: string }
  | { type: 'editCategory'; cid: ID; catId: ID; tab?: string }
  | { type: 'notify'; cid: ID; chId?: ID }
  | { type: 'moderate'; cid: ID; uid: ID; action: 'kick' | 'ban' | 'timeout' | 'nick' }
  | { type: 'createCategory'; cid: ID; catId?: ID }
  | { type: 'confirm'; title: string; body: string; confirmText?: string; cancelText?: string; danger?: boolean; onConfirm: () => void }
  | { type: 'image'; src: string; name: string }
  | { type: 'forward'; cid: ID; chId: ID; id: ID }
  | { type: 'quick' }
  | { type: 'shortcuts' }
  | { type: 'screenShare' }
  | { type: 'search'; cid: ID; q?: string }
  | { type: 'profile'; uid: ID; cid?: ID }
  | { type: 'customStatus' }
  | { type: 'selfRoles'; cid: ID };

export interface MenuItem {
  label?: string;
  icon?: string;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
  checked?: boolean;
  onClick?: () => void;
  sep?: boolean;
  emojis?: string[];
  onEmoji?: (e: string) => void;
  /** üzerine gelince sağda açılan alt menü */
  sub?: MenuItem[];
  /** menünün başında kişi başlığı (avatar + ad) */
  person?: { uid: string; cid?: string };
}

export interface Toast {
  id: number;
  text: string;
  kind?: 'ok' | 'err' | 'info';
}

export type UpdateState =
  | { state: 'idle' }
  | { state: 'dev' }
  | { state: 'checking'; manual: boolean }
  | { state: 'none'; manual: boolean; checkedAt: number }
  | { state: 'available'; version: string; notes?: string; size?: number }
  | { state: 'downloading'; version: string; percent: number; bps: number; transferred: number; total: number }
  | { state: 'ready'; version: string; notes?: string }
  | { state: 'error'; message: string; manual: boolean };

export interface AppInfo {
  version: string;
  platform: string;
  hubPort: number;
  hubId: string;
  lan: string[];
  electron: string;
  chrome: string;
  dev: boolean;
  exePath?: string;
  mcpBridge?: string;
  /** KOVAN_SERVER ortam değişkeniyle verilen sunucu (deneme için) */
  server?: string;
  /** uygulama pil dostu modla mı başladı (ayar değişince yeniden başlatma gerekir) */
  powerSaver?: boolean;
}

interface Conn {
  host: string;
  status: ConnStatus;
  error?: string;
  hubId?: string;
  hubName?: string;
  local: boolean;
  /** merkezi sunucu */
  home?: boolean;
  /** sunucunun bildirdiği özellikler (v1.48: 'posts'); eski sunucularda boş */
  feats?: string[];
}

export interface State {
  booted: boolean;
  info: AppInfo | null;
  me: Profile;
  onboarded: boolean;
  settings: Settings;
  conns: Record<string, Conn>;
  communities: Record<ID, Community>;
  commHost: Record<ID, string>;
  chanComm: Record<ID, ID>;
  users: Record<ID, UserPublic>;
  presence: Record<ID, Status>;
  chans: Record<ID, ChanState>;
  lastIds: Record<ID, ID>;
  read: Record<ID, ID>;
  mentions: Record<ID, number>;
  typing: Record<ID, Record<ID, number>>;
  voice: Record<ID, VoiceMember[]>;
  current: ID | 'home';
  chanByComm: Record<ID, ID>;
  modal: Modal | null;
  // onay kutusu ayrı yuvada durur: açık pencerenin (ayarlar vb.) üstüne gelir, onu kapatmaz
  confirm: Extract<Modal, { type: 'confirm' }> | null;
  menu: { x: number; y: number; items: MenuItem[] } | null;
  popout: { uid: ID; cid?: ID; x: number; y: number } | null;
  replyTo: Record<ID, ID | undefined>;
  editing: ID | null;
  toasts: Toast[];
  update: UpdateState;
  focused: boolean;
  jumpTo: { ch: ID; id: ID; at: number } | null;
  /** arkadaşlar: tüm kovanlardan birleşik liste */
  friends: Record<ID, FriendInfo & { host: string }>;
  /** Ana Sayfa'da açık sekme */
  homeTab: 'home' | 'online' | 'all' | 'pending' | 'add' | 'communities' | 'news';
  /** gelen özel arama */
  ringing: { cid: ID; ch: ID; from: ID } | null;
}

const conns = new Map<string, HostConn>();
let readSaver: (() => void) & { flush?: () => void } = () => {};

const loadRead = (): Record<ID, ID> => {
  try {
    return JSON.parse(localStorage.getItem('kovan.read') || '{}');
  } catch {
    return {};
  }
};

export const useStore = create<State>(() => ({
  booted: false,
  info: null,
  me: { id: '', name: '', color: '#f5a524', status: 'online' },
  onboarded: false,
  settings: DEFAULT_SETTINGS,
  conns: {},
  communities: {},
  commHost: {},
  chanComm: {},
  users: {},
  presence: {},
  chans: {},
  lastIds: {},
  read: loadRead(),
  mentions: {},
  typing: {},
  voice: {},
  current: 'home',
  chanByComm: {},
  modal: null,
  confirm: null,
  menu: null,
  popout: null,
  replyTo: {},
  editing: null,
  toasts: [],
  update: { state: 'idle' },
  focused: document.hasFocus(),
  jumpTo: null,
  friends: {},
  homeTab: 'home',
  ringing: null,
}));

const S = () => useStore.getState();
const set = useStore.setState;

// ---------------------------------------------------------------------------
// yardımcılar
export function connFor(cidOrCh: ID): HostConn | undefined {
  const st = S();
  const cid = st.communities[cidOrCh] ? cidOrCh : st.chanComm[cidOrCh];
  const host = cid && st.commHost[cid];
  return host ? conns.get(host) : undefined;
}

export function hostHttp(cid: ID): string {
  const h = S().commHost[cid];
  return h ? httpBase(h) : '';
}

/** Herkesin bağlandığı merkezi sunucu */
export const DEFAULT_SERVER = OFFICIAL_SERVER;
/** Davet kodlarının ön eki: "xanaphian/s3gas25" */
export const INVITE_PREFIX = 'xanaphian';
const HOME_PREFIXES = new Set([INVITE_PREFIX, 'kovan']);

export function homeHost() {
  const s = S();
  return (s.settings.serverUrl || s.info?.server || DEFAULT_SERVER).trim().replace(/\/+$/, '');
}

export function localHost() {
  const info = S().info;
  // hubPort 0: bu bilgisayarda yerel sunucu çalışmıyor (v1.48'den beri yalnız eski yerel topluluk varsa açılır)
  return info?.hubPort ? `127.0.0.1:${info.hubPort}` : '';
}

let toastSeq = 0;
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++toastSeq;
  set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'err' ? 6000 : 3500);
}

const persistSettings = debounce((settings: Settings) => window.kovan.setConfig({ settings }), 400);

/** v1.64: bekleyen kayıtları hemen yaz. Uygulamadan çıkmadan, yeniden başlatmadan ya da güncellemeyi kurmadan önce çağrılır;
 * yoksa son 0,4 sn içinde değiştirilen ayar (ör. pil dostu mod açılıp hemen "Yeniden başlat") kaybolabiliyordu. */
export function flushSaves() {
  persistSettings.flush();
  readSaver.flush?.();
}

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...S().settings, ...patch };
  set({ settings });
  persistSettings(settings);
  if (patch.theme) window.kovan.setTheme(patch.theme);
  // v1.48: engel listesi sunucuya da gider (paylaşımlar iki yönlü gizlenir)
  if (patch.blocked) conns.forEach((c) => c.send({ t: 'privacy', dms: settings.dmPrivacy, blocked: settings.blocked }));
}

function hello(host: string): ClientFrame {
  const { me } = S();
  // her sunucu kendi anahtarını görür: asıl anahtar yalnız resmî sunucuya gider (bkz. main.ts hostSecret)
  const secret = window.kovan.hostSecret(host);
  return { t: 'hello', user: { id: me.id, name: me.name || 'Arı', color: me.color, avatar: me.avatar, bio: me.bio, profile: me.extra }, secret, status: me.status, v: 1 };
}

function ensureConn(host: string, local = false): HostConn {
  let c = conns.get(host);
  if (c) return c;
  const home = host === homeHost();
  c = new HostConn(host, hello, onFrame, (h, status, error) => {
    let dropped = false;
    set((s) => {
      const conns = { ...s.conns, [h]: { ...(s.conns[h] || { host: h, local, home }), status, error } };
      if (s.conns[h]?.status !== 'online' || status === 'online') return { conns };
      // Bağlantı koptu: bu sunucunun ses odalarındaki kişiler ve "yazıyor" göstergeleri artık bilinmiyor.
      // Eskiden bağlantı gelene kadar odalarda eski kişiler görünmeye devam ediyordu.
      dropped = true;
      const mine = (ch: ID) => {
        const cid = s.chanComm[ch];
        return !!cid && s.commHost[cid] === h;
      };
      const voice = { ...s.voice };
      for (const ch of Object.keys(voice)) if (mine(ch)) delete voice[ch];
      const typing = { ...s.typing };
      for (const ch of Object.keys(typing)) if (mine(ch)) delete typing[ch];
      return { conns, voice, typing };
    });
    if (dropped) {
      const r = S().ringing;
      if (r && S().commHost[r.cid] === h) stopRing();
    }
  }, (h) => window.kovan.rekey.assume(h));
  conns.set(host, c);
  set((s) => ({ conns: { ...s.conns, [host]: { host, status: 'connecting', local, home } } }));
  return c;
}

function saveHosts() {
  const local = localHost();
  const home = homeHost();
  const hosts = [...conns.keys()].filter((h) => h !== local && h !== home).map((url) => ({ url }));
  window.kovan.setConfig({ hosts });
}

// ---------------------------------------------------------------------------
// açılış
export async function boot() {
  const [cfg, info, upd] = await Promise.all([window.kovan.getConfig(), window.kovan.info(), window.kovan.update.state()]);
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(cfg.settings || {}) };
  // v1.77: Baloncuklar ve Akordeon kalktı; onları seçmiş olanlar yeni varsayılana (Yayın ve liste) geçer
  if (settings.voiceLayout !== 'klasik') settings.voiceLayout = 'liste';
  if (cfg.settings && !((cfg.settings as Partial<Settings>).lookRev! >= 2)) {
    // v1.7: yeni Destan görünümü bir kez varsayılan olur; Ayarlar > Görünüm'den eskisine dönülebilir.
    settings.theme = 'destan';
    if (!cfg.settings.accent || cfg.settings.accent === '#f5a524') settings.accent = DESTAN_GOLD;
    settings.lookRev = 2;
    window.kovan.setConfig({ settings });
  }
  if (settings.lookRev < 4) {
    // v1.16: temalar xanaphian.com'dakilerle aynı; eski temalar en yakın site temasına geçer
    const old = settings.theme as string;
    const theme = (THEME_MOVE[old] || (old in SITE_GOLD ? old : 'destan')) as Settings['theme'];
    settings.theme = theme;
    settings.accent = SITE_GOLD[theme];
    settings.lookRev = 4;
    window.kovan.setConfig({ settings });
  }
  set({
    info,
    me: { id: cfg.profile.id, name: cfg.profile.name, color: cfg.profile.color, avatar: cfg.profile.avatar, bio: cfg.profile.bio, extra: sanitizeProfile(cfg.profile.extra), status: (cfg.profile.status as Status) || 'online' },
    onboarded: !!cfg.onboarded && !!cfg.profile.name,
    settings,
    update: upd || { state: 'idle' },
    booted: true,
  });
  window.kovan.setTheme(settings.theme);
  readSaver = debounce(() => localStorage.setItem('kovan.read', JSON.stringify(S().read)), 1000);
  window.kovan.update.onStatus((u) => set({ update: u as UpdateState }));
  window.kovan.onInvite((code) => set({ modal: { type: 'join', code } }));
  window.kovan.onNotifyClick((tag) => {
    if (tag === 'friends') return setHomeTab('pending');
    const cid = S().chanComm[tag];
    if (cid) selectChannel(cid, tag);
  });
  window.addEventListener('focus', () => {
    set({ focused: true });
    // pencereye dönünce kopuk bağlantı yeniden bağlanma sırasını beklemesin
    conns.forEach((c) => c.status === 'offline' && c.nudge());
    const st = S();
    if (st.current !== 'home') {
      const ch = st.chanByComm[st.current];
      if (ch) markRead(ch);
    }
  });
  window.addEventListener('blur', () => set({ focused: false }));
  window.addEventListener('beforeunload', flushSaves);
  window.addEventListener('online', () => conns.forEach((c) => c.nudge()));
  // Bilgisayar uykudan uyanınca zamanlayıcılar toplu çalışır: araya uzun bir boşluk girdiyse bağlantılar büyük olasılıkla ölüdür, hemen yokla
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    if (now - lastTick > 20_000) conns.forEach((c) => c.nudge());
    lastTick = now;
  }, 5000);
  // boşta durumu: 10 dk hareketsizlikte "boşta"
  let idleTimer: ReturnType<typeof setTimeout>;
  let autoIdle = false;
  const activity = () => {
    clearTimeout(idleTimer);
    if (autoIdle) {
      autoIdle = false;
      setStatus('online', true);
    }
    idleTimer = setTimeout(() => {
      if (S().me.status === 'online') {
        autoIdle = true;
        setStatus('idle', true);
      }
    }, 10 * 60 * 1000);
  };
  // ayrı pencere boşta durumunu yönetmez (ana pencere yönetir)
  if (!IS_POPOUT) {
    for (const ev of ['mousemove', 'keydown', 'mousedown']) window.addEventListener(ev, debounce(activity, 1000), { passive: true });
    activity();
    // v1.64: bilgisayarın genelindeki hareket de sayılır. Eskiden yalnız bu penceredeki fare/klavye sayılıyordu;
    // oyun oynarken ya da başka pencerede çalışırken 10 dakika sonra yanlışlıkla "Boşta" görünüyordun.
    setInterval(async () => {
      const idle = await window.kovan.systemIdle?.().catch(() => -1);
      if (idle !== undefined && idle >= 0 && idle < 60) activity();
    }, 30_000);
  }

  if (S().onboarded) connectAll(cfg.hosts || []);
  const pending = await window.kovan.pendingInvite();
  if (pending) set({ modal: { type: 'join', code: pending } });
}

function connectAll(hosts: { url: string }[]) {
  ensureConn(homeHost());
  const local = localHost();
  // kendi bilgisayarındaki eski kovan: yalnızca içinde topluluk varsa görünür (taşıma için)
  if (local) ensureConn(local, true);
  for (const h of hosts) if (h.url !== local && h.url !== homeHost()) ensureConn(h.url);
}

export async function finishOnboarding(p: { name: string; color: string; avatar?: string }) {
  const me = { ...S().me, ...p };
  set({ me, onboarded: true });
  const cfg = await window.kovan.setConfig({ profile: { name: me.name, color: me.color, avatar: me.avatar }, onboarded: true });
  connectAll(cfg.hosts || []);
}

// ---------------------------------------------------------------------------
// sunucu çerçeveleri
function upsertCommunity(host: string, c: Community, lastIds?: Record<ID, ID>) {
  set((s) => {
    const chanComm = { ...s.chanComm };
    const live = new Set(c.channels.map((x) => x.id));
    // silinen ses odasının üye kaydı kalmasın (üye listesinde "Sesli aramada" takılı kalıyordu)
    let voice = s.voice;
    for (const [ch, cid] of Object.entries(chanComm))
      if (cid === c.id) {
        delete chanComm[ch];
        if (!live.has(ch) && voice[ch]) voice = omit(voice, ch);
      }
    for (const ch of c.channels) chanComm[ch.id] = c.id;
    const users = { ...s.users, ...c.users };
    const settings = s.settings.railOrder.includes(c.id) ? s.settings : { ...s.settings, railOrder: [...s.settings.railOrder, c.id] };
    if (settings !== s.settings) persistSettings(settings);
    let chanByComm = s.chanByComm;
    const curCh = chanByComm[c.id];
    // seçili kanal hâlâ varsa kal (ses odası da olsa: topluluk güncellenince ses/3D görünümünden atılmasın)
    if (!curCh || !c.channels.some((x) => x.id === curCh)) {
      const first = sortedChannels(c).find((x) => !isVoiceLike(x.type));
      chanByComm = { ...chanByComm, [c.id]: first?.id || '' };
    }
    return {
      communities: { ...s.communities, [c.id]: c },
      commHost: { ...s.commHost, [c.id]: host },
      chanComm,
      voice,
      users,
      settings,
      chanByComm,
      lastIds: lastIds ? { ...s.lastIds, ...lastIds } : s.lastIds,
    };
  });
}

function removeCommunity(cid: ID) {
  set((s) => {
    const communities = { ...s.communities };
    const c = communities[cid];
    delete communities[cid];
    const commHost = { ...s.commHost };
    delete commHost[cid];
    const chanComm = { ...s.chanComm };
    // ayrılınan topluluğun bahsetmeleri rozet sayısında kalmasın
    let mentions = s.mentions;
    let voice = s.voice;
    if (c)
      for (const ch of c.channels) {
        delete chanComm[ch.id];
        if (mentions[ch.id]) mentions = omit(mentions, ch.id);
        if (voice[ch.id]) voice = omit(voice, ch.id);
      }
    return {
      communities,
      commHost,
      chanComm,
      mentions,
      voice,
      current: s.current === cid ? 'home' : s.current,
      settings: { ...s.settings, railOrder: s.settings.railOrder.filter((x) => x !== cid) },
    };
  });
  updateBadge();
}

// ---------------------------------------------------------------------------
// özel mesajlar: her DM, tek kanallı sanal bir topluluk olarak tutulur; böylece
// sohbet ekranı, okunmamış sayacı ve bildirimler olduğu gibi çalışır.
export const dmCid = (peer: ID) => 'dm_' + peer;
const DM_PERMS = Perm.VIEW_CHANNEL | Perm.SEND_MESSAGES | Perm.ATTACH_FILES | Perm.ADD_REACTIONS;

function dmCommunity(d: DmInfo): Community {
  const st = S();
  const meId = st.me.id;
  const meUser: UserPublic = st.users[meId] || { id: meId, name: st.me.name, color: st.me.color, avatar: st.me.avatar };
  const cid = dmCid(d.peer.id);
  return {
    id: cid,
    name: d.peer.name,
    color: d.peer.color,
    icon: d.peer.avatar,
    ownerId: '',
    createdAt: 0,
    roles: [{ id: cid, name: '@herkes', color: '', perms: DM_PERMS, hoist: false, position: 0 }],
    categories: [],
    channels: [{ id: d.ch, name: d.peer.name, type: 'text', categoryId: null, position: 0 }],
    members: [
      { userId: meId, roles: [], joinedAt: 0 },
      { userId: d.peer.id, roles: [], joinedAt: 0 },
    ],
    users: { [meId]: meUser, [d.peer.id]: d.peer },
    pv: 2,
    dm: d.peer.id,
    dmLast: d.lastId || st.communities[cid]?.dmLast || '',
  };
}

function upsertDm(host: string, d: DmInfo) {
  const cid = dmCid(d.peer.id);
  const prev = S().communities[cid];
  // aynı kişiyle iki farklı kovanda DM varsa en son konuşulanı göster
  if (prev && S().commHost[cid] !== host && (prev.dmLast || '') > (d.lastId || '')) return;
  const c = dmCommunity(d);
  set((s) => ({
    communities: { ...s.communities, [cid]: c },
    commHost: { ...s.commHost, [cid]: host },
    chanComm: { ...s.chanComm, [d.ch]: cid },
    chanByComm: { ...s.chanByComm, [cid]: d.ch },
    users: { ...s.users, [d.peer.id]: s.users[d.peer.id] || d.peer },
    lastIds: d.lastId ? { ...s.lastIds, [d.ch]: d.lastId } : s.lastIds,
  }));
}

// ---------------------------------------------------------------------------
// arkadaşlar
const STATE_RANK = { ok: 2, in: 1, out: 0 } as const;
/** Aynı kişiyle birden çok kovanda kayıt varsa en güçlüsü (arkadaş > gelen > giden) kalır */
function mergeFriend(friends: State['friends'], host: string, fi: FriendInfo) {
  const cur = friends[fi.user.id];
  if (cur && cur.host !== host && STATE_RANK[cur.state] > STATE_RANK[fi.state]) return;
  friends[fi.user.id] = { ...fi, host };
}

export const pendingIn = (friends: State['friends']) => Object.values(friends).filter((x) => x.state === 'in').length;

/** Bu kişiyle ortak topluluğu olan, şu an bağlı bir kovan (en küçük kimlikli olan, iki taraf da aynısını seçsin) */
function sharedHost(uid: ID): string | null {
  const st = S();
  const hosts = new Map<string, string>();
  for (const c of realCommunities(st.communities)) {
    if (!c.members.some((m) => m.userId === uid)) continue;
    const h = st.commHost[c.id];
    const conn = h && st.conns[h];
    if (conn && conn.status === 'online') hosts.set(h, conn.hubId || h);
  }
  if (!hosts.size) return null;
  const home = homeHost();
  if (hosts.has(home)) return home;
  return [...hosts.entries()].sort((a, b) => (a[1] < b[1] ? -1 : 1))[0][0];
}

/** Eski sürüm kovanlar yeni çerçevelere hiç cevap vermez: zaman aşımını anlaşılır bir mesaja çevir */
const oldHubMsg = (e: any) =>
  e?.message === 'Zaman aşımı' ? "Ortak sunucunuzu barındıran kişinin Naphian'ı eski sürümde. Özel mesaj ve arkadaşlık için onun da 1.10'a güncellemesi gerekiyor." : '';

export async function addFriend(uid: ID) {
  const f = S().friends[uid];
  if (f?.state === 'in') return acceptFriend(uid);
  if (f) return;
  const host = sharedHost(uid);
  if (!host) return toast('Bu kişiyle şu an açık ortak bir sunucun yok. Arkadaş ekle sekmesinde onun etiketini (ad#kod) yazabilirsin.', 'err');
  try {
    await conns.get(host)!.request({ t: 'friend.req', to: uid });
    toast(`${S().users[uid]?.name || 'Kişi'} adlı kişiye arkadaşlık isteği gönderildi.`, 'ok');
  } catch (e: any) {
    toast(oldHubMsg(e) || e?.message || 'İstek gönderilemedi.', 'err');
  }
}

export function acceptFriend(uid: ID) {
  const f = S().friends[uid];
  if (f) conns.get(f.host)?.send({ t: 'friend.accept', to: uid });
}

export function removeFriend(uid: ID) {
  const f = S().friends[uid];
  if (f) conns.get(f.host)?.send({ t: 'friend.remove', to: uid });
}

/** v1.50 kendi etiket kodunu seç (2–5 harf/rakam). Yeni kodu döner, hatada anlaşılır mesajla fırlatır. */
export async function setMyTagCode(raw: string): Promise<string> {
  const code = raw.trim();
  const bad = customCodeError(code);
  if (bad) throw new Error(bad);
  const home = homeHost();
  const conn = conns.get(home);
  if (!conn) throw new Error('Sunucuya bağlanılmadı.');
  await waitOnline(home);
  if (tagsSupported() === false) throw new Error('Sunucu henüz etiketleri desteklemiyor.');
  const r = await conn.request<{ data: string }>({ t: 'tag.set', code, rid: '' }, 8000).catch((e) => {
    throw new Error(e?.message === 'Zaman aşımı' ? 'Naphian yanıt vermedi. Biraz sonra yeniden dene.' : e?.message || 'Kod değiştirilemedi.');
  });
  set((s) => ({ me: { ...s.me, tag: r.data } }));
  return r.data;
}

/** Merkezi sunucu etiketleri (ad#kod) destekliyor mu? Bağlı değilken null */
export function tagsSupported(st: State = S()): boolean | null {
  const c = st.conns[homeHost()];
  if (!c || c.status !== 'online') return null;
  return !!c.feats?.includes(FEAT_TAGS);
}

/** v1.50 etiketle arkadaşlık isteği. Başarıda sonucu döner, hatada anlaşılır mesajla fırlatır. */
export async function addFriendByTag(raw: string): Promise<{ uid: ID; name: string; state: 'ok' | 'out' }> {
  const p = parseTag(raw);
  if (!p.ok) throw new Error(p.error);
  const home = homeHost();
  const conn = conns.get(home);
  if (!conn) throw new Error('Sunucuya bağlanılmadı.');
  await waitOnline(home);
  if (tagsSupported() === false) throw new Error('Sunucu henüz etiketle arkadaş eklemeyi desteklemiyor. Sunucu güncellenince bu kutu çalışacak; şimdilik ortak sunucundaki birini aşağıdan ekleyebilirsin.');
  const r = await conn.request<{ data: { uid: ID; state: 'ok' | 'out' } }>({ t: 'friend.tag', tag: `${p.name}#${p.code}`, rid: '' }, 8000).catch((e) => {
    throw new Error(e?.message === 'Zaman aşımı' ? 'Naphian yanıt vermedi. Biraz sonra yeniden dene.' : e?.message || 'İstek gönderilemedi.');
  });
  const u = S().users[r.data.uid] || S().friends[r.data.uid]?.user;
  return { ...r.data, name: u?.name || p.name };
}

/** Ortak arkadaşlar: sunucu eskiyse (friend.mutual bilmiyorsa) null döner */
export async function mutualFriends(uid: ID): Promise<UserPublic[] | null> {
  const home = homeHost();
  const conn = conns.get(home);
  if (!conn) return null;
  try {
    await waitOnline(home);
    const r = await conn.request<{ data: UserPublic[] }>({ t: 'friend.mutual', uid, rid: '' }, 6000);
    return Array.isArray(r.data) ? r.data : null;
  } catch {
    return null;
  }
}

/** Gerçek topluluklar (özel mesajlar hariç) */
export const realCommunities = (communities: Record<ID, Community>) => Object.values(communities).filter((c) => !c.dm);

/** Özel mesaj sohbetleri, en son yazışılan en üstte */
/** v1.50: bu oturumda benim açtığım ya da bana gerçekten ulaşan (mesaj/arama) özel sohbetler.
 *  Hiç mesaj atılmamış bir sohbet listede yalnız bunlardan biriyse görünür; böylece biri profilime bakıp
 *  "Mesaj"a bastı diye listemde belirmez (eski sunucuda da çalışsın diye uygulama tarafında da süzülür). */
const openedDms = new Set<ID>();

export const dmList = (communities: Record<ID, Community>) =>
  Object.values(communities)
    .filter((c) => c.dm && (c.dmLast || openedDms.has(c.id)))
    .sort((a, b) => ((b.dmLast || '') > (a.dmLast || '') ? 1 : -1));

/** Biriyle özel mesajlaşmayı açar (gerekirse ortak bir topluluğun kovanında oluşturur) */
export async function openDm(uid: ID) {
  const st = S();
  if (!uid || uid === st.me.id) return;
  const cid = dmCid(uid);
  openedDms.add(cid);
  const hidden = hiddenDms();
  if (cid in hidden) {
    delete hidden[cid];
    localStorage.setItem('kovan.dmHidden', JSON.stringify(hidden));
  }
  if (st.communities[cid]) {
    set({ modal: null, confirm: null, popout: null, menu: null });
    return selectCommunity(cid);
  }
  // önce arkadaşlığın tutulduğu kovan, yoksa ortak topluluğun kovanı
  const fr = st.friends[uid];
  const host = fr?.state === 'ok' && st.conns[fr.host]?.status === 'online' ? fr.host : sharedHost(uid);
  if (!host) return toast('Bu kişiyle şu an açık ortak bir sunucun yok ya da arkadaşlığınızın tutulduğu sunucu kapalı, mesaj gönderilemiyor.', 'err');
  try {
    const r = await conns.get(host)!.request<{ data: DmInfo }>({ t: 'dm.open', to: uid, rid: '' });
    if (r?.data) upsertDm(host, r.data);
    set({ modal: null, confirm: null, popout: null, menu: null });
    selectCommunity(cid);
  } catch (e: any) {
    toast(oldHubMsg(e) || e?.message || 'Özel mesaj açılamadı.', 'err');
  }
}

/** Bulunduğun yerden ayrılmadan birine özel mesaj gönderir (davet penceresindeki "Davet et"). Gönderilemezse false. */
export async function sendDmQuiet(uid: ID, text: string): Promise<boolean> {
  const st = S();
  if (!uid || uid === st.me.id) return false;
  const cid = dmCid(uid);
  if (!st.communities[cid]) {
    const fr = st.friends[uid];
    const host = fr?.state === 'ok' && st.conns[fr.host]?.status === 'online' ? fr.host : sharedHost(uid);
    if (!host) return false;
    const r = await conns.get(host)!.request<{ data: DmInfo }>({ t: 'dm.open', to: uid, rid: '' }).catch(() => null);
    if (!r?.data) return false;
    upsertDm(host, r.data);
  }
  openedDms.add(cid);
  const ch = S().chanByComm[cid];
  if (!ch) return false;
  sendMessage(ch, text);
  return true;
}

/** Özel mesajı listenin üstüne sabitler / sabitlemeyi kaldırır (v1.26) */
export function togglePinDm(cid: ID) {
  const list = S().settings.pinnedDms;
  updateSettings({ pinnedDms: list.includes(cid) ? list.filter((x) => x !== cid) : [...list, cid] });
}

export function closeDm(cid: ID) {
  if (S().settings.pinnedDms.includes(cid)) togglePinDm(cid);
  // listeden gizler; yeni mesaj gelirse yeniden görünür
  set((s) => ({ current: s.current === cid ? 'home' : s.current }));
  const ch = S().chanByComm[cid];
  if (ch) markRead(ch);
  const hidden = { ...hiddenDms(), [cid]: S().communities[cid]?.dmLast || '' };
  localStorage.setItem('kovan.dmHidden', JSON.stringify(hidden));
  set((s) => ({ communities: { ...s.communities } }));
}

export function hiddenDms(): Record<ID, string> {
  try {
    return JSON.parse(localStorage.getItem('kovan.dmHidden') || '{}');
  } catch {
    return {};
  }
}

export const isDmHidden = (c: Community, hidden = hiddenDms()) => c.id in hidden && (c.dmLast || '') <= hidden[c.id];


export function sortedChannels(c: Community) {
  const catPos = new Map(c.categories.map((x) => [x.id, x.position]));
  return [...c.channels].sort((a, b) => {
    const ca = a.categoryId ? (catPos.get(a.categoryId) ?? 999) : -1;
    const cb = b.categoryId ? (catPos.get(b.categoryId) ?? 999) : -1;
    if (ca !== cb) return ca - cb;
    const ta = isVoiceLike(a.type) ? 1 : 0, tb = isVoiceLike(b.type) ? 1 : 0;
    if (ta !== tb) return ta - tb;
    return a.position - b.position;
  });
}

function mentionsMe(m: Message, c: Community | undefined): boolean {
  const me = S().me.id;
  if (m.content.includes(`<@${me}>`)) return true;
  if (/@(everyone|here|herkes)\b/.test(m.content) && c && !S().settings.suppressEveryone.includes(c.id)) return true;
  if (c && m.content.includes('<@&')) {
    const mine = c.members.find((x) => x.userId === me)?.roles || [];
    if (mine.some((r) => m.content.includes(`<@&${r}>`))) return true;
  }
  if (m.replyTo) {
    const parent = S().chans[m.channelId]?.items.find((x) => x.id === m.replyTo);
    if (parent?.authorId === me) return true;
  }
  return false;
}

function isViewing(ch: ID) {
  const s = S();
  return s.focused && s.current !== 'home' && s.chanByComm[s.current] === ch && !document.hidden;
}

export function plainText(content: string, c?: Community) {
  const card = cardSummary(content);
  if (card) return card;
  const users = S().users;
  const media = mediaLabel(content);
  if (media) return media;
  const tool = toolSummary(content);
  if (tool) return tool;
  return content
    .replace(/<@&([\w-]+)>/g, (_, id) => '@' + (c?.roles.find((r) => r.id === id)?.name || 'rol'))
    .replace(/<@([\w-]+)>/g, (_, id) => '@' + (users[id]?.name || 'biri'))
    .replace(/<#(\w+)>/g, (_, id) => '#' + (c?.channels.find((x) => x.id === id)?.name || 'kanal'))
    .replace(/```[\s\S]*?```/g, '[kod]')
    .replace(/\|\|[\s\S]*?\|\|/g, '[spoiler]')
    .replace(/[*_~`>#]/g, '');
}

/** "Metni kopyala" için: yazı olduğu gibi kalır (kod, bağlantı, alt çizgi bozulmaz), yalnız bahsetmeler ada çevrilir */
export function copyableText(content: string, c?: Community): string {
  const users = S().users;
  return content
    .replace(/<@&([\w-]+)>/g, (_, id) => '@' + (c?.roles.find((r) => r.id === id)?.name || 'rol'))
    .replace(/<@([\w-]+)>/g, (_, id) => '@' + (users[id]?.name || c?.users[id]?.name || 'biri'))
    .replace(/<#(\w+)>/g, (_, id) => '#' + (c?.channels.find((x) => x.id === id)?.name || 'kanal'));
}

function onFrame(host: string, f: ServerFrame) {
  if (f.t === 'post' || f.t === 'post.upd' || f.t === 'post.del') return void postHooks.onFrame?.(host, f);
  switch (f.t) {
    case 'ready': {
      set((s) => {
        // Sunucu yalnız dolu ses odalarını yollar. Bağlantı kopukken boşalan odalarda eski kişiler "hayalet" kalmasın:
        // bu sunucunun bütün odaları önce boşaltılır, sonra gelen liste yazılır.
        const voice = { ...s.voice };
        for (const ch of Object.keys(voice)) {
          const cid = s.chanComm[ch];
          if (cid && s.commHost[cid] === host) delete voice[ch];
        }
        return {
          conns: { ...s.conns, [host]: { ...(s.conns[host] || { host, local: false }), status: 'online', hubId: f.hubId, hubName: f.hubName === 'Kovan' ? 'Naphian' : f.hubName, feats: f.feats || [] } },
          presence: { ...s.presence, ...f.presence },
          lastIds: { ...s.lastIds, ...f.lastIds },
          voice: { ...voice, ...f.voice },
          // etiket yalnız merkezi sunucudan alınır (eski sunucu göndermez)
          ...(host === homeHost() ? { me: { ...s.me, tag: f.tag, misafir: !!f.misafir } } : {}),
        };
      });
      siteHooks.onFrame?.(f);
      actHooks.onReady?.(host, f);
      // hesap anahtarı yenilendiyse bu sunucu da yeni anahtara taşınır
      void rekeyHost(host);
      // özel mesaj gizliliği her bağlantıda bildirilir (eski sunucular yok sayar)
      conns.get(host)?.send({ t: 'privacy', dms: S().settings.dmPrivacy, blocked: S().settings.blocked });
      // bu sunucudan gelen eski toplulukları temizle
      const dms = f.dms || [];
      const ids = new Set([...f.communities.map((c) => c.id), ...dms.map((d) => dmCid(d.peer.id))]);
      for (const [cid, h] of Object.entries(S().commHost)) if (h === host && !ids.has(cid)) removeCommunity(cid);
      for (const c of f.communities) upsertCommunity(host, c);
      set((s) => {
        const friends = { ...s.friends };
        for (const [id, x] of Object.entries(friends)) if (x.host === host) delete friends[id];
        for (const fi of f.friends || []) mergeFriend(friends, host, fi);
        return { friends, users: { ...s.users, ...Object.fromEntries((f.friends || []).map((x) => [x.user.id, s.users[x.user.id] || x.user])) } };
      });
      for (const d of dms) {
        upsertDm(host, d);
        if (S().chans[d.ch]?.loaded) queueRefresh(d.ch);
        // kapalıyken gelen özel mesajlar: en az bir okunmamış say (sol listede ve rozette görünsün)
        const st = S();
        if (d.lastId && d.lastId > (st.read[d.ch] || '') && !st.mentions[d.ch] && !isViewing(d.ch)) set((s) => ({ mentions: { ...s.mentions, [d.ch]: 1 } }));
      }
      updateBadge();
      // açık kanalların eksik mesajlarını tazele (ekrandaki kanal önce; diğerleri sırayla, sunucunun hız sınırına takılmadan)
      {
        const st = S();
        const shown = st.current !== 'home' ? st.chanByComm[st.current] : undefined;
        if (shown && st.commHost[st.chanComm[shown]] === host && st.chans[shown]?.loaded) queueRefresh(shown, true);
      }
      for (const c of f.communities)
        for (const ch of c.channels) {
          const st = S().chans[ch.id];
          if (st?.loaded) queueRefresh(ch.id);
        }
      // ekrandaki kanal bağlantı koptuğu için hiç yüklenememişse (boş iskelette kalmışsa) şimdi yükle
      {
        const st = S();
        const shown = st.current !== 'home' ? st.chanByComm[st.current] : undefined;
        if (shown && st.commHost[st.chanComm[shown]] === host && !st.chans[shown]?.loaded && !st.chans[shown]?.loading) loadHistory(shown);
      }
      // ilk açılışta yerel kovanda hiç topluluk yoksa karşılama lobisi kur
      const conn = S().conns[host];
      // (eski sürümde yerel lobisi kurulmuş kişilere ikinci bir lobi açılmaz; onlar taşıyabilir)
      if (conn?.home && f.communities.length === 0 && !localStorage.getItem('kovan.seeded')) {
        localStorage.setItem('kovan.seeded', '1');
        conns.get(host)?.request({ t: 'comm.create', name: `${S().me.name || 'Benim'} Sunucusu`, color: '#c8aa6e', template: 'lobby' }).then((r: any) => {
          if (r?.data) selectCommunity(r.data);
        });
      }
      if (S().current === 'home') {
        const order = S().settings.railOrder.filter((x) => S().communities[x] && !S().communities[x].dm);
        if (order.length && !sessionStorage.getItem('kovan.started')) {
          sessionStorage.setItem('kovan.started', '1');
          selectCommunity(order[0]);
        }
      }
      return;
    }
    case 'comm':
      upsertCommunity(host, f.c, f.lastIds);
      return;
    case 'dm':
      // yeni sunucu boş sohbeti karşı tarafa yalnız arama başlayınca bildirir: o zaman listede görünsün
      if (S().conns[host]?.feats?.includes(FEAT_DM_QUIET)) openedDms.add(dmCid(f.dm.peer.id));
      upsertDm(host, f.dm);
      return;
    case 'friend': {
      const prev = S().friends[f.f.user.id];
      set((s) => {
        const friends = { ...s.friends };
        mergeFriend(friends, host, f.f);
        return { friends, users: { ...s.users, [f.f.user.id]: s.users[f.f.user.id] || f.f.user } };
      });
      const now = S().friends[f.f.user.id];
      if (now?.state === 'in' && prev?.state !== 'in') {
        if (S().settings.sounds) playSound('mention');
        window.kovan.notify({ title: 'Arkadaşlık isteği', body: `${f.f.user.name} seni arkadaş olarak eklemek istiyor.`, tag: 'friends', silent: true });
        updateBadge();
      } else if (now?.state === 'ok' && prev?.state === 'out') toast(`${f.f.user.name} arkadaşlık isteğini kabul etti.`, 'ok');
      updateBadge();
      return;
    }
    case 'friend.del':
      set((s) => (s.friends[f.uid]?.host === host ? { friends: omit(s.friends, f.uid) } : {}));
      updateBadge();
      return;
    case 'comm.moved': {
      // topluluk merkezi sunucuya taşındı: buradaki kopyayı bırak, sunucudakini kullan
      if (S().commHost[f.cid] === host) removeCommunity(f.cid);
      if (/^https:\/\//i.test(f.host) || f.host === homeHost()) {
        ensureConn(f.host);
        saveHosts();
      }
      return;
    }
    case 'comm.del': {
      const c = S().communities[f.cid];
      removeCommunity(f.cid);
      if (c) toast(`"${c.name}" sunucusundan ayrıldın.`, 'info');
      return;
    }
    case 'msg': {
      const m = f.m;
      const st = S();
      const cid = st.chanComm[m.channelId];
      const c = cid ? st.communities[cid] : undefined;
      set((s) => {
        const ch = s.chans[m.channelId];
        let chans = s.chans;
        if (ch) {
          let items = ch.items;
          const pi = f.nonce ? items.findIndex((x) => x.nonce === f.nonce) : -1;
          if (pi >= 0) {
            items = items.slice();
            items[pi] = m;
          } else if (!ch.detached && !items.some((x) => x.id === m.id)) items = [...items, m];
          chans = { ...chans, [m.channelId]: { ...ch, items } };
        }
        const typing = s.typing[m.channelId]?.[m.authorId] ? { ...s.typing, [m.channelId]: omit(s.typing[m.channelId], m.authorId) } : s.typing;
        // özel mesajda sohbeti listenin en üstüne taşımak için son mesajı işaretle
        const communities = c?.dm ? { ...s.communities, [c.id]: { ...s.communities[c.id], dmLast: m.id } } : s.communities;
        return { chans, typing, communities, lastIds: { ...s.lastIds, [m.channelId]: m.id } };
      });
      if (m.authorId === st.me.id) {
        markRead(m.channelId);
        return;
      }
      if (isViewing(m.channelId)) {
        markRead(m.channelId);
        return;
      }
      const mentioned = !!c?.dm || mentionsMe(m, c);
      // engellenen kişinin mesajı rozet ve bildirim üretmez
      if (st.settings.blocked.includes(m.authorId)) return;
      if (mentioned) set((s) => ({ mentions: { ...s.mentions, [m.channelId]: (s.mentions[m.channelId] || 0) + 1 } }));
      updateBadge();
      notifyFor(m, c, mentioned);
      return;
    }
    case 'msg.upd':
      set((s) => {
        const ch = s.chans[f.m.channelId];
        if (!ch) return {};
        const i = ch.items.findIndex((x) => x.id === f.m.id);
        if (i < 0) return {};
        const items = ch.items.slice();
        items[i] = f.m;
        return { chans: { ...s.chans, [f.m.channelId]: { ...ch, items } } };
      });
      return;
    case 'msg.del':
      set((s) => {
        const ch = s.chans[f.ch];
        if (!ch) return {};
        const items = ch.items.filter((x) => x.id !== f.id);
        const chans = { ...s.chans, [f.ch]: { ...ch, items } };
        // Kanalın en yeni mesajı silindiyse "son mesaj" işareti de geri çekilir; yoksa kanal hep
        // "eski mesajları görüntülüyorsun" der ve okunmamış gibi görünür.
        if (s.lastIds[f.ch] !== f.id || !ch.loaded || ch.detached) return { chans };
        const prev = items.findLast((x) => !x.pending && !x.id.startsWith('~'))?.id;
        if (!prev && ch.more) return { chans };
        return { chans, lastIds: prev ? { ...s.lastIds, [f.ch]: prev } : omit(s.lastIds, f.ch) };
      });
      return;
    case 'typing':
      if (S().settings.blocked.includes(f.uid)) return; // engellenen kişinin "yazıyor" göstergesi çıkmaz
      set((s) => ({ typing: { ...s.typing, [f.ch]: { ...(s.typing[f.ch] || {}), [f.uid]: Date.now() + 8000 } } }));
      return;
    case 'presence':
      set((s) => ({ presence: { ...s.presence, [f.uid]: f.status } }));
      actHooks.onPresence?.(f);
      return;
    case 'user':
      set((s) => {
        const communities = { ...s.communities };
        for (const c of Object.values(communities)) if (c.users[f.u.id]) communities[c.id] = { ...c, users: { ...c.users, [f.u.id]: f.u } };
        const me = f.u.id === s.me.id && host === homeHost() ? { me: { ...s.me, tag: f.u.tag } } : {};
        return { users: { ...s.users, [f.u.id]: f.u }, communities, ...me };
      });
      return;
    case 'vc': {
      const before = S().voice[f.ch] || [];
      set((s) => ({ voice: { ...s.voice, [f.ch]: f.members } }));
      const dmC = S().communities[S().chanComm[f.ch]];
      if (dmC?.dm) callWatch(dmC, f.ch, before, f.members);
      voiceHooks.onRoom?.(host, f.ch, f.members);
      return;
    }
    case 'web':
      siteHooks.onFrame?.(f);
      return;
    case 'vc.you':
      voiceHooks.onYou?.(host, f.sessionId);
      return;
    case 'vc.signal':
      voiceHooks.onSignal?.(host, f.from, f.data, f.fromUser);
      return;
    case 'sp.snap':
    case 'sp.add':
    case 'sp.del':
    case 'sp.mv':
    case 'sp.say':
    case 'sp.emote':
    case 'sp.booths':
    case 'sp.look':
      spaceHooks.onFrame?.(host, f);
      return;
    case 'bots':
      for (const cb of botHooks) cb(f);
      return;
    case 'err':
      if (f.nonce) {
        set((s) => {
          const chans = { ...s.chans };
          for (const [id, ch] of Object.entries(chans)) {
            const i = ch.items.findIndex((x) => x.nonce === f.nonce);
            if (i >= 0) {
              const items = ch.items.slice();
              items[i] = { ...items[i], pending: false, failed: true };
              chans[id] = { ...ch, items };
            }
          }
          return { chans };
        });
      }
      toast(f.msg, 'err');
      return;
  }
}

// ---------------------------------------------------------------------------
// özel aramalar: karşı taraf aramaya girince (ben yokken) çalar
let ringTimer: ReturnType<typeof setInterval> | null = null;
let ringStop: ReturnType<typeof setTimeout> | null = null;

function stopRing() {
  if (ringTimer) clearInterval(ringTimer);
  if (ringStop) clearTimeout(ringStop);
  ringTimer = ringStop = null;
  if (S().ringing) set({ ringing: null });
}

export const dismissCall = stopRing;

function callWatch(c: Community, ch: ID, before: VoiceMember[], now: VoiceMember[]) {
  const me = S().me.id;
  const peer = c.dm!;
  const peerIn = now.some((m) => m.userId === peer);
  const meIn = now.some((m) => m.userId === me);
  const wasPeerIn = before.some((m) => m.userId === peer);
  const ringing = S().ringing;
  if (ringing?.ch === ch && (!peerIn || meIn)) stopRing();
  if (peerIn && !wasPeerIn && !meIn && !S().settings.blocked.includes(peer)) {
    if (S().me.status === 'dnd') return;
    stopRing();
    set({ ringing: { cid: c.id, ch, from: peer } });
    const ring = () => S().settings.sounds && playSound('ring');
    ring();
    ringTimer = setInterval(ring, 2400);
    ringStop = setTimeout(stopRing, 45_000);
    const name = S().users[peer]?.name || c.name;
    window.kovan.notify({ title: `${name} seni arıyor`, body: 'Özel aramaya katılmak için tıkla.', tag: ch, silent: true });
  }
}

/** Botlar sekmesi canlı güncellemeleri dinler */
export const botHooks = new Set<(f: Extract<ServerFrame, { t: 'bots' }>) => void>();
export const spaceHooks: { onFrame?: (host: string, f: ServerFrame) => void } = {};
export const siteHooks: { onFrame?: (f: ServerFrame) => void } = {};
/** v1.48 paylaşım akışı (lib/paylasim.ts doldurur) */
export const postHooks: { onFrame?: (host: string, f: ServerFrame) => void } = {};
/** v1.27 oyun içi kaplama: bildirime düşen her mesaj (lib/overlay.ts) */
export const overlayHooks: { onNotify?: (m: Message, c: Community | undefined, author: string, body: string, mentioned: boolean) => void } = {};
/** anlık etkinlik (lib/activity.ts) */
export const actHooks: {
  onReady?: (host: string, f: Extract<ServerFrame, { t: 'ready' }>) => void;
  onPresence?: (f: Extract<ServerFrame, { t: 'presence' }>) => void;
} = {};
/** Kopuk bağlantıları beklemeden hemen yeniden dener (bağlantı uyarısındaki "Şimdi dene") */
export const reconnectNow = () => conns.forEach((c) => c.nudge());
/** Tüm bağlı sunuculara çerçeve gönderir */
export const sendAll = (f: ClientFrame) => conns.forEach((c) => c.send(f));
export const sendHost = (host: string, f: ClientFrame) => conns.get(host)?.send(f);

export const voiceHooks: {
  onRoom?: (host: string, ch: ID, members: VoiceMember[]) => void;
  onYou?: (host: string, sid: ID) => void;
  onSignal?: (host: string, from: ID, data: any, fromUser?: ID) => void;
} = {};

const omit = <T extends object>(o: T, k: string): T => {
  const c = { ...o } as any;
  delete c[k];
  return c;
};

/** Kanal > topluluk > genel sırasıyla bildirim seviyesi */
export function notifyLevel(cid: ID | undefined, ch: ID): NotifyLevel {
  const { settings } = S();
  if (settings.mutedIds.includes(ch) || (cid && settings.mutedIds.includes(cid))) return 'none';
  return settings.notifyOverrides[ch] || (cid && settings.notifyOverrides[cid]) || settings.notify;
}

export function isMuted(id: ID) {
  return S().settings.mutedIds.includes(id);
}

export function toggleMuted(id: ID) {
  const list = S().settings.mutedIds;
  updateSettings({ mutedIds: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
}

export function setNotifyOverride(id: ID, level: NotifyLevel | null) {
  const o = { ...S().settings.notifyOverrides };
  if (level) o[id] = level;
  else delete o[id];
  updateSettings({ notifyOverrides: o });
}

function notifyFor(m: Message, c: Community | undefined, mentioned: boolean) {
  const { settings, me } = S();
  const level = notifyLevel(c?.id, m.channelId);
  if (me.status === 'dnd' || level === 'none') return;
  if (level === 'mentions' && !mentioned) return;
  if (settings.blocked.includes(m.authorId)) return;
  const ch = c?.channels.find((x) => x.id === m.channelId);
  const author = c?.members.find((x) => x.userId === m.authorId)?.nick || S().users[m.authorId]?.name || 'Biri';
  if (m.kind === 'join') return;
  if (m.content.startsWith('xn:wall ')) return; // ortak duvara çizim/çıkartma bildirim düşürmez
  if (c?.dm && settings.blocked.includes(c.dm)) return;
  const body = !settings.notifyPreview ? 'Yeni mesaj' : plainText(m.content, c) || (m.attachments?.length ? `📎 ${m.attachments.length} dosya` : '');
  if (settings.sounds) playSound(mentioned ? 'mention' : 'message');
  const title = c?.dm ? `${author} (özel mesaj)` : `${author} (#${ch?.name || 'kanal'}, ${c?.name || ''})`;
  overlayHooks.onNotify?.(m, c, author, body, mentioned);
  window.kovan.notify({ title, body, tag: m.channelId, silent: true });
}

function updateBadge() {
  const total = Object.values(S().mentions).reduce((a, b) => a + b, 0) + pendingIn(S().friends);
  window.kovan.badge(total);
}

// ---------------------------------------------------------------------------
// gezinme
export function setHomeTab(tab: State['homeTab']) {
  set({ homeTab: tab, current: 'home' });
  mobilIcerik();
}

export function selectCommunity(cid: ID | 'home') {
  set({ current: cid, editing: null });
  if (cid !== 'home' && S().communities[cid]?.dm) mobilIcerik();
  if (cid !== 'home') {
    const ch = S().chanByComm[cid];
    if (ch) openChannel(ch);
  }
}

/** her toplulukta en son bakılan yazı kanalı (sesten çıkınca oraya dönmek için) */
const lastTextByComm: Record<ID, ID> = {};
const isTextChannel = (t: ChannelType) => t === 'text' || t === 'announce';

export function selectChannel(cid: ID, ch: ID) {
  const prev = S().chanByComm[cid];
  const chans = S().communities[cid]?.channels;
  const prevCh = prev && chans?.find((x) => x.id === prev);
  if (prevCh && isTextChannel(prevCh.type)) lastTextByComm[cid] = prev;
  const next = chans?.find((x) => x.id === ch);
  if (next && isTextChannel(next.type)) lastTextByComm[cid] = ch;
  set((s) => ({ current: cid, chanByComm: { ...s.chanByComm, [cid]: ch }, editing: null }));
  openChannel(ch);
  mobilIcerik();
}

/** Ses odasından çıkınca: o odaya bakıyorsan ortada boş "Lobi" ekranı kalmasın, topluluğun yazı kanalına geç
 *  (en son bakılan yazı kanalı, yoksa listedeki ilk yazı kanalı; hiç yazı kanalı yoksa olduğu yerde kalır). */
export function leftVoiceRoom(cid: ID, ch: ID) {
  const s = S();
  if (s.current !== cid || s.chanByComm[cid] !== ch) return;
  const c = s.communities[cid];
  if (!c || c.dm) return;
  const last = lastTextByComm[cid];
  const target = (last && c.channels.find((x) => x.id === last && isTextChannel(x.type))) || sortedChannels(c).find((x) => isTextChannel(x.type));
  if (target) selectChannel(cid, target.id);
}

/** kanal açılmadan hemen önceki okunma noktası ("YENİ" çizgisi ve "Sen yokken" özeti için) */
export const readBeforeOpen: Record<ID, ID> = {};

function openChannel(ch: ID) {
  const st = S().chans[ch];
  readBeforeOpen[ch] = S().read[ch] || '';
  if (!st?.loaded && !st?.loading) loadHistory(ch);
  markRead(ch);
}

export function markRead(ch: ID) {
  const s = S();
  const last = s.lastIds[ch];
  const changed = (last && s.read[ch] !== last) || s.mentions[ch];
  if (!changed) return;
  set((x) => ({ read: last ? { ...x.read, [ch]: last } : x.read, mentions: x.mentions[ch] ? omit(x.mentions, ch) : x.mentions }));
  readSaver();
  updateBadge();
}

export function markCommunityRead(cid: ID) {
  const c = S().communities[cid];
  if (!c) return;
  for (const ch of c.channels) markRead(ch.id);
}

export async function loadHistory(ch: ID, before?: ID) {
  const conn = connFor(ch);
  const cur = S().chans[ch];
  if (!conn || cur?.loading) return;
  set((s) => ({ chans: { ...s.chans, [ch]: Object.assign({ items: [], more: true, loaded: false, prepended: 0 }, s.chans[ch], { loading: true }) } }));
  try {
    const r = await conn.request<{ msgs: Message[]; more: boolean }>({ t: 'hist', ch, before, rid: '' });
    set((s) => {
      const prev = s.chans[ch];
      let items: CMessage[];
      let prepended = prev?.prepended || 0;
      if (before && prev) {
        const ids = new Set(prev.items.map((x) => x.id));
        const older = r.msgs.filter((x) => !ids.has(x.id));
        items = [...older, ...prev.items];
        prepended += older.length;
      } else {
        // bekleyen ve "Gönderilemedi" mesajları ('~' ile başlar) korunur; bu arada sunucuya ulaşmış olanlar ayıklanır
        const known = new Set((prev?.items || []).filter((x) => !x.id.startsWith('~')).map((x) => x.id));
        // v1.64: sayfa yolda iken canlı gelen mesajlar (sunucu sayfayı onlardan önce hazırladıysa) kaybolmasın.
        // Duman sınamasında ara sıra "karşıdan gelen mesaj görünmedi" hatasının nedeni buydu.
        const tail = r.msgs[r.msgs.length - 1]?.id;
        const live = prev?.items.filter((x) => !x.id.startsWith('~') && (!tail || x.id > tail) && !r.msgs.some((y) => y.id === x.id)) || [];
        items = [...r.msgs, ...live, ...undelivered(prev?.items || [], [...r.msgs, ...live], known)];
      }
      // epoch ve detached korunur: eski bir mesaja atladıktan sonra yukarı kaydırınca liste sona fırlıyordu
      const chans = { ...s.chans, [ch]: { items, more: r.more, loaded: true, loading: false, prepended, epoch: prev?.epoch, detached: before ? prev?.detached : undefined } };
      // En yeni sayfa geldi ve bildiğimiz "son mesaj" artık yok (biz yokken silinmiş): işareti geri çek
      const known = s.lastIds[ch];
      const tail = r.msgs[r.msgs.length - 1]?.id;
      if (before || !known || (tail ? tail >= known : r.more)) return { chans };
      return { chans, lastIds: tail ? { ...s.lastIds, [ch]: tail } : omit(s.lastIds, ch) };
    });
    retried.delete(ch);
  } catch {
    set((s) => ({ chans: { ...s.chans, [ch]: { ...s.chans[ch], loading: false } } }));
    // ilk sayfa gelmediyse ve kanal hâlâ ekrandaysa kısa süre sonra bir kez daha dene (bağlantı kopuksa 'ready' gelince yeniden yüklenir)
    if (!before && !retried.has(ch)) {
      retried.add(ch); // kanal başına tek ek deneme: kalıcı bir hata (ör. yetki yok) sonsuz döngüye girmesin
      setTimeout(() => {
        const st = S();
        const shown = st.current !== 'home' ? st.chanByComm[st.current] : undefined;
        if (shown === ch && !st.chans[ch]?.loaded && connFor(ch)?.status === 'online') loadHistory(ch);
      }, 3000);
    }
  }
}
const retried = new Set<ID>();

/**
 * Yerel ('~') mesajlardan sunucuya ulaşmamış olanlar. Bağlantı tam gönderim anında koptuysa mesaj sunucuya ulaşmış
 * ama onayı gelmemiş olabilir: sunucudan gelen listede, gönderimden sonra yazılmış aynı içerikli kendi mesajımız varsa
 * yerel kopya düşürülür (yoksa "Gönderilemedi" görünüp tekrar denenince mesaj iki kez giderdi).
 */
function undelivered(items: CMessage[], server: Message[], known: Set<ID>): CMessage[] {
  const locals = items.filter((x) => x.id.startsWith('~'));
  if (!locals.length) return locals;
  const me = S().me.id;
  const fresh = server.filter((m) => m.authorId === me && !known.has(m.id));
  return locals.filter((l) => {
    const i = fresh.findIndex((m) => m.id > (l.after || '') && m.content === l.content && (m.attachments?.length || 0) === (l.attachments?.length || 0));
    if (i < 0) return true;
    fresh.splice(i, 1);
    return false;
  });
}

// Yeniden bağlanınca açılmış bütün kanallar aynı anda tazelenirse (onlarca istek) sunucunun hız sınırına takılıyordu:
// istekler sırayla, aralarında kısa bir boşlukla gönderilir.
const refreshQ: ID[] = [];
let refreshing = false;
function queueRefresh(ch: ID, first = false) {
  if (refreshQ.includes(ch)) return;
  if (first) refreshQ.unshift(ch);
  else refreshQ.push(ch);
  if (refreshing) return;
  refreshing = true;
  (async () => {
    try {
      while (refreshQ.length) {
        await refreshChannel(refreshQ.shift()!);
        if (refreshQ.length) await new Promise((r) => setTimeout(r, 160));
      }
    } finally {
      refreshing = false;
    }
  })();
}

/** Yeniden bağlanınca kaçırılan mesajları tamamla */
async function refreshChannel(ch: ID) {
  const conn = connFor(ch);
  if (!conn) return;
  try {
    const r = await conn.request<{ msgs: Message[]; more: boolean }>({ t: 'hist', ch, rid: '' });
    set((s) => {
      const prev = s.chans[ch];
      if (!prev) return {};
      // Yerel mesajlar ('~' ile başlar: bekleyen ve "Gönderilemedi") burada tutulur; eskiden yeniden bağlanınca sessizce siliniyor, yazı kayboluyordu
      const map = new Map(prev.items.filter((x) => !x.id.startsWith('~')).map((x) => [x.id, x]));
      const failed = undelivered(prev.items, r.msgs, new Set(map.keys()));
      const first = r.msgs[0]?.id;
      // en son sayfayla örtüşmüyorsa listeyi sıfırla
      if (first && !map.has(first) && prev.items.length && prev.items[prev.items.length - 1].id > first) {
        for (const m of r.msgs) map.set(m.id, m);
      } else if (first && !map.has(first)) {
        return { chans: { ...s.chans, [ch]: { items: [...r.msgs, ...failed], more: r.more, loaded: true, loading: false, prepended: 0, epoch: (prev.epoch || 0) + 1 } } };
      } else for (const m of r.msgs) map.set(m.id, m);
      // sayfadaki aralıkta olup artık olmayanları sil
      if (first) for (const id of [...map.keys()]) if (id >= first && !r.msgs.some((m) => m.id === id)) map.delete(id);
      const items = [...[...map.values()].sort((a, b) => (a.id < b.id ? -1 : 1)), ...failed];
      return { chans: { ...s.chans, [ch]: { ...prev, items } } };
    });
  } catch {
    /* sonra tekrar denenir */
  }
}

// ---------------------------------------------------------------------------
// mesaj işlemleri
/** reply verilirse (null = yanıtsız) yazma kutusundaki "yanıtlanıyor" seçimine dokunulmaz: zamanlanmış mesaj ya da
 *  "tekrar dene", o sırada yazılmakta olan yanıtın hedefini çalmasın. */
export function sendMessage(ch: ID, content: string, attachments?: Attachment[], reply?: ID | null) {
  const conn = connFor(ch);
  const s = S();
  const replyTo = reply === undefined ? s.replyTo[ch] : reply || undefined;
  const nonce = makeId();
  const local: CMessage = { id: '~' + nonce, channelId: ch, authorId: s.me.id, content, ts: Date.now(), nonce, pending: true, replyTo, attachments, after: s.lastIds[ch] || '' };
  set((x) => {
    // Kanal bu oturumda hiç açılmadıysa "yüklendi" sayma; yoksa açılınca geçmişi gelmez, yalnız bu mesaj görünür
    const st = x.chans[ch] || { items: [], more: true, loaded: false, loading: false, prepended: 0 };
    return { chans: { ...x.chans, [ch]: { ...st, items: [...st.items, local] } }, replyTo: reply === undefined ? { ...x.replyTo, [ch]: undefined } : x.replyTo };
  });
  const ok = conn?.send({ t: 'send', ch, nonce, content, replyTo, attachments });
  if (!ok) {
    setTimeout(() => onFrame(conn?.host || '', { t: 'err', msg: 'Gönderilemedi: sunucuya bağlı değilsin.', nonce }), 50);
  } else {
    // Sunucudan onay gelmezse (bağlantı tam o anda koptu, sunucu yanıt vermedi) mesaj sonsuza dek "gönderiliyor"da kalmasın
    setTimeout(() => {
      const stuck = S().chans[ch]?.items.some((x) => x.nonce === nonce && x.pending);
      if (stuck) onFrame(conn!.host, { t: 'err', msg: 'Mesaj gönderilemedi: sunucudan yanıt gelmedi. Mesajın üstündeki "Tekrar dene" ile yeniden gönderebilirsin.', nonce });
    }, 15_000);
  }
  lastTyping = 0;
}

export function retryMessage(m: CMessage) {
  set((s) => {
    const ch = s.chans[m.channelId];
    return { chans: { ...s.chans, [m.channelId]: { ...ch, items: ch.items.filter((x) => x !== m) } } };
  });
  sendMessage(m.channelId, m.content, m.attachments, m.replyTo ?? null);
}

export function discardMessage(m: CMessage) {
  set((s) => {
    const ch = s.chans[m.channelId];
    return { chans: { ...s.chans, [m.channelId]: { ...ch, items: ch.items.filter((x) => x !== m) } } };
  });
}

// Bağlantı yokken sessizce kaybolmasın: gönderilemediyse uyarı çıkar, false döner
function sendOrWarn(ch: ID, f: ClientFrame): boolean {
  if (connFor(ch)?.send(f)) return true;
  toast('Bağlantı yok, işlem yapılamadı. Bağlantı gelince yeniden dene.', 'err');
  return false;
}
export const editMessage = (ch: ID, id: ID, content: string) => sendOrWarn(ch, { t: 'edit', ch, id, content });
export const deleteMessage = (ch: ID, id: ID) => sendOrWarn(ch, { t: 'del', ch, id });
export const pinMessage = (ch: ID, id: ID, on: boolean) => sendOrWarn(ch, { t: 'pin', ch, id, on });

export function toggleReaction(m: Message, e: string) {
  const me = S().me.id;
  const on = !m.reactions?.[e]?.includes(me);
  // bağlantı yokken tepki ekranda kalıp sunucuya hiç gitmiyordu
  if (connFor(m.channelId)?.status !== 'online') return toast('Bağlantı yok, tepki eklenemedi.', 'err');
  // iyimser güncelleme
  set((s) => {
    const ch = s.chans[m.channelId];
    if (!ch) return {};
    const items = ch.items.map((x) => {
      if (x.id !== m.id) return x;
      const reactions = { ...(x.reactions || {}) };
      const arr = reactions[e] || [];
      if (on) reactions[e] = [...arr, me];
      else {
        const n = arr.filter((u) => u !== me);
        if (n.length) reactions[e] = n;
        else delete reactions[e];
      }
      return { ...x, reactions };
    });
    return { chans: { ...s.chans, [m.channelId]: { ...ch, items } } };
  });
  connFor(m.channelId)?.send({ t: 'react', ch: m.channelId, id: m.id, e, on });
  rememberEmoji(e);
}

export function rememberEmoji(e: string) {
  try {
    const arr: string[] = JSON.parse(localStorage.getItem('kovan.recentEmoji') || '[]');
    localStorage.setItem('kovan.recentEmoji', JSON.stringify([e, ...arr.filter((x) => x !== e)].slice(0, 24)));
  } catch {
    /* yoksay */
  }
}
export function recentEmoji(): string[] {
  try {
    return JSON.parse(localStorage.getItem('kovan.recentEmoji') || '[]');
  } catch {
    return [];
  }
}

let lastTyping = 0;
export function sendTyping(ch: ID) {
  if (!S().settings.sendTyping) return;
  const now = Date.now();
  if (now - lastTyping < 4000) return;
  lastTyping = now;
  connFor(ch)?.send({ t: 'typing', ch });
}

/** Gönderildiyse true; bağlantı yoksa uyarı çıkarır ve false döner */
export function cmd(cidOrCh: ID, f: ClientFrame): boolean {
  const c = connFor(cidOrCh);
  if (c?.send(f)) return true;
  toast('Bağlantı yok.', 'err');
  return false;
}

export function request<T = any>(cidOrCh: ID, f: ClientFrame): Promise<T> {
  const c = connFor(cidOrCh);
  if (!c) return Promise.reject(new Error('Sunucu bulunamadı'));
  return c.request<T>(f);
}

/** onProgress: gönderilen bayt oranı (0–1); yazma kutusunda ilerleme çubuğu için (v1.68.2) */
export async function uploadFile(cid: ID, file: File, w?: number, h?: number, onProgress?: (frac: number) => void): Promise<Attachment> {
  const s = S();
  const base = hostHttp(cid);
  const headers: Record<string, string> = {
    'content-type': file.type || 'application/octet-stream',
    'x-kovan-user': s.me.id,
    'x-kovan-secret': window.kovan.hostSecret(s.commHost[cid] || ''),
    'x-kovan-name': encodeURIComponent(file.name || 'dosya'),
  };
  if (w && h) {
    headers['x-kovan-w'] = String(w);
    headers['x-kovan-h'] = String(h);
  }
  const r = onProgress ? await xhrPost(`${base}/upload`, headers, file, onProgress) : await fetch(`${base}/upload`, { method: 'POST', headers, body: file });
  if (r.status === 413) throw new Error('Dosya çok büyük (en fazla 25 MB).');
  if (r.status === 429) throw new Error(await uploadLimitText(r));
  if (!r.ok) throw new Error('Yükleme başarısız (' + r.status + ')');
  return r.json();
}

/** fetch yükleme ilerlemesi vermez: XHR ile gönderip yanıtı Response'a çevirir */
function xhrPost(url: string, headers: Record<string, string>, body: Blob, onProgress: (frac: number) => void): Promise<Response> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && e.total > 0 && onProgress(e.loaded / e.total);
    x.onload = () => resolve(new Response(x.status === 204 ? null : x.responseText, { status: x.status, headers: { 'content-type': x.getResponseHeader('content-type') || 'application/json' } }));
    x.onerror = () => reject(new Error('Yükleme başarısız: sunucuya ulaşılamadı.'));
    x.ontimeout = x.onerror;
    x.send(body);
  });
}

/** Sunucu yükleme sınırına takılınca gönderdiği açıklama (v1.50) */
export async function uploadLimitText(r: Response) {
  const j = await r.json().catch(() => null);
  return typeof j?.error === 'string' && j.error ? j.error : 'Çok fazla dosya yükledin. Biraz sonra yeniden dene.';
}

// ---------------------------------------------------------------------------
// profil / durum
export function setStatus(status: Status, auto = false) {
  set((s) => ({ me: { ...s.me, status } }));
  conns.forEach((c) => c.send({ t: 'presence', status }));
  if (!auto) window.kovan.setConfig({ profile: { status } });
}

export async function updateProfile(p: Partial<Pick<Profile, 'name' | 'color' | 'avatar' | 'bio' | 'extra'>>) {
  const me = { ...S().me, ...p };
  if ('extra' in p) me.extra = sanitizeProfile(p.extra);
  set({ me });
  await window.kovan.setConfig({ profile: { name: me.name, color: me.color, avatar: me.avatar ?? '', bio: me.bio ?? '', extra: me.extra ?? null } });
  conns.forEach((c) => c.send({ t: 'profile', user: meAsUser(me) }));
}

/** Kendi profilimizi herkese görünen kullanıcı biçimine çevirir. */
export function meAsUser(me: Profile = S().me): UserPublic {
  return { id: me.id, name: me.name, color: me.color, avatar: me.avatar || undefined, bio: me.bio || undefined, profile: me.extra, tag: me.tag };
}

// ---------------------------------------------------------------------------
// topluluklar
/** Bilgisayardaki topluluğu merkezi sunucuya taşır */
export async function moveToServer(cid: ID) {
  const home = homeHost();
  ensureConn(home);
  await waitOnline(home);
  const r = await window.kovan.migrate(cid, home);
  if (!r.ok) throw new Error(r.error || 'Taşınamadı.');
  return r;
}

/** Bilgisayarda kalmış eski topluluklar (sahibi sensen) açılışta kendiliğinden sunucuya taşınır; elle bir şey yapmak gerekmez. */
const autoMoving = new Set<ID>();
useStore.subscribe((st) => {
  const local = localHost();
  if (!local || !st.onboarded) return;
  for (const c of Object.values(st.communities)) {
    if (c.dm || st.commHost[c.id] !== local || c.ownerId !== st.me.id || autoMoving.has(c.id)) continue;
    autoMoving.add(c.id);
    moveToServer(c.id)
      .then((r) => toast(r.failed ? `"${c.name}" sunucuya taşındı, ${r.failed} dosya aktarılamadı.` : `"${c.name}" artık sunucuda; bilgisayarın kapalıyken de açık.`, 'ok'))
      .catch((e) => (autoMoving.delete(c.id), console.warn('otomatik taşıma', e)));
  }
});

export async function createCommunity(name: string, color: string, icon?: string, blueprint?: Blueprint) {
  const home = homeHost();
  const conn = conns.get(home);
  if (!conn) throw new Error('Sunucuya bağlanılmadı.');
  await waitOnline(home);
  const r = await conn.request<{ data: ID }>({ t: 'comm.create', name, color, icon, ...(blueprint ? { blueprint } : {}) });
  selectCommunity(r.data);
  return r.data;
}

/** v1.27: merkezi sunucuya istek (keşfet listesi, listeden katılma) */
export async function homeRequest<T = any>(f: ClientFrame): Promise<T> {
  const home = homeHost();
  const conn = ensureConn(home, home === localHost());
  await waitOnline(home);
  return conn.request<T>(f);
}

export interface InviteHostOption {
  host: string; // "ip:port" ya da "alan.adi:port"
  label: string;
}

/** Davette kullanılabilecek adresler; ilki önerilen */
export function inviteHostOptions(cid: ID): InviteHostOption[] {
  const host = S().commHost[cid];
  return host ? hostOptions(host) : [];
}

export function hostOptions(host: string): InviteHostOption[] {
  const s = S();
  if (host !== localHost()) return [{ host, label: 'Sunucunun adresi' }];
  const port = s.info?.hubPort || 47820;
  const out: InviteHostOption[] = [];
  const pub = s.settings.publicAddress.trim();
  if (pub) out.push({ host: pub.includes(':') ? pub : `${pub}:${port}`, label: 'İnternet (dış adres)' });
  const kind = (ip: string) =>
    /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
      ? { rank: /^192\.168\./.test(ip) ? 0 : 1, label: 'Ev / okul ağı' }
      : /^26\./.test(ip)
        ? { rank: 2, label: 'Radmin VPN' }
        : /^25\./.test(ip)
          ? { rank: 2, label: 'Hamachi' }
          : /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
            ? { rank: 2, label: 'Tailscale' }
            : { rank: 3, label: 'Diğer ağ' };
  const lan = [...(s.info?.lan || [])].sort((a, b) => kind(a).rank - kind(b).rank);
  for (const ip of lan) out.push({ host: `${ip}:${port}`, label: kind(ip).label });
  return out;
}

export function makeInvite(cid: ID, hostPick?: string): string {
  const s = S();
  const c = s.communities[cid];
  const host = s.commHost[cid];
  if (!host) return '';
  const opts = inviteHostOptions(cid);
  // merkezi sunucudaki topluluk: "https://xanaphian.com/davet/s3gas25"
  if (host === homeHost()) return c?.inviteCode ? inviteLink(c.inviteCode) : '';
  if (c?.inviteCode && opts.length) {
    const want = hostPick || s.settings.inviteHost;
    const h = opts.find((o) => o.host === want)?.host || opts[0].host;
    return `${encodeHostToken(h)}/${c.inviteCode}`;
  }
  // eski sunucular: uzun kod
  if (!c?.inviteKey) return '';
  return encodeInvite({ h: opts.map((o) => o.host), c: cid, k: c.inviteKey });
}

async function joinShort(tokenHost: string | null, code: string, prefix?: string): Promise<ID> {
  const s = S();
  const own = (h: string) => {
    const [ip, port] = h.split(':');
    return Number(port) === s.info?.hubPort && (ip === '127.0.0.1' || (s.info?.lan || []).includes(ip)) ? localHost() : h;
  };
  // aday adresler: davet adı rehberden çözülür, ön ek bir adres de olabilir
  const cands: string[] = [];
  // "xanaphian/kod" ya da yalnızca kod: merkezi sunucu
  if (!tokenHost && (!prefix || HOME_PREFIXES.has(prefix))) cands.push(homeHost());
  if (tokenHost) cands.push(own(tokenHost));
  const uniq = [...new Set(cands)];
  let host: string | null = null;
  if (uniq.includes(localHost())) host = localHost();
  else if (uniq.length) {
    // hepsini aynı anda dene, sıradaki ilk ulaşılabilir olanı seç
    const ok = await Promise.all(uniq.map((h) => probeHost(h).then((x) => !!x).catch(() => false)));
    host = uniq.find((_, i) => ok[i]) || null;
  }
  const triedSomething = uniq.length > 0;
  const tryHost = async (h: string) => {
    const conn = ensureConn(h, h === localHost());
    saveHosts();
    await waitOnline(h);
    const r = await conn.request<{ data: ID }>({ t: 'join', code }).catch((e) => {
      if (h === homeHost() && !prefix?.includes('.')) throw new Error(e?.message === 'Zaman aşımı' ? 'Naphian yanıt vermedi.' : 'Bu davet geçersiz ya da süresi dolmuş.');
      throw e;
    });
    selectCommunity(r.data);
    return r.data;
  };
  if (host === homeHost()) return tryHost(host);
  if (host) return tryHost(host);
  // adres ulaşılamadıysa ya da yalnızca kod verildiyse: bağlı olduğumuz sunuculara sor
  for (const [h, c] of Object.entries(S().conns)) {
    if (c.status !== 'online' || h === host) continue;
    try {
      return await tryHost(h);
    } catch {
      /* bu sunucuda değil */
    }
  }
  throw new Error(
    triedSomething
        ? "Davetin sahibine ulaşılamadı. Aynı ağda (ya da aynı Radmin/Hamachi ağında) olduğunuzdan, internetten bağlanıyorsan onun modeminde portun yönlendirildiğinden ve Naphian'ının açık olduğundan emin ol."
        : 'Bu kod bağlı olduğun sunucularda bulunamadı. Kodu adresiyle birlikte (ör. 2ld8x1k/s3gas25) yapıştır.',
  );
}

/**
 * Anahtar yenilendikten sonra: bu sunucu hâlâ eski anahtarı biliyorsa yeni anahtarı bildirir.
 * Her bağlantı kuruluşunda çağrılır; yapılacak iş yoksa hiçbir şey göndermez.
 */
const rekeying = new Set<string>();
async function rekeyHost(host: string): Promise<boolean> {
  if (rekeying.has(host) || !S().conns[host]?.feats?.includes(FEAT_REKEY)) return false;
  const conn = conns.get(host);
  if (!conn || conn.status !== 'online') return false;
  const secret = window.kovan.rekey.target(host);
  if (!secret) return false;
  rekeying.add(host);
  try {
    await conn.request({ t: 'rekey', secret, rid: '' }, 15000);
    window.kovan.rekey.done(host);
    return true;
  } catch {
    return false; // sonraki bağlantıda yeniden denenir
  } finally {
    rekeying.delete(host);
  }
}

/** v1.68 merkezi sunucuya istek (giriş bilgileri, QR onayı). Sunucu 'err' dönerse hata metniyle reddedilir. */
export async function homeData<T = unknown>(f: Record<string, unknown>, timeout = 15000): Promise<T> {
  const conn = conns.get(homeHost());
  if (!conn || conn.status !== 'online') throw new Error('Bağlantın yok.');
  const r = await conn.request<{ data?: T }>({ ...f, rid: '' } as unknown as ClientFrame, timeout);
  return r.data as T;
}

/** Merkezi sunucu şifreyle / QR ile girişi destekliyor mu (bağlıyken) */
export function girisSupported(): boolean {
  const c = S().conns[homeHost()];
  return c?.status === 'online' && !!c.feats?.includes(FEAT_GIRIS);
}

/** Merkezi sunucu anahtar yenilemeyi destekliyor ve şu an bağlı mı */
export function rekeySupported(): boolean {
  const s = S();
  const c = s.conns[homeHost()];
  return c?.status === 'online' && !!c.feats?.includes(FEAT_REKEY);
}

/** Ayarlar > Gizlilik ve Güvenlik > "Anahtarı yenile": yeni anahtar üretir ve bağlı sunuculara bildirir */
export async function rekeyAccount(): Promise<boolean> {
  if (!rekeySupported()) return false;
  await window.kovan.rekey.start();
  const done = await Promise.all([...conns.keys()].map((h) => rekeyHost(h)));
  return done.some(Boolean) && !window.kovan.rekey.target(homeHost());
}

/**
 * Bağlantı önizlemesini getirebilen sunucu bağlantısı (v1.67). Varsa önizleme hep oradan istenir:
 * mesajdaki bağlantının sitesi kullanıcının adresini görmez. Yoksa (eski sunucu) undefined döner.
 */
export function previewConn(): HostConn | undefined {
  const s = S();
  const home = homeHost();
  for (const h of [home, ...conns.keys()]) if (s.conns[h]?.feats?.includes(FEAT_LINKMETA) && conns.has(h)) return conns.get(h);
  return undefined;
}

/** Merkezi sunucu süreli / sınırlı davetleri ve davet önizlemesini destekliyor mu (eski sunucuda false) */
export function invitesSupported(cid?: ID): boolean {
  const s = S();
  if (cid && s.commHost[cid] !== homeHost()) return false;
  return !!s.conns[homeHost()]?.feats?.includes(FEAT_INVITES);
}

const inviteInfoCache = new Map<string, { at: number; p: Promise<InviteInfo | null> }>();

/** Davetin özeti (topluluk adı, resmi, üye sayısı). Geçersizse ya da sunucu desteklemiyorsa null. 1 dakika önbellekte durur. */
export function fetchInviteInfo(code: string, fresh = false): Promise<InviteInfo | null> {
  const old = inviteInfoCache.get(code);
  if (old && !fresh && Date.now() - old.at < 60_000) return old.p;
  const conn = conns.get(homeHost());
  if (!conn || !invitesSupported()) return Promise.resolve(null);
  const p = conn
    .request<{ data: InviteInfo }>({ t: 'invite.info', code, rid: '' })
    .then((r) => r.data)
    .catch(() => null);
  inviteInfoCache.set(code, { at: Date.now(), p });
  if (inviteInfoCache.size > 300) inviteInfoCache.delete(inviteInfoCache.keys().next().value!);
  return p;
}

/** Süreli / sınırlı davet bağlantısı oluşturur (age saniye, 0 = süresiz; max 0 = sınırsız) */
export async function createInvite(cid: ID, age: number, max: number): Promise<string> {
  if ((!age && !max) || !invitesSupported(cid)) return makeInvite(cid);
  const r = await request<{ data: { code: string } }>(cid, { t: 'invite.create', cid, age, max, rid: '' });
  return inviteLink(r.data.code);
}

export async function listInvites(cid: ID): Promise<Invite[]> {
  if (!invitesSupported(cid)) return [];
  const r = await request<{ data: Invite[] }>(cid, { t: 'invite.list', cid, rid: '' });
  return r.data || [];
}

export function deleteInvite(cid: ID, code: string) {
  return request(cid, { t: 'invite.del', cid, code, rid: '' });
}

export async function joinByInvite(code: string): Promise<ID> {
  // davet bağlantısı: "https://xanaphian.com/davet/s3gas25" (ya da xanaphian://davet/...)
  const linkCode = inviteCodeOfLink(code);
  if (linkCode) {
    // katıldıktan sonra kartlar güncel üye sayısını ve "Topluluğa git"i göstersin
    return joinShort(null, linkCode, INVITE_PREFIX).finally(() => inviteInfoCache.delete(linkCode));
  }
  const short = parseShortInvite(code);
  if (short) return joinShort(short.host, short.code, short.prefix);
  const d = decodeInvite(code);
  if (!d) throw new Error('Davet okunamadı.');
  const s = S();
  if (s.communities[d.c]) {
    selectCommunity(d.c);
    return d.c;
  }
  // aynı makinedeki kendi kovanımız mı?
  const ownPort = s.info?.hubPort;
  let host: string | null = null;
  const localIps = new Set([...(s.info?.lan || [])]);
  for (const h of d.h) {
    const [ip, port] = h.split(':');
    if (localIps.has(ip) && Number(port) === ownPort) host = localHost();
  }
  if (!host) {
    const results = await Promise.all(d.h.map(async (h) => ((await probeHost(h)) ? h : null)));
    host = results.find(Boolean) || null;
  }
  if (!host) throw new Error('Davetin sahibine ulaşılamadı. Aynı ağda olduğunuzdan ve onun Naphian\'ının açık olduğundan emin ol.');
  const conn = ensureConn(host, host === localHost());
  saveHosts();
  await waitOnline(host);
  const r = await conn.request<{ data: ID }>({ t: 'join', cid: d.c, key: d.k });
  selectCommunity(r.data);
  return r.data;
}

function waitOnline(host: string, timeout = 8000) {
  return new Promise<void>((resolve, reject) => {
    if (S().conns[host]?.status === 'online') return resolve();
    const t = setTimeout(() => {
      unsub();
      reject(new Error('Sunucuya bağlanılamadı.'));
    }, timeout);
    const unsub = useStore.subscribe((st) => {
      if (st.conns[host]?.status === 'online') {
        clearTimeout(t);
        unsub();
        resolve();
      }
    });
  });
}

export function leaveCommunity(cid: ID) {
  // bağlantı yokken istek sunucuya gitmez: topluluk ekrandan kalkıp sonra geri geliyordu
  if (!cmd(cid, { t: 'comm.leave', cid })) return;
  removeCommunity(cid);
}

export function deleteCommunity(cid: ID) {
  cmd(cid, { t: 'comm.delete', cid });
}

export interface ModData {
  bans: Ban[];
  audit: AuditEntry[];
}

export async function loadModData(cid: ID): Promise<ModData> {
  const r = await request<{ data: ModData }>(cid, { t: 'mod.list', cid, rid: '' });
  return r.data || { bans: [], audit: [] };
}

export function forgetHost(host: string) {
  const c = conns.get(host);
  c?.close();
  conns.delete(host);
  for (const [cid, h] of Object.entries(S().commHost)) if (h === host) removeCommunity(cid);
  set((s) => ({ conns: omit(s.conns, host) }));
  saveHosts();
}

// Bellek: ekrandan çıkan kanalın yalnız son mesajları tutulur; geri dönülünce eskiler kaydırdıkça yeniden yüklenir.
// (Uzun bir oturumda gezilen her kanalın tüm geçmişi bellekte birikmesin.)
const KEEP_HIDDEN = 120;
let shownCh: ID | undefined;
useStore.subscribe((s) => {
  const now = s.current !== 'home' ? s.chanByComm[s.current] : undefined;
  if (now === shownCh) return;
  const prev = shownCh;
  shownCh = now;
  const st = prev ? s.chans[prev] : undefined;
  if (!prev || !st || st.loading || st.detached || st.items.length <= KEEP_HIDDEN * 2) return;
  set((x) => {
    const cur = x.chans[prev];
    if (!cur || cur.loading || cur.detached) return {};
    return { chans: { ...x.chans, [prev]: { ...cur, items: cur.items.slice(-KEEP_HIDDEN), more: true, prepended: 0, epoch: (cur.epoch || 0) + 1 } } };
  });
});

// yazıyor göstergelerinin süresi dolanlarını temizle
setInterval(() => {
  const now = Date.now();
  const t = S().typing;
  let changed = false;
  const next: State['typing'] = {};
  for (const [ch, users] of Object.entries(t)) {
    const u: Record<ID, number> = {};
    for (const [id, exp] of Object.entries(users)) if (exp > now) u[id] = exp;
      else changed = true;
    if (Object.keys(u).length) next[ch] = u;
    else if (Object.keys(users).length) changed = true;
  }
  if (changed) set({ typing: next });
}, 2000);

export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void }, items: MenuItem[]) {
  e.preventDefault?.();
  set({ menu: { x: e.clientX, y: e.clientY, items } });
}

export function openModal(m: Modal | null) {
  if (m?.type === 'confirm') return set({ confirm: m, menu: null });
  set({ modal: m, confirm: null, menu: null });
}

export function confirmDialog(title: string, body: string, onConfirm: () => void, confirmText = 'Onayla', danger = true) {
  set({ confirm: { type: 'confirm', title, body, onConfirm, confirmText, danger }, menu: null });
}

export function closeConfirm() {
  set({ confirm: null });
}

// Esc önce açık menüyü, kişi kartını, emoji seçiciyi ya da sürüklemeyi kapatır; pencere ikinci basışta kapanır
export function escBusy(): boolean {
  const st = S();
  return !!(st.menu || st.popout || document.querySelector('.emoji-picker') || document.body.classList.contains('role-dragging'));
}

export function jumpToPresent(ch: ID) {
  set((s) => ({ chans: { ...s.chans, [ch]: { items: [], more: true, loaded: false, loading: false, prepended: 0, epoch: (s.chans[ch]?.epoch || 0) + 1 } } }));
  loadHistory(ch);
}

export function jumpToMessage(cid: ID, ch: ID, id: ID) {
  selectChannel(cid, ch);
  const st = S().chans[ch];
  if (!st?.items.some((x) => x.id === id)) {
    const conn = connFor(ch);
    if (!conn) return;
    conn
      .request<{ msgs: Message[]; more: boolean }>({ t: 'hist', ch, around: id, rid: '' })
      .then((r) => {
        if (!r.msgs.some((x) => x.id === id)) toast('Bu mesaj artık yok (silinmiş olabilir).', 'info');
        set((s) => {
          // Gelen sayfa kanalın en yeni mesajını da içeriyorsa liste "eski mesajlar" kipine geçmez:
          // yoksa kısa kanallarda yeni gelen mesajlar görünmüyor, "Eski mesajları görüntülüyorsun" çubuğu takılı kalıyordu.
          const last = s.lastIds[ch];
          const tail = r.msgs[r.msgs.length - 1]?.id;
          const detached = !!last && (!tail || tail < last);
          const locals = detached ? [] : (s.chans[ch]?.items || []).filter((x) => x.id.startsWith('~'));
          return { chans: { ...s.chans, [ch]: { items: [...r.msgs, ...locals], more: r.more, loaded: true, loading: false, prepended: 0, epoch: (s.chans[ch]?.epoch || 0) + 1, detached } }, jumpTo: { ch, id, at: Date.now() } };
        });
      })
      .catch(() => toast('Mesaja gidilemedi: sunucu yanıt vermedi.', 'err'));
  } else set({ jumpTo: { ch, id, at: Date.now() } });
}
