import React from 'react';
import {
  Building2,
  Users,
  UserCheck,
  AlertCircle,
  ArrowRight,
  GitFork,
  CheckCircle2,
  User,
} from 'lucide-react';
import { Employee, SppdUnitWork } from '../../types';
import {
  ORG_UNITS,
  OrgUnitMeta,
  ExpectedStructuralSlot,
  getBidangAccent,
  resolveEmployeeBidang,
} from '../../data/orgUnits';
import { StoredImage } from '../common/StoredFileUI';
import { cn } from '../../lib/utils';

export interface UnitOverviewSummary {
  meta: OrgUnitMeta;
  employees: Employee[];
  leader?: Employee;
  linkedCount: number;
  vacantSlots: ExpectedStructuralSlot[];
  bidangCounts: Array<{ bidang: string; count: number }>;
}

interface OrgOverviewSectionProps {
  totalActive: number;
  totalLinked: number;
  totalVacant: number;
  unitSummaries: UnitOverviewSummary[];
  onSelectUnit: (unit: SppdUnitWork) => void;
  onInspectEmployee: (emp: Employee) => void;
}

const OrgOverviewSection: React.FC<OrgOverviewSectionProps> = ({
  totalActive,
  totalLinked,
  totalVacant,
  unitSummaries,
  onSelectUnit,
  onInspectEmployee,
}) => {
  const syncRate = totalActive > 0 ? Math.round((totalLinked / totalActive) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Executive Summary Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="corporate-card p-5 border-t-[3px] border-t-[#0072BC]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Personel Aktif Terdaftar
            </span>
            <Users size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums">
              {totalActive}
            </span>
            <span className="text-xs font-medium text-slate-400">Pegawai Aktif</span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Tersinkron langsung dari database kepegawaian
          </p>
        </div>

        <div className="corporate-card p-5 border-t-[3px] border-t-[#72C8F1]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Relasi Atasan Langsung
            </span>
            <UserCheck size={16} className="text-[#0072BC] dark:text-[#72C8F1] shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums">
              {totalLinked}
            </span>
            <span className="text-xs font-bold text-[#0072BC] dark:text-[#72C8F1] tabular-nums">
              {syncRate}% terhubung
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Membentuk jalur komando otomatis per unit
          </p>
        </div>

        <div className="corporate-card p-5 border-t-[3px] border-t-[#173B65]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Kategori Unit Kerja
            </span>
            <Building2 size={16} className="text-[#173B65] dark:text-slate-300 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums">
              {ORG_UNITS.length}
            </span>
            <span className="text-xs font-medium text-slate-400">Unit Terpisah</span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            1 Kantor Induk UP Kapuas &amp; 4 Unit Layanan
          </p>
        </div>

        <div className="corporate-card p-5 border-t-[3px] border-t-[#F9D423]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Jabatan Struktural Kosong
            </span>
            {totalVacant > 0 ? (
              <AlertCircle size={16} className="text-amber-600 dark:text-[#F9D423] shrink-0" />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums">
              {totalVacant}
            </span>
            <span className="text-xs font-medium text-slate-400">
              {totalVacant === 0 ? 'Seluruh posisi terisi' : 'Posisi belum terisi'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            Deteksi otomatis jabatan struktural unit
          </p>
        </div>
      </div>

      {/* 5 Unit Kerja Cards Grid */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#173B65] dark:text-slate-100">
              Direktori Bagan Struktur Organisasi per Unit Kerja
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pilih unit kerja di bawah atau melalui tab navigasi atas untuk melihat hierarki jabatan dan koordinasi unit secara spesifik.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {unitSummaries.map(({ meta, employees, leader, linkedCount, vacantSlots, bidangCounts }) => {
            const topBidangs = bidangCounts.slice(0, 4);
            const sharePct = totalActive > 0 ? Math.round((employees.length / totalActive) * 100) : 0;

            return (
              <div
                key={meta.id}
                className={cn(
                  'corporate-card p-5 flex flex-col justify-between gap-4 border-t-[3px] hover:border-[#0072BC]/60 dark:hover:border-[#72C8F1]/50',
                  meta.isParentUnit ? 'border-t-[#F9D423]' : 'border-t-[#0072BC]'
                )}
              >
                <div className="space-y-4">
                  {/* Unit Title & Headcount */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-[#0072BC] dark:text-[#72C8F1]">
                        <span className="font-mono">{meta.code}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                        <span>{meta.isParentUnit ? 'Unit Induk' : 'Unit Layanan'}</span>
                      </div>
                      <h4 className="text-base font-extrabold text-[#173B65] dark:text-slate-100 mt-0.5 truncate">
                        {meta.id}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {meta.subtitle}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xl font-extrabold text-[#173B65] dark:text-slate-100 tabular-nums block leading-none">
                        {employees.length}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                        Personel ({sharePct}%)
                      </span>
                    </div>
                  </div>

                  {/* Unit Leader Block */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-[11px] font-semibold text-slate-400 mb-2">
                      Pimpinan Unit Saat Ini
                    </p>
                    {leader ? (
                      <button
                        type="button"
                        onClick={() => onInspectEmployee(leader)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[#F4F8FB] dark:bg-slate-800/70 hover:bg-[#EAF6FC] dark:hover:bg-[#0072BC]/20 transition-colors text-left"
                      >
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#0E1A2E] text-[#0072BC] dark:text-[#72C8F1] font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 border border-slate-200/80 dark:border-slate-700">
                          {leader.photoUrl ? (
                            <StoredImage
                              src={leader.photoUrl}
                              alt={leader.fullName}
                              className="w-full h-full object-cover"
                              fallback={leader.fullName?.[0]?.toUpperCase() || <User size={16} />}
                            />
                          ) : (
                            leader.fullName?.[0]?.toUpperCase() || <User size={16} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-extrabold text-[#173B65] dark:text-slate-100 truncate">
                            {leader.fullName}
                          </p>
                          <p className="text-[11px] font-semibold text-[#0072BC] dark:text-[#72C8F1] truncate">
                            {leader.jabatanLengkap || resolveEmployeeBidang(leader)}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <div className="p-2.5 rounded-xl border border-dashed border-amber-300 dark:border-amber-700/70 bg-amber-50/60 dark:bg-amber-950/20 text-left">
                        <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          Jabatan Pimpinan Belum Terisi
                        </p>
                        <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80">
                          Belum ada pejabat struktural aktif di unit ini
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Bidang Distribution Breakdown */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        Distribusi Bidang
                      </span>
                      <span className="font-medium text-slate-400 tabular-nums">
                        {linkedCount} tersinkron atasan
                      </span>
                    </div>

                    {topBidangs.length > 0 ? (
                      <div className="space-y-1.5">
                        {topBidangs.map((item) => {
                          const accent = getBidangAccent(item.bidang);
                          const pct =
                            employees.length > 0
                              ? Math.max(8, Math.round((item.count / employees.length) * 100))
                              : 0;
                          return (
                            <div key={item.bidang} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                                  {item.bidang}
                                </span>
                                <span className="font-bold text-[#173B65] dark:text-slate-200 tabular-nums shrink-0">
                                  {item.count}
                                </span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={cn('h-full rounded-full', accent.barClass)}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                        {bidangCounts.length > 4 && (
                          <p className="text-[10px] text-slate-400 pt-0.5 tabular-nums">
                            +{bidangCounts.length - 4} bidang lainnya
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400">
                        Belum ada personel aktif tercatat pada unit ini.
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Action & Vacant Indicator */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-[11px] font-medium tabular-nums">
                    {vacantSlots.length > 0 ? (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">
                        {vacantSlots.length} posisi kosong
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Struktur terisi
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectUnit(meta.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0072BC] text-white text-xs font-bold hover:bg-[#173B65] transition-colors whitespace-nowrap shrink-0"
                  >
                    <GitFork size={13} />
                    Buka Bagan
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default OrgOverviewSection;
