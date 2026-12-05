import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Compass,
  ExternalLink,
  FilterX,
  Gauge,
  Layers,
  List,
  MapPin,
  Navigation,
  RotateCcw,
  ShieldCheck,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import { usePowerPlants } from '../../hooks/usePowerPlants';
import {
  getSystemVisualMeta,
  PLANT_TYPE_OPTIONS,
  POWER_SYSTEM_OPTIONS,
  UNIT_LAYANAN_OPTIONS,
} from '../../data/powerPlantNetwork';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  computePlantMetrics,
  computePowerPlantNetworkSummary,
  formatGpsCoords,
  formatKw,
  formatPercentId,
} from '../../lib/powerPlantMetrics';
import { PowerPlantNode } from '../../types';
import PlnNpLogo from '../common/PlnNpLogo';
import KalbarLeafletMap, { KalbarMapHandle } from './KalbarLeafletMap';
import { cn } from '../../lib/utils';

const PowerNetworkMapSection: React.FC = () => {
  const { theme } = useTheme();
  const isDarkTheme = theme === 'dark';
  const mapRef = useRef<KalbarMapHandle | null>(null);

  const { plants, loading } = usePowerPlants('public', true);

  const [systemFilter, setSystemFilter] = useState<string>('Semua');
  const [unitFilter, setUnitFilter] = useState<string>('Semua');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');
  const [chartMode, setChartMode] = useState<'plant' | 'system'>('plant');
  const [sideMode, setSideMode] = useState<'detail' | 'list'>('list');
  const [selectedPlant, setSelectedPlant] = useState<PowerPlantNode | null>(null);
  const [hoveredSystem, setHoveredSystem] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  const systemOptions = useMemo(() => {
    const extras = plants
      .map((p) => p.sistemKelistrikan)
      .filter((s) => s && !POWER_SYSTEM_OPTIONS.includes(s as any));
    return ['Semua', ...POWER_SYSTEM_OPTIONS, ...Array.from(new Set(extras))];
  }, [plants]);

  const unitOptions = useMemo(() => {
    const defaults = [...UNIT_LAYANAN_OPTIONS] as string[];
    const extras = plants
      .map((p) => p.unitLayanan)
      .filter((u) => u && !defaults.includes(u));
    return ['Semua', ...defaults, ...Array.from(new Set(extras))];
  }, [plants]);

  const typeOptions = useMemo(() => {
    const defaults = [...PLANT_TYPE_OPTIONS] as string[];
    const extras = plants
      .map((p) => p.jenisPembangkit)
      .filter((t) => t && !defaults.includes(t));
    return ['Semua', ...defaults, ...Array.from(new Set(extras))];
  }, [plants]);

  const filteredPlants = useMemo(() => {
    return plants.filter((p) => {
      if (systemFilter !== 'Semua' && p.sistemKelistrikan !== systemFilter) return false;
      if (unitFilter !== 'Semua' && p.unitLayanan !== unitFilter) return false;
      if (typeFilter !== 'Semua' && p.jenisPembangkit !== typeFilter) return false;
      return true;
    });
  }, [plants, systemFilter, unitFilter, typeFilter]);

  const hasActiveFilter =
    systemFilter !== 'Semua' || unitFilter !== 'Semua' || typeFilter !== 'Semua';

  const summary = useMemo(
    () => computePowerPlantNetworkSummary(filteredPlants),
    [filteredPlants]
  );

  const activeSelectedPlant = useMemo(() => {
    if (!selectedPlant) return null;
    return (
      filteredPlants.find(
        (p) => (p.plantId || p.id) === (selectedPlant.plantId || selectedPlant.id)
      ) || null
    );
  }, [filteredPlants, selectedPlant]);

  const chartData = useMemo(() => {
    if (chartMode === 'system') {
      return summary.systemSummaries.map((s) => ({
        name: s.sistem.replace(/^Sistem\s+/i, ''),
        fullName: s.sistem,
        dmn: s.dmnKw,
        peak: s.peakLoadKw,
      }));
    }
    return filteredPlants.map((p) => ({
      name: p.namaPembangkit.replace(/^PLT[DG]+\s+/i, ''),
      fullName: p.namaPembangkit,
      dmn: Number(p.dmnKw) || 0,
      peak: Number(p.bebanPuncakKw) || 0,
    }));
  }, [chartMode, filteredPlants, summary.systemSummaries]);

  const handleSelectPlant = (plant: PowerPlantNode | null) => {
    setSelectedPlant(plant);
    if (plant) {
      setSideMode('detail');
    }
  };

  const handlePickFromList = (plant: PowerPlantNode) => {
    handleSelectPlant(plant);
    mapRef.current?.flyToPlant(plant, 15);
  };

  const handleResetFilters = () => {
    setSystemFilter('Semua');
    setUnitFilter('Semua');
    setTypeFilter('Semua');
    setSelectedPlant(null);
    setSideMode('list');
    setTimeout(() => mapRef.current?.fitAll(), 60);
  };

  const handleShowAllPlants = () => {
    setSelectedPlant(null);
    setHoveredSystem(null);
    mapRef.current?.fitAll();
  };

  // Semi-circle gauge geometry
  const gaugePct = Math.min(100, Math.max(0, summary.peakUtilizationPct));
  const gaugeRadius = 64;
  const gaugeCircumference = Math.PI * gaugeRadius;
  const gaugeStrokeOffset = gaugeCircumference * (1 - gaugePct / 100);

  const selectedMetrics = activeSelectedPlant
    ? computePlantMetrics(activeSelectedPlant)
    : null;

  return (
    <section
      id="peta-pembangkit"
      className="py-20 sm:py-24 px-4 sm:px-6 bg-gradient-to-b from-slate-50 via-[#F4F9FD] to-white dark:from-[#071120] dark:via-[#0A172C] dark:to-slate-950 border-y border-slate-200/80 dark:border-slate-800/80 relative overflow-hidden"
    >
      {/* Subtle Digital Network Grid Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 15% 20%, rgba(0,114,188,0.12), transparent 45%), radial-gradient(circle at 85% 75%, rgba(249,212,35,0.09), transparent 40%)',
        }}
      />

      <div className="max-w-7xl mx-auto space-y-8 relative z-10">
        {/* Section Editorial Header */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.4 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"
        >
          <div className="space-y-3 max-w-3xl">
            <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-[0.16em] text-[#0072BC] dark:text-[#72C8F1]">
              <Compass size={15} className="text-[#F9D423] shrink-0" />
              <span>Power Generation Network – PLN Nusantara Power UP Kapuas</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#173B65] dark:text-white leading-tight text-balance">
              PETA VISUAL UNIT PEMBANGKIT PLN NUSANTARA POWER UP KAPUAS
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Visualisasi Persebaran Unit Pembangkit dan Kapasitas Kelistrikan di Kalimantan Barat
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleShowAllPlants}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] dark:hover:border-[#72C8F1] transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <Compass size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
              <span>Tampilkan Semua Pembangkit</span>
            </button>
            <button
              type="button"
              onClick={() => setSideMode((m) => (m === 'list' ? 'detail' : 'list'))}
              className={cn(
                'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 shadow-xs',
                sideMode === 'list'
                  ? 'bg-[#0072BC] text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC]'
              )}
            >
              <List size={14} />
              <span>Daftar Lokasi ({filteredPlants.length})</span>
            </button>
          </div>
        </motion.div>

        {/* Top Capacity Summary Dashboard */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="space-y-5"
        >
          {/* 6 KPI Metric Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5 sm:gap-4">
            {[
              {
                label: 'Total Lokasi Pembangkit',
                value: `${summary.totalLocations}`,
                unit: 'Lokasi',
                sub: 'Unit pembangkit terpetakan',
                bar: 'bg-[#0072BC]',
                icon: MapPin,
                iconCls: 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]',
              },
              {
                label: 'Total Sistem Kelistrikan',
                value: `${summary.totalSystems}`,
                unit: 'Sistem',
                sub: 'Khatulistiwa · Ketapang · Putussibau',
                bar: 'bg-[#72C8F1]',
                icon: Layers,
                iconCls: 'bg-[#EAF6FC] dark:bg-[#72C8F1]/15 text-[#0072BC] dark:text-[#72C8F1]',
              },
              {
                label: 'Total DMN',
                value: new Intl.NumberFormat('id-ID').format(Math.round(summary.totalDmnKw)),
                unit: 'KW',
                sub: 'Daya Mampu Netto terpasang',
                bar: 'bg-[#173B65]',
                icon: Zap,
                iconCls: 'bg-slate-100 dark:bg-slate-800 text-[#173B65] dark:text-slate-200',
              },
              {
                label: 'Total Beban Puncak',
                value: new Intl.NumberFormat('id-ID').format(Math.round(summary.totalPeakLoadKw)),
                unit: 'KW',
                sub: 'Realisasi beban puncak sistem',
                bar: 'bg-[#F9D423]',
                icon: Activity,
                iconCls: 'bg-amber-50 dark:bg-[#F9D423]/15 text-amber-700 dark:text-[#F9D423]',
              },
              {
                label: 'Kapasitas Tidak Terpakai',
                value: new Intl.NumberFormat('id-ID').format(Math.round(summary.unusedCapacityKw)),
                unit: 'KW',
                sub: 'Selisih DMN - Beban Puncak',
                bar: 'bg-emerald-500',
                icon: ShieldCheck,
                iconCls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
              },
              {
                label: 'Persentase Beban Puncak',
                value: formatPercentId(summary.peakUtilizationPct, 1),
                unit: 'Rasio',
                sub: 'Beban Puncak / Total DMN',
                bar: 'bg-[#0072BC]',
                icon: Gauge,
                iconCls: 'bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1]',
              },
            ].map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-4 relative overflow-hidden shadow-xs"
                >
                  <div className={cn('absolute top-0 inset-x-0 h-1', kpi.bar)} />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                        {kpi.label}
                      </p>
                      <div className="flex items-baseline gap-1">
                        <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-[#173B65] dark:text-white tracking-tight">
                          {kpi.value}
                        </span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          {kpi.unit}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {kpi.sub}
                      </p>
                    </div>
                    <div
                      className={cn(
                        'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                        kpi.iconCls
                      )}
                    >
                      <Icon size={16} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gauge + System Progress + DMN vs Peak Load Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Capacity Gauge & System Breakdown */}
            <div className="lg:col-span-5 bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-5 flex flex-col justify-between gap-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                    Rasio Pemanfaatan Kapasitas DMN
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Perbandingan beban puncak terhadap total DMN aktif
                  </p>
                </div>
                <span className="text-xs font-mono font-extrabold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
                  {formatPercentId(summary.peakUtilizationPct, 1)}
                </span>
              </div>

              {/* Semi-Circle SVG Capacity Gauge */}
              <div className="flex flex-col sm:flex-row items-center gap-5 bg-[#F4F8FB] dark:bg-slate-900/70 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800">
                <div className="relative w-36 h-22 shrink-0 flex items-end justify-center">
                  <svg viewBox="0 0 160 92" className="w-full h-full overflow-visible">
                    <path
                      d="M 16 80 A 64 64 0 0 1 144 80"
                      fill="none"
                      stroke={isDarkTheme ? '#1E293B' : '#CBD5E1'}
                      strokeWidth="12"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 16 80 A 64 64 0 0 1 144 80"
                      fill="none"
                      stroke="url(#simapGaugeGrad)"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCircumference}
                      strokeDashoffset={gaugeStrokeOffset}
                      className="transition-all duration-700"
                    />
                    <defs>
                      <linearGradient id="simapGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#0072BC" />
                        <stop offset="65%" stopColor="#72C8F1" />
                        <stop offset="100%" stopColor="#F9D423" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="absolute bottom-1 text-center">
                    <p className="text-xl font-extrabold font-mono tabular-nums text-[#173B65] dark:text-white leading-none">
                      {formatPercentId(summary.peakUtilizationPct, 1)}
                    </p>
                    <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                      Terpakai
                    </p>
                  </div>
                </div>

                <div className="flex-1 w-full space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Total DMN</span>
                    <span className="font-mono font-bold tabular-nums text-[#173B65] dark:text-white">
                      {formatKw(summary.totalDmnKw)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Beban Puncak</span>
                    <span className="font-mono font-bold tabular-nums text-[#0072BC] dark:text-[#72C8F1]">
                      {formatKw(summary.totalPeakLoadKw)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Kapasitas Tidak Terpakai</span>
                    <span className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatKw(summary.unusedCapacityKw)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0072BC] via-[#72C8F1] to-[#F9D423] transition-all duration-500"
                      style={{ width: `${gaugePct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Progress Breakdown Per Sistem */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Kapasitas per Sistem Kelistrikan (Arahkan / Klik untuk Fokus)
                </p>
                {summary.systemSummaries.map((sys) => {
                  const meta = getSystemVisualMeta(sys.sistem);
                  const pct = Math.min(100, Math.max(0, sys.utilizationPct));
                  const isActiveSys = systemFilter === sys.sistem;
                  return (
                    <button
                      key={sys.sistem}
                      type="button"
                      onMouseEnter={() => setHoveredSystem(sys.sistem)}
                      onMouseLeave={() => setHoveredSystem(null)}
                      onClick={() => {
                        setSystemFilter(isActiveSys ? 'Semua' : sys.sistem);
                        setSelectedPlant(null);
                      }}
                      className={cn(
                        'w-full text-left p-2.5 rounded-xl border transition-all',
                        isActiveSys
                          ? 'bg-[#EAF6FC]/80 dark:bg-[#0072BC]/20 border-[#0072BC] dark:border-[#72C8F1]'
                          : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800 hover:border-[#72C8F1]'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="inline-flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: meta.strokeColor }}
                          />
                          {sys.sistem} ({sys.count})
                        </span>
                        <span className="font-mono text-[11px] font-bold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                          {formatKw(sys.peakLoadKw)} / {formatKw(sys.dmnKw)} (
                          {formatPercentId(sys.utilizationPct, 1)})
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: meta.strokeColor,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DMN vs Peak Load Comparison Chart */}
            <div className="lg:col-span-7 bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-5 flex flex-col justify-between gap-4 shadow-xs min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                    Perbandingan DMN vs Beban Puncak
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Kapasitas Daya Mampu Netto dibandingkan beban puncak aktual (KW)
                  </p>
                </div>

                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {[
                    { id: 'plant' as const, label: 'Per Pembangkit' },
                    { id: 'system' as const, label: 'Per Sistem' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setChartMode(opt.id)}
                      className={cn(
                        'px-3 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0',
                        chartMode === opt.id
                          ? 'bg-[#0072BC] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0072BC]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={isDarkTheme ? '#1E293B' : '#E2E8F0'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{
                        fill: isDarkTheme ? '#94A3B8' : '#475569',
                        fontSize: 10.5,
                        fontWeight: 600,
                      }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={chartMode === 'plant' && chartData.length > 5 ? -18 : 0}
                      textAnchor={
                        chartMode === 'plant' && chartData.length > 5 ? 'end' : 'middle'
                      }
                      height={chartMode === 'plant' && chartData.length > 5 ? 48 : 30}
                    />
                    <YAxis
                      tick={{
                        fill: isDarkTheme ? '#94A3B8' : '#64748B',
                        fontSize: 10.5,
                      }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        v >= 1000 ? `${Math.round(v / 1000)}rb` : `${v}`
                      }
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0]?.payload;
                        return (
                          <div className="rounded-xl bg-slate-950/95 border border-[#72C8F1]/40 px-3.5 py-2.5 text-white shadow-xl text-xs space-y-1">
                            <p className="font-extrabold text-[#72C8F1]">{row.fullName}</p>
                            <p className="font-mono tabular-nums">
                              DMN: <span className="font-bold">{formatKw(row.dmn)}</span>
                            </p>
                            <p className="font-mono tabular-nums text-[#F9D423]">
                              Beban Puncak:{' '}
                              <span className="font-bold">{formatKw(row.peak)}</span>
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="dmn"
                      name="DMN (KW)"
                      fill="#0072BC"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="peak"
                      name="Beban Puncak (KW)"
                      fill="#F9D423"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="w-3 h-3 rounded-xs bg-[#0072BC]" />
                    Daya Mampu Netto (DMN)
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="w-3 h-3 rounded-xs bg-[#F9D423]" />
                    Beban Puncak
                  </span>
                </div>
                <span className="font-medium">
                  {loading
                    ? 'Memuat sinkronisasi database...'
                    : `Menampilkan ${filteredPlants.length} dari ${plants.length} unit pembangkit`}
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Interactive Filter Toolbar */}
        <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-4 shadow-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            {/* Filter: Sistem Kelistrikan */}
            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="filter-sistem-kelistrikan"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
              >
                Sistem Kelistrikan
              </label>
              <select
                id="filter-sistem-kelistrikan"
                value={systemFilter}
                onChange={(e) => {
                  setSystemFilter(e.target.value);
                  setSelectedPlant(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {systemOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'Semua' ? 'Semua Sistem Kelistrikan' : opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter: Unit Layanan */}
            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="filter-unit-layanan"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block"
              >
                Unit Layanan
              </label>
              <select
                id="filter-unit-layanan"
                value={unitFilter}
                onChange={(e) => {
                  setUnitFilter(e.target.value);
                  setSelectedPlant(null);
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
              >
                {unitOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'Semua' ? 'Semua Unit Layanan' : opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter: Jenis Pembangkit + Reset */}
            <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="space-y-1.5 flex-1 min-w-[160px]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  Jenis Pembangkit
                </span>
                <div className="inline-flex w-full p-1 rounded-xl bg-[#F4F8FB] dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {typeOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setTypeFilter(opt);
                        setSelectedPlant(null);
                      }}
                      className={cn(
                        'flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap',
                        typeFilter === opt
                          ? 'bg-[#0072BC] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#0072BC]'
                      )}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 mt-auto"
                >
                  <RotateCcw size={13} />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Interactive Map & Detail / Directory Split Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Map Container (8 columns on desktop) */}
          <div className="lg:col-span-8 flex flex-col gap-3 min-w-0">
            {mapError ? (
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-[#0E1A2E] p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle size={22} className="text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[#173B65] dark:text-white">
                      Tampilan Alternatif Data Pembangkit
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Komponen peta interaktif tidak dapat dimuat pada peramban ini ({mapError}). Seluruh data lokasi tetap dapat diakses melalui daftar di bawah.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3 font-bold">Pembangkit</th>
                        <th className="py-2 px-3 font-bold">Sistem</th>
                        <th className="py-2 px-3 font-bold">Unit Layanan</th>
                        <th className="py-2 px-3 font-bold text-right">DMN</th>
                        <th className="py-2 px-3 font-bold text-right">Beban Puncak</th>
                        <th className="py-2 pl-3 font-bold text-right">Maps</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredPlants.map((p) => (
                        <tr key={p.plantId || p.id}>
                          <td className="py-2.5 pr-3 font-bold text-[#173B65] dark:text-white">
                            {p.namaPembangkit} ({p.jenisPembangkit})
                          </td>
                          <td className="py-2.5 px-3">{p.sistemKelistrikan}</td>
                          <td className="py-2.5 px-3">{p.unitLayanan}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatKw(p.dmnKw)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatKw(p.bebanPuncakKw)}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <a
                              href={buildGoogleMapsSearchUrl(p.latitude, p.longitude)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0072BC] dark:text-[#72C8F1] font-bold hover:underline"
                            >
                              Buka
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : filteredPlants.length === 0 ? (
              <div className="h-[430px] sm:h-[520px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1A2E] flex flex-col items-center justify-center p-8 text-center space-y-3">
                <FilterX size={34} className="text-slate-400" />
                <p className="text-sm font-bold text-[#173B65] dark:text-white">
                  Tidak ada pembangkit sesuai filter yang dipilih
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Ubah kombinasi filter Sistem Kelistrikan, Unit Layanan, atau Jenis Pembangkit untuk menampilkan titik pada peta.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-4 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <KalbarLeafletMap
                ref={mapRef}
                plants={filteredPlants}
                selectedPlant={activeSelectedPlant}
                onSelectPlant={handleSelectPlant}
                hoveredSystem={hoveredSystem}
                onHoverSystem={setHoveredSystem}
                isDarkTheme={isDarkTheme}
                onMapError={(msg) => setMapError(msg)}
              />
            )}

            {/* Legend & System Grouping Notice */}
            <div className="bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-4 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100">
                    <span className="w-6 h-6 rounded-full bg-[#0072BC] text-white flex items-center justify-center border border-white shadow-xs">
                      <Zap size={12} />
                    </span>
                    PLTD (Diesel)
                  </span>
                  <span className="inline-flex items-center gap-2 font-bold text-[#173B65] dark:text-slate-100">
                    <span className="w-6 h-6 rounded-lg bg-[#173B65] text-[#F9D423] flex items-center justify-center border border-white shadow-xs">
                      <Gauge size={12} />
                    </span>
                    PLTG (Gas)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  {POWER_SYSTEM_OPTIONS.map((sysName) => {
                    const meta = getSystemVisualMeta(sysName);
                    return (
                      <span
                        key={sysName}
                        className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
                      >
                        <span
                          className="w-4 h-0.5 rounded-full inline-block"
                          style={{
                            borderTop: `2.5px dashed ${meta.strokeColor}`,
                          }}
                        />
                        {sysName}
                      </span>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-2.5">
                <span className="font-bold text-[#173B65] dark:text-slate-200">
                  Keterangan Garis Koneksi:
                </span>{' '}
                Garis penghubung antar titik pada peta merupakan pengelompokan visual sistem kelistrikan (Sistem Khatulistiwa, Sistem Ketapang, dan Sistem Putussibau), bukan jalur fisik jaringan transmisi tenaga listrik.
              </p>
            </div>
          </div>

          {/* Right Panel: Selected Plant Detail Card OR Clickable Plant Directory */}
          <div className="lg:col-span-4 bg-white dark:bg-[#0E1A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden min-w-0 h-auto lg:h-[626px]">
            {/* Panel Mode Switcher Header */}
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-[#F8FBFD] dark:bg-[#11223B]/60 flex items-center justify-between gap-2">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setSideMode('detail')}
                  className={cn(
                    'px-3 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap',
                    sideMode === 'detail'
                      ? 'bg-[#0072BC] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  )}
                >
                  Detail Pembangkit
                </button>
                <button
                  type="button"
                  onClick={() => setSideMode('list')}
                  className={cn(
                    'px-3 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap',
                    sideMode === 'list'
                      ? 'bg-[#0072BC] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  )}
                >
                  Daftar Lokasi ({filteredPlants.length})
                </button>
              </div>
              {activeSelectedPlant && (
                <button
                  type="button"
                  onClick={handleShowAllPlants}
                  className="text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1] hover:underline whitespace-nowrap shrink-0"
                >
                  Fokus Peta
                </button>
              )}
            </div>

            {/* Body */}
            {sideMode === 'detail' && activeSelectedPlant && selectedMetrics ? (
              <div className="flex-1 overflow-y-auto p-5 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <PlnNpLogo className="h-6 w-auto" />
                    <span
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[10.5px] font-extrabold uppercase tracking-wider',
                        activeSelectedPlant.jenisPembangkit === 'PLTG'
                          ? 'bg-[#F9D423] text-[#173B65]'
                          : 'bg-[#0072BC] text-white'
                      )}
                    >
                      {activeSelectedPlant.jenisPembangkit}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p
                      className={cn(
                        'text-[11px] font-extrabold uppercase tracking-wider',
                        getSystemVisualMeta(activeSelectedPlant.sistemKelistrikan)
                          .badgeText
                      )}
                    >
                      {activeSelectedPlant.sistemKelistrikan}
                    </p>
                    <h3 className="text-xl font-extrabold text-[#173B65] dark:text-white leading-snug">
                      {activeSelectedPlant.namaPembangkit}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Building2 size={13} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
                      <span>{activeSelectedPlant.unitLayanan}</span>
                    </p>
                  </div>

                  {/* Quantitative Capacity Box */}
                  <div className="rounded-xl bg-[#F4F8FB] dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Daya Mampu Netto
                        </p>
                        <p className="text-base font-extrabold font-mono tabular-nums text-[#173B65] dark:text-white mt-0.5">
                          {formatKw(selectedMetrics.dmn)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Beban Puncak
                        </p>
                        <p className="text-base font-extrabold font-mono tabular-nums text-[#0072BC] dark:text-[#72C8F1] mt-0.5">
                          {formatKw(selectedMetrics.peak)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-500 dark:text-slate-400">
                          Rasio Beban / DMN
                        </span>
                        <span className="font-mono tabular-nums text-[#173B65] dark:text-white">
                          {formatPercentId(selectedMetrics.utilizationPct, 1)}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0072BC] to-[#F9D423]"
                          style={{
                            width: `${Math.min(100, selectedMetrics.utilizationPct)}%`,
                          }}
                        />
                      </div>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Kapasitas Tidak Terpakai:{' '}
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatKw(selectedMetrics.unused)}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Address & GPS */}
                  <div className="space-y-2.5 text-xs">
                    <div className="space-y-1">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                        Alamat Lokasi
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {activeSelectedPlant.alamat}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                        Koordinat GPS
                      </p>
                      <p className="font-mono tabular-nums text-[11.5px] font-semibold text-[#173B65] dark:text-[#72C8F1] bg-slate-50 dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200/70 dark:border-slate-800">
                        {formatGpsCoords(
                          activeSelectedPlant.latitude,
                          activeSelectedPlant.longitude
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => mapRef.current?.flyToPlant(activeSelectedPlant, 16)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EAF6FC] dark:bg-[#0072BC]/20 text-[#0072BC] dark:text-[#72C8F1] text-xs font-bold hover:bg-[#72C8F1]/25 transition-colors"
                  >
                    <ZoomIn size={14} />
                    <span>Zoom Presisi ke Koordinat GPS</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        activeSelectedPlant.latitude,
                        activeSelectedPlant.longitude
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] transition-colors"
                    >
                      <Navigation size={13} />
                      <span>Petunjuk Arah</span>
                    </a>
                    <a
                      href={buildGoogleMapsSearchUrl(
                        activeSelectedPlant.latitude,
                        activeSelectedPlant.longitude
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors"
                    >
                      <span>Google Maps</span>
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPlants.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Tidak ada unit pembangkit pada filter ini.
                  </div>
                ) : (
                  filteredPlants.map((plant) => {
                    const isSelected =
                      Boolean(activeSelectedPlant) &&
                      (activeSelectedPlant?.plantId || activeSelectedPlant?.id) ===
                        (plant.plantId || plant.id);
                    const meta = getSystemVisualMeta(plant.sistemKelistrikan);
                    return (
                      <button
                        key={plant.plantId || plant.id}
                        type="button"
                        onMouseEnter={() => setHoveredSystem(plant.sistemKelistrikan)}
                        onMouseLeave={() => setHoveredSystem(null)}
                        onClick={() => handlePickFromList(plant)}
                        className={cn(
                          'w-full text-left p-4 transition-colors flex flex-col gap-2 hover:bg-[#F4F8FB] dark:hover:bg-slate-800/50',
                          isSelected && 'bg-[#EAF6FC]/80 dark:bg-[#0072BC]/15'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: meta.strokeColor }}
                              />
                              <span className={meta.badgeText}>
                                {plant.sistemKelistrikan}
                              </span>
                            </p>
                            <h4 className="text-sm font-extrabold text-[#173B65] dark:text-white truncate mt-0.5">
                              {plant.namaPembangkit}
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {plant.unitLayanan}
                            </p>
                          </div>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0',
                              plant.jenisPembangkit === 'PLTG'
                                ? 'bg-[#F9D423] text-[#173B65]'
                                : 'bg-[#0072BC] text-white'
                            )}
                          >
                            {plant.jenisPembangkit}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800/70">
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            DMN <strong className="text-[#173B65] dark:text-white">{formatKw(plant.dmnKw)}</strong>
                          </span>
                          <span className="font-mono tabular-nums text-[#0072BC] dark:text-[#72C8F1]">
                            BP <strong>{formatKw(plant.bebanPuncakKw)}</strong>
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PowerNetworkMapSection;
