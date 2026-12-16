import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Info,
} from 'lucide-react';
import {
  AiChartSpec,
  AiDocumentDraft,
  AiSourceReference,
  AiTableSpec,
} from '../../types';
import {
  buildPlainTextDraft,
  exportDraftToDocx,
  exportDraftToPdf,
  exportDraftToTxt,
} from '../../lib/simapAiDocumentExport';

const CHART_PALETTE = ['#0072BC', '#173B65', '#72C8F1', '#F9D423', '#10B981', '#6366F1'];

function isSafeExternalUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/')
  );
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#173B65] dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-[#0072BC] dark:text-[#72C8F1]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const SafeMarkdownBlock: React.FC<{ text: string }> = ({ text }) => {
  const lines = String(text || '').split(/\r?\n/);
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;

  const flushList = (keySuffix: number) => {
    if (!listItems) return;
    const Tag = listItems.ordered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`list-${keySuffix}`}
        className={
          listItems.ordered
            ? 'list-decimal pl-5 space-y-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200'
            : 'list-disc pl-5 space-y-1 text-[13px] leading-relaxed text-slate-700 dark:text-slate-200'
        }
      >
        {listItems.items.map((item, i) => (
          <li key={i}>{renderInlineMarkdown(item)}</li>
        ))}
      </Tag>
    );
    listItems = null;
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(index);
      return;
    }

    if (trimmed === '---' || trimmed === '***') {
      flushList(index);
      elements.push(<hr key={`hr-${index}`} className="border-slate-200 dark:border-slate-700/80 my-2" />);
      return;
    }

    if (trimmed.startsWith('### ')) {
      flushList(index);
      elements.push(
        <h4 key={`h4-${index}`} className="text-[13px] font-extrabold text-[#173B65] dark:text-[#72C8F1] pt-1">
          {renderInlineMarkdown(trimmed.slice(4))}
        </h4>
      );
      return;
    }

    if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
      flushList(index);
      const title = trimmed.replace(/^#{1,2}\s+/, '');
      elements.push(
        <h3 key={`h3-${index}`} className="text-sm font-extrabold text-[#173B65] dark:text-white pt-1.5">
          {renderInlineMarkdown(title)}
        </h3>
      );
      return;
    }

    const unorderedMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (unorderedMatch) {
      if (!listItems || listItems.ordered) {
        flushList(index);
        listItems = { ordered: false, items: [] };
      }
      listItems.items.push(unorderedMatch[1]);
      return;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      if (!listItems || !listItems.ordered) {
        flushList(index);
        listItems = { ordered: true, items: [] };
      }
      listItems.items.push(orderedMatch[1]);
      return;
    }

    flushList(index);
    elements.push(
      <p key={`p-${index}`} className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
        {renderInlineMarkdown(trimmed)}
      </p>
    );
  });

  flushList(lines.length + 1);
  return <div className="space-y-2">{elements}</div>;
};

export const AiTableView: React.FC<{ table: AiTableSpec }> = ({ table }) => {
  if (!table.columns?.length || !table.rows?.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden bg-white dark:bg-[#0B172A]">
      {table.title && (
        <div className="px-3.5 py-2 bg-[#F8FBFD] dark:bg-[#11223B] border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <FileSpreadsheet size={14} className="text-[#0072BC] dark:text-[#72C8F1]" />
          <span className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
            {table.title}
          </span>
        </div>
      )}
      <div className="overflow-x-auto max-h-72">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#EAF6FC] dark:bg-[#152847] text-[#173B65] dark:text-slate-100">
            <tr>
              {table.columns.map((col, idx) => (
                <th
                  key={idx}
                  className="px-3 py-2 font-bold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {table.rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                {table.columns.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="px-3 py-2 text-slate-700 dark:text-slate-200 align-top"
                  >
                    {row[cIdx] ?? '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const AiChartView: React.FC<{ chart: AiChartSpec }> = ({ chart }) => {
  if (!chart?.data?.length || !chart?.series?.length) return null;

  const firstSeries = chart.series[0];

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0B172A] p-3.5 space-y-2">
      <div>
        <h4 className="text-xs font-extrabold text-[#173B65] dark:text-slate-100">
          {chart.title}
        </h4>
        {chart.subtitle && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{chart.subtitle}</p>
        )}
      </div>

      <div className="w-full h-56">
        <ResponsiveContainer width="100%" height="100%">
          {chart.type === 'line' ? (
            <LineChart data={chart.data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {chart.series.map((s, idx) => (
                <Line
                  key={s.dataKey}
                  type="monotone"
                  dataKey={s.dataKey}
                  name={s.label}
                  stroke={s.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              ))}
            </LineChart>
          ) : chart.type === 'pie' ? (
            <PieChart>
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Pie
                data={chart.data}
                dataKey={firstSeries.dataKey}
                nameKey={chart.xKey}
                cx="50%"
                cy="50%"
                outerRadius={76}
                label={{ fontSize: 10 }}
              >
                {chart.data.map((_, idx) => (
                  <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                ))}
              </Pie>
            </PieChart>
          ) : (
            <BarChart data={chart.data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
              <XAxis dataKey={chart.xKey} tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {chart.series.map((s, idx) => (
                <Bar
                  key={s.dataKey}
                  dataKey={s.dataKey}
                  name={s.label}
                  fill={s.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const AiDocumentDraftCard: React.FC<{
  draft: AiDocumentDraft;
  table?: AiTableSpec | null;
}> = ({ draft, table }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editedTitle, setEditedTitle] = useState(draft.title);
  const [editedBody, setEditedBody] = useState(draft.bodyMarkdown);
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const currentDraft: AiDocumentDraft = {
    ...draft,
    title: editedTitle,
    bodyMarkdown: editedBody,
  };

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextDraft(currentDraft, table));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDocx = async () => {
    setExportingDocx(true);
    try {
      await exportDraftToDocx(currentDraft, table);
    } finally {
      setExportingDocx(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#72C8F1]/60 dark:border-slate-700 bg-[#F8FBFD] dark:bg-[#0B172A] overflow-hidden">
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#173B65] to-[#0072BC] text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText size={15} className="text-[#F9D423] shrink-0" />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-100">
              Draf Dokumen · {draft.documentType}
            </p>
            <p className="text-xs font-extrabold truncate">{editedTitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsEditing((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold transition-colors"
        >
          <Edit3 size={12} />
          {isEditing ? 'Lihat Preview' : 'Edit Draf'}
        </button>
      </div>

      <div className="p-3.5 space-y-3">
        {isEditing ? (
          <div className="space-y-2.5">
            <input
              type="text"
              value={editedTitle}
              onChange={(e) => setEditedTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#173B65] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0072BC]"
            />
            <textarea
              value={editedBody}
              onChange={(e) => setEditedBody(e.target.value)}
              rows={10}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs leading-relaxed text-slate-800 dark:text-slate-100 font-mono outline-none focus:ring-2 focus:ring-[#0072BC]"
            />
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200/80 dark:border-slate-800 max-h-80 overflow-y-auto">
            <SafeMarkdownBlock text={editedBody} />
          </div>
        )}

        {draft.placeholdersNote && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300">
            <Info size={14} className="shrink-0 mt-0.5" />
            <span>{draft.placeholdersNote}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={exportingDocx}
            onClick={handleDocx}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0072BC] hover:bg-[#173B65] text-white text-[11px] font-bold transition-colors disabled:opacity-60"
          >
            <FileText size={13} />
            {exportingDocx ? 'Membuat DOCX...' : 'Export DOCX'}
          </button>
          <button
            type="button"
            onClick={() => exportDraftToPdf(currentDraft, table)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] text-[11px] font-bold transition-colors"
          >
            <FileText size={13} className="text-red-600 dark:text-red-400" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={() => exportDraftToTxt(currentDraft, table)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] text-[11px] font-bold transition-colors"
          >
            Unduh TXT
          </button>
          <button
            type="button"
            onClick={handleCopyDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#173B65] dark:text-slate-100 hover:border-[#0072BC] text-[11px] font-bold transition-colors ml-auto"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
            {copied ? 'Tersalin' : 'Salin Draf'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const AiSourcesDrawer: React.FC<{
  sources: AiSourceReference[];
  onNavigateTab?: (tab: string) => void;
}> = ({ sources, onNavigateTab }) => {
  if (!sources?.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-[#F8FBFD] dark:bg-[#0B172A] p-3 space-y-2">
      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Sumber Data &amp; Referensi SIMAP ({sources.length})
      </p>
      <div className="space-y-1.5">
        {sources.map((src, idx) => (
          <div
            key={idx}
            className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-[#0E1A2E] border border-slate-200/70 dark:border-slate-800 text-xs"
          >
            <div className="min-w-0">
              <p className="font-bold text-[#173B65] dark:text-slate-100 truncate">
                {src.title}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Modul: <span className="font-semibold text-[#0072BC] dark:text-[#72C8F1]">{src.module}</span>
                {src.documentNumber ? ` · No: ${src.documentNumber}` : ''}
                {src.documentDate ? ` · Tgl: ${src.documentDate}` : ''}
              </p>
              {src.detail && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {src.detail}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {src.targetTab && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab(src.targetTab!)}
                  className="px-2.5 py-1 rounded-md bg-[#EAF6FC] dark:bg-[#0072BC]/25 text-[#0072BC] dark:text-[#72C8F1] text-[11px] font-bold hover:brightness-95 transition-all"
                >
                  Buka Menu
                </button>
              )}
              {isSafeExternalUrl(src.url) && (
                <a
                  href={src.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#0072BC]"
                  aria-label="Buka tautan dokumen"
                >
                  <ExternalLink size={13} />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
