import { useMemo, useState } from 'react';
import { useStore } from '@/store/useStore';
import type {
  ContractLedger,
  NonProcurementFormation,
  NonProcurementContractType,
  Bidding,
  ProcurementDemand,
  BiddingProcurementMethod,
  SupplierAgent,
} from '@/types';
import {
  NON_PROCUREMENT_FORMATION_LABELS,
  NON_PROCUREMENT_CONTRACT_TYPE_LABELS,
  BUSINESS_CATEGORY_LABELS,
  ARCHIVE_STATUS_LABELS,
} from '@/types';
import Card from '@/components/common/Card';
import { PrimaryButton, DefaultButton } from '@/components/common/Button';
import Badge from '@/components/common/Badge';
import Modal from '@/components/common/Modal';
import Input from '@/components/common/Input';
import Select from '@/components/common/Select';
import ContractTierField from '@/components/business/ContractTierField';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';

// ============== 状态 → Badge 样式映射 ==============
const STATUS_BADGE: Record<string, { text: string; variant: 'default' | 'primary' | 'success' | 'warning' | 'danger' }> = {
  draft: { text: '草稿', variant: 'default' },
  pending: { text: '待审批', variant: 'warning' },
  approved: { text: '已通过', variant: 'success' },
  active: { text: '履行中', variant: 'primary' },
  expired: { text: '已到期', variant: 'default' },
  terminated: { text: '已终止', variant: 'danger' },
};

const BUSINESS_CATEGORY_OPTIONS = Object.entries(BUSINESS_CATEGORY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const ASSESSMENT_OPTIONS = [
  { value: '', label: '不设置' },
  { value: 'single_project', label: '单个项目考核' },
  { value: 'monthly', label: '月度考核' },
  { value: 'quarterly', label: '季度考核' },
];

// ============== 工具函数 ==============
function getNowString(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// 注：自办展/合办展合同属于 non_procurement，不依赖招采工单采购方式映射，
// 合同形成方式从 NON_PROCUREMENT_FORMATION_LABELS 中选择（展览服务/展览展示/招商等）

// ============== 主组件 ==============
export default function ContractExhibitionPage() {
  const contractLedgers = useStore((s) => s.contractLedgers);
  const addContractLedger = useStore((s) => s.addContractLedger);
  const updateContractLedger = useStore((s) => s.updateContractLedger);
  const supplierAgents = useStore((s) => s.supplierAgents);
  const biddings = useStore((s) => s.biddings);
  const procurementDemands = useStore((s) => s.procurementDemands);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 审批视角列表过滤 ==========
  const list = useMemo(() => {
    return contractLedgers.filter(
      (l) =>
        l.contractNature === 'non_procurement' &&
        (l.contractType === 'self_host' || l.contractType === 'joint_host')
    );
  }, [contractLedgers]);

  // ========== 补充协议：可作为"关联主合同"下拉的候选列表（同 contractNature + 同合同类型的主合同） ==========
  const primaryOptions = useMemo(() => {
    return contractLedgers
      .filter(
        (l) =>
          l.contractNature === 'non_procurement' &&
          (l.contractType === 'self_host' || l.contractType === 'joint_host') &&
          l.contractTier !== 'supplement' &&
          (l.status === 'draft' ||
            l.status === 'pending' ||
            l.status === 'approved' ||
            l.status === 'active'),
      )
      .map((l) => ({
        value: l.id,
        label: `${l.contractNo} — ${l.contractName}（¥${(l.amount || 0).toLocaleString()}）`,
      }));
  }, [contractLedgers]);

  // ========== 状态筛选 ==========
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // ========== 弹窗状态 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ContractLedger | null>(null);
  const [form, setForm] = useState<Partial<ContractLedger>>({});

  // ========== 补充序号自动计算（依赖 form.parentContractId，所以必须在 form 声明之后）==========
  const currentSupplementCount = useMemo(() => {
    if (!form.parentContractId) return 0;
    return contractLedgers.filter(
      (l) =>
        l.parentContractId === form.parentContractId &&
        l.contractTier === 'supplement',
    ).length;
  }, [contractLedgers, form.parentContractId]);

  const filteredList = useMemo(() => {
    if (statusFilter === 'all') return list;
    return list.filter((l) => l.status === statusFilter);
  }, [list, statusFilter]);

  // ========== 打开新增 ==========
  const openAdd = () => {
    setEditing(null);
    setForm({
      contractNature: 'non_procurement',
      contractTier: 'primary',
      supplementAmount: undefined,
      supplementType: 'price_change',
      supplementIndex: 1,
      formation: 'exhibition_host',
      contractType: 'self_host',
      isModelText: true,
      archiveStatus: 'not_started',
      status: 'draft',
      guaranteeEvaluation: { isOpen: false },
      assessmentManagement: null,
      yearlyEvaluation: false,
      enableExpireAlert: true,
      businessCategory: undefined,
      isOnsite: undefined,
      // 🆕 合同时间：默认长期有效，生效时间留空由用户填
      effectDateTime: '',
      validityStart: '',
      isLongTerm: true,
    });
    setModalOpen(true);
  };

  // ========== 打开编辑草稿 ==========
  const openEdit = (row: ContractLedger) => {
    setEditing(row);
    setForm({ ...row });
    setModalOpen(true);
  };

  // ========== 字段更新 ==========
  const update = (patch: Partial<ContractLedger>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  // ========== 保存 ==========
  const save = (submit: boolean) => {
    const now = getNowString();
    const finalForm: Partial<ContractLedger> = {
      ...form,
      contractNature: 'non_procurement', // 强制兜底
      status: submit ? 'pending' : 'draft',
    };

    if (editing) {
      updateContractLedger(editing.id, finalForm);
    } else {
      const newLedger: ContractLedger = {
        id: 'CL' + Date.now() + Math.random().toString(36).slice(2, 7),
        contractId: finalForm.contractNo || '',
        contractNo: finalForm.contractNo || '',
        contractName: finalForm.contractName || '未命名合同',
        contractNature: 'non_procurement',
        category: 'procurement',
        contractType: finalForm.contractType as NonProcurementContractType,
        formation: finalForm.formation as NonProcurementFormation,
        winningDate: finalForm.winningDate,
        isModelText: finalForm.isModelText ?? true,
        handlingDepartment: finalForm.handlingDepartment,
        handler: finalForm.handler,
        handlerContact: finalForm.handlerContact,
        counterpartyName: finalForm.counterpartyName,
        counterpartyContact: finalForm.counterpartyContact,
        mainContent: finalForm.mainContent,
        amount: finalForm.amount,
        businessCategory: finalForm.businessCategory,
        archiveStatus: finalForm.archiveStatus ?? 'not_started',
        remark: finalForm.remark,
        status: finalForm.status as ContractLedger['status'],
        biddingId: finalForm.biddingId,
        biddingNo: finalForm.biddingNo,
        projectName: finalForm.projectName,
        guaranteeEvaluation: finalForm.guaranteeEvaluation ?? { isOpen: false },
        assessmentManagement: finalForm.assessmentManagement ?? null,
        yearlyEvaluation: finalForm.yearlyEvaluation ?? false,
        enableExpireAlert: finalForm.enableExpireAlert ?? true,
        enablePaidAlert: finalForm.enablePaidAlert ?? true,
        enableEvalAlert: finalForm.enableEvalAlert ?? true,
        isOnsite: finalForm.isOnsite,
        detailLinks: finalForm.detailLinks ?? [],
      };
      addContractLedger(newLedger);
    }

    setModalOpen(false);
    setEditing(null);
  };

  // ========== 头部统计 ==========
  const counts = useMemo(() => {
    return {
      total: list.length,
      draft: list.filter((l) => l.status === 'draft').length,
      pending: list.filter((l) => l.status === 'pending').length,
      approved: list.filter((l) => ['approved', 'active'].includes(l.status)).length,
    };
  }, [list]);

  const formationOptions = Object.entries(NON_PROCUREMENT_FORMATION_LABELS).map(([v, l]) => ({
    value: v,
    label: l,
  }));
  const contractTypeOptions = Object.entries(NON_PROCUREMENT_CONTRACT_TYPE_LABELS).map(([v, l]) => ({
    value: v,
    label: l,
  }));

  // ========== 渲染 ==========
  return (
    <div className="p-6 space-y-4">
      {/* 顶部说明卡片 */}
      <Card className="bg-gradient-to-r from-green-50 to-emerald-50 border-green-100">
        <div className="px-5 py-4 text-sm text-green-700">
          📋 <b>自办展与合办展合同新增入口</b> — 合同名称/类型/中标时间等根据前期招采流程自动带入。
          合同履约评价/考核绑定/终止/归档等全生命周期操作请前往「合同台账」。
        </div>
      </Card>

      {/* 工具栏 */}
      <Card>
        <div className="flex items-center justify-between px-5 py-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm text-slate-500 mr-1">筛选：</span>
            {[
              { key: 'all', label: `全部(${counts.total})` },
              { key: 'draft', label: `草稿(${counts.draft})` },
              { key: 'pending', label: `待审批(${counts.pending})` },
              { key: 'approved', label: `已通过(${counts.approved})` },
            ].map((item) => (
              <button
                key={item.key}
                onClick={() => setStatusFilter(item.key)}
                className={`px-3 py-1.5 text-sm rounded-lg transition-all ${
                  statusFilter === item.key
                    ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-md'
                    : 'bg-white border border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-indigo-500'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <FeatureHelpButton content={PROCUREMENT_HELP.contractExhibition} />
            <PrimaryButton onClick={openAdd}>+ 新增自办展与合办展合同</PrimaryButton>
          </div>
        </div>
      </Card>

      {/* 列表表格 */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-left border-b border-slate-200">
                <th className="px-4 py-3 font-medium">合同性质</th>
                <th className="px-4 py-3 font-medium">合同名称</th>
                <th className="px-4 py-3 font-medium">合同编号</th>
                <th className="px-4 py-3 font-medium">合同类型</th>
                <th className="px-4 py-3 font-medium">合同形成方式</th>
                <th className="px-4 py-3 font-medium">中标时间</th>
                <th className="px-4 py-3 font-medium">经办部门</th>
                <th className="px-4 py-3 font-medium">对方单位</th>
                <th className="px-4 py-3 font-medium text-right">合同金额(元)</th>
                <th className="px-4 py-3 font-medium">资金流向</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium text-center">操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-slate-400">
                    暂无数据
                  </td>
                </tr>
              )}
              {filteredList.map((row) => {
                const sb = STATUS_BADGE[row.status] || { text: row.status, variant: 'default' };
                return (
                  <tr
                    key={row.id}
                    className="border-b border-slate-100 hover:bg-indigo-50/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Badge variant={row.contractTier === 'supplement' ? 'warning' : 'info'}>
                        非招采类 · {row.contractTier === 'supplement' ? '补充协议' : '主合同'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800 max-w-[200px] truncate" title={row.contractName}>
                      {row.contractName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{row.contractNo}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {NON_PROCUREMENT_CONTRACT_TYPE_LABELS[row.contractType as NonProcurementContractType] || row.contractType}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {NON_PROCUREMENT_FORMATION_LABELS[row.formation as NonProcurementFormation] || row.formation}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{row.winningDate || '-'}</td>
                    <td className="px-4 py-3 text-slate-600">{row.handlingDepartment || '-'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[160px] truncate" title={row.counterpartyName}>
                      {row.counterpartyName || '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-700">
                      {row.amount != null ? row.amount.toFixed(2) : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-slate-500">
                        {BUSINESS_CATEGORY_LABELS[row.businessCategory as 'expense' | 'income' | 'other'] || row.businessCategory || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={sb.variant}>{sb.text}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {row.status === 'draft' && (
                          <button
                            onClick={() => openEdit(row)}
                            className="text-indigo-500 hover:text-indigo-700 text-xs px-2 py-1 rounded hover:bg-indigo-50"
                          >
                            编辑草稿
                          </button>
                        )}
                        {row.status === 'draft' && (
                          <button
                            onClick={() => openEdit(row)}
                            className="text-green-500 hover:text-green-700 text-xs px-2 py-1 rounded hover:bg-green-50"
                          >
                            提交审批
                          </button>
                        )}
                        {(row.status === 'pending' || row.status === 'approved' || row.status === 'active') && (
                          <span className="text-slate-300 text-xs">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ============ 表单弹窗 ============ */}
      <Modal
        open={modalOpen}
        title={editing ? '编辑自办展与合办展合同草稿' : '新增自办展与合办展合同'}
        onClose={() => setModalOpen(false)}
        size="xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <DefaultButton onClick={() => setModalOpen(false)}>取消</DefaultButton>
            <DefaultButton onClick={() => save(false)}>保存草稿</DefaultButton>
            <PrimaryButton onClick={() => save(true)}>提交审批</PrimaryButton>
          </div>
        }
      >
        <ContractExhibitionForm
          form={form}
          update={update}
          biddings={biddings}
          procurementDemands={procurementDemands}
          isEdit={!!editing}
          contractLedgers={contractLedgers}
          supplierAgents={supplierAgents}
          primaryOptions={primaryOptions}
          currentSupplementCount={currentSupplementCount}
        />
      </Modal>
    </div>
  );
}

// ============== 表单子组件 ==============
interface FormProps {
  form: Partial<ContractLedger>;
  update: (patch: Partial<ContractLedger>) => void;
  biddings: Bidding[];
  procurementDemands: ProcurementDemand[];
  isEdit: boolean;
  contractLedgers: ContractLedger[];
  /** 🆕 代理商档案（形成方式=代理合同时，对方单位从这里下拉选择） */
  supplierAgents: SupplierAgent[];
  primaryOptions: Array<{ value: string; label: string }>;
  currentSupplementCount: number;
}

function ContractExhibitionForm({ form, update, biddings, procurementDemands, isEdit, contractLedgers, supplierAgents, primaryOptions, currentSupplementCount }: FormProps) {
  const formationOptions = Object.entries(NON_PROCUREMENT_FORMATION_LABELS).map(([v, l]) => ({ value: v, label: l }));
  // 🆕 代理合同模式：对方单位改为下拉选择代理商（其余形成方式保持手填）
  const isAgency = form.formation === 'agency_contract';
  const selectedAgent = supplierAgents.find((a) => a.id === form.supplierId);
  const contractTypeOptions = Object.entries(NON_PROCUREMENT_CONTRACT_TYPE_LABELS)
    .filter(([v]) => v === 'self_host' || v === 'joint_host')
    .map(([v, l]) => ({ value: v, label: l }));

  // 🆕 PL-01: 子组件内的明细相关变量（供 checkbox 表格使用）
  const currentDemand = form.demandId
    ? procurementDemands.find((d) => d.id === form.demandId) ?? null
    : null;
  const currentDemandDetails = currentDemand?.details ?? [];
  const selectedDetailIds = new Set((form.detailLinks ?? []).map((l) => l.detailId));
  const toggleDetailLink = (detailId: string, checked: boolean) => {
    const cur = (form.detailLinks ?? []).filter((l) => l.detailId !== detailId);
    if (checked && form.demandId) {
      cur.push({ detailId, demandId: form.demandId, demandNo: form.demandNo });
    }
    update({ detailLinks: cur });
  };

  // ========== 关联采购需求自动带入 ==========
  // 自办展/合办展合同属于 non_procurement，不需要从需求推导 contractType/formation
  // 但仍可带入项目名称、对方单位、金额等通用字段
  const handleDemandChange = (demandId: string) => {
    const demand = procurementDemands.find((d) => d.id === demandId);
    if (!demand) return;
    // 需求关联的工单
    const bidding = biddings.find((b) => b.id === demand.relatedOrderId || b.demandId === demand.id);

    // ====== 自动回填规则：仅带入通用字段，contractType/formation 由用户手动选择 ======
    const patch: Partial<ContractLedger> = {
      biddingId: bidding?.id || '',
      biddingNo: bidding?.biddingNo || '',
      demandId: demand.id,
      demandNo: demand.demandNo,

      projectName: bidding?.projectName || demand.projectName,
      contractName: bidding?.projectName || demand.projectName || '',
      counterpartyName: bidding?.winningSupplierName || '',
      winningDate: bidding?.awardTime || demand.approveTime || '',

      demandDepartment: demand.applicantDept || '',
      handler: bidding?.procurementHandler || demand.applicant || '',
      mainContent: demand.reason || demand.projectDescription || '',
      terminationDate: demand.requiredDeliveryDate || '',

      handlingDepartment: bidding?.implementationUnit || '',
      counterpartyContact: bidding?.winningSupplierLegalPerson || '',
      supplierId: bidding?.winningSupplierId || '',
    };

  if (demand.estimatedAmount != null && demand.estimatedAmount > 0) {
      patch.amount = demand.estimatedAmount;
    }

    // 🆕 PL-01: 选完关联需求 → 自动初始化 detailLinks（默认全选该需求所有明细行）
    const allDetails = Array.isArray(demand.details) ? demand.details : [];
    patch.detailLinks = allDetails.map((d) => ({
      demandId: demand.id,
      demandNo: demand.demandNo,
      detailId: d.id,
    }));

    update(patch);
  };

  /**
   * 关联采购需求下拉选项
   * 筛选条件：needContract='yes'（走标准链路的）且已立项通过且有工单
   * ⚠️ needContract='no_link'/'no_none' 的需求不进入合同签订链路
   */
  const demandOptions = [
    { value: '', label: '-- 选择关联采购需求（可选）--' },
    ...procurementDemands
      .filter((d) => {
        const nc = d.needContract ?? 'yes';
        return nc === 'yes'; // 只有 yes 走标准链路进合同签订
      })
      .filter((d) => d.status === 'confirm_approved')
      .map((d) => ({
        value: d.id,
        label: `${d.demandNo} · ${d.projectName || '(无项目名)'}`,
      })),
  ];

  return (
    <div className="max-h-[72vh] overflow-y-auto px-6 py-4 space-y-5">
      {/* ========== 916文档 一、基本信息 ========== */}
      <Section title="📋 基本信息（按916文档L14字段顺序）">
        <div className="grid grid-cols-2 gap-4">
          {/* ===== 合同层级字段组 — 最顶部 ===== */}
          <ContractTierField
            tier={form.contractTier || 'primary'}
            onChangeTier={(t) =>
              update({
                contractTier: t,
                // 切换成补充协议时，自动带序号；切回主合同时清掉
                supplementIndex:
                  t === 'supplement' ? (currentSupplementCount + 1) : 1,
                parentContractId: t === 'supplement' ? form.parentContractId : undefined,
              })
            }
            contractNature="non_procurement"
            primaryOptions={primaryOptions}
            parentContractId={form.parentContractId}
            onChangeParent={(id) =>
              update({
                parentContractId: id,
                // 切换主合同后自动重新算补充序号
                supplementIndex: id
                  ? contractLedgers.filter(
                      (l) =>
                        l.parentContractId === id &&
                        l.contractTier === 'supplement',
                    ).length + 1
                  : 1,
              })
            }
            supplementAmount={form.supplementAmount}
            onChangeSupplementAmount={(v) => update({ supplementAmount: v })}
            supplementType={form.supplementType}
            onChangeSupplementType={(v) => update({ supplementType: v })}
            supplementIndex={form.supplementIndex}
            onChangeSupplementIndex={(v) => update({ supplementIndex: v })}
            disabled={isEdit}
          />

          {/* ===== 第一行：合同名称 ===== */}
          <Input
            label="合同名称 *"
            required
            value={form.contractName || ''}
            onChange={(e) => update({ contractName: e.target.value })}
            placeholder="自办展与合办展合同名称"
          />

          {/* 🆕 所属项目：选关联需求后自动从需求 projectName 带出，也可手动填写，非必填 */}
          <Input
            label="所属项目"
            value={form.projectName || ''}
            onChange={(e) => update({ projectName: e.target.value })}
            placeholder={form.demandId ? '已从关联需求自动带出，可修改' : '合同所属项目名称（选填，付款申请时自动带出）'}
          />

          {/* ===== 第二行：合同类型 + 合同形成方式 ===== */}
          <Select
            label="合同类型 *"
            required
            options={contractTypeOptions}
            value={form.contractType as string || ''}
            onChange={(e) => update({ contractType: e.target.value as NonProcurementContractType })}
            placeholder="选择合同类型（自办展/合办展）"
          />
          <Select
            label="合同形成方式 *"
            required
            options={formationOptions}
            value={form.formation as string || ''}
            onChange={(e) => update({ formation: e.target.value as NonProcurementFormation })}
            placeholder="选择合同形成方式"
          />

          {/* ===== 第三行：合同编号 ===== */}
          <Input
            label="合同编号 *"
            required
            value={form.contractNo || ''}
            onChange={(e) => update({ contractNo: e.target.value })}
            placeholder="手工输入，如：HT-202609001"
          />

          {/* 🆕 生效时间（精确到时分） */}
          <div className="w-64">
            <label className="block text-[13px] font-medium text-slate-700 mb-1">
              合同生效时间
              <span className="text-slate-400 font-normal">（精确到时分）</span>
            </label>
            <input
              type="datetime-local"
              value={form.effectDateTime || ''}
              onChange={(e) => update({ effectDateTime: e.target.value })}
              className="h-9 px-3 w-full border border-slate-300 rounded-lg text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-500 transition"
              step="60"
            />
          </div>

          {/* 🆕 合同有效期（起止 + 长期开关） */}
          <div className="w-full">
            <label className="block text-[13px] font-medium text-slate-700 mb-1">
              合同有效期
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="datetime-local"
                value={form.validityStart || ''}
                onChange={(e) => update({ validityStart: e.target.value })}
                className="h-9 px-3 w-52 border border-slate-300 rounded-lg text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-500 transition disabled:bg-slate-100 disabled:text-slate-400"
                step="60"
                placeholder="起始时间"
              />
              <span className="text-slate-400 text-sm">→</span>
              <input
                type="datetime-local"
                disabled={form.isLongTerm === true}
                value={form.validityEnd || ''}
                onChange={(e) => update({ validityEnd: e.target.value })}
                className="h-9 px-3 w-52 border border-slate-300 rounded-lg text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-500 transition disabled:bg-slate-100 disabled:text-slate-400"
                step="60"
                placeholder={form.isLongTerm ? '长期有效（不填）' : '结束时间'}
              />
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.isLongTerm === true}
                  onChange={(e) => update({
                    isLongTerm: e.target.checked,
                    validityEnd: e.target.checked ? undefined : form.validityEnd,
                  })}
                  className="w-4 h-4 accent-indigo-500"
                />
                <span className="text-sm text-slate-700">长期有效</span>
              </label>
            </div>
          </div>

          {/* ===== 第四行：示范文本 + 是否展会现场相关 ===== */}
          <div className="flex items-end gap-4">
            <span className="text-sm text-slate-700 pb-2 mr-2">示范文本 *</span>
            <label className="flex items-center gap-2 cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={form.isModelText === true}
                onChange={() => update({ isModelText: true })}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm text-slate-700">是</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer pb-2">
              <input
                type="checkbox"
                checked={form.isModelText === false}
                onChange={() => update({ isModelText: false })}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm text-slate-700">否</span>
            </label>
          </div>
          {/* 是否展会现场相关 */}
          <div className="flex items-end gap-3 pb-2">
            <span className="text-sm text-slate-700">是否展会现场相关</span>
            <button
              type="button"
              onClick={() => update({ isOnsite: !form.isOnsite })}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ${
                form.isOnsite ? 'bg-gradient-to-r from-indigo-500 to-purple-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                  form.isOnsite ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
            <span className={`text-xs ${form.isOnsite ? 'text-indigo-600' : 'text-slate-400'}`}>
              {form.isOnsite ? '是' : '否'}
            </span>
          </div>
        </div>
      </Section>

      {/* ========== 916文档 二、合同当事人 ========== */}
      <Section title="👥 合同当事人（916文档L15-16）">
        <div className="grid grid-cols-2 gap-6">
          {/* 我方单位 */}
          <div>
            <div className="text-xs text-slate-500 mb-2 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>我方单位
            </div>
            <div className="space-y-3">
              <Input label="经办部门 *" required value={form.handlingDepartment || ''}
                onChange={(e) => update({ handlingDepartment: e.target.value })} placeholder="如：采购部" />
              <Input label="经办人 *" required value={form.handler || ''}
                onChange={(e) => update({ handler: e.target.value })} />
              <Input label="联系方式 *" required value={form.handlerContact || ''}
                onChange={(e) => update({ handlerContact: e.target.value })} placeholder="电话/邮箱" />
            </div>
          </div>
          {/* 对方单位 */}
          <div>
            <div className="text-xs text-slate-500 mb-2 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>对方单位
            </div>
            <div className="space-y-3">
              {isAgency ? (
                <>
                  {/* 🆕 代理合同：对方单位 = 代理商档案下拉（合同 supplierId 存代理商档案 ID，付款申请按此带出收款账户） */}
                  <Select
                    label="代理商（对方单位） *"
                    required
                    options={[
                      { value: '', label: '-- 请选择代理商 --' },
                      ...supplierAgents.filter((a) => a.status === 'enabled').map((a) => ({ value: a.id, label: a.name })),
                    ]}
                    value={form.supplierId || ''}
                    onChange={(e) => {
                      const agent = supplierAgents.find((a) => a.id === e.target.value);
                      update({
                        supplierId: e.target.value || undefined,
                        counterpartyName: agent?.name || '',
                        counterpartyContact: agent?.contact || '',
                      });
                    }}
                    placeholder="形成方式=代理合同时从代理商档案选择"
                  />
                  {!form.supplierId && form.counterpartyName && (
                    <p className="text-xs text-amber-600">⚠ 当前对方单位为手填值未关联代理商档案，请从下拉选择代理商</p>
                  )}
                  {selectedAgent && (
                    <div className="rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-slate-600 space-y-0.5">
                      <div>联系人：<b className="text-slate-800">{selectedAgent.contact}</b> · 联系电话：<b className="text-slate-800">{selectedAgent.phone}</b></div>
                      <div>地址：{selectedAgent.address || '-'}</div>
                      <div>开户行：<b className="text-emerald-700">{selectedAgent.bankName || '-'}</b> · 银行账号：<b className="text-emerald-700">{selectedAgent.bankAccountNo || '-'}</b></div>
                      <div className="text-slate-400">收款账户信息在付款申请时自动从代理商档案带出</div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <Input label="单位名称 *" required value={form.counterpartyName || ''}
                    onChange={(e) => update({ counterpartyName: e.target.value })} placeholder="中标供应商全称" />
                  <Input label="负责人" value={form.counterpartyContact || ''}
                    onChange={(e) => update({ counterpartyContact: e.target.value })} placeholder="对方项目负责人" />
                </>
              )}
            </div>
          </div>
        </div>
      </Section>

      {/* ========== 916文档 三、合同内容与金额 ========== */}
      <Section title="📝 合同内容与金额（916文档L14）">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              合同主要内容 <span className="text-red-500">*</span>
            </label>
            <textarea
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              value={form.mainContent || ''}
              onChange={(e) => update({ mainContent: e.target.value })}
              placeholder="简要描述合同主要内容、范围、标准等"
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Input
              label="合同状态 *"
              required
              value={form.status || 'draft'}
              onChange={(e) => update({ status: e.target.value as ContractLedger['status'] })}
              placeholder="draft/pending/active/..."
            />
            <Input
              label="合同金额（元）*"
              required
              type="number"
              step="0.01"
              value={form.amount ?? ''}
              onChange={(e) => update({ amount: e.target.value ? Number(e.target.value) : undefined })}
              placeholder="0.00"
            />
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">资金流向分类 <span className="text-red-500">*</span></label>
              <select
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                value={form.businessCategory || ''}
                onChange={(e) => update({ businessCategory: (e.target.value || undefined) as 'expense' | 'income' | 'other' | undefined })}
              >
                <option value="">请选择</option>
                <option value="expense">支出合同</option>
                <option value="income">收入合同</option>
                <option value="other">其他合同</option>
              </select>
            </div>
          </div>
          {/* 🆕 是否敞口合同（付款申请金额上限校验用） */}
          <div className="mt-3 flex items-center gap-2 p-3 bg-orange-50/60 border border-orange-200 rounded-lg">
            <input
              type="checkbox"
              id="cex-open-amount"
              checked={form.isOpenAmount ?? false}
              onChange={(e) => update({ isOpenAmount: e.target.checked })}
              className="w-4 h-4 rounded"
            />
            <label htmlFor="cex-open-amount" className="cursor-pointer">
              <span className="text-sm font-medium text-orange-800">是否敞口合同</span>
              <span className="text-xs text-orange-600 ml-2">勾选后：付款申请支付金额可超过合同总金额（如框架类持续采购合同）；不勾选：累计付款不得超过合同总金额</span>
            </label>
          </div>
          {/* 🆕 对方收款信息（对公三要素，非必填，付款申请选合同后自动带出）——仅资金流向=支出合同显示（收入/其他合同对方不收款，无需填写） */}
          {form.businessCategory === 'expense' && (
          <div className="mt-3">
            <div className="text-sm font-medium text-slate-700 mb-2">对方收款信息（对公三要素，非必填；付款申请时自动带出，合同未填则在付款申请中填写）</div>
            <div className="grid grid-cols-3 gap-4">
              <Input
                label="对方户名"
                value={form.payeeAccountName || ''}
                onChange={(e) => update({ payeeAccountName: e.target.value || undefined })}
                placeholder="默认取对方单位名称"
              />
              <Input
                label="对方开户行名称"
                value={form.payeeBankName || ''}
                onChange={(e) => update({ payeeBankName: e.target.value || undefined })}
                placeholder="如：中国工商银行长沙会展支行"
              />
              <Input
                label="对方银行账号"
                value={form.payeeBankAccountNo || ''}
                onChange={(e) => update({ payeeBankAccountNo: e.target.value || undefined })}
                placeholder="对方对公收款银行账号"
              />
            </div>
          </div>
          )}
        </div>
      </Section>

      {/* ========== 916文档 四、附件 ========== */}
      <Section title="📎 附件（916文档L14-合同审批表/合同盖章附件）">
        <div className="grid grid-cols-2 gap-4">
          <div className="p-3 border-2 border-dashed border-slate-300 rounded-lg text-center hover:border-indigo-400 cursor-pointer transition-colors">
            <div className="text-slate-400 text-2xl mb-1">📄</div>
            <div className="text-sm text-slate-600">合同审批表 *</div>
            <div className="text-xs text-slate-400 mt-1">点击上传（占位）</div>
          </div>
          <div className="p-3 border-2 border-dashed border-slate-300 rounded-lg text-center hover:border-indigo-400 cursor-pointer transition-colors">
            <div className="text-slate-400 text-2xl mb-1">📑</div>
            <div className="text-sm text-slate-600">合同盖章附件 *</div>
            <div className="text-xs text-slate-400 mt-1">点击上传（占位）</div>
          </div>
        </div>
      </Section>

      {/* ========== 916文档 五、招采类独有设置 ========== */}
      <Section title="⭐ 招采类独有设置（916文档L17-18）" tone="amber">
        <div className="grid grid-cols-1 gap-4">
          {/* 合同到期预警 */}
          <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg">
            <label className="flex items-center gap-2 cursor-pointer pt-6">
              <input
                type="checkbox"
                checked={form.enableExpireAlert ?? true}
                onChange={(e) => update({ enableExpireAlert: e.target.checked })}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm font-medium text-amber-800">🔔 合同到期预警</span>
            </label>
          </div>
        </div>
        <p className="text-xs text-amber-600 mt-2">
          💡 关闭"合同到期预警"后合同台账顶部到期预警条不显示该合同。
        </p>
      </Section>

      {/* ========== 916文档 六、备注 ========== */}
      <Section title="📝 备注">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">备注</label>
          <textarea
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            value={form.remark || ''}
            onChange={(e) => update({ remark: e.target.value })}
            placeholder="补充说明"
          />
        </div>
      </Section>
    </div>
  );
}

// ============== Section 辅助组件 ==============
interface SectionProps {
  title: string;
  children: React.ReactNode;
  tone?: 'default' | 'blue' | 'amber' | 'green';
}
function Section({ title, children, tone = 'default' }: SectionProps) {
  const toneMap = {
    default: 'border-slate-200 bg-white',
    blue: 'border-blue-200 bg-blue-50/40',
    amber: 'border-amber-200 bg-amber-50/40',
    green: 'border-green-200 bg-green-50/40',
  };
  return (
    <div className={`rounded-lg border ${toneMap[tone]} p-4`}>
      <h4 className="text-sm font-semibold text-slate-700 mb-3">{title}</h4>
      {children}
    </div>
  );
}
