import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Layers,
  Lightbulb,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Menu,
  Monitor,
  Phone,
  Play,
  QrCode,
  Search,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import PlnNpLogo from '../common/PlnNpLogo';
import SimapLogo from '../common/SimapLogo';
import ThemeToggle from '../common/ThemeToggle';
import { SocialPlatformIcon } from '../common/SocialPlatformIcon';
import { StoredFileLink, StoredImage } from '../common/StoredFileUI';
import LandingInfographic from './LandingInfographic';
import PowerNetworkMapSection from './PowerNetworkMapSection';
import { SocialMediaHubSection } from './SocialMediaHubSection';
import { CsrGallerySection } from './CsrGallerySection';
import UnitLocationMap from './UnitLocationMap';
import CompanyProfileVideoPlayer from '../common/CompanyProfileVideoPlayer';
import { usePublicStats } from '../../hooks/usePublicStats';
import { usePublicKnowledgeShowcase } from '../../hooks/useKnowledgeGovernance';
import { usePublicPublishedPublications } from '../../hooks/usePublicPublications';
import { useCompanyProfileVideo } from '../../hooks/useCompanyProfileVideo';
import { useSocialMediaHub } from '../../hooks/useSocialMediaHub';
import { sanitizeExternalHref } from '../../data/socialMediaDefaults';
import {
  COMMAND_NOTIFICATIONS,
  SERVICE_UNIT_PROFILES,
  ServiceUnitProfile,
} from '../../data/landingContent';
import {
  CommunityOfPractice,
  INNOVATION_CATEGORIES,
  InnovationRecord,
  KnowledgeSharingForum,
  PUBLIC_PUBLICATION_CATEGORIES,
  PublicPublication,
} from '../../types';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { cn, formatDate } from '../../lib/utils';

const HERO_IMAGE = '/src/assets/images/hero_digital_powerplant_1794932209286.jpg';
const COMMAND_IMAGE = '/src/assets/images/kapuas_grid_control_1794932209715.jpg';

interface LandingPageProps {
  onStart: () => void;
  onVerifyEmployee?: (employeeId: string) => void;
  onOpenCsrGallery?: (slug?: string) => void;
}

const LandingPage: React.FC<LandingPageProps> = ({
  onStart,
  onVerifyEmployee,
  onOpenCsrGallery,
}) => {
  const { stats, loading: statsLoading, error: statsError, refresh: refreshStats } = usePublicStats();
  const { ksfList, copList, innovationList, loading: publicKnowledgeLoading } =
    usePublicKnowledgeShowcase();
  const { publications, loading: publicationsLoading } = usePublicPublishedPublications();
  const { config: companyVideoConfig } = useCompanyProfileVideo();
  const {
    accounts: socialAccounts,
    posts: socialPosts,
    loading: socialLoading,
    publicFeedCachedAt,
    refreshPublicFeedCache,
  } = useSocialMediaHub('public', true);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [commandImgFailed, setCommandImgFailed] = useState(false);
  const [playCompanyVideoTrigger, setPlayCompanyVideoTrigger] = useState(0);

  // Interactive Filters & Selection
  const [selectedUnitId, setSelectedUnitId] = useState<string>(SERVICE_UNIT_PROFILES[0].id);
  const [ksfMethodFilter, setKsfMethodFilter] = useState<'Semua' | 'Online' | 'Offline'>('Semua');
  const [copBidangFilter, setCopBidangFilter] = useState<string>('Semua');
  const [innovationCatFilter, setInnovationCatFilter] = useState<string>('Semua');
  const [publicationFilter, setPublicationFilter] = useState<string>('Semua');

  // Modals & Popovers
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<string>('Semua');
  const [notifReadIds, setNotifReadIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('simap_public_notif_read');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [activePublicKsf, setActivePublicKsf] = useState<KnowledgeSharingForum | null>(null);
  const [activePublicCop, setActivePublicCop] = useState<CommunityOfPractice | null>(null);
  const [activePublicInnovation, setActivePublicInnovation] = useState<InnovationRecord | null>(null);
  const [activePublication, setActivePublication] = useState<PublicPublication | null>(null);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [verifyInputId, setVerifyInputId] = useState('');
  const [publicVerifByEmpId, setPublicVerifByEmpId] = useState<
    Record<string, { fullName?: string; photoUrl?: string | null }>
  >({});

  useEffect(() => {
    const missingIds = new Set<string>();
    innovationList.forEach((item) => {
      const hasAllExplicit =
        Boolean(item.inovator1PhotoUrl) &&
        (!item.inovator2 || Boolean(item.inovator2PhotoUrl)) &&
        (!item.inovator3 || Boolean(item.inovator3PhotoUrl));
      if (hasAllExplicit) return;
      (item.inovatorEmployeeIds || []).forEach((empId) => {
        if (empId && !(empId in publicVerifByEmpId)) {
          missingIds.add(empId);
        }
      });
    });

    ksfList.forEach((item) => {
      if (item.pemateriEmployeeId && !(item.pemateriEmployeeId in publicVerifByEmpId)) {
        missingIds.add(item.pemateriEmployeeId);
      }
    });

    copList.forEach((item) => {
      if (item.leaderEmployeeId && !(item.leaderEmployeeId in publicVerifByEmpId)) {
        missingIds.add(item.leaderEmployeeId);
      }
    });

    if (missingIds.size === 0) return;

    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        Array.from(missingIds).map(async (empId) => {
          try {
            const snap = await getDoc(doc(db, 'public_verifications', empId));
            if (snap.exists()) {
              const d = snap.data() as { fullName?: string; photoUrl?: string | null };
              return [empId, { fullName: d.fullName, photoUrl: d.photoUrl || null }] as const;
            }
          } catch {
            // ignore missing or inaccessible public verification doc
          }
          return [empId, { photoUrl: null }] as const;
        })
      );
      if (cancelled) return;
      setPublicVerifByEmpId((prev) => {
        const next = { ...prev };
        entries.forEach(([id, val]) => {
          next[id] = val;
        });
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [innovationList, ksfList, copList, publicVerifByEmpId]);

  const getPublicEmployeePhoto = (
    empId: string | null | undefined,
    explicitUrl: string | null | undefined
  ): string | null => {
    if (empId && publicVerifByEmpId[empId]?.photoUrl) {
      return publicVerifByEmpId[empId].photoUrl || null;
    }
    return explicitUrl || null;
  };

  const getPublicInnovatorPhoto = (
    item: InnovationRecord,
    slotIndex: number,
    explicitUrl: string | null | undefined,
    name: string | undefined
  ): string | null => {
    if (explicitUrl) return explicitUrl;
    const empIds = item.inovatorEmployeeIds || [];
    const directId = empIds[slotIndex];
    if (directId && publicVerifByEmpId[directId]?.photoUrl) {
      return publicVerifByEmpId[directId].photoUrl || null;
    }
    const cleanName = (name || '').trim().toLowerCase();
    if (cleanName) {
      for (const id of empIds) {
        const cached = publicVerifByEmpId[id];
        if (cached?.fullName && cached.fullName.trim().toLowerCase() === cleanName && cached.photoUrl) {
          return cached.photoUrl;
        }
      }
    }
    return null;
  };

  const getInitials = (name: string) => {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'IN';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  // Ctrl+K / Cmd+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotificationsOpen(false);
        setActivePublicKsf(null);
        setActivePublicCop(null);
        setActivePublicInnovation(null);
        setActivePublication(null);
        setVerifyModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const scrollToSection = (selector: string) => {
    setMobileMenuOpen(false);
    setNotificationsOpen(false);
    setSearchOpen(false);
    if (selector === '#top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.querySelector(selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const unreadNotifsCount = COMMAND_NOTIFICATIONS.filter((n) => !notifReadIds.includes(n.id)).length;

  const markAllNotificationsRead = () => {
    const allIds = COMMAND_NOTIFICATIONS.map((n) => n.id);
    setNotifReadIds(allIds);
    try {
      localStorage.setItem('simap_public_notif_read', JSON.stringify(allIds));
    } catch {
      // ignore storage errors
    }
  };

  const filteredNotifications = useMemo(() => {
    if (notifFilter === 'Semua') return COMMAND_NOTIFICATIONS;
    return COMMAND_NOTIFICATIONS.filter((n) => n.type === notifFilter);
  }, [notifFilter]);

  const selectedUnit: ServiceUnitProfile = useMemo(() => {
    return (
      SERVICE_UNIT_PROFILES.find((u) => u.id === selectedUnitId) || SERVICE_UNIT_PROFILES[0]
    );
  }, [selectedUnitId]);

  const getMatchedUnitSummary = (profile: ServiceUnitProfile) => {
    if (!stats?.unitSummaries) return null;
    return (
      stats.unitSummaries.find((summary) => {
        const normalized = summary.name.toLowerCase();
        return profile.matchKeywords.some((kw) => normalized.includes(kw));
      }) || null
    );
  };

  const matchedSelectedUnitSummary = getMatchedUnitSummary(selectedUnit);

  const filteredKsf = useMemo(() => {
    if (ksfMethodFilter === 'Semua') return ksfList;
    return ksfList.filter((item) => item.metodePelaksanaan === ksfMethodFilter);
  }, [ksfList, ksfMethodFilter]);

  const copBidangFilters = useMemo(() => {
    const uniq = Array.from(new Set(copList.map((c) => c.bidang).filter(Boolean)));
    return ['Semua', ...uniq];
  }, [copList]);

  const filteredCop = useMemo(() => {
    if (copBidangFilter === 'Semua') return copList;
    return copList.filter((item) => item.bidang === copBidangFilter);
  }, [copList, copBidangFilter]);

  const filteredInnovations = useMemo(() => {
    if (innovationCatFilter === 'Semua') return innovationList;
    return innovationList.filter((item) => item.kategoriInovasi === innovationCatFilter);
  }, [innovationList, innovationCatFilter]);

  const filteredPublications = useMemo(() => {
    if (publicationFilter === 'Semua') return publications;
    return publications.filter((p) => p.kategori === publicationFilter);
  }, [publications, publicationFilter]);

  const quickAccessItems = [
    {
      id: 'qa-employees',
      title: 'Manajemen Pegawai & SDM',
      description: 'Kelola profil pegawai organik, tugas khusus, tenaga alih daya, dan riwayat jabatan.',
      actionLabel: 'Masuk Portal',
      icon: Users,
      accentBg: 'bg-pln-blue text-white',
      onClick: onStart,
    },
    {
      id: 'qa-units',
      title: 'Peta & Monitoring Pembangkit',
      description: 'Jelajahi peta interaktif Kalimantan Barat, DMN, beban puncak, serta profil unit pembangkit UP Kapuas.',
      actionLabel: 'Buka Peta Pembangkit',
      icon: Building2,
      accentBg: 'bg-pln-cyan text-white',
      onClick: () => scrollToSection('#peta-pembangkit'),
    },
    {
      id: 'qa-verify',
      title: 'Verifikasi ID Pegawai (QR)',
      description: 'Periksa keabsahan status aktif pegawai melalui ID dokumen atau pemindaian QR Code.',
      actionLabel: 'Cek Verifikasi',
      icon: QrCode,
      accentBg: 'bg-pln-yellow text-slate-900',
      onClick: () => setVerifyModalOpen(true),
    },
    {
      id: 'qa-certs',
      title: 'Sertifikasi & Pelatihan',
      description: 'Pantau masa berlaku sertifikat kompetensi dan pindai dokumen fisik langsung via kamera.',
      actionLabel: 'Buka Dashboard',
      icon: Award,
      accentBg: 'bg-sky-600 text-white',
      onClick: onStart,
    },
    {
      id: 'qa-knowledge',
      title: 'Knowledge Sharing & Inovasi',
      description: 'Jelajahi pelaksanaan Knowledge Sharing Forum dan daftar inovasi pegawai UP Kapuas.',
      actionLabel: 'Lihat Pelaksanaan',
      icon: BookOpen,
      accentBg: 'bg-slate-800 dark:bg-slate-700 text-white',
      onClick: () => scrollToSection('#knowledge'),
    },
    {
      id: 'qa-news',
      title: 'Berita, Pengumuman & Agenda TJSL',
      description: 'Ikuti berita terbaru, pengumuman resmi, dan agenda kegiatan TJSL UP Kapuas.',
      actionLabel: 'Lihat Informasi',
      icon: Calendar,
      accentBg: 'bg-blue-700 text-white',
      onClick: () => scrollToSection('#informasi'),
    },
  ];

  // Global Search Results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        units: SERVICE_UNIT_PROFILES.slice(0, 3),
        ksf: ksfList.slice(0, 3),
        cop: copList.slice(0, 3),
        innovations: innovationList.slice(0, 3),
        publications: publications.slice(0, 3),
        quick: quickAccessItems.slice(0, 3),
      };
    }

    return {
      quick: quickAccessItems.filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.description.toLowerCase().includes(q)
      ),
      units: SERVICE_UNIT_PROFILES.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.region.toLowerCase().includes(q) ||
          u.system.toLowerCase().includes(q) ||
          u.summary.toLowerCase().includes(q)
      ),
      ksf: ksfList.filter(
        (k) =>
          k.judulMateri.toLowerCase().includes(q) ||
          k.namaPemateri.toLowerCase().includes(q) ||
          k.lokasiPelaksanaan.toLowerCase().includes(q) ||
          k.metodePelaksanaan.toLowerCase().includes(q)
      ),
      cop: copList.filter(
        (c) =>
          c.judulTopik.toLowerCase().includes(q) ||
          c.namaLeader.toLowerCase().includes(q) ||
          c.bidang.toLowerCase().includes(q) ||
          (c.lokasi || '').toLowerCase().includes(q)
      ),
      innovations: innovationList.filter(
        (inv) =>
          inv.judulInovasi.toLowerCase().includes(q) ||
          inv.kategoriInovasi.toLowerCase().includes(q) ||
          inv.inovator1.toLowerCase().includes(q) ||
          inv.inovator2.toLowerCase().includes(q) ||
          inv.inovator3.toLowerCase().includes(q)
      ),
      publications: publications.filter(
        (p) =>
          p.judul.toLowerCase().includes(q) ||
          p.kategori.toLowerCase().includes(q) ||
          p.lokasi.toLowerCase().includes(q) ||
          p.ringkasan.toLowerCase().includes(q)
      ),
    };
  }, [searchQuery, ksfList, copList, innovationList, publications]);

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = verifyInputId.trim();
    if (!cleaned) return;
    setVerifyModalOpen(false);
    setVerifyInputId('');
    if (onVerifyEmployee) {
      onVerifyEmployee(cleaned);
    } else {
      const url = new URL(window.location.href);
      url.searchParams.set('verify', cleaned);
      window.history.pushState({}, '', url.toString());
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div
      id="top"
      className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden transition-colors duration-200"
    >
      {/* Top Navigation Bar (Strict 3-zone structure) */}
      <header className="fixed top-0 inset-x-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand Mark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#top');
            }}
            className="flex items-center gap-2.5 sm:gap-3 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pln-blue rounded-lg"
            aria-label="Beranda SIMAP PLN Nusantara Power UP Kapuas"
          >
            <PlnNpLogo variant="icon" className="hidden sm:block h-7 w-7 shrink-0" />
            <span className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
            <SimapLogo className="h-9 sm:h-10" />
          </a>

          {/* Zone 2: Primary Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-300">
            {[
              { label: 'Quick Access', target: '#quick-access' },
              { label: 'Peta Pembangkit', target: '#peta-pembangkit' },
              { label: 'Unit Layanan', target: '#unit-layanan' },
              { label: 'CSR Gallery', target: '#csr-gallery' },
              { label: 'Informasi', target: '#informasi' },
              { label: 'Media Sosial', target: '#social-hub' },
            ].map((nav) => (
              <a
                key={nav.target}
                href={nav.target}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(nav.target);
                }}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-pln-blue dark:hover:border-cyan-400 hover:text-pln-blue dark:hover:text-cyan-400 transition-colors"
              >
                {nav.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Command Controls & Primary Action */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buka pencarian global"
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-pln-blue dark:hover:border-cyan-400 hover:text-pln-blue dark:hover:text-cyan-400 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Search size={15} />
              <span className="hidden sm:inline">Cari</span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-400">
                Ctrl K
              </kbd>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-label="Buka pusat notifikasi"
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-pln-blue dark:hover:text-cyan-400 transition-colors relative"
              >
                <Bell size={17} />
                {unreadNotifsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-pln-blue text-white text-[10px] font-mono font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-slate-950">
                    {unreadNotifsCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-3 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden z-50"
                  >
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Notification Center
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Pembaruan sistem & agenda UP Kapuas
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-semibold text-pln-blue dark:text-cyan-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <Check size={13} />
                        Tandai dibaca
                      </button>
                    </div>

                    <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 bg-slate-50/70 dark:bg-slate-950/40">
                      {['Semua', 'Sistem', 'SOP', 'Agenda'].map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setNotifFilter(tab)}
                          className={cn(
                            'px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                            notifFilter === tab
                              ? 'bg-pln-blue text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                          )}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredNotifications.map((item) => {
                        const isRead = notifReadIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              if (!isRead) {
                                const next = [...notifReadIds, item.id];
                                setNotifReadIds(next);
                                try {
                                  localStorage.setItem('simap_public_notif_read', JSON.stringify(next));
                                } catch {
                                  // ignore
                                }
                              }
                              if (item.targetSection) {
                                scrollToSection(item.targetSection);
                              }
                            }}
                            className={cn(
                              'w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors',
                              !isRead && 'bg-blue-50/40 dark:bg-blue-950/20'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                              <span className="font-semibold text-pln-blue dark:text-cyan-400">
                                {item.type} · {item.timeLabel}
                              </span>
                              {!isRead && <span className="font-semibold text-amber-600 dark:text-amber-400">Baru</span>}
                            </div>
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                              {item.message}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <ThemeToggle />

            <button
              type="button"
              onClick={onStart}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 bg-pln-blue text-white rounded-xl text-xs font-bold tracking-wide hover:bg-pln-dark transition-colors whitespace-nowrap shrink-0"
            >
              Masuk Portal
              <ArrowRight size={14} />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Menu navigasi"
              className="lg:hidden p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-6 py-4 space-y-2 overflow-hidden"
            >
              {[
                { label: 'Quick Access', target: '#quick-access' },
                { label: 'Infografis Data', target: '#infografis' },
                { label: 'Peta Pembangkit Kalbar', target: '#peta-pembangkit' },
                { label: 'Unit Layanan UP Kapuas', target: '#unit-layanan' },
                { label: 'CSR Gallery', target: '#csr-gallery' },
                { label: 'Knowledge Sharing & Inovasi', target: '#knowledge' },
                { label: 'Berita & Agenda', target: '#informasi' },
                { label: 'Social Media Hub', target: '#social-hub' },
              ].map((nav) => (
                <button
                  key={nav.target}
                  type="button"
                  onClick={() => scrollToSection(nav.target)}
                  className="block w-full text-left py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-pln-blue dark:hover:text-cyan-400"
                >
                  {nav.label}
                </button>
              ))}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onStart();
                  }}
                  className="w-full py-3 bg-pln-blue text-white rounded-xl text-xs font-bold tracking-wide flex items-center justify-center gap-2"
                >
                  Masuk ke Dashboard SIMAP
                  <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Hero Section: Digital Command Center */}
      <section className="relative pt-28 sm:pt-36 pb-20 px-6 overflow-hidden">
        {/* Subtle corporate gradient wash (PLN Light Blue + Corporate Blue + subtle PLN Yellow) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,_rgba(0,174,239,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(247,232,46,0.10),_transparent_45%)] dark:bg-[radial-gradient(ellipse_at_top_right,_rgba(0,174,239,0.14),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(0,93,170,0.18),_transparent_50%)]"
        />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Hero Left Column */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 flex flex-col justify-between space-y-8 py-2"
          >
            <div className="space-y-6">
              <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.16em] text-pln-blue dark:text-cyan-400">
                <Zap size={15} className="text-amber-500 shrink-0" />
                <span>Digital Command Center · PLN NP UP Kapuas</span>
              </div>

              <h1
                className="font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.1] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)' }}
              >
                Pusat Kendali Digital{' '}
                <span className="bg-gradient-to-r from-pln-blue to-pln-cyan bg-clip-text text-transparent">
                  Aset Pembangkit
                </span>{' '}
                & Talenta UP Kapuas.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl text-justify">
                Optimalkan pengelolaan data unit, monitoring aset mesin, dan pengembangan kompetensi pegawai dalam satu platform terintegrasi untuk PLN NP UP Kapuas.
              </p>

              {/* Interactive Global Search Entry */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="w-full max-w-xl flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-pln-blue dark:hover:border-cyan-400 transition-colors text-left group"
                >
                  <span className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400 truncate">
                    <Search
                      size={18}
                      className="text-pln-blue dark:text-cyan-400 shrink-0"
                    />
                    <span className="truncate">
                      Cari unit Sei Raya, Siantan, KSF, inovasi, atau ID pegawai...
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-pln-blue dark:text-cyan-400 whitespace-nowrap shrink-0 group-hover:translate-x-0.5 transition-transform">
                    Telusuri
                  </span>
                </button>
              </div>

              {/* Primary & Secondary Actions */}
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={onStart}
                  className="px-7 py-3.5 bg-pln-blue text-white rounded-xl text-sm font-bold hover:bg-pln-dark transition-colors shadow-lg shadow-blue-900/15 flex items-center gap-2.5 whitespace-nowrap shrink-0"
                >
                  <span>Masuk ke Dashboard</span>
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setVerifyModalOpen(true)}
                  className="px-5 py-3.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold hover:border-pln-blue dark:hover:border-cyan-400 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <QrCode size={17} className="text-pln-blue dark:text-cyan-400" />
                  <span>Verifikasi ID Pegawai</span>
                </button>
              </div>
            </div>

            {/* Quiet Regional & Data Trust Line */}
            <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                <MapPin size={14} className="text-pln-blue dark:text-cyan-400" />
                Kalimantan Barat · 4 Unit Layanan Pembangkitan
              </span>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="font-medium">
                {stats && (stats.totalUnits > 0 || stats.totalEmployees > 0)
                  ? `${stats.totalUnits} Unit & ${stats.totalEmployees} Pegawai Tersinkronisasi`
                  : 'Integrasi Real-Time Firestore & QR Verification'}
              </span>
            </div>
          </motion.div>

          {/* Hero Right Column: Digital Power Plant Visual */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6 flex"
          >
            <div className="relative w-full min-h-[340px] lg:h-full rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-2xl">
              {!heroImgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Ilustrasi Digital Command Center Pembangkit Listrik PLN Nusantara Power UP Kapuas"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-gradient-to-br from-pln-dark via-pln-blue to-pln-cyan text-white text-center space-y-3">
                  <Zap size={44} className="text-pln-yellow" />
                  <p className="text-lg font-bold">Digital Command Center UP Kapuas</p>
                  <p className="text-xs text-white/80 max-w-xs">
                    Sistem Manajemen Unit Pembangkit, Mesin, dan Kompetensi Pegawai
                  </p>
                </div>
              )}

              {/* Bottom Contrast Scrim Overlay */}
              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent text-white">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-pln-yellow">
                      Cakupan Wilayah Operasi
                    </p>
                    <p className="text-sm sm:text-base font-bold leading-snug">
                      Sei Raya · Siantan · Ketapang · Sanggau & Sintang
                    </p>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 text-left sm:text-right">
                    <div>
                      <p className="text-[11px] text-slate-300">Kapasitas DMN</p>
                      <p className="text-lg font-extrabold font-mono tabular-nums text-white">
                        {stats ? `${new Intl.NumberFormat('id-ID').format(stats.totalCapacityKW)} kW` : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Company Profile Video Showcase Section */}
      <section
        id="company-profile"
        className="py-16 sm:py-20 px-6 bg-gradient-to-b from-slate-50/90 via-[#EAF6FC]/45 to-white dark:from-[#071120] dark:via-[#0A1930]/80 dark:to-slate-950 border-y border-slate-200/70 dark:border-slate-800/80"
      >
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Editorial Intro & CTA */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-5 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-[#72C8F1]/45 dark:border-slate-700 shadow-xs text-[11px] font-extrabold uppercase tracking-widest text-[#0072BC] dark:text-[#72C8F1]">
              <Film size={13} className="text-[#0072BC] dark:text-[#F9D423]" />
              <span>Video Company Profile</span>
            </div>

            <div className="space-y-3">
              <div className="w-12 h-1.5 rounded-full bg-gradient-to-r from-[#005DAA] via-[#00AEEF] to-[#F9D423]" />
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight text-balance">
                {companyVideoConfig.landingTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {companyVideoConfig.landingSubtitle}
              </p>
            </div>

            {/* Highlights */}
            <div className="grid grid-cols-3 gap-3 pt-1">
              {[
                { label: 'Wilayah Kerja', value: 'Kalbar' },
                { label: 'Unit Layanan', value: '4 Unit' },
                { label: 'Komitmen', value: 'K3 & Andal' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-2xl bg-white dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </p>
                  <p className="text-sm font-extrabold text-[#005DAA] dark:text-[#72C8F1] mt-0.5">
                    {item.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPlayCompanyVideoTrigger((n) => n + 1);
                  const el = document.getElementById('company-profile-player');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="relative overflow-hidden inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#005DAA] to-[#0072BC] hover:brightness-110 text-white text-sm font-bold shadow-lg shadow-[#0072BC]/20 transition-all active:scale-95"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-1 bg-[#F9D423]"
                />
                <Play size={16} className="fill-[#F9D423] text-[#F9D423]" />
                <span>Putar Company Profile</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('#unit-layanan')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#0072BC] dark:hover:border-[#72C8F1] transition-colors"
              >
                <span>Jelajahi Unit Layanan</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </motion.div>

          {/* 16:9 Modern Corporate Video Showcase Card */}
          <motion.div
            id="company-profile-player"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-7"
          >
            <div className="p-2 sm:p-2.5 rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-[0_24px_60px_-15px_rgba(0,93,170,0.16)]">
              <CompanyProfileVideoPlayer
                config={companyVideoConfig}
                variant="showcase"
                externalPlayTrigger={playCompanyVideoTrigger}
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* Quick Access Section */}
      <section id="quick-access" className="py-20 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-pln-blue dark:text-cyan-400">
                Quick Access
              </p>
              <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                Layanan & Modul Terintegrasi SIMAP
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
              Pilih layanan untuk langsung menuju modul operasional, verifikasi identitas publik, atau pustaka panduan kerja.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {quickAccessItems.map((item, idx) => (
              <motion.button
                key={item.id}
                type="button"
                onClick={item.onClick}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.3, delay: idx * 0.04 }}
                className="group text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-6 hover:border-pln-blue dark:hover:border-cyan-400 hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={cn(
                        'w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105',
                        item.accentBg
                      )}
                    >
                      <item.icon size={20} />
                    </div>
                    <ArrowRight
                      size={16}
                      className="text-slate-300 dark:text-slate-600 group-hover:text-pln-blue dark:group-hover:text-cyan-400 group-hover:translate-x-1 transition-all"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-pln-blue dark:text-cyan-400 inline-flex items-center gap-1.5">
                  {item.actionLabel}
                </span>
              </motion.button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Infographic Dashboard (Actual Data from Firestore) */}
      <LandingInfographic
        stats={stats}
        loading={statsLoading}
        error={statsError}
        onRefresh={refreshStats}
        onLoginClick={onStart}
      />

      {/* Interactive Kalimantan Barat Power Generation Network Map */}
      <PowerNetworkMapSection />

      {/* Service Unit Profiles: Sei Raya, Siantan, Ketapang, Sanggau & Sintang */}
      <section id="unit-layanan" className="py-24 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-pln-blue dark:text-cyan-400">
                Profil Unit Layanan
              </p>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                Empat Gugus Unit Pembangkitan UP Kapuas
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
              Pilih unit layanan untuk meninjau profil operasional serta metrik mesin aktual apabila telah tersinkronisasi dari Data Pembangkit.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Selector Column */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              {SERVICE_UNIT_PROFILES.map((unit) => {
                const isSelected = unit.id === selectedUnit.id;
                const matched = getMatchedUnitSummary(unit);
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => setSelectedUnitId(unit.id)}
                    className={cn(
                      'w-full text-left p-5 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-4',
                      isSelected
                        ? 'bg-pln-blue text-white border-pln-blue shadow-lg shadow-blue-900/15'
                        : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:border-pln-blue dark:hover:border-cyan-400'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-base font-bold truncate">{unit.name}</p>
                      <p
                        className={cn(
                          'text-xs truncate',
                          isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                        )}
                      >
                        {unit.region} · {unit.system}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {matched ? (
                        <span
                          className={cn(
                            'text-xs font-mono font-bold tabular-nums',
                            isSelected ? 'text-pln-yellow' : 'text-pln-blue dark:text-cyan-400'
                          )}
                        >
                          {new Intl.NumberFormat('id-ID').format(matched.capacityKW)} kW
                        </span>
                      ) : (
                        <ChevronRight
                          size={18}
                          className={cn(isSelected ? 'text-white' : 'text-slate-400')}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Unit Detail Panel */}
            <div className="lg:col-span-7 flex">
              <motion.div
                key={selectedUnit.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="w-full bg-slate-50/70 dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 md:p-10 flex flex-col justify-between gap-8"
              >
                <div className="space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-pln-blue dark:text-cyan-400">
                        {selectedUnit.system} · {selectedUnit.region}
                      </p>
                      <h3 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                        {selectedUnit.name}
                      </h3>
                    </div>
                    <div className="w-12 h-12 rounded-2xl bg-pln-blue/10 dark:bg-cyan-500/10 flex items-center justify-center text-pln-blue dark:text-cyan-400 shrink-0">
                      <Compass size={24} />
                    </div>
                  </div>

                  <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {selectedUnit.summary}
                  </p>

                  {/* Actual Unit Data from Firestore if Matched */}
                  <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Mesin Terdaftar</p>
                      <p className="text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                        {matchedSelectedUnitSummary
                          ? matchedSelectedUnitSummary.machinesCount
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Daya Mampu (DMN)</p>
                      <p className="text-xl font-extrabold font-mono tabular-nums text-pln-blue dark:text-cyan-400 mt-1">
                        {matchedSelectedUnitSummary
                          ? `${new Intl.NumberFormat('id-ID').format(matchedSelectedUnitSummary.capacityKW)} kW`
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Beban Puncak</p>
                      <p className="text-xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                        {matchedSelectedUnitSummary
                          ? `${new Intl.NumberFormat('id-ID').format(matchedSelectedUnitSummary.peakLoadKW)} kW`
                          : '—'}
                      </p>
                    </div>
                  </div>

                  {!matchedSelectedUnitSummary && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Data teknis mesin untuk {selectedUnit.shortName} belum ditemukan dalam ringkasan tersinkronisasi. Kelola melalui menu Data Pembangkit setelah masuk.
                    </p>
                  )}

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Fokus Operasional & Pengelolaan Data
                    </h4>
                    <ul className="space-y-2.5">
                      {selectedUnit.focusAreas.map((focus) => (
                        <li
                          key={focus}
                          className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                        >
                          <Zap size={15} className="text-pln-blue dark:text-cyan-400 mt-0.5 shrink-0" />
                          <span>{focus}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {selectedUnit.mapShareUrl && selectedUnit.mapSearchQueries && (
                    <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <MapPin size={14} className="text-pln-blue dark:text-cyan-400" />
                          Lokasi Google Maps · {selectedUnit.name}
                        </h4>
                        <a
                          href={selectedUnit.mapShareUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-pln-blue dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                        >
                          Tautan Resmi Google Maps
                          <ExternalLink size={12} />
                        </a>
                      </div>
                      <UnitLocationMap
                        unitName={selectedUnit.name}
                        region={selectedUnit.region}
                        mapShareUrl={selectedUnit.mapShareUrl}
                        searchQueries={selectedUnit.mapSearchQueries}
                        addressHint={matchedSelectedUnitSummary?.address}
                        fallbackCoordinates={selectedUnit.fallbackCoordinates}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedUnit.role}
                  </span>
                  <button
                    type="button"
                    onClick={onStart}
                    className="px-5 py-2.5 bg-slate-900 dark:bg-pln-blue text-white rounded-xl text-xs font-bold hover:bg-pln-blue dark:hover:bg-pln-dark transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    Kelola di Dashboard
                    <ArrowRight size={14} />
                  </button>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Corporate Social Responsibility (CSR / TJSL) Gallery */}
      <CsrGallerySection
        onOpenFullGallery={(slug) => {
          if (onOpenCsrGallery) {
            onOpenCsrGallery(slug);
          } else {
            const url = new URL(window.location.href);
            url.searchParams.set('csr', slug || 'gallery');
            window.location.href = url.toString();
          }
        }}
      />

      {/* Public Showcase: Knowledge Sharing Forum, Community Of Practice & Inovasi */}
      <section
        id="knowledge"
        className="py-24 px-6 bg-slate-50/70 dark:bg-slate-900/30 border-y border-slate-200/70 dark:border-slate-800/80"
      >
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-pln-blue dark:text-cyan-400">
                Publikasi Pengetahuan &amp; Inovasi
              </p>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                Knowledge Sharing, Community Of Practice &amp; Inovasi UP Kapuas
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Menampilkan pelaksanaan Knowledge Sharing Forum, Community Of Practice, serta karya inovasi pegawai PLN Nusantara Power UP Kapuas secara terbuka. Untuk mengakses Data SOP, Data Regulasi, dan Peraturan Direksi, silakan login sebagai pegawai terdaftar.
              </p>
            </div>
          </div>

          {/* 1. Knowledge Sharing Forum */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-pln-blue/10 dark:bg-cyan-500/10 text-pln-blue dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <BookOpen size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Pelaksanaan Knowledge Sharing Forum
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {filteredKsf.length} kegiatan sharing session tercatat
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
                {(['Semua', 'Online', 'Offline'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setKsfMethodFilter(method)}
                    className={cn(
                      'px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                      ksfMethodFilter === method
                        ? 'bg-pln-blue text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    )}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {publicKnowledgeLoading ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 size={18} className="animate-spin text-pln-blue dark:text-cyan-400" />
                <span>Memuat pelaksanaan Knowledge Sharing Forum...</span>
              </div>
            ) : filteredKsf.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Belum ada pelaksanaan Knowledge Sharing Forum pada filter ini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Data yang ditambahkan oleh Administrator pada menu Knowledge Sharing Forum akan otomatis tampil di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredKsf.map((item) => {
                  const speakerName =
                    (item.pemateriEmployeeId &&
                      publicVerifByEmpId[item.pemateriEmployeeId]?.fullName) ||
                    item.namaPemateri;
                  const speakerPhoto = getPublicEmployeePhoto(
                    item.pemateriEmployeeId,
                    item.pemateriPhotoUrl
                  );

                  return (
                    <article
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row gap-5 hover:border-pln-blue dark:hover:border-cyan-400 transition-colors"
                    >
                      {item.flyerUrl && (
                        <button
                          type="button"
                          onClick={() => setActivePublicKsf(item)}
                          aria-label={`Lihat flyer ${item.judulMateri}`}
                          className="group relative w-full max-w-[180px] mx-auto sm:mx-0 sm:w-36 lg:w-40 aspect-[9/16] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 self-start"
                        >
                          <StoredImage
                            src={item.flyerUrl}
                            alt={`Flyer ${item.judulMateri}`}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            fallback={null}
                          />
                        </button>
                      )}

                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-5">
                        <div className="space-y-3.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-bold text-pln-blue dark:text-cyan-400">
                              {item.metodePelaksanaan === 'Online' ? (
                                <Monitor size={13} />
                              ) : (
                                <Globe size={13} />
                              )}
                              {item.metodePelaksanaan}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDate(item.tanggalPelaksanaan)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.lokasiPelaksanaan}</span>
                          </div>

                          <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                            {item.judulMateri}
                          </h4>

                          {/* Pemateri dengan Foto Pegawai */}
                          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                            <div className="w-11 h-11 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 dark:border-cyan-400/30 flex items-center justify-center shrink-0">
                              <StoredImage
                                src={speakerPhoto}
                                alt={`Foto Pemateri ${speakerName}`}
                                className="w-full h-full object-cover"
                                fallback={
                                  <span className="text-xs font-extrabold text-pln-blue dark:text-cyan-400">
                                    {getInitials(speakerName)}
                                  </span>
                                }
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                Pemateri
                              </p>
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {speakerName}
                              </p>
                              {(item.pemateriUnit || item.pemateriNip) && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {[item.pemateriNip ? `NIP ${item.pemateriNip}` : null, item.pemateriUnit]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                          {item.evidenceUrl ? (
                            <StoredFileLink
                              url={item.evidenceUrl}
                              fileName={item.evidenceFileName || 'Evidence KSF'}
                              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5"
                            >
                              <FileText size={13} />
                              <span>Lihat Evidence</span>
                            </StoredFileLink>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              Evidence tidak dilampirkan
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => setActivePublicKsf(item)}
                            className="text-xs font-bold text-pln-blue dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            Detail Pelaksanaan
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Inovasi */}
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Lightbulb size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Pelaksanaan &amp; Karya Inovasi Pegawai
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {filteredInnovations.length} karya inovasi ditampilkan
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-w-full">
                {['Semua', ...INNOVATION_CATEGORIES].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setInnovationCatFilter(cat)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                      innovationCatFilter === cat
                        ? 'bg-pln-blue text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {publicKnowledgeLoading ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 size={18} className="animate-spin text-pln-blue dark:text-cyan-400" />
                <span>Memuat daftar inovasi...</span>
              </div>
            ) : filteredInnovations.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Belum ada data inovasi pada kategori ini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Inovasi yang diinput melalui menu Inovasi di dashboard akan tampil di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredInnovations.map((item) => {
                  const innovatorEntries = [
                    {
                      idx: 1,
                      name: item.inovator1?.trim() || '',
                      photoUrl: getPublicInnovatorPhoto(
                        item,
                        0,
                        item.inovator1PhotoUrl,
                        item.inovator1
                      ),
                    },
                    {
                      idx: 2,
                      name: item.inovator2?.trim() || '',
                      photoUrl: getPublicInnovatorPhoto(
                        item,
                        1,
                        item.inovator2PhotoUrl,
                        item.inovator2
                      ),
                    },
                    {
                      idx: 3,
                      name: item.inovator3?.trim() || '',
                      photoUrl: getPublicInnovatorPhoto(
                        item,
                        2,
                        item.inovator3PhotoUrl,
                        item.inovator3
                      ),
                    },
                  ].filter((entry) => Boolean(entry.name));

                  return (
                    <article
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 hover:border-pln-blue dark:hover:border-cyan-400 transition-colors"
                    >
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-pln-blue dark:text-cyan-400">
                            {item.kategoriInovasi}
                          </span>
                          {item.tanggalPelaksanaan && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatDate(item.tanggalPelaksanaan)}</span>
                            </>
                          )}
                        </div>

                        <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                          {item.judulInovasi}
                        </h4>

                        {/* Tim Inovator & Foto Inovator */}
                        <div className="space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Tim Inovator
                          </p>
                          <div className="flex flex-wrap items-center gap-2.5">
                            {innovatorEntries.length > 0 ? (
                              innovatorEntries.map((inv) => (
                                <div
                                  key={inv.idx}
                                  className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80"
                                >
                                  <div className="w-9 h-9 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 dark:border-cyan-400/30 flex items-center justify-center shrink-0">
                                    <StoredImage
                                      src={inv.photoUrl}
                                      alt={`Foto ${inv.name}`}
                                      className="w-full h-full object-cover"
                                      fallback={
                                        <span className="text-[11px] font-extrabold text-pln-blue dark:text-cyan-400">
                                          {getInitials(inv.name)}
                                        </span>
                                      }
                                    />
                                  </div>
                                  <div className="min-w-0 leading-tight">
                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[160px]">
                                      {inv.name}
                                    </p>
                                    <p className="text-[10px] font-semibold text-slate-400">
                                      {inv.idx === 1 ? 'Ketua Tim' : `Inovator ${inv.idx}`}
                                    </p>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <span className="text-sm text-slate-500">—</span>
                            )}
                          </div>
                        </div>

                        {item.ringkasan && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                            {item.ringkasan}
                          </p>
                        )}
                      </div>

                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        {item.evidenceUrl ? (
                          <StoredFileLink
                            url={item.evidenceUrl}
                            fileName={item.evidenceFileName || 'Dokumen Inovasi'}
                            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5"
                          >
                            <FileText size={13} />
                            <span>Lihat Dokumen</span>
                          </StoredFileLink>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Karya Inovasi UP Kapuas
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setActivePublicInnovation(item)}
                          className="text-xs font-bold text-pln-blue dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          Detail Inovasi
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Community Of Practice (CoP) */}
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-pln-cyan/15 text-pln-blue dark:text-cyan-400 flex items-center justify-center shrink-0">
                  <Users size={20} />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Pelaksanaan Community Of Practice (CoP)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {filteredCop.length} diskusi komunitas praktisi ditampilkan
                  </p>
                </div>
              </div>

              {copBidangFilters.length > 1 && (
                <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto max-w-full">
                  {copBidangFilters.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setCopBidangFilter(b)}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                        copBidangFilter === b
                          ? 'bg-pln-blue text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      )}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {publicKnowledgeLoading ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 size={18} className="animate-spin text-pln-blue dark:text-cyan-400" />
                <span>Memuat pelaksanaan Community Of Practice...</span>
              </div>
            ) : filteredCop.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Belum ada kegiatan Community Of Practice pada filter ini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Data yang ditambahkan oleh Administrator pada menu Community Of Practice akan otomatis tampil di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredCop.map((item) => {
                  const leaderName =
                    (item.leaderEmployeeId &&
                      publicVerifByEmpId[item.leaderEmployeeId]?.fullName) ||
                    item.namaLeader;
                  const leaderPhoto = getPublicEmployeePhoto(
                    item.leaderEmployeeId,
                    item.leaderPhotoUrl
                  );

                  return (
                    <article
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 hover:border-pln-blue dark:hover:border-cyan-400 transition-colors"
                    >
                      <div className="space-y-3.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-pln-blue dark:text-cyan-400">
                            {item.bidang}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(item.tanggalPelaksanaan)}</span>
                          {item.lokasi && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{item.lokasi}</span>
                            </>
                          )}
                        </div>

                        <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                          {item.judulTopik}
                        </h4>

                        {/* Pegawai / Leader dengan Foto */}
                        <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80">
                          <div className="w-11 h-11 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 dark:border-cyan-400/30 flex items-center justify-center shrink-0">
                            <StoredImage
                              src={leaderPhoto}
                              alt={`Foto ${leaderName}`}
                              className="w-full h-full object-cover"
                              fallback={
                                <span className="text-xs font-extrabold text-pln-blue dark:text-cyan-400">
                                  {getInitials(leaderName)}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Leader / Fasilitator
                            </p>
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {leaderName}
                            </p>
                          </div>
                        </div>

                        {item.ringkasan && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                            {item.ringkasan}
                          </p>
                        )}
                      </div>

                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        {item.evidenceUrl ? (
                          <StoredFileLink
                            url={item.evidenceUrl}
                            fileName={item.evidenceFileName || 'Dokumen CoP'}
                            className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5"
                          >
                            <FileText size={13} />
                            <span>Lihat Dokumen</span>
                          </StoredFileLink>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-500">
                            Community Of Practice UP Kapuas
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setActivePublicCop(item)}
                          className="text-xs font-bold text-pln-blue dark:text-cyan-400 hover:underline inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          Detail CoP
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4. Restricted Internal Modules Notice */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-3xl">
              <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-pln-blue dark:text-cyan-400 flex items-center justify-center shrink-0 mt-0.5">
                <Lock size={20} />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Data SOP, Data Regulasi &amp; Peraturan Direksi
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Dokumen tata kelola internal berikut bersifat terbatas untuk pegawai PLN Nusantara Power UP Kapuas yang telah terdaftar. Silakan masuk portal untuk melihat seluruh data secara lengkap.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onStart}
              className="px-6 py-3 bg-pln-blue text-white rounded-xl text-xs font-bold hover:bg-pln-dark transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Lock size={14} />
              Login Pegawai Terdaftar
            </button>
          </div>
        </div>
      </section>

      {/* Berita, Pengumuman & Agenda Kegiatan TJSL Section */}
      <section id="informasi" className="py-24 px-6">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-pln-blue dark:text-cyan-400">
                Publikasi &amp; TJSL UP Kapuas
              </p>
              <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                Berita, Pengumuman &amp; Agenda Kegiatan TJSL
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit overflow-x-auto max-w-full">
              {(['Semua', ...PUBLIC_PUBLICATION_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPublicationFilter(cat)}
                  className={cn(
                    'px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0',
                    publicationFilter === cat
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Editorial Visual Feature */}
            <div className="lg:col-span-5 flex">
              <div className="relative w-full min-h-[300px] rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
                {!commandImgFailed ? (
                  <img
                    src={COMMAND_IMAGE}
                    alt="Ruang Kendali Operasi Energi Terpadu UP Kapuas"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={() => setCommandImgFailed(true)}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-900 to-pln-dark text-white text-center space-y-2">
                    <Layers size={36} className="text-pln-cyan" />
                    <p className="text-base font-bold">Pusat Informasi UP Kapuas</p>
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent text-white space-y-1.5">
                  <p className="text-xs font-semibold text-pln-yellow">
                    Ekosistem Digital PLN Nusantara Power
                  </p>
                  <p className="text-lg font-bold leading-snug">
                    Berita Korporat, Pengumuman Resmi &amp; Agenda Kegiatan TJSL UP Kapuas.
                  </p>
                </div>
              </div>
            </div>

            {/* Dynamic Publications List */}
            <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 flex flex-col justify-center">
              {publicationsLoading ? (
                <div className="py-12 flex items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                  <Loader2 size={18} className="animate-spin text-pln-blue dark:text-cyan-400" />
                  <span>Memuat berita, pengumuman, dan agenda TJSL...</span>
                </div>
              ) : filteredPublications.length === 0 ? (
                <div className="py-12 text-center space-y-2 px-4">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Belum ada {publicationFilter === 'Semua' ? 'Berita, Pengumuman, atau Agenda TJSL' : publicationFilter} yang diterbitkan
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Administrator dapat menambahkan Berita, Pengumuman, dan Agenda Kegiatan TJSL melalui menu sidebar portal SIMAP.
                  </p>
                </div>
              ) : (
                filteredPublications.map((item) => (
                  <div
                    key={item.id}
                    className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-0 flex-1">
                      {item.imageUrl && (
                        <div className="w-20 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shrink-0 hidden sm:block">
                          <StoredImage
                            src={item.imageUrl}
                            alt={item.judul}
                            className="w-full h-full object-cover"
                            fallback={null}
                          />
                        </div>
                      )}
                      <div className="space-y-1.5 min-w-0 max-w-xl">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-bold text-pln-blue dark:text-cyan-400">
                            {item.kategori}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(item.tanggalKegiatan)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.lokasi}</span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                          {item.judul}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {item.ringkasan}
                        </p>
                        {item.attachmentUrl && (
                          <div className="pt-1">
                            <StoredFileLink
                              url={item.attachmentUrl}
                              fileName={item.attachmentFileName || 'Lampiran'}
                              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1.5"
                            >
                              <FileText size={13} />
                              <span>{item.attachmentFileName || 'Lihat Lampiran'}</span>
                            </StoredFileLink>
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActivePublication(item)}
                      className="self-start sm:self-center px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-pln-blue dark:hover:border-cyan-400 hover:text-pln-blue dark:hover:text-cyan-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      Selengkapnya
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Social Media Integration Hub Section */}
      <SocialMediaHubSection
        accounts={socialAccounts}
        posts={socialPosts}
        loading={socialLoading}
        publicFeedCachedAt={publicFeedCachedAt}
        onRefreshPublicFeed={refreshPublicFeedCache}
      />

      {/* Conversion Banner */}
      <section className="py-20 px-6">
        <div className="max-w-7xl mx-auto rounded-3xl bg-gradient-to-br from-pln-dark via-pln-blue to-sky-600 text-white p-8 sm:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8 relative overflow-hidden">
          <div className="space-y-3 max-w-2xl relative z-10">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-pln-yellow">
              Akses Portal SIMAP UP Kapuas
            </p>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Kelola Data Pegawai, Unit Pembangkit, dan Sertifikasi dalam Satu Akses.
            </h2>
            <p className="text-sm sm:text-base text-blue-100 leading-relaxed">
              Masuk menggunakan akun korporat Admin, Viewer, atau Portal Pegawai Mandiri untuk mengakses seluruh fitur operasional SIMAP.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 relative z-10 shrink-0">
            <button
              type="button"
              onClick={onStart}
              className="px-7 py-4 bg-white text-pln-dark rounded-xl text-sm font-bold hover:bg-pln-yellow hover:text-slate-900 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              Masuk ke Dashboard
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-300 pt-16 pb-10 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-6 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-slate-800/80">
            {/* Brand & Identity */}
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                <SimapLogo tone="dark" className="h-11" />
                <PlnNpLogo theme="dark" className="h-7 w-auto" />
              </div>
              <div className="space-y-2 text-sm text-slate-400">
                <p className="font-semibold text-white">
                  PT PLN Nusantara Power — Unit Pembangkitan Kapuas
                </p>
                <p className="leading-relaxed text-xs">
                  Digital Command Center pengelolaan unit layanan pembangkit, aset mesin, serta kompetensi pegawai wilayah Kalimantan Barat.
                </p>
              </div>
              <div className="space-y-2 text-xs">
                <a
                  href="tel:+62318283180"
                  className="flex items-center gap-2.5 text-slate-400 hover:text-white transition-colors"
                >
                  <Phone size={14} className="text-pln-cyan" />
                  <span>+62 31 8283180</span>
                </a>
                <a
                  href="mailto:info@plnnusantarapower.co.id"
                  className="flex items-center gap-2.5 text-slate-400 hover:text-white transition-colors"
                >
                  <Mail size={14} className="text-pln-cyan" />
                  <span>info@plnnusantarapower.co.id</span>
                </a>
              </div>
            </div>

            {/* Kantor Korporat */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Kantor Korporat
              </h3>
              <div className="space-y-3 text-xs text-slate-400 leading-relaxed">
                <div>
                  <p className="font-semibold text-slate-200">Head Office</p>
                  <p>Jl. Ketintang Baru No. 11, Surabaya, Indonesia</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-200">Strategic Office</p>
                  <p>18 Office Park, Jl. TB Simatupang No. 18, Jakarta Selatan</p>
                </div>
              </div>
            </div>

            {/* Navigasi Command Center */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Navigasi SIMAP
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-400">
                {[
                  { label: 'Quick Access Layanan', target: '#quick-access' },
                  { label: 'Infografis Data Aktual', target: '#infografis' },
                  { label: 'Peta Pembangkit Kalbar', target: '#peta-pembangkit' },
                  { label: 'Profil Unit UP Kapuas', target: '#unit-layanan' },
                  { label: 'Knowledge Sharing & Inovasi', target: '#knowledge' },
                  { label: 'Berita & Agenda', target: '#informasi' },
                  { label: 'Social Media Hub', target: '#social-hub' },
                ].map((link) => (
                  <li key={link.target}>
                    <a
                      href={link.target}
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection(link.target);
                      }}
                      className="hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Unit Layanan & Sosial */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Cakupan Unit Layanan
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                ULPLTD Sei Raya · ULPLTG/D Siantan · ULPLTD Ketapang · ULPLTD Sanggau & Sintang
              </p>
              <div className="pt-2">
                <p className="text-xs font-bold text-white mb-3">Kanal Resmi</p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {socialAccounts.map((acc) => (
                    <a
                      key={acc.accountId}
                      href={sanitizeExternalHref(acc.accountUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${acc.platform} (${acc.accountName})`}
                      title={`${acc.platform} — ${acc.accountName}`}
                      className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 hover:bg-pln-blue hover:text-white hover:border-pln-blue transition-colors"
                    >
                      <SocialPlatformIcon platform={acc.platform} size={15} />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <span>Dikelola oleh PT PLN Nusantara Power Unit Pembangkitan Kapuas</span>
            <span>© 2026 PT PLN Nusantara Power UP Kapuas. Hak Cipta Dilindungi.</span>
          </div>
        </div>
      </footer>

      {/* Global Search Modal (Ctrl + K) */}
      <AnimatePresence>
        {searchOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 pt-20 sm:pt-24">
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
                <Search size={18} className="text-pln-blue dark:text-cyan-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari unit layanan, Knowledge Sharing Forum, inovasi, berita, atau ID pegawai..."
                  className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Tutup pencarian"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5">
                {searchQuery.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = searchQuery.trim();
                      setSearchOpen(false);
                      if (onVerifyEmployee) {
                        onVerifyEmployee(targetId);
                      }
                    }}
                    className="w-full p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-900/60 flex items-center justify-between gap-3 text-left hover:border-pln-blue transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <QrCode size={18} className="text-pln-blue dark:text-cyan-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          Verifikasi ID Pegawai: &ldquo;{searchQuery.trim()}&rdquo;
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Buka halaman verifikasi identitas publik SIMAP
                        </p>
                      </div>
                    </div>
                    <ExternalLink size={15} className="text-pln-blue dark:text-cyan-400 shrink-0" />
                  </button>
                )}

                {searchResults.units.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Unit Layanan UP Kapuas
                    </p>
                    <div className="space-y-1">
                      {searchResults.units.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setSelectedUnitId(u.id);
                            scrollToSection('#unit-layanan');
                          }}
                          className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                              {u.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {u.region} · {u.system}
                            </p>
                          </div>
                          <ChevronRight size={15} className="text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {searchResults.ksf.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Knowledge Sharing Forum
                    </p>
                    <div className="space-y-1">
                      {searchResults.ksf.map((k) => {
                        const spkName =
                          (k.pemateriEmployeeId &&
                            publicVerifByEmpId[k.pemateriEmployeeId]?.fullName) ||
                          k.namaPemateri;
                        const spkPhoto = getPublicEmployeePhoto(
                          k.pemateriEmployeeId,
                          k.pemateriPhotoUrl
                        );
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setActivePublicKsf(k);
                            }}
                            className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                                <StoredImage
                                  src={spkPhoto}
                                  alt={`Foto ${spkName}`}
                                  className="w-full h-full object-cover"
                                  fallback={
                                    <span className="text-[11px] font-extrabold text-pln-blue dark:text-cyan-400">
                                      {getInitials(spkName)}
                                    </span>
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {k.judulMateri}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {spkName} · {k.metodePelaksanaan} · {formatDate(k.tanggalPelaksanaan)}
                                </p>
                              </div>
                            </div>
                            <BookOpen size={15} className="text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchResults.cop.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Community Of Practice
                    </p>
                    <div className="space-y-1">
                      {searchResults.cop.map((c) => {
                        const ldrName =
                          (c.leaderEmployeeId &&
                            publicVerifByEmpId[c.leaderEmployeeId]?.fullName) ||
                          c.namaLeader;
                        const ldrPhoto = getPublicEmployeePhoto(
                          c.leaderEmployeeId,
                          c.leaderPhotoUrl
                        );
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setActivePublicCop(c);
                            }}
                            className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                                <StoredImage
                                  src={ldrPhoto}
                                  alt={`Foto ${ldrName}`}
                                  className="w-full h-full object-cover"
                                  fallback={
                                    <span className="text-[11px] font-extrabold text-pln-blue dark:text-cyan-400">
                                      {getInitials(ldrName)}
                                    </span>
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {c.judulTopik}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {ldrName} · {c.bidang} · {formatDate(c.tanggalPelaksanaan)}
                                </p>
                              </div>
                            </div>
                            <Users size={15} className="text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchResults.innovations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Inovasi Pegawai
                    </p>
                    <div className="space-y-1">
                      {searchResults.innovations.map((inv) => {
                        const leadPhoto = getPublicInnovatorPhoto(
                          inv,
                          0,
                          inv.inovator1PhotoUrl,
                          inv.inovator1
                        );
                        return (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setActivePublicInnovation(inv);
                            }}
                            className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                                <StoredImage
                                  src={leadPhoto}
                                  alt={`Foto ${inv.inovator1}`}
                                  className="w-full h-full object-cover"
                                  fallback={
                                    <span className="text-[11px] font-extrabold text-pln-blue dark:text-cyan-400">
                                      {getInitials(inv.inovator1)}
                                    </span>
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {inv.judulInovasi}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {inv.kategoriInovasi} · {[inv.inovator1, inv.inovator2, inv.inovator3].filter(Boolean).join(', ')}
                                </p>
                              </div>
                            </div>
                            <Lightbulb size={15} className="text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {searchResults.publications.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Berita, Pengumuman &amp; Agenda TJSL
                    </p>
                    <div className="space-y-1">
                      {searchResults.publications.map((pub) => (
                        <button
                          key={pub.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            setActivePublication(pub);
                          }}
                          className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {pub.judul}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {pub.kategori} · {formatDate(pub.tanggalKegiatan)} · {pub.lokasi}
                            </p>
                          </div>
                          <Calendar size={15} className="text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {searchResults.quick.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                      Layanan Aplikasi
                    </p>
                    <div className="space-y-1">
                      {searchResults.quick.map((qItem) => (
                        <button
                          key={qItem.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            qItem.onClick();
                          }}
                          className="w-full p-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 text-left transition-colors"
                        >
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {qItem.title}
                          </p>
                          <span className="text-xs font-semibold text-pln-blue dark:text-cyan-400">
                            {qItem.actionLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {searchResults.units.length === 0 &&
                  searchResults.ksf.length === 0 &&
                  searchResults.cop.length === 0 &&
                  searchResults.innovations.length === 0 &&
                  searchResults.publications.length === 0 &&
                  searchResults.quick.length === 0 && (
                    <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-6">
                      Tidak ada konten yang cocok dengan kata kunci tersebut.
                    </p>
                  )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Public Knowledge Sharing Forum Detail Modal */}
      <AnimatePresence>
        {activePublicKsf && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-pln-blue dark:text-cyan-400">
                      Knowledge Sharing Forum · {activePublicKsf.metodePelaksanaan}
                    </span>{' '}
                    · {formatDate(activePublicKsf.tanggalPelaksanaan)}
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {activePublicKsf.judulMateri}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePublicKsf(null)}
                  aria-label="Tutup detail"
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <div className={cn('grid gap-5', activePublicKsf.flyerUrl ? 'grid-cols-1 sm:grid-cols-12 items-start' : 'grid-cols-1')}>
                {activePublicKsf.flyerUrl && (
                  <div className="sm:col-span-5">
                    <div className="w-full max-w-[240px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-sm">
                      <StoredImage
                        src={activePublicKsf.flyerUrl}
                        alt={`Flyer ${activePublicKsf.judulMateri}`}
                        className="w-full h-full object-cover"
                        fallback={null}
                      />
                    </div>
                  </div>
                )}

                <div className={cn('space-y-4', activePublicKsf.flyerUrl ? 'sm:col-span-7' : '')}>
                  <div className="flex items-center gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                    {(() => {
                      const spkName =
                        (activePublicKsf.pemateriEmployeeId &&
                          publicVerifByEmpId[activePublicKsf.pemateriEmployeeId]?.fullName) ||
                        activePublicKsf.namaPemateri;
                      const spkPhoto = getPublicEmployeePhoto(
                        activePublicKsf.pemateriEmployeeId,
                        activePublicKsf.pemateriPhotoUrl
                      );
                      return (
                        <>
                          <div className="w-14 h-14 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                            <StoredImage
                              src={spkPhoto}
                              alt={`Foto Pemateri ${spkName}`}
                              className="w-full h-full object-cover"
                              fallback={
                                <span className="text-sm font-extrabold text-pln-blue dark:text-cyan-400">
                                  {getInitials(spkName)}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                              Pemateri
                            </p>
                            <p className="text-base font-bold text-slate-900 dark:text-white">
                              {spkName}
                            </p>
                            {(activePublicKsf.pemateriNip || activePublicKsf.pemateriUnit) && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {[activePublicKsf.pemateriNip ? `NIP ${activePublicKsf.pemateriNip}` : null, activePublicKsf.pemateriUnit]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                    <div>
                      <p className="text-slate-400 font-semibold">Lokasi Pelaksanaan</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {activePublicKsf.lokasiPelaksanaan}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-semibold">Tanggal &amp; Metode</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {formatDate(activePublicKsf.tanggalPelaksanaan)} · {activePublicKsf.metodePelaksanaan}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {activePublicKsf.evidenceUrl ? (
                  <StoredFileLink
                    url={activePublicKsf.evidenceUrl}
                    fileName={activePublicKsf.evidenceFileName || 'Evidence KSF'}
                    className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold hover:underline inline-flex items-center gap-1.5"
                  >
                    <FileText size={14} />
                    <span>Buka / Unduh Evidence</span>
                  </StoredFileLink>
                ) : (
                  <span className="text-xs text-slate-400">Tidak ada lampiran evidence</span>
                )}
                <button
                  type="button"
                  onClick={() => setActivePublicKsf(null)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Public Community Of Practice Detail Modal */}
      <AnimatePresence>
        {activePublicCop && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-pln-blue dark:text-cyan-400">
                      Community Of Practice · {activePublicCop.bidang}
                    </span>{' '}
                    · {formatDate(activePublicCop.tanggalPelaksanaan)}
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {activePublicCop.judulTopik}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePublicCop(null)}
                  aria-label="Tutup detail CoP"
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex items-center gap-3.5 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                {(() => {
                  const ldrName =
                    (activePublicCop.leaderEmployeeId &&
                      publicVerifByEmpId[activePublicCop.leaderEmployeeId]?.fullName) ||
                    activePublicCop.namaLeader;
                  const ldrPhoto = getPublicEmployeePhoto(
                    activePublicCop.leaderEmployeeId,
                    activePublicCop.leaderPhotoUrl
                  );
                  return (
                    <>
                      <div className="w-14 h-14 rounded-full overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                        <StoredImage
                          src={ldrPhoto}
                          alt={`Foto ${ldrName}`}
                          className="w-full h-full object-cover"
                          fallback={
                            <span className="text-sm font-extrabold text-pln-blue dark:text-cyan-400">
                              {getInitials(ldrName)}
                            </span>
                          }
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Leader / Fasilitator (Pegawai)
                        </p>
                        <p className="text-base font-bold text-slate-900 dark:text-white">
                          {ldrName}
                        </p>
                        {activePublicCop.lokasi && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Lokasi: {activePublicCop.lokasi}
                          </p>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>

              {activePublicCop.ringkasan && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {activePublicCop.ringkasan}
                </p>
              )}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {activePublicCop.evidenceUrl ? (
                  <StoredFileLink
                    url={activePublicCop.evidenceUrl}
                    fileName={activePublicCop.evidenceFileName || 'Dokumen CoP'}
                    className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold hover:underline inline-flex items-center gap-1.5"
                  >
                    <FileText size={14} />
                    <span>Buka Dokumen CoP</span>
                  </StoredFileLink>
                ) : (
                  <span className="text-xs text-slate-400">Tidak ada dokumen lampiran</span>
                )}
                <button
                  type="button"
                  onClick={() => setActivePublicCop(null)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Public Innovation Detail Modal */}
      <AnimatePresence>
        {activePublicInnovation && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-pln-blue dark:text-cyan-400">
                      Inovasi · {activePublicInnovation.kategoriInovasi}
                    </span>
                    {activePublicInnovation.tanggalPelaksanaan
                      ? ` · ${formatDate(activePublicInnovation.tanggalPelaksanaan)}`
                      : ''}
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {activePublicInnovation.judulInovasi}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePublicInnovation(null)}
                  aria-label="Tutup detail inovasi"
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400">Daftar &amp; Foto Inovator</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      idx: 1,
                      name: activePublicInnovation.inovator1,
                      photoUrl: getPublicInnovatorPhoto(
                        activePublicInnovation,
                        0,
                        activePublicInnovation.inovator1PhotoUrl,
                        activePublicInnovation.inovator1
                      ),
                      role: 'Ketua Tim',
                    },
                    {
                      idx: 2,
                      name: activePublicInnovation.inovator2,
                      photoUrl: getPublicInnovatorPhoto(
                        activePublicInnovation,
                        1,
                        activePublicInnovation.inovator2PhotoUrl,
                        activePublicInnovation.inovator2
                      ),
                      role: 'Anggota',
                    },
                    {
                      idx: 3,
                      name: activePublicInnovation.inovator3,
                      photoUrl: getPublicInnovatorPhoto(
                        activePublicInnovation,
                        2,
                        activePublicInnovation.inovator3PhotoUrl,
                        activePublicInnovation.inovator3
                      ),
                      role: 'Anggota',
                    },
                  ]
                    .filter((inv) => Boolean(inv.name && inv.name.trim()))
                    .map((inv) => (
                      <div
                        key={inv.idx}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80"
                      >
                        <div className="w-11 h-11 rounded-xl overflow-hidden bg-pln-blue/10 dark:bg-cyan-500/15 border border-pln-blue/25 flex items-center justify-center shrink-0">
                          <StoredImage
                            src={inv.photoUrl}
                            alt={`Foto ${inv.name}`}
                            className="w-full h-full object-cover"
                            fallback={
                              <span className="text-xs font-extrabold text-pln-blue dark:text-cyan-400">
                                {getInitials(inv.name)}
                              </span>
                            }
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {inv.name}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-400">
                            Inovator {inv.idx} · {inv.role}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {activePublicInnovation.ringkasan && (
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {activePublicInnovation.ringkasan}
                </p>
              )}

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {activePublicInnovation.evidenceUrl ? (
                  <StoredFileLink
                    url={activePublicInnovation.evidenceUrl}
                    fileName={activePublicInnovation.evidenceFileName || 'Dokumen Inovasi'}
                    className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold hover:underline inline-flex items-center gap-1.5"
                  >
                    <FileText size={14} />
                    <span>Buka Dokumen Inovasi</span>
                  </StoredFileLink>
                ) : (
                  <span className="text-xs text-slate-400">Tidak ada dokumen lampiran</span>
                )}
                <button
                  type="button"
                  onClick={() => setActivePublicInnovation(null)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Public Publication (Berita, Pengumuman, Agenda TJSL) Detail Modal */}
      <AnimatePresence>
        {activePublication && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-bold text-pln-blue dark:text-cyan-400">
                      {activePublication.kategori}
                    </span>{' '}
                    · {formatDate(activePublication.tanggalKegiatan)} · {activePublication.lokasi}
                  </div>
                  <h3 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {activePublication.judul}
                  </h3>
                  {activePublication.penanggungJawab && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Penanggung Jawab: {activePublication.penanggungJawab}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActivePublication(null)}
                  aria-label="Tutup informasi"
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              {activePublication.imageUrl && (
                <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 max-h-72 bg-slate-100 dark:bg-slate-800">
                  <StoredImage
                    src={activePublication.imageUrl}
                    alt={activePublication.judul}
                    className="w-full h-full max-h-72 object-cover"
                    fallback={null}
                  />
                </div>
              )}

              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {activePublication.konten}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                {activePublication.attachmentUrl ? (
                  <StoredFileLink
                    url={activePublication.attachmentUrl}
                    fileName={activePublication.attachmentFileName || 'Lampiran Publikasi'}
                    className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold hover:underline inline-flex items-center gap-1.5"
                  >
                    <FileText size={14} />
                    <span>{activePublication.attachmentFileName || 'Buka Lampiran'}</span>
                  </StoredFileLink>
                ) : (
                  <span className="text-xs text-slate-400">Publikasi Resmi UP Kapuas</span>
                )}
                <button
                  type="button"
                  onClick={() => setActivePublication(null)}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Public ID Verification Lookup Modal */}
      <AnimatePresence>
        {verifyModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Verifikasi ID Pegawai SIMAP
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Masukkan ID dokumen pegawai yang tertera pada QR Code kartu identitas digital untuk memeriksa status keaktifan resmi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyModalOpen(false)}
                  aria-label="Tutup modal verifikasi"
                  className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    ID Dokumen Pegawai
                  </label>
                  <input
                    type="text"
                    required
                    value={verifyInputId}
                    onChange={(e) => setVerifyInputId(e.target.value)}
                    placeholder="Contoh: emp_abc123..."
                    className="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-pln-blue"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setVerifyModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-pln-blue text-white rounded-xl text-xs font-bold hover:bg-pln-dark transition-colors inline-flex items-center gap-2"
                  >
                    <ShieldCheck size={15} />
                    Cek Keaslian ID
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LandingPage;
