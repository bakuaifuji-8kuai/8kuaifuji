/**
 * 支出合同台账 — ContractExpenseLedgerPage
 *
 * 业务定位：支出类合同（businessCategory = 'expense'）专用台账视图
 * — 与"合同台账/收入合同台账"共用同一份 contractLedgers 数据源
 * — 只做前端 filter 隔离，store 不拆分
 *
 * 与收入合同台账的核心差异：
 *   1. 列名换支出视角：客户单位→供应商单位、客户负责人→供应商负责人
 *   2. 已支付金额派生列 ≠ paidAmount 字段，而是实时聚合该合同下
 *      付款申请（paymentRequests）中审批通过（approved）的申请金额求和
 *   3. 未支付金额派生列 = 合同金额(累计) − 已支付金额
 *   4. 详情弹窗新增"付款申请记录"列表：该合同全部付款申请，
 *      已审批通过标绿（已支付），审批中/草稿/已驳回标注不计入
 *   5. 顶部预警面板改支出视角：未支付金额 TOP5 + 即将到期 TOP5
 */
import { useMemo, useState } from 'react';
import { PrimaryButton, DefaultButton } from '@/components/common/Button';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import Modal from '@/components/common/Modal';
import { useStore } from '@/store/useStore';
import type { ContractLedger, PaymentRequest } from '@/types';
import {
  PROCUREMENT_FORMATION_LABELS, NON_PROCUREMENT_FORMATION_LABELS,
  PROCUREMENT_CONTRACT_TYPE_LABELS, NON_PROCUREMENT_CONTRACT_TYPE_LABELS,
} from '@/types';
import { splitContracts, attachAccumulated, type ContractLedgerWithAccumulated } from '@/utils/contractSupplement';
import { FileSpreadsheet } from 'lucide-react';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';

// ============ 标签映射 ============
const STATUS_MAP: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: '草稿', color: 'text-slate-500', bg: 'bg-slate-100' },
  pending: { label: '待审批', color: 'text-amber-600', bg: 'bg-amber-50' },
  approved: { label: '已审批', color: 'text-blue-600', bg: 'bg-blue-50' },
  active: { label: '执行中', color: 'text-emerald-600', bg: 'bg-emerald-50' },
  expired: { label: '已到期', color: 'text-slate-500', bg: 'bg-slate-100' },
  terminated: { label: '已终止', color: 'text-rose-600', bg: 'bg-rose-50' },
};

const ARCHIVE_MAP: Record<string, { label: string; color: string }> = {
  not_started: { label: '未归档', color: 'text-slate-400' },
  in_progress: { label: '归档中', color: 'text-amber-500' },
  archived: { label: '已归档', color: 'text-emerald-500' },
};

// 付款申请审批状态徽章（支出台账专属口径：approved 才算已支付）
const PAY_STATUS_MAP: Record<PaymentRequest['status'], { label: string; cls: string }> = {
  draft: { label: '草稿 · 不计入已支付', cls: 'bg-slate-100 text-slate-500 border border-slate-200' },
  pending: { label: '审批中 · 不计入已支付', cls: 'bg-amber-50 text-amber-700 border border-amber-200' },
  approved: { label: '已审批通过 · 已支付', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  rejected: { label: '已驳回 · 不计入已支付', cls: 'bg-rose-50 text-rose-700 border border-rose-200' },
};

const isExpiringSoon = (dateStr?: string, days = 15) => {
  if (!dateStr) return false;
  const diff = (new Date(dateStr).getTime() - Date.now()) / 86400000;
  return diff >= 0 && diff <= days;
};
const isExpired = (dateStr?: string) => {
  if (!dateStr) return false;
  return new Date(dateStr).getTime() < Date.now();
};

export default function ContractExpenseLedgerPage() {
  const contractLedgers = useStore((s) => s.contractLedgers);
  const paymentRequests = useStore((s) => s.paymentRequests);

  // ============ 筛选 state ============
  const [filterKeyword, setFilterKeyword] = useState('');
  const [filterNature, setFilterNature] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterArchiveStatus, setFilterArchiveStatus] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const [applied, setApplied] = useState({
    keyword: '', nature: '', status: '', archiveStatus: '',
    dateFrom: '', dateTo: '',
  });

  // ============ 详情 Modal ============
  const [viewItem, setViewItem] = useState<LedgerRow | null>(null);

  // ============ 核心过滤：只留支出合同（排除标记为销售合同的收入合同）============
  const filteredData = useMemo(() => {
    const kw = applied.keyword.trim().toLowerCase();
    return contractLedgers.filter((c) => {
      if (c.businessCategory !== 'expense' || c.isSalesContract) return false;
      if (kw) {
        const hitNo = c.contractNo.toLowerCase().includes(kw);
        const hitName = (c.contractName || '').toLowerCase().includes(kw);
        const hitCp = (c.counterpartyName || '').toLowerCase().includes(kw);
        if (!hitNo && !hitName && !hitCp) return false;
      }
      if (applied.nature && c.contractNature !== applied.nature) return false;
      if (applied.status && c.status !== applied.status) return false;
      if (applied.archiveStatus && (c.archiveStatus || 'not_started') !== applied.archiveStatus) return false;
      if (applied.dateFrom && (!c.signingDate || c.signingDate < applied.dateFrom)) return false;
      if (applied.dateTo && (!c.signingDate || c.signingDate > applied.dateTo)) return false;
      return true;
    });
  }, [contractLedgers, applied]);

  // ============ 台账展示数据：过滤补充协议 + 挂累计值 + 聚合付款申请 ============
  const ledgerData = useMemo(() => {
    const { primaryList, supplementMap } = splitContracts(filteredData);
    return attachAccumulated(primaryList, supplementMap).map((c) => {
      // ⭐ 已支付金额 = 该合同付款申请中审批通过（approved）的申请金额求和（实时聚合，不读 paidAmount 字段）
      const payments = paymentRequests.filter((p) => p.contractId === c.id);
      const paid = payments
        .filter((p) => p.status === 'approved')
        .reduce((s, p) => s + (p.requestAmount || 0), 0);
      const unpaid = (c.accumulatedAmount || 0) - paid;
      return { ...c, paid, unpaid, payments };
    });
  }, [filteredData, paymentRequests]);

  type LedgerRow = (typeof ledgerData)[number];

  // ============ 顶部汇总（支出专属，基于主合同累计值）============
  const summary = useMemo(() => {
    const total = ledgerData.length;
    const totalAmount = ledgerData.reduce((s, c) => s + (c.accumulatedAmount || 0), 0);
    const totalPaid = ledgerData.reduce((s, c) => s + c.paid, 0);
    const totalUnpaid = ledgerData.reduce((s, c) => s + c.unpaid, 0);
    const expiringCount = ledgerData.filter(
      (c) => c.status === 'active' && isExpiringSoon(c.accumulatedTerminationDate || c.terminationDate),
    ).length;
    return { total, totalAmount, totalPaid, totalUnpaid, expiringCount };
  }, [ledgerData]);

  // ============ 支出专属预警：未支付金额 TOP5（基于累计额）============
  const unpaidTop5 = useMemo(() => {
    return [...ledgerData]
      .filter((c) => c.unpaid > 0)
      .sort((a, b) => b.unpaid - a.unpaid)
      .slice(0, 5);
  }, [ledgerData]);

  // ============ 支出专属预警：即将到期 TOP5（基于累计终止日期）============
  const expiringTop5 = useMemo(() => {
    return [...ledgerData]
      .filter((c) => c.status === 'active' && (c.accumulatedTerminationDate || c.terminationDate) && !isExpired(c.accumulatedTerminationDate || c.terminationDate))
      .sort((a, b) => (a.accumulatedTerminationDate || a.terminationDate || '').localeCompare(b.accumulatedTerminationDate || b.terminationDate || ''))
      .slice(0, 5);
  }, [ledgerData]);

  // ============ 辅助 label ============
  const getFormationLabel = (row: ContractLedger) =>
    row.contractNature === 'procurement'
      ? PROCUREMENT_FORMATION_LABELS[row.formation as keyof typeof PROCUREMENT_FORMATION_LABELS] || row.formation
      : NON_PROCUREMENT_FORMATION_LABELS[row.formation as keyof typeof NON_PROCUREMENT_FORMATION_LABELS] || row.formation;

  const getContractTypeLabel = (row: ContractLedger) => {
    if (row.contractNature === 'procurement') {
      return PROCUREMENT_CONTRACT_TYPE_LABELS[row.contractType as keyof typeof PROCUREMENT_CONTRACT_TYPE_LABELS] || row.contractType;
    }
    return NON_PROCUREMENT_CONTRACT_TYPE_LABELS[row.contractType as keyof typeof NON_PROCUREMENT_CONTRACT_TYPE_LABELS] || row.contractType;
  };

  // ============ 列定义（支出视角，基于主合同累计值）============
  const columns: ColumnDef<LedgerRow>[] = [
    {
      key: 'contractNature', title: '合同性质', width: '100px',
      render: (row) => {
        const isSupplement = row.contractTier === 'supplement';
        const natureLabel = row.contractNature === 'procurement' ? '招采类' : '非招采类';
        const tierLabel = isSupplement ? '补充协议' : '主合同';
        const colorCls = isSupplement
          ? 'bg-amber-50 text-amber-700 border border-amber-200'
          : row.contractNature === 'procurement'
            ? 'bg-green-50 text-green-700 border border-green-200'
            : 'bg-slate-100 text-slate-600 border border-slate-200';
        return (
          <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-medium ${colorCls}`}>
            {natureLabel} · {tierLabel}
          </span>
        );
      },
    },
    { key: 'contractNo', title: '合同编号', width: '130px', render: (row) => row.contractNo || '-' },
    { key: 'contractName', title: '合同名称', render: (row) => <span title={row.contractName} className="block max-w-[200px] truncate">{row.contractName || '-'}</span> },
    { key: 'handlingDepartment', title: '我方-经办部门', width: '100px', render: (row) => row.handlingDepartment || '-' },
    { key: 'handler', title: '我方-经办人', width: '80px', render: (row) => row.handler || '-' },
    // ⭐ 支出视角：对方 = 供应商
    { key: 'counterpartyName', title: '供应商单位', width: '160px', render: (row) => row.counterpartyName || '-' },
    { key: 'counterpartyContact', title: '供应商负责人', width: '90px', render: (row) => row.counterpartyContact || '-' },
    { key: 'contractType', title: '合同类型', width: '110px', render: (row) => getContractTypeLabel(row as ContractLedger) },
    { key: 'formation', title: '合同形成方式', width: '130px', render: (row) => getFormationLabel(row as ContractLedger) },
    { key: 'signingDate', title: '签订日期', width: '100px', render: (row) => row.signingDate || '-' },
    { key: 'effectiveDate', title: '生效日期', width: '100px', render: (row) => row.effectiveDate || '-' },
    {
      key: 'accumulatedTerminationDate', title: '累计终止日期', width: '120px',
      render: (row) => {
        const term = row.accumulatedTerminationDate || row.terminationDate;
        if (!term) return '-';
        const classes: string[] = [];
        if (row.status === 'active' && isExpiringSoon(term)) classes.push('text-amber-600 font-medium');
        if (row.status === 'active' && isExpired(term)) classes.push('text-rose-600 font-medium');
        return <span className={classes.join(' ')}>{term}</span>;
      },
    },
    { key: 'terminationDate', title: '终止日期(原始)', width: '120px', render: (row) => row.terminationDate || '-' },
    {
      key: 'accumulatedAmount', title: '合同金额(累计)(元)', width: '140px', align: 'right',
      render: (row) => (row.accumulatedAmount ?? row.amount ?? 0).toLocaleString(),
      footer: (data) => {
        const sum = data.reduce((s, c) => s + (c.accumulatedAmount ?? c.amount ?? 0), 0);
        return sum > 0 ? `合计 ${sum.toLocaleString()}` : '-';
      },
    },
    {
      key: 'amount', title: '合同金额(原始)(元)', width: '140px', align: 'right',
      render: (row) => (row.amount ?? 0).toLocaleString(),
      footer: (data) => {
        const sum = data.reduce((s, c) => s + (c.amount ?? 0), 0);
        return sum > 0 ? `合计 ${sum.toLocaleString()}` : '-';
      },
    },
    // ⭐⭐ 支出专属派生列：已支付 = 审批通过付款申请聚合
    {
      key: 'paid', title: '已支付金额(元)', width: '120px', align: 'right',
      render: (row) => row.paid.toLocaleString(),
      footer: (data) => {
        const sum = data.reduce((s, c) => s + c.paid, 0);
        return sum > 0 ? `合计 ${sum.toLocaleString()}` : '-';
      },
    },
    {
      key: 'unpaid', title: '未支付金额(元)', width: '120px', align: 'right',
      render: (row) => {
        const v = row.unpaid;
        if (v <= 0) return <span className="text-emerald-600">已付清</span>;
        return <span className="text-rose-600 font-medium">{v.toLocaleString()}</span>;
      },
      footer: (data) => {
        const sum = data.reduce((s, c) => s + c.unpaid, 0);
        return sum > 0 ? `合计 ${sum.toLocaleString()}` : '-';
      },
    },
    {
      key: 'isModelText', title: '示范文本', width: '80px',
      render: (row) => row.isModelText
        ? <span className="inline-block px-2 py-0.5 rounded text-xs bg-emerald-50 text-emerald-700 border border-emerald-200">是</span>
        : <span className="inline-block px-2 py-0.5 rounded text-xs bg-slate-100 text-slate-500 border border-slate-200">否</span>,
    },
    {
      key: 'status', title: '合同状态', width: '90px',
      render: (row) => {
        const m = STATUS_MAP[row.status] || STATUS_MAP.draft;
        return <span className={`inline-block px-2 py-0.5 rounded text-xs ${m.bg} ${m.color}`}>{m.label}</span>;
      },
    },
    {
      key: 'action', title: '操作', width: '120px',
      render: (row) => (
        <button onClick={() => setViewItem(row)}
          className="text-xs text-indigo-600 hover:text-indigo-800 hover:underline"
        >查看详情</button>
      ),
      footer: '',
    },
  ];

  // ============ 导出 CSV ============
  const handleExport = () => {
    const headers = [
      '合同性质', '合同编号', '合同名称', '我方-经办部门', '我方-经办人',
      '供应商单位', '供应商负责人', '合同类型', '合同形成方式',
      '签订日期', '生效日期', '累计终止日期', '原始终止日期',
      '合同金额(累计)(元)', '合同金额(原始)(元)', '已支付金额(元)', '未支付金额(元)',
      '示范文本', '合同状态',
    ];
    const rows = ledgerData.map((c) => [
      c.contractNature === 'procurement' ? '招采类' : '非招采类',
      c.contractNo, c.contractName, c.handlingDepartment || '', c.handler || '',
      c.counterpartyName || '', c.counterpartyContact || '',
      getContractTypeLabel(c as ContractLedger), getFormationLabel(c as ContractLedger),
      c.signingDate || '', c.effectiveDate || '',
      c.accumulatedTerminationDate || c.terminationDate || '', c.terminationDate || '',
      c.accumulatedAmount ?? c.amount ?? '', c.amount ?? '', c.paid, c.unpaid,
      c.isModelText ? '是' : '否',
      STATUS_MAP[c.status]?.label || c.status,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `支出合同台账_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  // ============================================================
  //                              渲染
  // ============================================================
  return (
    <div className="p-5 space-y-4">
      {/* ===== 页面标题 ===== */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-800">支出合同台账</h1>
          <p className="text-xs text-slate-500 mt-1">
            供应商付款类合同 · 共 {summary.total} 份 ·
            合同金额 ¥{summary.totalAmount.toLocaleString()} 元 ·
            已支付 ¥{summary.totalPaid.toLocaleString()} 元 ·
            <span className="text-rose-600 font-medium"> 未支付 ¥{summary.totalUnpaid.toLocaleString()} 元</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <FeatureHelpButton content={PROCUREMENT_HELP.contractExpense} />
          <PrimaryButton onClick={handleExport}>
            <FileSpreadsheet className="w-4 h-4 mr-1" /> 导出台账
          </PrimaryButton>
        </div>
      </div>

      {/* ===== 支出专属预警面板 ===== */}
      <div className="grid grid-cols-12 gap-3">
        {/* 汇总卡 */}
        <div className="col-span-4 bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
          <div className="text-xs text-slate-500 mb-3 font-semibold">支出合同汇总</div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div>
              <div className="text-2xl font-bold text-slate-800">{summary.total}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">合同总数(份)</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-indigo-600">¥{summary.totalAmount.toLocaleString()}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">合同总金额(元)</div>
            </div>
            <div>
              <div className="text-xl font-semibold text-emerald-600">¥{summary.totalPaid.toLocaleString()}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">已支付合计(元)</div>
            </div>
            <div>
              <div className="text-xl font-semibold text-rose-600">¥{summary.totalUnpaid.toLocaleString()}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">未支付金额(元)</div>
            </div>
          </div>
        </div>
        {/* 未支付金额 TOP5 */}
        <div className="col-span-4 bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
          <div className="text-xs text-slate-500 mb-3 font-semibold">💰 未支付金额 TOP5（供应商待付最多）</div>
          {unpaidTop5.length === 0 ? (
            <div className="text-center text-[11px] text-emerald-500 py-4">全部付清 🎉</div>
          ) : (
            <div className="space-y-1.5">
              {unpaidTop5.map((c, i) => (
                <div key={c.id} className="flex items-center justify-between text-[12px]">
                  <span className="text-slate-600 truncate max-w-[180px]" title={c.counterpartyName}>
                    <span className="text-rose-500 font-bold mr-1">{i + 1}</span>
                    {c.counterpartyName}
                  </span>
                  <span className="text-rose-600 font-medium">¥{c.unpaid.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* 即将到期 TOP5 */}
        <div className="col-span-4 bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
          <div className="text-xs text-slate-500 mb-3 font-semibold">⏰ 即将到期 TOP5（该付尾款了）</div>
          {expiringTop5.length === 0 ? (
            <div className="text-center text-[11px] text-slate-300 py-4">暂无即将到期的合同</div>
          ) : (
            <div className="space-y-1.5">
              {expiringTop5.map((c, i) => {
                const days = Math.ceil((new Date(c.terminationDate!).getTime() - Date.now()) / 86400000);
                return (
                  <div key={c.id} className="flex items-center justify-between text-[12px]">
                    <span className="text-slate-600 truncate max-w-[180px]" title={c.contractName}>
                      <span className="text-amber-500 font-bold mr-1">{i + 1}</span>
                      {c.contractName}
                    </span>
                    <span className="text-amber-600 font-medium">{days} 天后</span>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            共 {summary.expiringCount} 份合同即将到期
          </div>
        </div>
      </div>

      {/* ===== 搜索筛选区 ===== */}
      <SearchBar
        onSearch={() => setApplied({
          keyword: filterKeyword.trim(), nature: filterNature, status: filterStatus,
          archiveStatus: filterArchiveStatus, dateFrom: filterDateFrom, dateTo: filterDateTo,
        })}
        onReset={() => {
          setFilterKeyword(''); setFilterNature(''); setFilterStatus('');
          setFilterArchiveStatus(''); setFilterDateFrom(''); setFilterDateTo('');
          setApplied({ keyword: '', nature: '', status: '', archiveStatus: '', dateFrom: '', dateTo: '' });
        }}
      >
        <SearchField label="关键字" placeholder="合同编号/名称/供应商单位" value={filterKeyword} onChange={setFilterKeyword} />
        <SearchField
          label="合同性质" type="select" value={filterNature} onChange={setFilterNature}
          options={[
            { value: '', label: '全部' },
            { value: 'procurement', label: '招采类' },
            { value: 'non_procurement', label: '非招采类' },
          ]}
        />
        <SearchField
          label="合同状态" type="select" value={filterStatus} onChange={setFilterStatus}
          options={[
            { value: '', label: '全部' },
            { value: 'active', label: '执行中' },
            { value: 'expired', label: '已到期' },
            { value: 'terminated', label: '已终止' },
            { value: 'draft', label: '草稿' },
            { value: 'pending', label: '待审批' },
          ]}
        />
        <SearchField
          label="归档情况" type="select" value={filterArchiveStatus} onChange={setFilterArchiveStatus}
          options={[
            { value: '', label: '全部' },
            { value: 'not_started', label: '未归档' },
            { value: 'in_progress', label: '归档中' },
            { value: 'archived', label: '已归档' },
          ]}
        />
        <SearchField label="签订日期起" type="date" value={filterDateFrom} onChange={setFilterDateFrom} />
        <SearchField label="签订日期止" type="date" value={filterDateTo} onChange={setFilterDateTo} />
      </SearchBar>

      {/* ===== 数据表格 ===== */}
      <DataTable
        data={ledgerData}
        columns={columns}
        rowKey={(row: LedgerRow) => row.id}
        showFooter
      />

      {/* ===== 详情 Modal ===== */}
      {viewItem && (
        <Modal
          open={!!viewItem}
          title="支出合同详情"
          width="max-w-[720px]"
          onClose={() => setViewItem(null)}
          footer={<DefaultButton onClick={() => setViewItem(null)}>关闭</DefaultButton>}
        >
          <div className="text-xs space-y-4">
            <div className="bg-slate-50 rounded-lg p-3 grid grid-cols-2 gap-x-6 gap-y-2">
              <div><span className="text-slate-400">合同编号：</span><span className="font-mono text-indigo-600">{viewItem.contractNo}</span></div>
              <div><span className="text-slate-400">合同性质：</span>{viewItem.contractNature === 'procurement' ? '招采类' : '非招采类'}</div>
              <div className="col-span-2"><span className="text-slate-400">合同名称：</span>{viewItem.contractName}</div>
              <div><span className="text-slate-400">供应商单位：</span>{viewItem.counterpartyName || '-'}</div>
              <div><span className="text-slate-400">供应商负责人：</span>{viewItem.counterpartyContact || '-'}</div>
              <div><span className="text-slate-400">我方经办部门：</span>{viewItem.handlingDepartment || '-'}</div>
              <div><span className="text-slate-400">我方经办人：</span>{viewItem.handler || '-'}</div>
            </div>

            <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-100">
              <div className="text-indigo-700 font-semibold mb-2">💰 金额（支出专属）</div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="text-lg font-bold text-slate-800">¥{(viewItem.accumulatedAmount ?? viewItem.amount ?? 0).toLocaleString()}</div>
                  <div className="text-[11px] text-slate-400">合同金额(累计)(元)
                    {viewItem.supplementAmountSum !== undefined && viewItem.supplementAmountSum !== 0 && (
                      <span className="ml-1 text-purple-500">原始 ¥{(viewItem.amount ?? 0).toLocaleString()}</span>
                    )}
                  </div>
                </div>
                <div><div className="text-lg font-bold text-emerald-600">¥{viewItem.paid.toLocaleString()}</div><div className="text-[11px] text-slate-400">已支付金额(元) · 审批通过付款申请</div></div>
                <div><div className={`text-lg font-bold ${viewItem.unpaid > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>¥{viewItem.unpaid.toLocaleString()}</div><div className="text-[11px] text-slate-400">未支付金额(元)</div></div>
              </div>
            </div>

            {/* ⭐ 支出台账专属：付款申请记录（已支付金额取数明细） */}
            <div>
              <div className="font-semibold text-slate-700 mb-2">🧾 付款申请记录（{viewItem.payments.length} 笔）</div>
              {viewItem.payments.length === 0 ? (
                <div className="text-slate-400 bg-slate-50 rounded-lg p-3 text-center">该合同暂无付款申请记录</div>
              ) : (
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-500">
                      <th className="px-2 py-1.5 text-left font-medium">付款编号</th>
                      <th className="px-2 py-1.5 text-right font-medium">申请金额(元)</th>
                      <th className="px-2 py-1.5 text-right font-medium">付款比例</th>
                      <th className="px-2 py-1.5 text-left font-medium">申请人</th>
                      <th className="px-2 py-1.5 text-left font-medium">申请日期</th>
                      <th className="px-2 py-1.5 text-left font-medium">审批状态</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viewItem.payments.map((p) => (
                      <tr key={p.id} className={`border-b border-slate-100 ${p.status === 'approved' ? 'bg-emerald-50/60' : ''}`}>
                        <td className="px-2 py-1.5 font-mono text-indigo-600">{p.paymentNo}</td>
                        <td className="px-2 py-1.5 text-right">{(p.requestAmount || 0).toLocaleString()}</td>
                        <td className="px-2 py-1.5 text-right">{p.paidPercent ?? '-'}%</td>
                        <td className="px-2 py-1.5">{p.applicant || '-'}</td>
                        <td className="px-2 py-1.5">{(p.createTime || '').slice(0, 10) || '-'}</td>
                        <td className="px-2 py-1.5">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[11px] font-medium ${PAY_STATUS_MAP[p.status]?.cls || ''}`}>
                            {PAY_STATUS_MAP[p.status]?.label || p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="text-[11px] text-slate-400 mt-1.5">
                已支付金额 = 已审批通过（approved）付款申请的申请金额求和；审批中 / 草稿 / 已驳回不计入。
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-2">
              <div><span className="text-slate-400">签订日期：</span>{viewItem.signingDate || '-'}</div>
              <div><span className="text-slate-400">生效日期：</span>{viewItem.effectiveDate || '-'}</div>
              <div>
                <span className="text-slate-400">累计终止日期：</span>
                <span>{viewItem.accumulatedTerminationDate || viewItem.terminationDate || '-'}</span>
              </div>
              <div>
                <span className="text-slate-400">终止日期(原始)：</span>
                <span>{viewItem.terminationDate || '-'}</span>
                {viewItem.accumulatedTerminationDate && viewItem.accumulatedTerminationDate !== viewItem.terminationDate && (
                  <span className="ml-1 text-[11px] text-purple-500">（补充协议延期）</span>
                )}
              </div>
              <div><span className="text-slate-400">合同状态：</span>{STATUS_MAP[viewItem.status]?.label || viewItem.status}</div>
              <div><span className="text-slate-400">归档情况：</span>{ARCHIVE_MAP[viewItem.archiveStatus || 'not_started']?.label || '-'}</div>
              <div><span className="text-slate-400">示范文本：</span>{viewItem.isModelText ? '是' : '否'}</div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
