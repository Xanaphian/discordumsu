import React, { useEffect, useRef, useState } from 'react';
import { cikisYap } from './Giris';
import { X, LoaderCircle, Download, RotateCw, RefreshCw, Trash2, Plus, CircleCheck, Mic, CircleUserRound, IdCard, ShieldCheck, Server, Gamepad2, Paintbrush, Bell, MessageSquare, Layers, Radio, Keyboard, Wrench, LogOut } from 'lucide-react';
import { AyarKabugu, HesabimTab, type AyarKat } from './AyarlarDuzen';
import {
  useStore, openModal, updateSettings, updateProfile, toast, cmd, forgetHost, confirmDialog, deleteCommunity, makeInvite, Settings as SettingsT, escBusy, flushSaves, setHomeTab,
} from '../lib/store';
import { VoiceTab } from './VoiceSettings';
import { Avatar, CommunityIcon, Toggle, Logo, STATUS_LABEL } from './Common';
import { ProfileEditor } from './profile/ProfileEditor';
import { AppearanceTab } from './Appearance';
import { ActivityTab } from './ActivitySettings';
import { cx, COLORS, resizeImage, copyText, fmtSize, fmtDay, displayName, modKey } from '../lib/util';
import { playSound } from '../lib/sound';
import { can, Perm, type Role, type Community } from '../../shared/protocol';

export const close = () => openModal(null);
// Sohbet / Gizlilik / Gelişmiş sekmeleri ayrı dosyada (MoreSettings.tsx)
import { ChatTab, PrivacyTab, AdvancedTab, NotifyExtras } from './MoreSettings';
import { StreamerTab } from './YayinciModu';
import { OverlayTab } from './Kaplama';
import { ShortcutSettings } from './Kisayollar';

export function Shell({ nav, tab, setTab, children, footer }: { nav: { id: string; label: string; group?: string; danger?: boolean }[]; tab: string; setTab: (t: string) => void; children: React.ReactNode; footer?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('.modal-backdrop .confirm') && !escBusy() && close();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, []);
  // v1.68 telefonda önce yalnız liste görünür; bir başlığa basınca o sayfa açılır, ‹ ile listeye dönülür
  const [mobPage, setMobPage] = useState(false);
  const mobile = !!window.kovan.mobile;
  let lastGroup = '';
  return (
    <div className={cx('settings', mobile && (mobPage ? 'mob-page' : 'mob-nav'))}>
      <nav className="settings-nav scroll-thin">
        <div className="settings-nav-inner">
          {mobile && (
            <div className="settings-mob-head">
              <b>Ayarlar</b>
              <button onClick={close} aria-label="Kapat">
                <X size={22} />
              </button>
            </div>
          )}
          {nav.map((n) => {
            const head = n.group && n.group !== lastGroup ? ((lastGroup = n.group), <div key={'g' + n.group} className="sn-group" lang={n.group === 'Naphian' ? 'en' : undefined}>{n.group}</div>) : null;
            return (
              <React.Fragment key={n.id}>
                {head}
                <button className={cx('sn-item', tab === n.id && 'on', n.danger && 'danger')} onClick={() => (setTab(n.id), setMobPage(true))}>
                  {n.label}
                </button>
              </React.Fragment>
            );
          })}
          {footer}
        </div>
      </nav>
      <main className="settings-main scroll-thin">
        {mobile && (
          <button className="settings-mob-back" onClick={() => setMobPage(false)}>
            ‹ {nav.find((n) => n.id === tab)?.label || 'Ayarlar'}
          </button>
        )}
        <div className="settings-content">{children}</div>
        <button className="settings-close" onClick={close} aria-label="Kapat">
          <X size={20} />
          <span>ESC</span>
        </button>
      </main>
    </div>
  );
}

export function Row({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-text">
        <div className="set-row-title">{title}</div>
        {sub && <div className="set-row-sub">{sub}</div>}
      </div>
      <div className="set-row-ctl">{children}</div>
    </div>
  );
}

// Profil ve görünüm sekmeleri ayrı dosyalarda (profile/ProfileEditor.tsx, Appearance.tsx)
const ProfileTab = ProfileEditor;

function NotificationsTab() {
  const s = useStore((x) => x.settings);
  return (
    <>
      <h1>Bildirimler</h1>
      <h3>Masaüstü bildirimleri</h3>
      <div className="radio-list">
        {(
          [
            ['all', 'Tüm mesajlar', 'Pencere arka plandayken her yeni mesajda bildir.'],
            ['mentions', 'Sadece bahsetmeler', '@adın, @everyone ve sana verilen yanıtlar.'],
            ['none', 'Hiçbiri', 'Bildirim gösterme.'],
          ] as const
        ).map(([id, t, sub]) => (
          <button key={id} className={cx('radio-opt', s.notify === id && 'on')} onClick={() => updateSettings({ notify: id })}>
            <span className="radio" />
            <div>
              <b>{t}</b>
              <span>{sub}</span>
            </div>
          </button>
        ))}
      </div>
      <Row title="Arayüz sesleri" sub="Mesaj, bahsetme ve ses kanalı giriş/çıkış sesleri.">
        <Toggle value={s.sounds} onChange={(v) => updateSettings({ sounds: v })} />
      </Row>
      <div className="btn-row">
        <button className="btn ghost sm" onClick={() => playSound('message')}>
          Mesaj sesini dene
        </button>
        <button className="btn ghost sm" onClick={() => playSound('mention')}>
          Bahsetme sesini dene
        </button>
      </div>
      <p className="note">"Rahatsız Etmeyin" durumundayken bildirimler ve sesler susturulur.</p>
      <NotifyExtras />
    </>
  );
}

function ConnectionTab() {
  const conns = useStore((x) => x.conns);
  const home = Object.values(conns).find((c) => c.home);
  const others = Object.values(conns).filter((c) => !c.local && !c.home);
  const stText = (st?: string) => (st === 'online' ? 'Bağlı' : st === 'connecting' ? 'Bağlanıyor…' : 'Bağlantı yok');
  return (
    <>
      <h1>Bağlantı</h1>
      <div className="info-card">
        <div className="ic-row">
          <span>Naphian bağlantısı</span>
          <b className={home?.status === 'online' ? 'ok' : ''}>
            {home?.status === 'online' && <CircleCheck size={14} />} {stText(home?.status)}
          </b>
        </div>
        <div className="ic-row">
          <span>Adres</span>
          <b>{home?.host.replace(/^https?:\/\//, '') || '—'}</b>
        </div>
      </div>
      <p className="note">
        Sunucuların, mesajların ve dosyaların Naphian merkezinde durur; bilgisayarın kapalıyken de arkadaşların sohbet etmeye devam eder. Sesli sohbet ve ekran paylaşımı kişiler arasında doğrudan akar.
      </p>
      {others.length > 0 && (
        <>
          <h3>Bağlı olduğun diğer adresler</h3>
          <div className="list-card">
            {others.map((c) => (
              <div key={c.host} className="lc-row">
                <span className={cx('dot', c.status)} />
                <div className="lc-text">
                  <b>{c.hubName ? c.hubName : c.host}</b>
                  <span>
                    {c.host} · {c.status === 'online' ? 'bağlı' : c.status === 'connecting' ? 'bağlanıyor' : 'çevrimdışı'}
                  </span>
                </div>
                <button
                  className="btn ghost sm"
                  onClick={() => confirmDialog('Bu adresi unut?', 'Bu adresteki sunucular listenden kalkar. Tekrar katılmak için davet gerekir.', () => forgetHost(c.host), 'Unut')}
                >
                  Unut
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function AppTab() {
  const s = useStore((x) => x.settings);
  return (
    <>
      <h1>Uygulama ve Kısayollar</h1>
      <Row title="Kapatınca tepside çalış" sub="Pencereyi kapatınca Naphian arka planda çalışmaya devam eder; sunucuna gelenler sohbet edebilir.">
        <Toggle value={s.closeToTray} onChange={(v) => updateSettings({ closeToTray: v })} />
      </Row>
      <Row title="Bilgisayar açılınca başlat" sub="Windows oturumu açıldığında Naphian tepside başlar.">
        <Toggle value={s.openAtLogin} onChange={(v) => updateSettings({ openAtLogin: v })} />
      </Row>
      <ShortcutSettings />
    </>
  );
}

function UpdatesTab() {
  const info = useStore((x) => x.info);
  const u = useStore((x) => x.update);
  return (
    <>
      <h1>Güncellemeler</h1>
      <div className="update-card">
        <Logo size={56} />
        <div className="uc-text">
          <div className="uc-title">Naphian v{info?.version}</div>
          <div className="uc-sub">
            {u.state === 'checking' && 'Güncellemeler denetleniyor…'}
            {u.state === 'none' && `Naphian güncel. Son denetim: ${new Date(u.checkedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`}
            {u.state === 'available' && `Yeni sürüm hazır: v${u.version}${u.size ? ` (${fmtSize(u.size)})` : ''}`}
            {u.state === 'downloading' && `v${u.version} indiriliyor… %${Math.floor(u.percent)} · ${fmtSize(u.bps)}/sn`}
            {u.state === 'ready' && `v${u.version} indirildi. Yeniden başlatınca yüklenecek.`}
            {u.state === 'error' && `Hata: ${u.message}`}
            {u.state === 'dev' && 'Geliştirme modunda güncelleme kapalı.'}
            {u.state === 'idle' && 'Güncellemeler otomatik denetlenir (30 dakikada bir).'}
          </div>
          {u.state === 'downloading' && (
            <div className="meter">
              <div style={{ width: `${u.percent}%` }} />
            </div>
          )}
        </div>
        <div>
          {u.state === 'available' ? (
            <button className="btn success" onClick={() => window.kovan.update.download()}>
              <Download size={16} /> Güncelle
            </button>
          ) : u.state === 'ready' ? (
            <button className="btn success" onClick={() => (flushSaves(), window.kovan.update.install())}>
              <RotateCw size={16} /> Yeniden başlat
            </button>
          ) : (
            <button className="btn primary" disabled={u.state === 'checking' || u.state === 'downloading'} onClick={() => window.kovan.update.check()}>
              {u.state === 'checking' ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />} Denetle
            </button>
          )}
        </div>
      </div>
      {(u.state === 'available' || u.state === 'ready') && u.notes && (
        <>
          <h3>Bu sürümde neler var?</h3>
          <pre className="notes">{u.notes}</pre>
        </>
      )}
      <p className="note">
        Güncellemeler GitHub üzerinden yayınlanır. Yeni sürüm çıktığında üst çubukta <b>Güncelle</b> düğmesi belirir; bir kez tıklayınca indirilir, ikinci tıklamada uygulama yeniden başlayıp kendini günceller. İndirdiğin güncelleme, yeniden başlatmadan uygulamadan çıkarsan da kurulur. Verilerin ve sunucuların korunur.
      </p>
      <div className="btn-row">
        <button className="btn ghost sm" onClick={() => (close(), setHomeTab('news'))}>
          Tüm sürüm notlarını gör
        </button>
      </div>
      <div className="info-card">
        <div className="ic-row">
          <span>Electron</span>
          <b>{info?.electron}</b>
        </div>
        <div className="ic-row">
          <span>Chromium</span>
          <b>{info?.chrome}</b>
        </div>
      </div>
    </>
  );
}

const KATLAR: AyarKat[] = [
  { id: 'hesap', label: 'Hesabım', group: 'Hesap', icon: CircleUserRound, kw: 'Hesap bilgileri|Görünen ad|Etiket|Kullanıcı adı|E-posta|Şifre|Giriş bilgileri|Hesap anahtarı|Anahtarı yenile|Hesap durumu|Misafir hesap|Çıkış yap' },
  { id: 'profile', label: 'Profilim', group: 'Hesap', icon: IdCard, kw: 'Profil resmi|Avatar|Afiş|Arka plan|Hakkımda|Renk|Çerçeve|Bağlı hesaplar' },
  { id: 'privacy', label: 'Gizlilik ve Güvenlik', group: 'Hesap', icon: ShieldCheck, kw: 'Yazıyor bilgisini gönder|Bağlantıları açmadan önce sor|Özel mesajlar|Engellenen kullanıcılar' },
  { id: 'connection', label: 'Bağlantı', group: 'Hesap', icon: Server, kw: 'Naphian bağlantısı|Adres|Bağlı olduğun diğer adresler' },
  { id: 'appearance', label: 'Görünüm', group: 'Uygulama', icon: Paintbrush, kw: 'Tema|Vurgu rengi|Yerleşim|Mesaj stili|Yazı boyutu|Arka plan dokusu|Pil dostu mod|Sıkışık mod|Hareketi azalt|Yakınlaştırma' },
  { id: 'voice', label: 'Ses ve Görüntü', group: 'Uygulama', icon: Mic, kw: 'Mikrofon|Kulaklık|Hoparlör|Mikrofon testi|Giriş modu|Bas-konuş tuşu|Hassasiyet eşiği|Ses işleme|Gürültü engelleme|Yankı engelleme|Otomatik kazanç|Ses kalitesi|Kamera|Görüntümü aynala|Ekran paylaşımı|Çözünürlük|Kare hızı|Bilgisayar sesini de paylaş|Görüntü kodeği|Kişi ses seviyeleri' },
  { id: 'notifications', label: 'Bildirimler', group: 'Uygulama', icon: Bell, kw: 'Masaüstü bildirimleri|Arayüz sesleri|Bildirimde mesaj içeriğini göster|Sunucu ve kanal istisnaları|Sustur' },
  { id: 'chat', label: 'Sohbet', group: 'Uygulama', icon: MessageSquare, kw: 'Görselleri sohbette göster|Bağlantı önizlemelerini göster|Katılma mesajlarını göster|Rol rozetlerini göster|Spoiler içerik|Emoji kısa kodlarını dönüştür|Enter ile gönder' },
  { id: 'activity', label: 'Etkinlik', group: 'Uygulama', icon: Gamepad2, kw: 'Etkinliğimi paylaş|Oynadığım oyunu göster|Dinlediğim müziği göster|Spotify|Oyunlar|Son etkinlik|Bağlı hesaplar' },
  { id: 'overlay', label: 'Oyun İçi Kaplama', group: 'Uygulama', icon: Layers, kw: 'Köşe|Görünürlük|Boyut|Sesli kanaldakiler|Yalnız konuşanları göster|Gelen mesajlar|Kaplamayı gizle' },
  { id: 'streamer', label: 'Yayıncı modu', group: 'Uygulama', icon: Radio, kw: 'Ne zaman açılsın|Davet kodlarını gizle|Kişisel bilgileri gizle|Sesleri kapat' },
  { id: 'app', label: 'Uygulama ve Kısayollar', group: 'Uygulama', icon: Keyboard, kw: 'Kapatınca tepside çalış|Bilgisayar açılınca başlat|Genel tuşlar|Mikrofonu aç / kapat|Sağırlaştır|Klavye kısayolları' },
  { id: 'advanced', label: 'Gelişmiş', group: 'Uygulama', icon: Wrench, kw: 'Geliştirici modu|Kullanıcı kimliğin|Sorun bildir|Hata bildir|Sıfırlama|Tercihleri sıfırla' },
  { id: 'updates', label: 'Güncellemeler', group: 'Naphian', icon: RefreshCw, kw: 'Sürüm|Denetle|Sürüm notları' },
];

export function UserSettings({ tab: initial }: { tab?: string }) {
  const [tab, setTab] = useState(initial || 'hesap');
  // pencere açıkken başka bir yerden belirli bir sekme istenirse oraya geç
  useEffect(() => {
    if (initial) setTab(initial);
  }, [initial]);
  const mobile = !!window.kovan.mobile;
  // telefonda olmayanlar: oyun/müzik etkinliği okuma, yayıncı modu, oyun içi kaplama, klavye kısayolları
  const nav = mobile ? KATLAR.filter((n) => !['activity', 'streamer', 'overlay', 'app'].includes(n.id)) : KATLAR;
  const version = useStore((x) => x.info?.version);
  return (
    <AyarKabugu
      nav={nav}
      tab={tab}
      setTab={setTab}
      footer={
        <>
          <div className="sn-sep" />
          {/* v1.70.1: "Uygulamadan çık" yerine hesaptan çıkış (giriş ekranına döner) */}
          <button className="an-kat an-cikis" onClick={() => void cikisYap()}>
            <span className="an-ikon">
              <LogOut size={16} />
            </span>
            <span className="an-ad">Çıkış yap</span>
          </button>
          <div className="sn-version">Naphian v{version}</div>
        </>
      }
    >
      {tab === 'hesap' && <HesabimTab git={setTab} />}
      {tab === 'profile' && <ProfileTab />}
      {tab === 'activity' && <ActivityTab />}
      {tab === 'appearance' && <AppearanceTab />}
      {tab === 'notifications' && <NotificationsTab />}
      {tab === 'voice' && <VoiceTab />}
      {tab === 'overlay' && <OverlayTab />}
      {tab === 'connection' && <ConnectionTab />}
      {tab === 'app' && <AppTab />}
      {tab === 'updates' && <UpdatesTab />}
      {tab === 'chat' && <ChatTab />}
      {tab === 'privacy' && <PrivacyTab />}
      {tab === 'streamer' && <StreamerTab />}
      {tab === 'advanced' && <AdvancedTab />}
    </AyarKabugu>
  );
}

export type { SettingsT };
