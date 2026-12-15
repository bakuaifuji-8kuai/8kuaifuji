import { useMemo, useRef, useState } from 'react';
import { useStore } from '@/store/useStore';
import Card from '@/components/common/Card';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import Badge from '@/components/common/Badge';
import Modal from '@/components/common/Modal';
import Input from '@/components/common/Input';
import Select from '@/components/common/Select';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import ContractPickerModal from '@/components/common/ContractPickerModal';
import { genSerialNo, SERIAL_CONFIG } from '@/utils/serialNumber';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';
import type {
  PaymentRequest,
  PaymentRequestStatus,
  PaymentAttachment,
  PaymentAttachmentType,
  Attachment,
  ContractLedger,
} from '@/types';
import {
  PAYMENT_REQUEST_STATUS_LABELS,
  PAYMENT_ATTACHMENT_TYPE_LABELS,
  PROCUREMENT_CONTRACT_TYPE_LABELS,
  NON_PROCUREMENT_CONTRACT_TYPE_LABELS,
} from '@/types';

/**
 * 合同付款申请（招采及合约管理 > 顶层菜单，付款申请类第一个菜单）
 *
 * 本页面面向普通支出合同的付款（非代理分成、非保证金）；原「自办展付款申请」已于 2026-12-15 下线。
 *
 * 业务规则（一切数据皆有源）：
 * 1. 可选合同 = 招采类 + 非招采类中「资金流向为流出（businessCategory=expense）+ 状态=执行中（active）」的合同；
 *    收入合同（isSalesContract / businessCategory=income）与草稿/待审批/终止/到期合同不可选
 * 2. 选择合同后自动带出合同基本信息（编号/名称/性质/供应商单位/金额/敞口标记等），留存快照；
 *    对方收款银行账号优先从合同「对方收款信息」带出，合同未填则本单手填
 * 3. 本次付款金额直接填写；敞口合同（isOpenAmount=true）支付金额可超过合同总金额，
 *    非敞口合同累计付款不得超过合同总金额（保存/提交时双重校验）；
 *    剩余可付始终显示计算值（合同金额-累计-本次，敞口超额为负数红色警示），敞口/非敞口标识在合同信息卡展示
 * 4. 累计付款金额 = 该合同已审批通过（approved）付款申请合计（与支出台账已支付口径一致）+ 本单金额
 * 5. 审批流：草稿 → 提交待审批 → 通过/驳回（复用付款申请审批流）
 * 6. 数据底座 paymentRequests，本页面单据 paymentKind='contract_general'（自办展付款申请下线后为本表唯一常规付款入口）
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */
const EXPENSE_DEPARTMENTS = ['展览部', '市场部', '宣传部', '活动部', '行政部', '技术部', '工程部', '招商部', '采购部', '财务部', '销售运营部', '会议餐饮部', '保洁绿化部', '综合管理部'];

/** 我方出账户名兜底常量（未设置基本户时付款户名使用） */
const OUR_COMPANY_NAME = '长沙国际会展中心管理有限公司';

const STATUS_BADGE: Record<PaymentRequestStatus, 'default' | 'warning' | 'success' | 'danger'> = {
  draft: 'default',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

const fmt = (v?: number) => (v == null ? '-' : `¥${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export default function ContractPaymentRequestPage() {
  const paymentRequests = useStore((s) => s.paymentRequests);
  const addPaymentRequest = useStore((s) => s.addPaymentRequest);
  const updatePaymentRequest = useStore((s) => s.updatePaymentRequest);
  const deletePaymentRequest = useStore((s) => s.deletePaymentRequest);
  const contractLedgers = useStore((s) => s.contractLedgers);
  const contractArchives = useStore((s) => s.contractArchives);
  const paymentAccounts = useStore((s) => s.paymentAccounts);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 可付款合同：招采类 + 非招采类中资金流向为流出（支出）且状态=执行中 ==========
  const payableContracts = useMemo(() => {
    return contractLedgers.filter(
      (c) => !c.isSalesContract && c.businessCategory === 'expense' && c.status === 'active',
    );
  }, [contractLedgers]);

  /** 按合同 id 反查合同性质（招采/非招采徽章渲染用） */
  const contractNatureOf = (contractId?: string) =>
    contractLedgers.find((c) => c.id === contractId)?.contractNature;

  /** 业务类型标签：按合同性质分发到招采/非招采两套字典（选合同后自动带出） */
  const contractTypeLabelOf = (type?: string) => {
    if (!type) return '-';
    return (PROCUREMENT_CONTRACT_TYPE_LABELS as Record<string, string>)[type]
      || (NON_PROCUREMENT_CONTRACT_TYPE_LABELS as Record<string, string>)[type]
      || type;
  };

  // ========== 本页面单据：paymentKind='contract_general' ==========
  const pageRequests = useMemo(
    () => paymentRequests.filter((r) => r.paymentKind === 'contract_general'),
    [paymentRequests],
  );

  // ========== 搜索筛选（字段尽量多：应用式） ==========
  const [f, setF] = useState({
    paymentNo: '', contractKw: '', nature: '', counterpartyKw: '',
    handlingDepartment: '', status: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });
  const [applied, setApplied] = useState<typeof f>({
    paymentNo: '', contractKw: '', nature: '', counterpartyKw: '',
    handlingDepartment: '', status: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });

  const filteredData = useMemo(() => {
    return [...pageRequests]
      .sort((a, b) => (b.createTime || '').localeCompare(a.createTime || ''))
      .filter((r) => {
        if (applied.paymentNo && !r.paymentNo.toLowerCase().includes(applied.paymentNo.toLowerCase())) return false;
        if (applied.contractKw) {
          const kw = applied.contractKw.toLowerCase();
          const hit = r.contractNo?.toLowerCase().includes(kw) || r.contractName?.toLowerCase().includes(kw);
          if (!hit) return false;
        }
        if (applied.nature) {
          const nature = contractNatureOf(r.contractId);
          if (applied.nature === 'procurement' && nature !== 'procurement') return false;
          if (applied.nature === 'non_procurement' && nature !== 'non_procurement') return false;
        }
        if (applied.counterpartyKw && !(r.counterpartyName || '').includes(applied.counterpartyKw)) return false;
        if (applied.handlingDepartment && r.handlingDepartment !== applied.handlingDepartment) return false;
        if (applied.status && r.status !== applied.status) return false;
        const ct = (r.createTime || '').slice(0, 10);
        if (applied.dateFrom && ct < applied.dateFrom) return false;
        if (applied.dateTo && ct > applied.dateTo) return false;
        if (applied.amountMin && (r.requestAmount || 0) < Number(applied.amountMin)) return false;
        if (applied.amountMax && (r.requestAmount || 0) > Number(applied.amountMax)) return false;
        return true;
      });
  }, [pageRequests, applied, contractLedgers]);

  // ========== 顶部汇总 ==========
  const totals = useMemo(() => {
    const sum = (list: PaymentRequest[]) => list.reduce((s, r) => s + (r.requestAmount || 0), 0);
    return {
      count: pageRequests.length,
      amount: sum(pageRequests),
      pending: sum(pageRequests.filter((r) => r.status === 'pending')),
      approved: sum(pageRequests.filter((r) => r.status === 'approved')),
    };
  }, [pageRequests]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRequest | null>(null);
  const [form, setForm] = useState<Partial<PaymentRequest>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<PaymentRequest>) => setForm((p) => ({ ...p, ...patch }));

  /** 该合同「已审批通过」付款申请的累计付款金额（与支出台账已支付口径一致；编辑时排除本单自身） */
  const committedAmountOf = (contractId: string, excludeId?: string) => {
    return paymentRequests
      .filter((r) => r.contractId === contractId && r.id !== excludeId && r.status === 'approved')
      .reduce((s, r) => s + (r.requestAmount || 0), 0);
  };

  /** 合同是否敞口（付款金额可超过合同总金额） */
  const isOpenAmountOf = (contractId?: string) =>
    !!contractLedgers.find((c) => c.id === contractId)?.isOpenAmount;

  const openAdd = () => {
    setEditing(null);
    // 付款账户三要素默认带出基本户（启用状态），未设置基本户时退回公司名兜底
    const primary = paymentAccounts.find((a) => a.isPrimary && (a.status || 'active') !== 'disabled');
    setForm({
      paymentKind: 'contract_general',
      requestAmount: undefined,
      // 经办部门/经办人默认取当前登录账户（选合同后仍由合同快照带出覆盖，可改）
      handlingDepartment: currentUser?.department || '',
      handler: currentUser?.name || '',
      payAccountName: primary?.accountName || OUR_COMPANY_NAME,
      payBankName: primary?.bankName || '',
      payBankAccountNo: primary?.bankAccountNo || '',
    });
    setModalOpen(true);
  };

  const openEdit = (row: PaymentRequest) => {
    if (row.status !== 'draft') { alert('只有草稿状态的付款申请可以编辑！'); return; }
    setEditing(row);
    setForm({ ...row });
    setModalOpen(true);
  };

  const openDetail = (row: PaymentRequest) => {
    setEditing(null);
    setForm({ ...row });
    setModalOpen(true);
  };

  /** 合同选择弹框确认 → 自动带出合同基本信息（快照）+ 对方收款信息 */
  const handleContractConfirm = (id: string | null) => {
    setPickerOpen(false);
    if (editing) return; // 详情/编辑态不允许换合同
    const c = payableContracts.find((x) => x.id === id);
    if (!c) {
      update({ contractId: '', contractNo: '', contractName: '', contractType: undefined, formation: undefined, contractAmount: undefined, counterpartyName: '', summary: '', receiptAccountName: '', receiptBankName: '', receiptBankAccountNo: '', projectName: '', handlingDepartment: '', handler: '' });
      return;
    }
    update({
      contractId: c.id,
      contractNo: c.contractNo,
      contractName: c.contractName,
      contractType: c.contractType,
      formation: c.formation,
      counterpartyName: c.counterpartyName || '',
      counterpartyContact: c.counterpartyContact || '',
      contractAmount: c.amount,
      summary: c.mainContent || '',
      // 所属项目：从合同 projectName 带出（招采合同取关联需求项目；合同无值可手填）
      projectName: c.projectName || '',
      // 经办信息：从合同台账带出可改（2026-12-15 财务填写口径）
      handlingDepartment: c.handlingDepartment || '',
      handler: c.handler || '',
      // 收款账户对公三要素：从合同「对方收款信息」带出（户名兜底取对方单位名；合同未填则本单手填）
      receiptAccountName: c.payeeAccountName || c.counterpartyName || '',
      receiptBankName: c.payeeBankName || '',
      receiptBankAccountNo: c.payeeBankAccountNo || '',
      // 切换合同后清掉金额相关（重新填写）与发票登记
      requestAmount: undefined,
      invoiceIsVat: undefined,
      invoiceTaxRate: undefined,
      invoiceTaxAmount: undefined,
    });
  };

  /** 本次付款金额直接填写（敞口合同可超合同总金额，非敞口在保存/提交时校验上限） */
  const handleAmountChange = (v: string) => {
    update({ requestAmount: v === '' ? undefined : Number(v) });
  };

  // ========== 发票登记（价税分离口径，2026-12-15 财务口径调整） ==========
  // 专票：选税率自动算税额（税额 = 付款金额 ÷ (1+税率) × 税率），可手改
  // 普票：税率禁用不可选（清空），税额纯手填，付款金额变化不自动重算
  const handleInvoiceVat = (v: string) => {
    if (v === '') update({ invoiceIsVat: undefined, invoiceTaxRate: undefined, invoiceTaxAmount: undefined });
    else if (v === 'false') update({ invoiceIsVat: false, invoiceTaxRate: undefined });
    else update({ invoiceIsVat: true });
  };

  const handleInvoiceTaxRate = (v: string) => {
    const rate = v === '' ? undefined : Number(v);
    const amt = rate != null && form.requestAmount && form.requestAmount > 0
      ? Math.round(form.requestAmount / (1 + rate / 100) * (rate / 100) * 100) / 100
      : undefined;
    update({ invoiceTaxRate: rate, invoiceTaxAmount: amt });
  };

  /** 付款金额变化时按当前税率重算税额（普票不重算，税额手填；税率未选则不动） */
  const handleAmountWithInvoice = (v: string) => {
    const amount = v === '' ? undefined : Number(v);
    if (form.invoiceIsVat === false) {
      update({ requestAmount: amount });
      return;
    }
    const rate = form.invoiceTaxRate;
    const amt = rate != null && amount && amount > 0
      ? Math.round(amount / (1 + rate / 100) * (rate / 100) * 100) / 100
      : undefined;
    update({ requestAmount: amount, invoiceTaxAmount: amt });
  };

  // ========== 付款说明材料上传（附件字段） ==========
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    // 上限只统计付款说明材料（票据类附件走操作项【影像】上传）
    const materialCount = (form.attachments || []).filter((a) => a.type === 'payment_material').length;
    if (materialCount + files.length > 5) {
      alert('付款说明材料最多上传 5 个文件（票据类附件请在列表操作项【影像】上传）！');
      return;
    }
    const added: PaymentAttachment[] = Array.from(files).map((file) => ({
      type: 'payment_material',
      file: {
        id: 'ATT' + Date.now() + Math.random().toString(36).slice(2, 6),
        fileName: file.name,
        filePath: URL.createObjectURL(file),
        fileSize: file.size,
        fileType: file.type,
        uploadTime: new Date().toISOString().slice(0, 19),
      } as Attachment,
    }));
    update({ attachments: [...(form.attachments || []), ...added] });
    e.target.value = '';
  };

  const removeAttachment = (fileId: string) => {
    update({ attachments: (form.attachments || []).filter((a) => a.file.id !== fileId) });
  };

  const fmtSize = (bytes: number) => (bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB');

  // ========== 操作项【影像】：票据附件管理（发票 PDF/XML 成对上传 + 票据影像；OCR 为演示占位） ==========
  const [imageRow, setImageRow] = useState<PaymentRequest | null>(null);
  const [imageUploadKind, setImageUploadKind] = useState<PaymentAttachmentType>('invoice_pdf');
  const imageFileRef = useRef<HTMLInputElement | null>(null);
  const MAX_INVOICE_FILES = 20;

  const openImages = (row: PaymentRequest) => {
    const latest = paymentRequests.find((x) => x.id === row.id) || row;
    setImageRow(latest);
    setImageUploadKind('invoice_pdf');
  };

  const imageKindAccept = (kind: PaymentAttachmentType) =>
    kind === 'invoice_pdf' ? '.pdf' : kind === 'invoice_xml' ? '.xml' : 'image/*';

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !imageRow) return;
    const cur = imageRow.attachments || [];
    if (cur.length + files.length > MAX_INVOICE_FILES) { alert(`票据附件最多上传 ${MAX_INVOICE_FILES} 个文件！`); return; }
    const added: PaymentAttachment[] = Array.from(files).map((file) => ({
      type: imageUploadKind,
      file: {
        id: 'ATT' + Date.now() + Math.random().toString(36).slice(2, 6),
        fileName: file.name,
        filePath: URL.createObjectURL(file),
        fileSize: file.size,
        fileType: file.type,
        uploadTime: new Date().toISOString().slice(0, 19),
      } as Attachment,
    }));
    const next = [...cur, ...added];
    updatePaymentRequest(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
    if (imageUploadKind === 'invoice_pdf') {
      alert('发票 PDF 已上传。数电票归档要求 PDF 与 XML 成对上传，请继续上传对应的发票 XML 文件！');
    }
    e.target.value = '';
  };

  const removeImageFile = (fileId: string) => {
    if (!imageRow) return;
    const next = (imageRow.attachments || []).filter((a) => a.file.id !== fileId);
    updatePaymentRequest(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
  };

  /** OCR 识别：演示占位，不实现真实识别 */
  const handleOcr = () => {
    alert('演示版未接入 OCR 识别能力：实际系统将对票据影像自动识别票面要素（发票号码/开票日期/价税合计等）并回填发票登记。');
  };

  /** 影像弹窗内按类别分组 */
  const imagesByKind = (kind: PaymentAttachmentType) =>
    (imageRow?.attachments || []).filter((a) => a.type === kind);

  // ========== 保存（草稿 / 提交审批） ==========
  const save = (submit: boolean) => {
    if (!form.contractId) { alert('请先选择合同（招采/非招采中资金流向为流出且执行中）！'); return; }
    if (form.requestAmount == null || form.requestAmount <= 0) { alert('请填写本次付款金额（元），必须大于 0！'); return; }
    const committed = committedAmountOf(form.contractId, editing?.id);
    const contract = contractLedgers.find((c) => c.id === form.contractId);
    // 敞口校验：非敞口合同累计付款不得超过合同总金额
    if (contract && !contract.isOpenAmount && form.contractAmount != null) {
      const after = committed + form.requestAmount;
      if (after > form.contractAmount) {
        alert(`非敞口合同累计付款不得超过合同总金额：已付款 ${committed.toLocaleString()} + 本次 ${form.requestAmount.toLocaleString()} = ${after.toLocaleString()}，超过合同总金额 ${form.contractAmount.toLocaleString()}！`);
        return;
      }
    }
    if (submit && (form.attachments || []).length === 0) {
      if (!confirm('提交审批前建议上传付款说明材料（合同付款条款、进度确认单、结算单等），确定不上传直接提交吗？')) return;
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const totalsWithThis = committed + (form.requestAmount || 0);

    const finalForm: Partial<PaymentRequest> = {
      ...form,
      paymentKind: 'contract_general',
      totalAppliedAmount: totalsWithThis,
      status: submit ? 'pending' : 'draft',
    };

    if (editing) {
      updatePaymentRequest(editing.id, finalForm);
    } else {
      const existingNos = paymentRequests.map((r) => r.paymentNo).filter(Boolean);
      const autoNo = genSerialNo(SERIAL_CONFIG.PAYMENT, existingNos);
      addPaymentRequest({
        ...(finalForm as PaymentRequest),
        id: 'PR' + Date.now() + Math.random().toString(36).slice(2, 6),
        paymentNo: autoNo,
        applicant: currentUser?.name || '测试用户',
        createTime: now,
      });
    }
    setModalOpen(false);
  };

  // ========== 审批（通过/驳回） ==========
  const [approveModal, setApproveModal] = useState<PaymentRequest | null>(null);
  const [approveAction, setApproveAction] = useState<'approved' | 'rejected'>('approved');
  const [approveRemark, setApproveRemark] = useState('');

  const openApprove = (row: PaymentRequest, action: 'approved' | 'rejected') => {
    setApproveAction(action);
    setApproveRemark('');
    setApproveModal(row);
  };

  const doApprove = () => {
    if (!approveModal) return;
    if (approveAction === 'rejected' && !approveRemark.trim()) { alert('驳回时请填写审批意见！'); return; }
    updatePaymentRequest(approveModal.id, {
      status: approveAction,
      approver: currentUser?.name || '财务主管',
      approveTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      approveRemark: approveRemark || undefined,
    });
    setApproveModal(null);
  };

  const handleDelete = (row: PaymentRequest) => {
    if (row.status === 'pending' || row.status === 'approved') {
      alert('待审批/已通过的付款申请不能删除！');
      return;
    }
    if (confirm(`确定删除付款申请「${row.paymentNo}」吗？`)) {
      deletePaymentRequest(row.id);
    }
  };

  const handleSubmit = (row: PaymentRequest) => {
    if (row.status !== 'draft') return;
    const committed = committedAmountOf(row.contractId, row.id);
    const contract = contractLedgers.find((c) => c.id === row.contractId);
    // 敞口校验：非敞口合同累计付款不得超过合同总金额
    if (contract && !contract.isOpenAmount && row.contractAmount != null) {
      const after = committed + (row.requestAmount || 0);
      if (after > row.contractAmount) {
        alert(`非敞口合同累计付款不得超过合同总金额（已付款 ${committed.toLocaleString()} + 本单 ${(row.requestAmount || 0).toLocaleString()} > 合同总金额 ${row.contractAmount.toLocaleString()}），请调整后再提交！`);
        return;
      }
    }
    if (confirm(`确定提交付款申请「${row.paymentNo}」进入审批流吗？提交后不可编辑。`)) {
      updatePaymentRequest(row.id, {
        status: 'pending',
        totalAppliedAmount: totals.amount + (row.requestAmount || 0),
      });
    }
  };

  // ========== 表格列（字段尽量多） ==========
  const columns: ColumnDef<PaymentRequest>[] = [
    { key: 'paymentNo', title: '付款申请编号', width: '140px', render: (r) => <span className="font-medium text-indigo-600">{r.paymentNo}</span> },
    { key: 'contractNo', title: '合同编号', width: '130px', render: (r) => <span className="font-mono text-xs text-slate-600">{r.contractNo || '-'}</span> },
    {
      key: 'contractName', title: '合同名称',
      render: (r) => <span className="block max-w-[200px] truncate font-medium text-slate-800" title={r.contractName}>{r.contractName || '-'}</span>,
    },
    {
      key: 'counterpartyName', title: '供应商单位',
      render: (r) => <span className="block max-w-[160px] truncate text-slate-700" title={r.counterpartyName}>{r.counterpartyName || '-'}</span>,
    },
    {
      key: 'projectName', title: '所属项目',
      render: (r) => <span className="block max-w-[150px] truncate text-slate-600" title={r.projectName}>{r.projectName || '-'}</span>,
    },
    {
      key: 'nature', title: '合同类型', width: '90px',
      render: (r) => {
        const nature = contractNatureOf(r.contractId);
        return nature === 'procurement' ? (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-600 border border-blue-200">招采</span>
        ) : nature === 'non_procurement' ? (
          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">非招采</span>
        ) : '-';
      },
    },
    { key: 'contractAmount', title: '合同金额', width: '110px', align: 'right', render: (r) => fmt(r.contractAmount) },
    {
      key: 'isOpenAmount', title: '敞口', width: '70px',
      render: (r) => (isOpenAmountOf(r.contractId) ? (
        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-orange-50 text-orange-600 border border-orange-200">敞口</span>
      ) : <span className="text-slate-300">-</span>),
    },
    { key: 'requestAmount', title: '本次申请付款', width: '120px', align: 'right', render: (r) => <span className="font-semibold text-indigo-600">{fmt(r.requestAmount)}</span> },
    { key: 'totalAppliedAmount', title: '累计付款金额', width: '120px', align: 'right', render: (r) => fmt(r.totalAppliedAmount) },
    {
      key: 'invoice', title: '发票', width: '150px',
      render: (r) => {
        if (r.invoiceIsVat == null && r.invoiceTaxRate == null && r.invoiceTaxAmount == null) return <span className="text-slate-300">-</span>;
        const brief = [r.invoiceIsVat != null ? (r.invoiceIsVat ? '专票' : '普票') : '', r.invoiceTaxRate != null ? `${r.invoiceTaxRate}%` : '', r.invoiceTaxAmount != null ? fmt(r.invoiceTaxAmount) : ''].filter(Boolean).join(' · ');
        const full = [r.invoiceIsVat != null ? (r.invoiceIsVat ? '增值税专用发票' : '普通发票') : '', r.invoiceTaxRate != null ? `税率 ${r.invoiceTaxRate}%` : '', r.invoiceTaxAmount != null ? `税额 ${fmt(r.invoiceTaxAmount)}` : ''].filter(Boolean).join(' / ');
        return <span className="block max-w-[150px] truncate text-xs text-slate-600" title={full}>{brief}</span>;
      },
    },
    {
      key: 'receiptAccount', title: '收款账户', width: '170px',
      render: (r) => {
        const brief = [r.receiptAccountName, r.receiptBankAccountNo].filter(Boolean).join(' · ');
        const full = [r.receiptAccountName, r.receiptBankName, r.receiptBankAccountNo].filter(Boolean).join(' / ');
        return <span className="block max-w-[170px] truncate text-xs text-slate-600" title={full}>{brief || '-'}</span>;
      },
    },
    { key: 'handlingDepartment', title: '经办部门', width: '90px' },
    { key: 'applicant', title: '申请人', width: '90px' },
    { key: 'createTime', title: '申请时间', width: '160px' },
    {
      key: 'status', title: '状态', width: '90px',
      render: (r) => <Badge variant={STATUS_BADGE[r.status]}>{PAYMENT_REQUEST_STATUS_LABELS[r.status]}</Badge>,
    },
    {
      key: 'action', title: '操作', width: '250px', fixed: 'right',
      render: (r) => {
        const imgCount = (r.attachments || []).filter((a) => a.type !== 'payment_material').length;
        return (
          <div className="flex items-center gap-1 whitespace-nowrap">
            <TextButton onClick={() => openImages(r)}>
              影像{imgCount > 0 ? `(${imgCount})` : ''}
            </TextButton>
            {r.status === 'draft' && (
              <>
                <TextButton onClick={() => openEdit(r)}>编辑</TextButton>
                <TextButton onClick={() => handleSubmit(r)}>提交</TextButton>
              </>
            )}
            {r.status === 'pending' && (
              <>
                <TextButton onClick={() => openApprove(r, 'approved')} className="text-emerald-600 hover:text-emerald-700">通过</TextButton>
                <TextButton onClick={() => openApprove(r, 'rejected')} className="text-red-500 hover:text-red-600">驳回</TextButton>
              </>
            )}
            <TextButton onClick={() => openDetail(r)}>详情</TextButton>
            {(r.status === 'draft' || r.status === 'rejected') && (
              <TextButton onClick={() => handleDelete(r)} className="text-red-500 hover:text-red-600">删除</TextButton>
            )}
          </div>
        );
      },
    },
  ];

  // 只读详情模式判断（详情 = 非草稿且未点编辑）
  const isDetail = !editing && !!form.id && form.status !== 'draft';

  return (
    <Card>
      <div className="p-5">
        {/* 顶部汇总卡 */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">申请笔数</div>
            <div className="text-xl font-bold mt-1 bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">{totals.count}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">申请总金额</div>
            <div className="text-xl font-bold mt-1 text-slate-800">{fmt(totals.amount)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">审批中金额</div>
            <div className="text-xl font-bold mt-1 text-amber-600">{fmt(totals.pending)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">已通过金额</div>
            <div className="text-xl font-bold mt-1 text-emerald-600">{fmt(totals.approved)}</div>
          </div>
        </div>

        {/* 搜索筛选区（字段尽量多） */}
        <SearchBar
          onSearch={() => setApplied({ ...f })}
          onReset={() => {
            const empty = { paymentNo: '', contractKw: '', nature: '', counterpartyKw: '', handlingDepartment: '', status: '', dateFrom: '', dateTo: '', amountMin: '', amountMax: '' };
            setF(empty); setApplied(empty);
          }}
        >
          <SearchField label="付款编号" placeholder="FK-xxxx" value={f.paymentNo} onChange={(v) => setF({ ...f, paymentNo: v })} />
          <SearchField label="合同" placeholder="合同编号/名称" value={f.contractKw} onChange={(v) => setF({ ...f, contractKw: v })} />
          <SearchField
            label="合同类型" type="select" value={f.nature} onChange={(v) => setF({ ...f, nature: v })}
            options={[
              { value: '', label: '全部' },
              { value: 'procurement', label: '招采' },
              { value: 'non_procurement', label: '非招采' },
            ]}
          />
          <SearchField label="供应商单位" placeholder="供应商名称" value={f.counterpartyKw} onChange={(v) => setF({ ...f, counterpartyKw: v })} />
          <SearchField
            label="经办部门" type="select" value={f.handlingDepartment} onChange={(v) => setF({ ...f, handlingDepartment: v })}
            options={EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))}
          />
          <SearchField
            label="状态" type="select" value={f.status} onChange={(v) => setF({ ...f, status: v })}
            options={Object.entries(PAYMENT_REQUEST_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <SearchField label="申请日期从" type="date" value={f.dateFrom} onChange={(v) => setF({ ...f, dateFrom: v })} />
          <SearchField label="至" type="date" value={f.dateTo} onChange={(v) => setF({ ...f, dateTo: v })} />
          <SearchField label="金额≥" placeholder="最低金额" value={f.amountMin} onChange={(v) => setF({ ...f, amountMin: v })} width="w-[130px]" />
          <SearchField label="金额≤" placeholder="最高金额" value={f.amountMax} onChange={(v) => setF({ ...f, amountMax: v })} width="w-[130px]" />
        </SearchBar>

        {/* 操作按钮区 */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>共 {filteredData.length} 笔付款申请（可选合同=招采/非招采中资金流向为流出且执行中；金额直填，非敞口合同累计付款不可超合同总金额）</span>
            <FeatureHelpButton content={PROCUREMENT_HELP.contractPaymentRequest} />
          </div>
          <PrimaryButton onClick={openAdd}>+ 合同付款申请</PrimaryButton>
        </div>

        {/* 数据表格 */}
        <DataTable data={filteredData} columns={columns} pageSize={10} showPageSizeSelect striped compact />
      </div>

      {/* 新增/编辑/详情弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isDetail ? '合同付款申请详情' : editing ? '编辑合同付款申请（草稿）' : '新增付款申请'}
        size="lg"
        footer={
          isDetail ? (
            <div className="flex justify-end gap-2">
              <DefaultButton onClick={() => setModalOpen(false)}>关闭</DefaultButton>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              <DefaultButton onClick={() => setModalOpen(false)}>取消</DefaultButton>
              <DefaultButton onClick={() => save(false)}>保存草稿</DefaultButton>
              <PrimaryButton onClick={() => save(true)}>提交审批</PrimaryButton>
            </div>
          )
        }
      >
        {/* 内容不做内层滚动（Modal 自带唯一滚动区），避免 Windows 上滚动条临界出现/消失引起的持续抖动 */}
        <div className="space-y-5">
          {/* ===== 一、选择合同 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
              一、选择合同（招采/非招采中资金流向为流出且执行中）
            </div>
            {(() => {
              const selContract = payableContracts.find((c) => c.id === form.contractId);
              return (
                <>
                  <div className="flex items-center gap-2 mb-2">
                    <DefaultButton onClick={() => setPickerOpen(true)} disabled={isDetail || !!editing}>
                      🔍 {form.contractId ? '重新选择合同' : '选择合同'}
                    </DefaultButton>
                    {form.contractId && !selContract && (
                      <span className="text-xs text-slate-400">（当前关联合同不在候选列表中，仅展示）</span>
                    )}
                  </div>
                  {form.contractId && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-4 py-3">
                      <div className="text-sm font-semibold text-emerald-700 mb-2">📄 合同基本信息（自动带出）</div>
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px]">
                        <div className="text-slate-600">合同编号：<b className="font-mono text-indigo-600">{form.contractNo || '-'}</b></div>
                        <div className="text-slate-600">
                          合同性质：
                          <b className="text-slate-800">
                            {selContract?.contractNature === 'procurement' ? '招采类' : selContract ? '非招采类' : contractNatureOf(form.contractId) === 'procurement' ? '招采类' : contractNatureOf(form.contractId) ? '非招采类' : '-'}
                          </b>
                        </div>
                        <div className="col-span-2 text-slate-600">合同名称：<b className="text-slate-800">{form.contractName || '-'}</b></div>
                        <div className="text-slate-600">业务类型：<b className="text-slate-800">{contractTypeLabelOf(form.contractType)}</b></div>
                        <div className="text-slate-600">供应商单位：<b className="text-slate-800">{form.counterpartyName || '-'}</b></div>
                        <div className="text-slate-600">所属项目：<b className="text-slate-800">{form.projectName || '-'}</b></div>
                        <div className="text-slate-600">
                          合同金额：<b className="text-indigo-700">{fmt(form.contractAmount)}</b>
                          {isOpenAmountOf(form.contractId) ? (
                            <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-orange-50 text-orange-600 border border-orange-200 align-middle">敞口</span>
                          ) : (
                            <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200 align-middle">非敞口</span>
                          )}
                        </div>
                        <div className="text-slate-600">签订日期：<span className="text-slate-800">{selContract?.signingDate || '-'}</span></div>
                        <div className="text-slate-600">经办部门：<span className="text-slate-800">{selContract?.handlingDepartment || '-'}</span></div>
                        <div className="text-slate-600">经办人：<span className="text-slate-800">{selContract?.handler || '-'}</span></div>
                        <div className="col-span-2 text-slate-600">合同摘要：<span className="block max-w-[420px] truncate text-slate-800" title={form.summary}>{form.summary || '-'}</span></div>
                      </div>
                    </div>
                  )}
                  {/* 合同归档影像：从合同归档记录自动带出（便于付款审核时查看合同原件影像） */}
                  {form.contractId && (() => {
                    const archiveFiles = contractArchives
                      .filter((a) => a.status === 'approved' && (a.contractIds || []).includes(form.contractId))
                      .flatMap((a) => a.attachments || []);
                    return (
                      <div className="mt-2 rounded-lg border border-violet-200 bg-violet-50/40 px-4 py-3">
                        <div className="text-sm font-semibold text-violet-700 mb-2">🗂 合同归档影像（自动从合同归档带出，点击查看）</div>
                        {archiveFiles.length === 0 ? (
                          <div className="text-xs text-slate-400">该合同暂无归档影像（合同归档审批通过后自动带出显示）</div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {archiveFiles.map((f) => (
                              <button
                                key={f.id}
                                onClick={() => window.open(f.filePath, '_blank')}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white border border-violet-200 text-xs text-violet-700 hover:border-violet-400 hover:text-violet-600 transition-colors"
                                title="点击查看"
                              >
                                📄 {f.fileName}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </div>

          {/* ===== 二、付款信息 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>二、付款信息
            </div>
            {(() => {
              const committed = form.contractId ? committedAmountOf(form.contractId, editing?.id) : 0;
              const remaining = form.contractAmount != null ? form.contractAmount - committed - (form.requestAmount || 0) : undefined;
              return (
                <div className="grid grid-cols-3 gap-4">
                  {/* 经办信息（置顶，2026-12-15 财务填写口径：从合同带出可改） */}
                  <Select
                    label="经办部门（从合同带出可改）"
                    value={form.handlingDepartment || ''}
                    onChange={(e) => update({ handlingDepartment: e.target.value || undefined })}
                    disabled={isDetail}
                    options={[
                      { value: '', label: '请选择' },
                      ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d })),
                    ]}
                  />
                  <Input
                    label="经办人（从合同带出可改）"
                    value={form.handler || ''}
                    onChange={(e) => update({ handler: e.target.value || undefined })}
                    disabled={isDetail}
                    placeholder="经办人姓名"
                  />
                  <Input
                    label="所属项目"
                    value={form.projectName || ''}
                    onChange={(e) => update({ projectName: e.target.value || undefined })}
                    disabled={isDetail}
                    placeholder="选合同后自动带出，合同未填可手动填写（选填）"
                  />
                  <Input
                    label="收款户名（对方）"
                    value={form.receiptAccountName || ''}
                    onChange={(e) => update({ receiptAccountName: e.target.value || undefined })}
                    disabled={isDetail}
                    placeholder="对公户名，选合同后自动带出可改"
                  />
                  <Input
                    label="收款开户行"
                    value={form.receiptBankName || ''}
                    onChange={(e) => update({ receiptBankName: e.target.value || undefined })}
                    disabled={isDetail}
                    placeholder="对方开户行（含支行），自动带出可改"
                  />
                  <Input
                    label="收款银行账号"
                    value={form.receiptBankAccountNo || ''}
                    onChange={(e) => update({ receiptBankAccountNo: e.target.value || undefined })}
                    disabled={isDetail}
                    placeholder="对方对公账号，自动带出可改"
                  />
                  {/* 付款账户：从基础资料·付款账户管理下拉选择（不可手输），三要素带出只读展示 */}
                  <div className="col-span-3">
                    <Select
                      label="付款账户（我方出账，从「财务付款管理 > 付款账户管理」选择）"
                      value={paymentAccounts.find((a) => a.bankAccountNo === form.payBankAccountNo)?.id || ''}
                      onChange={(e) => {
                        const acc = paymentAccounts.find((a) => a.id === e.target.value);
                        if (acc) update({ payAccountName: acc.accountName, payBankName: acc.bankName, payBankAccountNo: acc.bankAccountNo });
                        else update({ payAccountName: undefined, payBankName: undefined, payBankAccountNo: undefined });
                      }}
                      disabled={isDetail}
                      options={[
                        { value: '', label: '请选择付款账户（仅启用账户）' },
                        ...paymentAccounts
                          .filter((a) => (a.status || 'active') === 'active')
                          .map((a) => ({ value: a.id, label: `${a.alias ? a.alias + ' · ' : ''}${a.bankName}（${a.bankAccountNo}）` })),
                      ]}
                    />
                  </div>
                  <Input
                    label="付款户名（我方出账）"
                    value={form.payAccountName || ''}
                    disabled
                    placeholder="选择付款账户后自动带出"
                  />
                  <Input
                    label="付款开户行（我方）"
                    value={form.payBankName || ''}
                    disabled
                    placeholder="选择付款账户后自动带出"
                  />
                  <Input
                    label="付款银行账号（我方出账）"
                    value={form.payBankAccountNo || ''}
                    disabled
                    placeholder="选择付款账户后自动带出"
                  />
                  {/* 金额与税额（下部相邻，2026-12-15 财务填写口径） */}
                  <div className="space-y-1">
                    <label className="block text-sm font-medium text-slate-700">本次付款金额（元）<span className="text-red-500">*</span></label>
                    <input
                      type="number" min="0" step="0.01"
                      disabled={isDetail || !form.contractId}
                      value={form.requestAmount ?? ''}
                      onChange={(e) => handleAmountWithInvoice(e.target.value)}
                      placeholder="直接填写本次付款金额"
                      className="w-full h-9 px-3 border border-slate-300 rounded-lg text-sm font-semibold text-indigo-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-sm font-medium text-slate-700">累计付款金额（元）</label>
                    <div className="h-9 px-3 flex items-center border border-slate-200 rounded-lg bg-slate-50 text-sm text-slate-600">
                      {form.contractId ? fmt(committed + (form.requestAmount || 0)) : '-'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-sm font-medium text-slate-700">剩余可付（元）</label>
                    <div className={`h-9 px-3 flex items-center border rounded-lg text-sm font-medium ${form.contractId && remaining != null && remaining < 0 ? 'border-red-200 bg-red-50/60 text-red-600' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                      {form.contractId
                        ? remaining != null ? fmt(remaining) : '-'
                        : '-'}
                    </div>
                  </div>
                  <Select
                    label="是否增值税专用发票"
                    value={form.invoiceIsVat == null ? '' : String(form.invoiceIsVat)}
                    onChange={(e) => handleInvoiceVat(e.target.value)}
                    disabled={isDetail}
                    options={[
                      { value: '', label: '请选择' },
                      { value: 'true', label: '是（专票）' },
                      { value: 'false', label: '否（普票）' },
                    ]}
                  />
                  <Select
                    label={form.invoiceIsVat === false ? '税率（%）— 普票不可选' : '税率（%）'}
                    value={form.invoiceTaxRate == null ? '' : String(form.invoiceTaxRate)}
                    onChange={(e) => handleInvoiceTaxRate(e.target.value)}
                    disabled={isDetail || form.invoiceIsVat === false}
                    options={[
                      { value: '', label: form.invoiceIsVat === false ? '普票不选税率' : '请选择' },
                      { value: '13', label: '13%' },
                      { value: '9', label: '9%' },
                      { value: '6', label: '6%' },
                      { value: '3', label: '3%' },
                      { value: '0', label: '0%' },
                    ]}
                  />
                  <Input
                    label="税额（元）"
                    type="number"
                    value={form.invoiceTaxAmount == null ? '' : String(form.invoiceTaxAmount)}
                    onChange={(e) => update({ invoiceTaxAmount: e.target.value === '' ? undefined : Number(e.target.value) })}
                    disabled={isDetail}
                    placeholder={form.invoiceIsVat === false ? '普票税额请手动填写' : '专票选税率后按价税分离自动算出，可修改'}
                  />
                  {form.invoiceIsVat === false && (
                    <div className="col-span-3 -mt-2 text-xs text-amber-600">普通发票：税率不可选，税额请按票面手动填写（不自动计算）。</div>
                  )}
                  <div className="col-span-3">
                    <label className="block text-sm font-medium text-slate-700">付款说明材料</label>
                    <div className="px-3 py-2 border border-amber-200 rounded-lg bg-amber-50/60 text-xs text-amber-700 leading-relaxed">
                      合同扫描件、进度确认单、结算单等证明材料在下方附件区上传（最多 5 个）；
                      <b>票据类附件（发票 PDF / 发票 XML / 票据影像）请保存单据后在列表操作项点【影像】上传</b>，发票需 PDF + XML 成对上传，上传后汇入「财务付款管理 &gt; 发票管理」。
                    </div>
                  </div>
                  <div className="col-span-3">
                    <label className="block text-sm font-medium text-slate-700 mb-1">付款说明</label>
                    <textarea
                      disabled={isDetail}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                      value={form.remark || ''}
                      onChange={(e) => update({ remark: e.target.value })}
                      placeholder="付款说明、付款条件等"
                    />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* ===== 三、付款说明材料（附件上传） ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>三、付款说明材料
            </div>
            <div className="rounded-lg border border-slate-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left w-[140px]">附件类型</th>
                    <th className="px-3 py-2 text-left">附件</th>
                    <th className="px-3 py-2 text-center w-[100px]">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {/* 行1：付款说明材料（可上传/删除） */}
                  <tr className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-700">{PAYMENT_ATTACHMENT_TYPE_LABELS.payment_material}</td>
                    <td className="px-3 py-2">
                      {(form.attachments || []).filter((a) => a.type === 'payment_material').length === 0 ? (
                        <span className="text-slate-400">-</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {(form.attachments || []).filter((a) => a.type === 'payment_material').map((a) => (
                            <span key={a.file.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-indigo-50 border border-indigo-100 text-xs text-indigo-700">
                              📄 {a.file.fileName}（{fmtSize(a.file.fileSize)}）
                              {!isDetail && (
                                <button onClick={() => removeAttachment(a.file.id)} className="text-red-400 hover:text-red-600">✕</button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {!isDetail && (
                        <>
                          <button
                            onClick={() => fileRef.current?.click()}
                            className="text-indigo-600 hover:text-indigo-700 text-sm font-medium"
                          >
                            ⬆ 上传
                          </button>
                          <input
                            ref={fileRef} type="file" multiple className="hidden"
                            onChange={handleUpload}
                          />
                        </>
                      )}
                      {isDetail && <span className="text-slate-300 text-xs">只读</span>}
                    </td>
                  </tr>
                  {/* 行2~4：票据类附件（发票 PDF/XML/影像）——只读展示，上传走操作项【影像】 */}
                  {(['invoice_pdf', 'invoice_xml', 'invoice_image'] as PaymentAttachmentType[]).map((kind) => (
                    <tr key={kind} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-700">{PAYMENT_ATTACHMENT_TYPE_LABELS[kind]}</td>
                      <td className="px-3 py-2">
                        {(form.attachments || []).filter((a) => a.type === kind).length === 0 ? (
                          <span className="text-xs text-slate-400">未上传（请在列表操作项【影像】上传{kind !== 'invoice_image' ? '，PDF 与 XML 需成对' : ''}）</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {(form.attachments || []).filter((a) => a.type === kind).map((a) => (
                              <button
                                key={a.file.id}
                                onClick={() => window.open(a.file.filePath, '_blank')}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs text-slate-600 hover:border-indigo-300 hover:text-indigo-600 transition-colors"
                                title="点击查看"
                              >
                                {kind === 'invoice_image' ? '🖼' : '📄'} {a.file.fileName}（{fmtSize(a.file.fileSize)}）
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className="text-slate-300 text-xs">影像项管理</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-1.5 text-xs text-slate-400">
              付款说明材料：合同付款条款扫描件、进度确认单、结算单等证明材料，最多 5 个；票据类附件（发票 PDF/XML/影像）在列表操作项【影像】上传，保存后自动汇入「发票管理」；文件保存在浏览器本地（演示原型）
            </div>
          </div>

          {/* 审批信息（详情时展示） */}
          {isDetail && (form.approveTime || form.approveRemark) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[13px]">
              <div className="text-slate-600">审批人：<b className="text-slate-800">{form.approver || '-'}</b>　审批时间：{form.approveTime || '-'}</div>
              {form.approveRemark && <div className="text-slate-600 mt-1">审批意见：{form.approveRemark}</div>}
            </div>
          )}
        </div>
      </Modal>

      {/* 合同选择弹框（general 模式） */}
      <ContractPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        contracts={payableContracts}
        selectedId={form.contractId || null}
        onConfirm={handleContractConfirm}
        title="选择合同（合同付款申请）"
        mode="general"
      />

      {/* 审批弹窗 */}
      <Modal
        open={!!approveModal}
        onClose={() => setApproveModal(null)}
        title={approveAction === 'approved' ? '付款申请 · 审批通过' : '付款申请 · 审批驳回'}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <DefaultButton onClick={() => setApproveModal(null)}>取消</DefaultButton>
            <PrimaryButton
              onClick={doApprove}
              className={approveAction === 'rejected' ? 'bg-gradient-to-r from-red-500 to-rose-500' : ''}
            >
              {approveAction === 'approved' ? '确认通过' : '确认驳回'}
            </PrimaryButton>
          </div>
        }
      >
        {approveModal && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-[13px] space-y-1">
              <div>付款申请编号：<b className="text-indigo-600">{approveModal.paymentNo}</b></div>
              <div>合同：{approveModal.contractName}</div>
              <div>供应商单位：{approveModal.counterpartyName}</div>
              <div>收款账户：{approveModal.receiptAccountName || '-'} · {approveModal.receiptBankName || '-'} · {approveModal.receiptBankAccountNo || '-'}</div>
              <div>本次申请付款：<b className="text-indigo-600">{fmt(approveModal.requestAmount)}</b></div>
              <div>累计付款金额：{fmt(approveModal.totalAppliedAmount)}</div>
              <div>
                发票信息：
                {(approveModal.invoiceIsVat == null && approveModal.invoiceTaxRate == null && approveModal.invoiceTaxAmount == null)
                  ? <span className="text-slate-400">未登记</span>
                  : [approveModal.invoiceIsVat != null ? (approveModal.invoiceIsVat ? '增值税专用发票' : '普通发票') : '', approveModal.invoiceTaxRate != null ? `税率 ${approveModal.invoiceTaxRate}%` : '', approveModal.invoiceTaxAmount != null ? `税额 ${fmt(approveModal.invoiceTaxAmount)}` : ''].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                审批意见 {approveAction === 'rejected' && <span className="text-red-500">*</span>}
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={approveRemark}
                onChange={(e) => setApproveRemark(e.target.value)}
                placeholder={approveAction === 'approved' ? '同意支付（可填写付款安排）' : '请填写驳回原因'}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 影像弹窗（操作项【影像】）：票据附件上传/查看，发票 PDF+XML 成对，OCR 演示占位 */}
      <Modal
        open={!!imageRow}
        onClose={() => setImageRow(null)}
        title={imageRow ? `票据影像 · ${imageRow.paymentNo}` : '票据影像'}
        size="max-w-3xl"
        footer={
          <div className="flex justify-between items-center w-full">
            <span className="text-xs text-slate-400">
              发票需 PDF + XML 成对上传；文件保存在浏览器本地（演示原型），PDF/XML/影像保存后自动汇入「发票管理」
            </span>
            <DefaultButton onClick={() => setImageRow(null)}>关闭</DefaultButton>
          </div>
        }
      >
        {imageRow && (
          <div className="space-y-4">
            {/* 上传区 */}
            <div className="rounded-lg border border-slate-200 px-4 py-3">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                <div className="text-sm font-semibold text-slate-700">上传票据文件</div>
                <TextButton onClick={handleOcr} className="text-violet-600 hover:text-violet-700">🔍 OCR 识别（演示占位）</TextButton>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(['invoice_pdf', 'invoice_xml', 'invoice_image'] as PaymentAttachmentType[]).map((kind) => (
                  <button
                    key={kind}
                    onClick={() => setImageUploadKind(kind)}
                    className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${imageUploadKind === kind ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'}`}
                  >
                    {PAYMENT_ATTACHMENT_TYPE_LABELS[kind]}
                  </button>
                ))}
                <button
                  onClick={() => imageFileRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-sm bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-sm"
                >
                  ⬆ 上传{PAYMENT_ATTACHMENT_TYPE_LABELS[imageUploadKind]}
                </button>
                <input
                  ref={imageFileRef} type="file" multiple className="hidden"
                  accept={imageKindAccept(imageUploadKind)}
                  onChange={handleImageUpload}
                />
                <span className="text-xs text-slate-400">
                  已传 {((imageRow.attachments || []).filter((a) => a.type !== 'payment_material')).length}/{MAX_INVOICE_FILES} 个（最多 {MAX_INVOICE_FILES}）
                </span>
              </div>
              {imageUploadKind === 'invoice_pdf' && (
                <div className="mt-2 text-xs text-amber-600">提示：数电票归档要求 PDF 与 XML 成对上传，上传 PDF 后请继续上传对应 XML 文件。</div>
              )}
            </div>

            {/* 已传文件分组列表 */}
            {(['invoice_pdf', 'invoice_xml', 'invoice_image'] as PaymentAttachmentType[]).map((kind) => {
              const list = imagesByKind(kind);
              const pdfCount = imagesByKind('invoice_pdf').length;
              const xmlCount = imagesByKind('invoice_xml').length;
              return (
                <div key={kind}>
                  <div className="text-sm font-medium text-slate-700 mb-1.5">
                    {PAYMENT_ATTACHMENT_TYPE_LABELS[kind]}
                    <span className="ml-1.5 text-xs text-slate-400">（{list.length}）</span>
                    {kind === 'invoice_xml' && pdfCount !== xmlCount && (
                      <span className="ml-2 text-xs text-amber-600">⚠ PDF（{pdfCount}）与 XML（{xmlCount}）数量不一致，请核对成对上传</span>
                    )}
                  </div>
                  {list.length === 0 ? (
                    <div className="text-xs text-slate-400 px-1">未上传</div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {list.map((a) => (
                        <span key={a.file.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs text-slate-600">
                          <button onClick={() => window.open(a.file.filePath, '_blank')} className="hover:text-indigo-600 hover:underline" title="点击查看">
                            {kind === 'invoice_image' ? '🖼' : '📄'} {a.file.fileName}（{fmtSize(a.file.fileSize)}）
                          </button>
                          <button onClick={() => removeImageFile(a.file.id)} className="text-red-400 hover:text-red-600">✕</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </Card>
  );
}
