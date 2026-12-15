import { useMemo, useRef, useState } from 'react';
import { useStore } from '@/store/useStore';
import Card from '@/components/common/Card';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import Badge from '@/components/common/Badge';
import Modal from '@/components/common/Modal';
import Input from '@/components/common/Input';
import Select from '@/components/common/Select';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import ContractPickerModal from '@/components/common/ContractPickerModal';
import { genSerialNo, SERIAL_CONFIG } from '@/utils/serialNumber';
import type {
  NonContractPayment,
  NonContractPaySource,
  NonContractPayCategory,
  ContractLedger,
  EvaluationRecord,
  PaymentAttachment,
  PaymentAttachmentType,
  Attachment,
} from '@/types';
import {
  NON_CONTRACT_REFUND_TYPES,
  NON_CONTRACT_PAYMENT_TYPES,
  PAYMENT_ATTACHMENT_TYPE_LABELS,
} from '@/types';

/** 我方出账户名兜底常量（未设置基本户时付款户名使用） */
const OUR_COMPANY_NAME = '长沙国际会展中心管理有限公司';

/**
 * 非合同付款申请（招采及合约管理 > 顶层菜单，位于「费用报销付款申请」上方）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 可选合同两类来源：
 *    · 招采类：勾选「履约评价(保证金/质保金)」且履约评估记录考核合格（contract_performance + result=pass + approved）
 *    · 非招采类：勾选「是否收取履约保证金」（performanceBond.isEnabled）且已填保证金金额
 * 2. 勾选非招采类合同后，保证金金额自动作为「本次付款金额」默认值（可修改）；招采类手工填写
 * 3. 付款类型两级：大类（退款类/付款类）→ 退款类型固定三选（合同履约保证金/押金/通用押金）或付款类型举例下拉
 * 4. 收付款银行账号：付款账号（我方出账，从「财务付款管理 > 付款账户管理」下拉选择，三要素带出只读）+ 收款账号（对方，选合同带出/手输）
 * 5. 审批流：草稿 → 提交待审批 → 通过/驳回（复用付款申请审批模式）；仅退款类型=「合同履约保证金」需要选合同
 *    （招采类=履约评估考核合格 / 非招采类=收取履约保证金），押金/通用押金退款与付款类无需选合同、收款信息手填
 * 6. 发票登记（仅付款类）：是否专票/税率/税额三字段，专票选税率自动算税额、普票税率禁用税额手填；
 *    票据 PDF+XML 走操作项【影像】成对上传，汇入发票管理；退还合同履约保证金选合同后带出合同归档影像
 * 7. 独立数据底座（nonContractPayments），不混入现有付款申请表
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

const fmt = (v?: number) => (v == null ? '-' : `¥${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtSize = (bytes: number) => (bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB');

/** 候选合同（混合两类来源） */
interface NcpCandidate {
  contract: ContractLedger;
  source: NonContractPaySource;
  perfDate?: string; // 招采类：合格履约评估通过日期
}

const SOURCE_BADGE: Record<NonContractPaySource, string> = {
  procurement_eval: 'bg-blue-50 text-blue-600 border border-blue-200',
  non_procurement_bond: 'bg-orange-50 text-orange-600 border border-orange-200',
};
const SOURCE_LABEL: Record<NonContractPaySource, string> = {
  procurement_eval: '招采 · 履约评价',
  non_procurement_bond: '非招采 · 履约保证金',
};

export default function NonContractPaymentPage() {
  const nonContractPayments = useStore((s) => s.nonContractPayments);
  const addNonContractPayment = useStore((s) => s.addNonContractPayment);
  const updateNonContractPayment = useStore((s) => s.updateNonContractPayment);
  const deleteNonContractPayment = useStore((s) => s.deleteNonContractPayment);
  const contractLedgers = useStore((s) => s.contractLedgers);
  const evaluationRecords = useStore((s) => s.evaluationRecords);
  const contractArchives = useStore((s) => s.contractArchives);
  const paymentAccounts = useStore((s) => s.paymentAccounts);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 可选合同：招采类（履约评价+评估合格）+ 非招采类（收取履约保证金）==========
  const candidates = useMemo<NcpCandidate[]>(() => {
    const list: NcpCandidate[] = [];
    contractLedgers.forEach((c) => {
      if (c.contractNature === 'procurement') {
        if (!c.guaranteeEvaluation?.isOpen) return;
        // 合格记录的审批通过时间（approvalHistory 中 action=approved 的 time）
        const passTime = (r: EvaluationRecord) => {
          const ok = (r.approvalHistory || []).find((h) => h.action === 'approved');
          return ok?.time || r.evaluationDate || '';
        };
        const pass = (evaluationRecords as EvaluationRecord[])
          .filter((r) => r.contractId === c.id && r.type === 'contract_performance' && r.result === 'pass' && r.status === 'approved')
          .sort((a, b) => passTime(b).localeCompare(passTime(a)))[0];
        if (pass) list.push({ contract: c, source: 'procurement_eval', perfDate: passTime(pass).slice(0, 10) });
      } else if (c.contractNature === 'non_procurement') {
        if (c.performanceBond?.isEnabled && (c.performanceBond.amount || 0) > 0) {
          list.push({ contract: c, source: 'non_procurement_bond' });
        }
      }
    });
    return list;
  }, [contractLedgers, evaluationRecords]);

  // ========== 顶部汇总 ==========
  const totals = useMemo(() => {
    const sum = (list: NonContractPayment[]) => list.reduce((s, r) => s + (r.requestAmount || 0), 0);
    return {
      count: nonContractPayments.length,
      amount: sum(nonContractPayments),
      pending: sum(nonContractPayments.filter((r) => r.status === 'pending')),
      approved: sum(nonContractPayments.filter((r) => r.status === 'approved')),
    };
  }, [nonContractPayments]);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({
    requestNo: '', contractKw: '', source: '', category: '', payType: '', status: '',
    dateFrom: '', dateTo: '',
  });
  const [applied, setApplied] = useState<typeof f>({
    requestNo: '', contractKw: '', source: '', category: '', payType: '', status: '',
    dateFrom: '', dateTo: '',
  });

  const filteredData = useMemo(() => {
    return [...nonContractPayments]
      .sort((a, b) => (b.createTime || '').localeCompare(a.createTime || ''))
      .filter((r) => {
        if (applied.requestNo && !r.requestNo.toLowerCase().includes(applied.requestNo.toLowerCase())) return false;
        if (applied.contractKw) {
          const kw = applied.contractKw.toLowerCase();
          const hit = r.contractNo?.toLowerCase().includes(kw) || r.contractName?.toLowerCase().includes(kw) || (r.counterpartyName || '').toLowerCase().includes(kw);
          if (!hit) return false;
        }
        if (applied.source === 'none') { if (r.contractSource) return false; }
        else if (applied.source && r.contractSource !== applied.source) return false;
        if (applied.category && r.payCategory !== applied.category) return false;
        if (applied.payType && r.payType !== applied.payType) return false;
        if (applied.status && r.status !== applied.status) return false;
        const ct = (r.createTime || '').slice(0, 10);
        if (applied.dateFrom && ct < applied.dateFrom) return false;
        if (applied.dateTo && ct > applied.dateTo) return false;
        return true;
      });
  }, [nonContractPayments, applied]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NonContractPayment | null>(null);
  const [form, setForm] = useState<Partial<NonContractPayment>>({});
  const [pickerOpen, setPickerOpen] = useState(false);

  const update = (patch: Partial<NonContractPayment>) => setForm((p) => ({ ...p, ...patch }));

  const openAdd = () => {
    setEditing(null);
    // 付款账户默认带出基本户（未设置基本户时户名兜底公司名），可改选其他启用账户
    const primary = paymentAccounts.find((a) => a.isPrimary && (a.status || 'active') !== 'disabled');
    setForm({
      status: 'draft',
      payAccountName: primary?.accountName || OUR_COMPANY_NAME,
      payBankName: primary?.bankName || '',
      payBankAccountNo: primary?.bankAccountNo || '',
    });
    setModalOpen(true);
  };

  const openEdit = (row: NonContractPayment) => {
    if (row.status !== 'draft') { alert('只有草稿状态的申请可以编辑！'); return; }
    setEditing(row);
    setForm({ ...row });
    setModalOpen(true);
  };

  const openDetail = (row: NonContractPayment) => {
    setEditing(null);
    setForm({ ...row });
    setModalOpen(true);
  };

  // ========== 勾选合同确认：带出合同信息 + 默认值 ==========
  const handleContractConfirm = (id: string | null) => {
    setPickerOpen(false);
    if (editing) return;
    const cand = candidates.find((x) => x.contract.id === id);
    if (!cand) {
      // 清空合同：保留用户已选的付款大类/类型与付款账户，只清合同/保证金/收款三要素
      update({
        contractId: '', contractNo: '', contractName: '', counterpartyName: '', contractAmount: undefined,
        contractSource: undefined as unknown as NonContractPaySource,
        perfRecordDate: undefined, bondAmount: undefined, bondReceiveDate: undefined,
        receiptAccountName: '', receiptBankName: '', receiptBankAccountNo: '',
        projectName: '',
      });
      return;
    }
    const c = cand.contract;
    const isBond = cand.source === 'non_procurement_bond';
      // 付款账户对公三要素（我方出账，默认带出基本户；未设置基本户时户名兜底公司名）
      const primary = paymentAccounts.find((a) => a.isPrimary && (a.status || 'active') !== 'disabled');
      update({
        contractSource: cand.source,
        contractId: c.id,
        contractNo: c.contractNo,
        contractName: c.contractName,
        counterpartyName: c.counterpartyName || '',
        contractAmount: c.amount,
        // 所属项目：从合同 projectName 带出（合同未填可手填）
        projectName: (c as ContractLedger).projectName || '',
        perfRecordDate: cand.perfDate,
        bondAmount: c.performanceBond?.amount,
        bondReceiveDate: c.performanceBond?.receiveDate,
        payCategory: 'refund',
        payType: '合同履约保证金',
        // 非招采类：保证金金额默认填入付款金额
        requestAmount: isBond ? c.performanceBond?.amount : undefined,
        // 收款账户对公三要素：从合同「对方收款信息」带出（户名兜底取对方单位名；合同未填则本单手填）
        receiptAccountName: c.payeeAccountName || c.counterpartyName || '',
        receiptBankName: c.payeeBankName || '',
        receiptBankAccountNo: c.payeeBankAccountNo || '',
        // 付款账户对公三要素
        payAccountName: primary?.accountName || OUR_COMPANY_NAME,
        payBankName: primary?.bankName || '',
        payBankAccountNo: primary?.bankAccountNo || '',
        description: '',
      });
  };

  // ========== 付款大类切换（重置二级类型） ==========
  // 修复：Chromium 在原生 select 选择选项后会向 <select> 元素合成一次 click，冒泡到大类卡片
  // onClick 触发 handleCategoryChange 把二级类型重置回默认值，表现为"选了没变化"。
  // 大类未变化时直接返回，不再重置二级类型。
  const handleCategoryChange = (cat: NonContractPayCategory) => {
    if (form.payCategory === cat) return;
    // 切换大类：清空合同（仅退还合同履约保证金需要）与发票登记（仅付款类），收款三要素随合同清空
    update({
      payCategory: cat,
      payType: cat === 'refund' ? NON_CONTRACT_REFUND_TYPES[0] : NON_CONTRACT_PAYMENT_TYPES[0],
      contractId: '', contractNo: '', contractName: '', counterpartyName: '', contractAmount: undefined,
      contractSource: undefined as unknown as NonContractPaySource,
      perfRecordDate: undefined, bondAmount: undefined, bondReceiveDate: undefined,
      receiptAccountName: '', receiptBankName: '', receiptBankAccountNo: '',
      invoiceIsVat: undefined, invoiceTaxRate: undefined, invoiceTaxAmount: undefined,
    });
  };

  /** 退款类型切换：切走/切回「合同履约保证金」时同步清空合同与保证金信息（仅该类型需要选合同） */
  const handleRefundTypeChange = (t: string) => {
    if (form.payType === t) return;
    const leavingContract = t !== '合同履约保证金';
    update({
      payType: t,
      ...(leavingContract ? {
        contractId: '', contractNo: '', contractName: '', counterpartyName: '', contractAmount: undefined,
        contractSource: undefined as unknown as NonContractPaySource,
        perfRecordDate: undefined, bondAmount: undefined, bondReceiveDate: undefined,
        receiptAccountName: '', receiptBankName: '', receiptBankAccountNo: '',
        requestAmount: undefined, projectName: '',
      } : {}),
    });
  };

  /** 付款类型切换（付款类内部）：重置发票登记（发票要素随类型重新登记） */
  const handlePayTypeChange = (t: string) => {
    if (form.payType === t) return;
    update({ payType: t, invoiceIsVat: undefined, invoiceTaxRate: undefined, invoiceTaxAmount: undefined });
  };

  // ========== 发票登记（仅付款类，价税分离口径，与合同付款申请同款） ==========
  // 专票：选税率自动算税额（税额 = 付款金额 ÷ (1+税率) × 税率），可手改
  // 普票：税率禁用不可选（清空），税额纯手填，付款金额变化不自动重算
  const handleInvoiceVat = (v: string) => {
    if (v === '') update({ invoiceIsVat: undefined, invoiceTaxRate: undefined, invoiceTaxAmount: undefined });
    else if (v === 'false') update({ invoiceIsVat: false, invoiceTaxRate: undefined, invoiceTaxAmount: undefined });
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

  // ========== 操作项【影像】：票据附件管理（发票 PDF/XML 成对上传 + 票据影像；OCR 为演示占位） ==========
  const [imageRow, setImageRow] = useState<NonContractPayment | null>(null);
  const [imageUploadKind, setImageUploadKind] = useState<PaymentAttachmentType>('invoice_pdf');
  const imageFileRef = useRef<HTMLInputElement | null>(null);
  const MAX_INVOICE_FILES = 20;

  const openImages = (row: NonContractPayment) => {
    const latest = nonContractPayments.find((x) => x.id === row.id) || row;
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
    updateNonContractPayment(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
    if (imageUploadKind === 'invoice_pdf') {
      alert('发票 PDF 已上传。数电票归档要求 PDF 与 XML 成对上传，请继续上传对应的发票 XML 文件！');
    }
    e.target.value = '';
  };

  const removeImageFile = (fileId: string) => {
    if (!imageRow) return;
    const next = (imageRow.attachments || []).filter((a) => a.file.id !== fileId);
    updateNonContractPayment(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
  };

  const handleOcr = () => {
    alert('演示版未接入 OCR 识别能力：实际系统将对票据影像自动识别票面要素（发票号码/开票日期/价税合计等）。');
  };

  const imagesByKind = (kind: PaymentAttachmentType) =>
    (imageRow?.attachments || []).filter((a) => a.type === kind);

  // ========== 保存（草稿 / 提交审批） ==========
  const save = (submit: boolean) => {
    // 仅退款类型=「合同履约保证金」需要选合同（押金/通用押金退款与付款类无需选合同）
    const needContract = form.payCategory === 'refund' && form.payType === '合同履约保证金';
    if (needContract && !form.contractId) { alert('退还合同履约保证金必须先选择合同（招采履约评价合格 / 非招采收取履约保证金）！'); return; }
    if (!form.payCategory) { alert('请选择付款大类（退款类 / 付款类）！'); return; }
    if (!form.payType) { alert(form.payCategory === 'refund' ? '请选择退款类型！' : '请选择付款类型！'); return; }
    if (form.requestAmount == null || form.requestAmount <= 0) { alert('请填写本次付款金额（元），必须大于 0！'); return; }
    if (!(form.description || '').trim()) { alert('请填写付款说明！'); return; }
    if (submit) {
      if (!form.payBankAccountNo) {
        if (!confirm('付款银行账号（我方出账账号）为空，确定不填写直接提交吗？')) return;
      }
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const finalForm: Partial<NonContractPayment> = {
      ...form,
      // 无合同单：供应商单位回填收款户名（对方），列表/审批弹窗可见
      counterpartyName: form.counterpartyName || form.receiptAccountName || undefined,
      status: submit ? 'pending' : 'draft',
    };
    if (editing) {
      updateNonContractPayment(editing.id, finalForm);
    } else {
      const existingNos = nonContractPayments.map((r) => r.requestNo).filter(Boolean);
      const autoNo = genSerialNo(SERIAL_CONFIG.NON_CONTRACT_PAY, existingNos);
      addNonContractPayment({
        ...(finalForm as NonContractPayment),
        id: 'NCP' + Date.now() + Math.random().toString(36).slice(2, 6),
        requestNo: autoNo,
        applicant: currentUser?.name || '测试用户',
        createTime: now,
      });
    }
    setModalOpen(false);
  };

  // ========== 审批 / 删除 / 提交 ==========
  const [approveModal, setApproveModal] = useState<NonContractPayment | null>(null);
  const [approveAction, setApproveAction] = useState<'approved' | 'rejected'>('approved');
  const [approveRemark, setApproveRemark] = useState('');

  const openApprove = (row: NonContractPayment, action: 'approved' | 'rejected') => {
    setApproveAction(action);
    setApproveRemark('');
    setApproveModal(row);
  };

  const doApprove = () => {
    if (!approveModal) return;
    if (approveAction === 'rejected' && !approveRemark.trim()) { alert('驳回时请填写审批意见！'); return; }
    updateNonContractPayment(approveModal.id, {
      status: approveAction,
      approver: currentUser?.name || '财务主管',
      approveTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      approveRemark: approveRemark || undefined,
    });
    setApproveModal(null);
  };

  const handleDelete = (row: NonContractPayment) => {
    if (row.status === 'pending' || row.status === 'approved') {
      alert('待审批/已通过的申请不能删除！');
      return;
    }
    if (confirm(`确定删除申请「${row.requestNo}」吗？`)) {
      deleteNonContractPayment(row.id);
    }
  };

  const handleSubmit = (row: NonContractPayment) => {
    if (row.status !== 'draft') return;
    if (confirm(`确定提交申请「${row.requestNo}」进入审批流吗？提交后不可编辑。`)) {
      updateNonContractPayment(row.id, { status: 'pending' });
    }
  };

  // ========== 表格列 ==========
  const columns: ColumnDef<NonContractPayment>[] = [
    { key: 'requestNo', title: '申请编号', width: '150px', render: (r) => <span className="font-medium text-indigo-600">{r.requestNo}</span> },
    {
      key: 'source', title: '合同来源', width: '150px',
      render: (r) => r.contractSource ? (
        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${SOURCE_BADGE[r.contractSource]}`}>{SOURCE_LABEL[r.contractSource]}</span>
      ) : (
        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">无合同</span>
      ),
    },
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
      key: 'category', title: '付款大类', width: '90px',
      render: (r) => (
        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${r.payCategory === 'refund' ? 'bg-violet-50 text-violet-600 border border-violet-200' : 'bg-sky-50 text-sky-600 border border-sky-200'}`}>
          {r.payCategory === 'refund' ? '退款类' : '付款类'}
        </span>
      ),
    },
    { key: 'payType', title: '付款类型', width: '110px' },
    { key: 'requestAmount', title: '本次付款金额', width: '120px', align: 'right', render: (r) => <span className="font-semibold text-indigo-600">{fmt(r.requestAmount)}</span> },
    {
      key: 'invoice', title: '发票', width: '130px',
      render: (r) => r.invoiceIsVat == null ? (
        <span className="text-slate-300">-</span>
      ) : (
        <span
          className="text-xs text-slate-700"
          title={`${r.invoiceIsVat ? '专用发票' : '普通发票'}${r.invoiceTaxRate != null ? ` · 税率 ${r.invoiceTaxRate}%` : ''} · 税额 ${r.invoiceTaxAmount != null ? '¥' + r.invoiceTaxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}`}
        >
          {r.invoiceIsVat ? '专票' : '普票'}{r.invoiceTaxRate != null ? ` · ${r.invoiceTaxRate}%` : ''}{r.invoiceTaxAmount != null ? ` · ¥${r.invoiceTaxAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}
        </span>
      ),
    },
    { key: 'createTime', title: '申请时间', width: '160px' },
    {
      key: 'status', title: '状态', width: '90px',
      render: (r) => (
        <Badge variant={r.status === 'draft' ? 'default' : r.status === 'pending' ? 'warning' : r.status === 'approved' ? 'success' : 'danger'}>
          {r.status === 'draft' ? '草稿' : r.status === 'pending' ? '审批中' : r.status === 'approved' ? '已通过' : '已驳回'}
        </Badge>
      ),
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

  const isDetail = !editing && !!form.id && form.status !== 'draft';
  // 仅退款类型=「合同履约保证金」需要选合同（押金/通用押金退款与付款类不选合同）
  const needContract = form.payCategory === 'refund' && form.payType === '合同履约保证金';
  const selCand = candidates.find((x) => x.contract.id === form.contractId);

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

        {/* 搜索筛选区 */}
        <SearchBar
          onSearch={() => setApplied({ ...f })}
          onReset={() => {
            const empty = { requestNo: '', contractKw: '', source: '', category: '', payType: '', status: '', dateFrom: '', dateTo: '' };
            setF(empty); setApplied(empty);
          }}
        >
          <SearchField label="申请编号" placeholder="NHT-xxxx" value={f.requestNo} onChange={(v) => setF({ ...f, requestNo: v })} />
          <SearchField label="合同" placeholder="编号/名称/供应商" value={f.contractKw} onChange={(v) => setF({ ...f, contractKw: v })} />
          <SearchField
            label="合同来源" type="select" value={f.source} onChange={(v) => setF({ ...f, source: v })}
            options={[
              { value: '', label: '全部' },
              { value: 'procurement_eval', label: '招采 · 履约评价' },
              { value: 'non_procurement_bond', label: '非招采 · 履约保证金' },
              { value: 'none', label: '无合同（押金/付款类）' },
            ]}
          />
          <SearchField
            label="付款大类" type="select" value={f.category} onChange={(v) => setF({ ...f, category: v })}
            options={[
              { value: '', label: '全部' },
              { value: 'refund', label: '退款类' },
              { value: 'payment', label: '付款类' },
            ]}
          />
          <SearchField
            label="审批状态" type="select" value={f.status} onChange={(v) => setF({ ...f, status: v })}
            options={[
              { value: '', label: '全部' },
              { value: 'draft', label: '草稿' },
              { value: 'pending', label: '审批中' },
              { value: 'approved', label: '已通过' },
              { value: 'rejected', label: '已驳回' },
            ]}
          />
          <SearchField label="申请日期从" type="date" value={f.dateFrom} onChange={(v) => setF({ ...f, dateFrom: v })} />
          <SearchField label="至" type="date" value={f.dateTo} onChange={(v) => setF({ ...f, dateTo: v })} />
        </SearchBar>

        {/* 操作按钮区 */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>仅「退还合同履约保证金」需选合同（招采履约评价合格 / 非招采收取履约保证金）；押金/付款类无需选合同，付款类可登记发票</span>
            <FeatureHelpButton content={PROCUREMENT_HELP.nonContractPayment} />
          </div>
          <PrimaryButton onClick={openAdd}>+ 非合同付款申请</PrimaryButton>
        </div>

        {/* 数据表格 */}
        <DataTable data={filteredData} columns={columns} pageSize={10} showPageSizeSelect striped compact />
      </div>

      {/* 新增/编辑/详情弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isDetail ? `非合同付款申请详情 ${form.requestNo || ''}` : editing ? '编辑非合同付款申请（草稿）' : '新增非合同付款申请'}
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
        <div className="space-y-5">
          {/* ===== 一、付款类型 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>一、付款类型（大类二选一）
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className={`rounded-lg border px-3 py-2.5 transition-all ${form.payCategory === 'refund' ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-400' : 'border-slate-200 bg-white hover:border-indigo-300'} ${isDetail ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                onClick={() => !isDetail && handleCategoryChange('refund')}>
                <div className="text-sm font-semibold text-slate-800">退款类</div>
                <div className="text-[11px] text-slate-400 mt-0.5">合同履约保证金（需选合同）/ 押金 / 通用押金</div>
                {form.payCategory === 'refund' && (
                  <div className="mt-2">
                    <Select
                      label="退款类型 *"
                      value={form.payType || ''}
                      onChange={(e) => handleRefundTypeChange(e.target.value)}
                      disabled={isDetail}
                      options={NON_CONTRACT_REFUND_TYPES.map((t) => ({ value: t, label: t }))}
                    />
                  </div>
                )}
              </div>
              <div className={`rounded-lg border px-3 py-2.5 transition-all ${form.payCategory === 'payment' ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-400' : 'border-slate-200 bg-white hover:border-indigo-300'} ${isDetail ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                onClick={() => !isDetail && handleCategoryChange('payment')}>
                <div className="text-sm font-semibold text-slate-800">付款类</div>
                <div className="text-[11px] text-slate-400 mt-0.5">正常支付款项（无需选合同，可登记发票）</div>
                {form.payCategory === 'payment' && (
                  <div className="mt-2">
                    <Select
                      label="付款类型 *"
                      value={form.payType || ''}
                      onChange={(e) => handlePayTypeChange(e.target.value)}
                      disabled={isDetail}
                      options={NON_CONTRACT_PAYMENT_TYPES.map((t) => ({ value: t, label: t }))}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ===== 二、选择合同（仅退还合同履约保证金需要；押金/通用押金/付款类不选合同） ===== */}
          {(needContract || !!form.contractId) && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>
                二、选择合同（退还合同履约保证金时必选：招采履约评价合格 / 非招采收取履约保证金）
              </div>
              <div className="flex items-center gap-2 mb-2">
                <DefaultButton onClick={() => setPickerOpen(true)} disabled={isDetail || !!editing}>
                  🔍 {form.contractId ? '重新选择合同' : '选择合同'}
                </DefaultButton>
                {form.contractId && !selCand && (
                  <span className="text-xs text-slate-400">（当前关联合同不在候选列表中，仅展示）</span>
                )}
              </div>
              {form.contractId && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 px-4 py-3">
                  <div className="text-sm font-semibold text-emerald-700 mb-2 flex items-center gap-2">
                    📄 合同基本信息（自动带出）
                    {form.contractSource && (
                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${SOURCE_BADGE[form.contractSource]}`}>
                        {SOURCE_LABEL[form.contractSource]}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-x-6 gap-y-1.5 text-[13px]">
                    <div className="text-slate-600">合同编号：<b className="font-mono text-indigo-600">{form.contractNo || '-'}</b></div>
                    <div className="col-span-2 text-slate-600">合同名称：<b className="text-slate-800">{form.contractName || '-'}</b></div>
                    <div className="text-slate-600">供应商单位：<b className="text-slate-800">{form.counterpartyName || '-'}</b></div>
                    <div className="text-slate-600">合同金额：<b className="text-indigo-700">{fmt(form.contractAmount)}</b></div>
                    {form.contractSource === 'procurement_eval' && (
                      <div className="text-slate-600">履约评估合格：<b className="text-emerald-600">{form.perfRecordDate || '-'} 通过</b></div>
                    )}
                    {form.contractSource === 'non_procurement_bond' && (
                      <>
                        <div className="text-slate-600">保证金金额：<b className="text-amber-600">{fmt(form.bondAmount)}</b></div>
                        <div className="text-slate-600">保证金收款时间：<span className="text-slate-800">{form.bondReceiveDate || '-'}</span></div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===== 三、合同履约评价（自动带出，只读） ===== */}
          {form.contractId && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>三、合同履约评价 / 保证金信息（自动带出）
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-3 text-[13px]">
                {form.contractSource === 'procurement_eval' ? (
                  <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                    <div className="text-slate-600">评估模板：<b className="text-slate-800">合约履约评估（简化版）</b></div>
                    <div className="text-slate-600">考核结果：<b className="text-emerald-600">合格（pass）</b></div>
                    <div className="text-slate-600">通过日期：<span className="text-slate-800">{form.perfRecordDate || '-'}</span></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                    <div className="text-slate-600">保证金金额：<b className="text-amber-600">{fmt(form.bondAmount)}</b></div>
                    <div className="text-slate-600">收款时间：<span className="text-slate-800">{form.bondReceiveDate || '-'}</span></div>
                    <div className="text-slate-600">用途：<span className="text-slate-800">合同到期退还</span></div>
                  </div>
                )}
              </div>
              {/* 合同归档影像：退还合同履约保证金（选合同）时从「合同归档」带出，便于审核时查看合同原件 */}
              {needContract && form.contractId && (() => {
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
            </div>
          )}

          {/* ===== 四、付款信息 ===== */}
          {form.payCategory && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>四、付款信息
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-slate-700">本次付款金额（元）<span className="text-red-500">*</span></label>
                  <input
                    type="number" min="0" step="0.01"
                    disabled={isDetail}
                    value={form.requestAmount ?? ''}
                    onChange={(e) => handleAmountWithInvoice(e.target.value)}
                    placeholder={form.contractSource === 'non_procurement_bond' ? '已默认带出保证金金额，可修改' : '填写本次付款金额'}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg text-sm font-semibold text-indigo-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>
                {/* 发票登记（仅付款类）：专票选税率自动算税额，普票税率禁用税额手填，付款金额与税额相邻 */}
                {form.payCategory === 'payment' && (
                  <>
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
                      <div className="col-span-3 -mt-2 text-xs text-amber-600">普通发票：税率不可选，税额请按票面手动填写（不自动计算）。发票 PDF 与 XML 请保存后在操作项【影像】成对上传。</div>
                    )}
                  </>
                )}
                <Input label="收款户名（对方）" value={form.receiptAccountName || ''} onChange={(e) => update({ receiptAccountName: e.target.value || undefined })} disabled={isDetail} placeholder="对公户名，选合同后自动带出可改" />
                <Input label="收款开户行" value={form.receiptBankName || ''} onChange={(e) => update({ receiptBankName: e.target.value || undefined })} disabled={isDetail} placeholder="对方开户行（含支行），自动带出可改" />
                <Input label="收款银行账号" value={form.receiptBankAccountNo || ''} onChange={(e) => update({ receiptBankAccountNo: e.target.value || undefined })} disabled={isDetail} placeholder="对方对公账号，自动带出可改" />
                {/* 付款账户：从财务付款管理 > 付款账户管理下拉选择（不可手输），三要素带出只读展示 */}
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
                <Input label="付款户名（我方出账）" value={form.payAccountName || ''} disabled placeholder="选择付款账户后自动带出" />
                <Input label="付款开户行（我方）" value={form.payBankName || ''} disabled placeholder="选择付款账户后自动带出" />
                <Input label="付款银行账号（我方出账）" value={form.payBankAccountNo || ''} disabled placeholder="选择付款账户后自动带出" />
                <Input label="所属项目" value={form.projectName || ''} onChange={(e) => update({ projectName: e.target.value || undefined })} disabled={isDetail} placeholder="选合同后自动带出，无合同可手填（选填）" />
                <div className="col-span-3">
                  <label className="block text-sm font-medium text-slate-700 mb-1">付款说明<span className="text-red-500">*</span></label>
                  <textarea
                    disabled={isDetail}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                    value={form.description || ''}
                    onChange={(e) => update({ description: e.target.value })}
                    placeholder="付款事由、依据等说明"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 详情：票据附件（发票 PDF/XML/影像，来自操作项【影像】） */}
          {isDetail && (
            <div className="rounded-lg border border-slate-200 px-4 py-3">
              <div className="text-sm font-semibold text-slate-700 mb-2">票据附件（操作项【影像】上传，汇入发票管理）</div>
              {(['invoice_pdf', 'invoice_xml', 'invoice_image'] as PaymentAttachmentType[]).map((kind) => {
                const list = (form.attachments || []).filter((a) => a.type === kind);
                return (
                  <div key={kind} className="flex items-start gap-2 py-1">
                    <span className="text-xs text-slate-500 w-[80px] shrink-0">{PAYMENT_ATTACHMENT_TYPE_LABELS[kind]}</span>
                    {list.length === 0 ? (
                      <span className="text-xs text-slate-300">-</span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {list.map((a) => (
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
                  </div>
                );
              })}
            </div>
          )}

          {/* 详情：审批信息 */}
          {isDetail && (form.approveTime || form.approveRemark) && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-[13px]">
              <div className="text-slate-600">审批人：<b className="text-slate-800">{form.approver || '-'}</b>　审批时间：{form.approveTime || '-'}</div>
              {form.approveRemark && <div className="text-slate-600 mt-1">审批意见：{form.approveRemark}</div>}
            </div>
          )}
        </div>
      </Modal>

      {/* 合同选择弹框（non_contract 混合模式） */}
      <ContractPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        contracts={candidates.map((c) => c.contract)}
        evaluationRecords={evaluationRecords}
        selectedId={form.contractId || null}
        onConfirm={handleContractConfirm}
        title="选择合同（非合同付款申请）"
        mode="non_contract"
      />

      {/* 审批弹窗 */}
      <Modal
        open={!!approveModal}
        onClose={() => setApproveModal(null)}
        title={approveAction === 'approved' ? '非合同付款申请 · 审批通过' : '非合同付款申请 · 审批驳回'}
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
              <div>申请编号：<b className="text-indigo-600">{approveModal.requestNo}</b></div>
              <div>合同：{approveModal.contractName || '无合同（押金/付款类）'}</div>
              <div>供应商单位：{approveModal.counterpartyName}</div>
              <div>付款类型：{approveModal.payCategory === 'refund' ? '退款类' : '付款类'} · {approveModal.payType}</div>
              <div>本次付款金额：<b className="text-indigo-600">{fmt(approveModal.requestAmount)}</b></div>
              <div>收款账户：{[approveModal.receiptAccountName, approveModal.receiptBankName, approveModal.receiptBankAccountNo].filter(Boolean).join(' · ') || '-'}</div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                审批意见 {approveAction === 'rejected' && <span className="text-red-500">*</span>}
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={approveRemark}
                onChange={(e) => setApproveRemark(e.target.value)}
                placeholder={approveAction === 'approved' ? '同意付款（可填写付款安排）' : '请填写驳回原因'}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 影像弹窗（操作项【影像】）：票据附件上传/查看，发票 PDF+XML 成对，OCR 演示占位 */}
      <Modal
        open={!!imageRow}
        onClose={() => setImageRow(null)}
        title={imageRow ? `票据影像 · ${imageRow.requestNo}` : '票据影像'}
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
