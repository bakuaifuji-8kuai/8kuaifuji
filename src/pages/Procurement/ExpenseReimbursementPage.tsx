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
import { genSerialNo, SERIAL_CONFIG } from '@/utils/serialNumber';
import { numberToChineseAmount } from '@/utils';
import type {
  ExpenseReimbursement,
  ReimburseType,
  ReimburseStatus,
  TravelTicketItem,
  HotelItem,
  AllowanceItem,
  GeneralExpenseItem,
  PaymentAttachment,
  PaymentAttachmentType,
  Attachment,
  ILoanRequest,
} from '@/types';
import {
  REIMBURSE_TYPE_LABELS,
  REIMBURSE_STATUS_LABELS,
  PAYMENT_ATTACHMENT_TYPE_LABELS,
} from '@/types';

/**
 * 费用报销付款申请（招采及合约管理 > 顶层菜单）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 报销类型模板化：差旅费（长途交通票/住宿费用/出差补贴/其他费用四组明细 + 出差信息）、
 *    业务招待费（招待信息 + 费用明细）、办公费、后勤费（通用费用明细）；类型配置化可扩展
 * 2. 明细行支持增删改，合计金额自动汇总，人民币大写自动生成
 * 3. 收款对象=员工（报销人本人）为主，可选供应商（复用供应商档案）
 * 4. 出差补贴：改人数/天数/补贴标准时自动试算（人数×天数×(伙食+市内)），金额可手改覆盖
 * 5. 审批流：草稿 → 提交待审批 → 通过/驳回（单级，与付款申请审批一致）；详情展示审批流节点条
 * 6. 付款独立闭环：审批通过后报销单自身标记付款状态（待付款/已付款），不进入合同付款申请表
 * 7. 单据编号 BX 前缀自动生成；附件（发票/行程单等）最多 10 个
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

const REIMBURSE_COMPANY = '长沙国际会展中心管理有限公司';
const EXPENSE_DEPARTMENTS = ['展览部', '市场部', '宣传部', '活动部', '行政部', '技术部', '工程部', '招商部', '采购部', '财务部', '销售运营部', '会议餐饮部', '保洁绿化部', '综合管理部'];
const VEHICLES = ['飞机', '高铁', '火车', '汽车', '轮船', '其他'];

/** 报销类型徽章样式（彩色区分） */
const TYPE_BADGE: Record<ReimburseType, string> = {
  travel: 'bg-blue-50 text-blue-600 border border-blue-200',
  hospitality: 'bg-orange-50 text-orange-600 border border-orange-200',
  office: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
  logistics: 'bg-slate-100 text-slate-600 border border-slate-200',
};

const STATUS_BADGE: Record<ReimburseStatus, 'default' | 'warning' | 'success' | 'danger'> = {
  draft: 'default',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

const fmt = (v?: number) => (v == null ? '-' : `¥${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

const newRowId = (p: string) => p + Date.now() + Math.random().toString(36).slice(2, 6);

/** 按模板明细汇总合计金额 */
const calcTotal = (f: Partial<ExpenseReimbursement>) =>
  (f.travelTickets || []).reduce((s, r) => s + (r.amount || 0), 0) +
  (f.hotelItems || []).reduce((s, r) => s + (r.amount || 0), 0) +
  (f.allowanceItems || []).reduce((s, r) => s + (r.amount || 0), 0) +
  (f.generalItems || []).reduce((s, r) => s + (r.amount || 0), 0);

export default function ExpenseReimbursementPage() {
  const expenseReimbursements = useStore((s) => s.expenseReimbursements);
  const addExpenseReimbursement = useStore((s) => s.addExpenseReimbursement);
  const updateExpenseReimbursement = useStore((s) => s.updateExpenseReimbursement);
  const deleteExpenseReimbursement = useStore((s) => s.deleteExpenseReimbursement);
  const suppliers = useStore((s) => s.suppliers);
  const paymentAccounts = useStore((s) => s.paymentAccounts);
  const loanRequests = useStore((s) => s.loanRequests);
  const updateLoanRequest = useStore((s) => s.updateLoanRequest);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 顶部汇总 ==========
  const totals = useMemo(() => {
    const sum = (list: ExpenseReimbursement[]) => list.reduce((s, r) => s + (r.totalAmount || 0), 0);
    return {
      count: expenseReimbursements.length,
      amount: sum(expenseReimbursements),
      pending: sum(expenseReimbursements.filter((r) => r.status === 'pending')),
      approved: sum(expenseReimbursements.filter((r) => r.status === 'approved')),
    };
  }, [expenseReimbursements]);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({
    reimburseNo: '', keyword: '', type: '', applicantKw: '',
    department: '', status: '', payStatus: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });
  const [applied, setApplied] = useState<typeof f>({
    reimburseNo: '', keyword: '', type: '', applicantKw: '',
    department: '', status: '', payStatus: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });

  const filteredData = useMemo(() => {
    return [...expenseReimbursements]
      .sort((a, b) => (b.createTime || '').localeCompare(a.createTime || ''))
      .filter((r) => {
        if (applied.reimburseNo && !r.reimburseNo.toLowerCase().includes(applied.reimburseNo.toLowerCase())) return false;
        if (applied.keyword) {
          const kw = applied.keyword.toLowerCase();
          const hit =
            (r.reason || '').toLowerCase().includes(kw) ||
            (r.expenseDescription || '').toLowerCase().includes(kw) ||
            r.reimburseNo.toLowerCase().includes(kw);
          if (!hit) return false;
        }
        if (applied.type && r.reimburseType !== applied.type) return false;
        if (applied.applicantKw) {
          const kw = applied.applicantKw;
          if (!(r.applicant || '').includes(kw) && !(r.payeeName || '').includes(kw)) return false;
        }
        if (applied.department && r.department !== applied.department) return false;
        if (applied.status && r.status !== applied.status) return false;
        if (applied.payStatus && (r.payStatus || 'unpaid') !== applied.payStatus) return false;
        const ct = (r.reimburseDate || '').slice(0, 10);
        if (applied.dateFrom && ct < applied.dateFrom) return false;
        if (applied.dateTo && ct > applied.dateTo) return false;
        if (applied.amountMin && (r.totalAmount || 0) < Number(applied.amountMin)) return false;
        if (applied.amountMax && (r.totalAmount || 0) > Number(applied.amountMax)) return false;
        return true;
      });
  }, [expenseReimbursements, applied]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseReimbursement | null>(null);
  const [form, setForm] = useState<Partial<ExpenseReimbursement>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<ExpenseReimbursement>) => setForm((p) => ({ ...p, ...patch }));

  const openAdd = () => {
    setEditing(null);
    // 出账户名默认带出基本户，未设置基本户时退回公司名兜底
    const primary = paymentAccounts.find((a) => a.isPrimary && (a.status || 'active') !== 'disabled');
    setForm({
      reimburseType: undefined,
      reimburseDate: new Date().toISOString().slice(0, 10),
      applicant: currentUser?.name || '测试用户',
      department: currentUser?.department || '',
      company: primary?.accountName || REIMBURSE_COMPANY,
      payeeKind: 'employee',
      payeeName: currentUser?.name || '测试用户',
      bankAccount: '', bankName: '', contactPhone: '',
      status: 'draft', payStatus: 'unpaid',
    });
    setOffsetIds([]);
    setModalOpen(true);
  };

  const openEdit = (row: ExpenseReimbursement) => {
    if (row.status !== 'draft') { alert('只有草稿状态的报销单可以编辑！'); return; }
    setEditing(row);
    setForm({ ...row });
    setOffsetIds(row.offsetLoanIds || []);
    setModalOpen(true);
  };

  const openDetail = (row: ExpenseReimbursement) => {
    setEditing(null);
    setForm({ ...row });
    setOffsetIds(row.offsetLoanIds || []);
    setModalOpen(true);
  };

  // ===== 报销类型切换（切换后初始化对应模板的明细结构） =====
  const handleTypeChange = (t: ReimburseType) => {
    if (editing) return; // 编辑态不允许换类型
    const base: Partial<ExpenseReimbursement> = { reimburseType: t };
    if (t === 'travel') {
      base.travelTickets = [];
      base.hotelItems = [];
      base.allowanceItems = [];
      base.generalItems = [];
    } else {
      base.generalItems = [];
      if (t === 'hospitality') {
        base.expenseDescription = '';
        base.expenseBearDepartment = form.department || '';
      }
    }
    update(base);
  };

  // ===== 明细行操作（差旅四组 + 通用一组） =====
  const addTicketRow = () =>
    update({ travelTickets: [...(form.travelTickets || []), { id: newRowId('TK'), departDate: '', arriveDate: '', from: '', to: '', vehicle: '飞机', tax: 0, amount: 0 }] });
  const addHotelRow = () =>
    update({ hotelItems: [...(form.hotelItems || []), { id: newRowId('HO'), isSpecialInvoice: false, tax: 0, amount: 0 }] });
  const addAllowanceRow = () =>
    update({ allowanceItems: [...(form.allowanceItems || []), { id: newRowId('AL'), mealAllowance: 0, localTransportAllowance: 0, people: form.travelPeople || 1, days: form.travelDays || 1, amount: 0 }] });
  const addGeneralRow = () =>
    update({ generalItems: [...(form.generalItems || []), { id: newRowId('GE'), expenseItem: '', isSpecialInvoice: false, tax: 0, amount: 0, description: '' }] });

  const updateTicketRow = (id: string, patch: Partial<TravelTicketItem>) =>
    update({ travelTickets: (form.travelTickets || []).map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const updateHotelRow = (id: string, patch: Partial<HotelItem>) =>
    update({ hotelItems: (form.hotelItems || []).map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  /** 补贴行：改人数/天数/补贴标准时自动试算金额（= 人数 × 天数 × (伙食 + 市内)），金额亦可手改 */
  const updateAllowanceRow = (id: string, patch: Partial<AllowanceItem>) => {
    const row = (form.allowanceItems || []).find((r) => r.id === id);
    if (!row) return;
    const next = { ...row, ...patch };
    const stdTouched = patch.mealAllowance != null || patch.localTransportAllowance != null || patch.people != null || patch.days != null;
    if (stdTouched) {
      next.amount = Math.round(next.people * next.days * (next.mealAllowance + next.localTransportAllowance) * 100) / 100;
    }
    update({ allowanceItems: (form.allowanceItems || []).map((r) => (r.id === id ? next : r)) });
  };

  const updateGeneralRow = (id: string, patch: Partial<GeneralExpenseItem>) =>
    update({ generalItems: (form.generalItems || []).map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const removeRow = (group: 'travelTickets' | 'hotelItems' | 'allowanceItems' | 'generalItems', id: string) =>
    update({ [group]: (form[group] || []).filter((r) => r.id !== id) } as Partial<ExpenseReimbursement>);

  // ===== 收款对象切换 =====
  const handlePayeeKindChange = (kind: 'employee' | 'supplier') => {
    if (kind === 'employee') {
      update({ payeeKind: kind, payeeName: form.applicant || currentUser?.name || '', supplierId: undefined, supplierName: undefined });
    } else {
      update({ payeeKind: kind, payeeName: form.supplierName || '', });
    }
  };

  const handleSupplierChange = (sid: string) => {
    const s = suppliers.find((x) => x.id === sid);
    update({ supplierId: sid || undefined, supplierName: s?.name || '', payeeName: s?.name || '' });
  };

  // ===== 附件上传（最多 10 个） =====
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    // 上限只统计报销附件（票据类附件走操作项【影像】上传）
    const materialCount = (form.attachments || []).filter((a) => a.type === 'payment_material').length;
    if (materialCount + files.length > 10) {
      alert('报销附件最多上传 10 个文件（票据类附件请在列表操作项【影像】上传）！');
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

  const fmtSize = (bytes: number) => (bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB');

  // ===== 操作项【影像】：票据附件管理（发票 PDF/XML 成对上传 + 票据影像；OCR 为演示占位） =====
  const [imageRow, setImageRow] = useState<ExpenseReimbursement | null>(null);
  const [imageUploadKind, setImageUploadKind] = useState<PaymentAttachmentType>('invoice_pdf');
  const imageFileRef = useRef<HTMLInputElement | null>(null);
  const MAX_INVOICE_FILES = 20;

  const openImages = (row: ExpenseReimbursement) => {
    const latest = expenseReimbursements.find((x) => x.id === row.id) || row;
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
    updateExpenseReimbursement(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
    if (imageUploadKind === 'invoice_pdf') {
      alert('发票 PDF 已上传。数电票归档要求 PDF 与 XML 成对上传，请继续上传对应的发票 XML 文件！');
    }
    e.target.value = '';
  };

  const removeImageFile = (fileId: string) => {
    if (!imageRow) return;
    const next = (imageRow.attachments || []).filter((a) => a.file.id !== fileId);
    updateExpenseReimbursement(imageRow.id, { attachments: next });
    setImageRow({ ...imageRow, attachments: next });
  };

  const handleOcr = () => {
    alert('演示版未接入 OCR 识别能力：实际系统将对票据影像自动识别票面要素（发票号码/开票日期/价税合计等）。');
  };

  const imagesByKind = (kind: PaymentAttachmentType) =>
    (imageRow?.attachments || []).filter((a) => a.type === kind);

  // ===== 保存（草稿 / 提交审批） =====
  // ===== 借款冲抵（2026-12-15）：勾选未还清借款单，报销合计全额优先冲抵（不超余额），超出部分打款 =====
  // 核销时机：报销审批通过时按勾选顺序分摊累计借款单 repaidAmount；草稿/审批中仅做余额预占校验
  const [offsetIds, setOffsetIds] = useState<string[]>([]);
  const toggleOffset = (id: string) => setOffsetIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const outstandingLoans = useMemo(
    () => loanRequests.filter((l) => l.status === 'approved' && (l.loanAmount || 0) - (l.repaidAmount || 0) > 0),
    [loanRequests],
  );

  /** 冲抵分摊计划：按勾选顺序逐张填满（报销合计 → 各借款单剩余未还款） */
  const offsetPlan = useMemo(() => {
    const total = calcTotal(form);
    let left = total;
    const rows: { loan: ILoanRequest; amount: number }[] = [];
    offsetIds.forEach((id) => {
      const loan = loanRequests.find((l) => l.id === id);
      if (!loan) return;
      const rem = Math.max(0, (loan.loanAmount || 0) - (loan.repaidAmount || 0));
      const take = Math.min(left, rem);
      if (take > 0) { rows.push({ loan, amount: Math.round(take * 100) / 100 }); left -= take; }
    });
    const offsetAmount = Math.round((total - left) * 100) / 100;
    return { total, rows, offsetAmount, payable: Math.round(left * 100) / 100 };
  }, [offsetIds, form, loanRequests]);

  const save = (submit: boolean) => {
    if (!form.reimburseType) { alert('请选择报销类型！'); return; }
    if (form.reimburseType === 'travel' && !(form.reason || '').trim()) { alert('请填写出差事由！'); return; }
    if (form.reimburseType === 'hospitality' && !(form.expenseDescription || '').trim()) { alert('请填写费用说明（招待事由）！'); return; }
    if (!form.department) { alert('请选择报销人部门！'); return; }
    if (!form.payeeName) { alert('请填写收款人信息！'); return; }
    if (!form.bankAccount) { alert('请填写收款人银行账户！'); return; }
    if (!form.bankName) { alert('请填写开户行名称！'); return; }
    const total = calcTotal(form);
    if (total <= 0) { alert('费用明细不能为空，合计金额必须大于 0！'); return; }
    if (submit && (form.attachments || []).length === 0) {
      if (!confirm('提交审批前建议上传报销附件（发票/行程单/验收单等），确定不上传直接提交吗？')) return;
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const finalForm: Partial<ExpenseReimbursement> = {
      ...form,
      totalAmount: total,
      // 借款冲抵快照（审批通过时按此分摊核销借款单 repaidAmount）
      offsetLoanIds: offsetIds.length > 0 ? offsetIds : undefined,
      offsetAmount: offsetIds.length > 0 ? offsetPlan.offsetAmount : undefined,
      status: submit ? 'pending' : 'draft',
    };
    if (editing) {
      updateExpenseReimbursement(editing.id, finalForm);
    } else {
      const existingNos = expenseReimbursements.map((r) => r.reimburseNo).filter(Boolean);
      const autoNo = genSerialNo(SERIAL_CONFIG.REIMBURSE, existingNos);
      addExpenseReimbursement({
        ...(finalForm as ExpenseReimbursement),
        id: 'ER' + Date.now() + Math.random().toString(36).slice(2, 6),
        reimburseNo: autoNo,
        createTime: now,
      });
    }
    setModalOpen(false);
  };

  // ===== 审批（通过/驳回） =====
  const [approveModal, setApproveModal] = useState<ExpenseReimbursement | null>(null);
  const [approveAction, setApproveAction] = useState<'approved' | 'rejected'>('approved');
  const [approveRemark, setApproveRemark] = useState('');

  const openApprove = (row: ExpenseReimbursement, action: 'approved' | 'rejected') => {
    setApproveAction(action);
    setApproveRemark('');
    setApproveModal(row);
  };

  const doApprove = () => {
    if (!approveModal) return;
    if (approveAction === 'rejected' && !approveRemark.trim()) { alert('驳回时请填写审批意见！'); return; }
    updateExpenseReimbursement(approveModal.id, {
      status: approveAction,
      approver: currentUser?.name || '财务主管',
      approveTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      approveRemark: approveRemark || undefined,
    });
    // 🆕 核销借款冲抵：审批通过时按快照冲抵金额逐张填满分摊，累计借款单已还款金额
    if (approveAction === 'approved' && (approveModal.offsetLoanIds || []).length > 0) {
      let left = approveModal.offsetAmount || 0;
      (approveModal.offsetLoanIds || []).forEach((id) => {
        if (left <= 0) return;
        const loan = loanRequests.find((l) => l.id === id);
        if (!loan) return;
        const rem = Math.max(0, (loan.loanAmount || 0) - (loan.repaidAmount || 0));
        const take = Math.min(left, rem);
        if (take > 0) {
          updateLoanRequest(loan.id, { repaidAmount: (loan.repaidAmount || 0) + take });
          left -= take;
        }
      });
    }
    setApproveModal(null);
  };

  // ===== 付款标记（审批通过后独立闭环） =====
  const markPaid = (row: ExpenseReimbursement) => {
    if (row.status !== 'approved') return;
    if ((row.payStatus || 'unpaid') === 'paid') { alert('该报销单已标记付款！'); return; }
    if (confirm(`确定对报销单「${row.reimburseNo}」完成付款 ${fmt(row.totalAmount)} 吗？`)) {
      updateExpenseReimbursement(row.id, {
        payStatus: 'paid',
        payTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
        payer: currentUser?.name || '财务主管',
      });
    }
  };

  const handleDelete = (row: ExpenseReimbursement) => {
    if (row.status === 'pending' || row.status === 'approved') {
      alert('待审批/已通过的报销单不能删除！');
      return;
    }
    if (confirm(`确定删除报销单「${row.reimburseNo}」吗？`)) {
      deleteExpenseReimbursement(row.id);
    }
  };

  const handleSubmit = (row: ExpenseReimbursement) => {
    if (row.status !== 'draft') return;
    if (confirm(`确定提交报销单「${row.reimburseNo}」进入审批流吗？提交后不可编辑。`)) {
      updateExpenseReimbursement(row.id, { status: 'pending' });
    }
  };

  // ===== 表格列 =====
  const columns: ColumnDef<ExpenseReimbursement>[] = [
    { key: 'reimburseNo', title: '单据编号', width: '140px', render: (r) => <span className="font-medium text-indigo-600">{r.reimburseNo}</span> },
    {
      key: 'type', title: '报销类型', width: '100px',
      render: (r) => <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${TYPE_BADGE[r.reimburseType]}`}>{REIMBURSE_TYPE_LABELS[r.reimburseType]}</span>,
    },
    {
      key: 'reason', title: '报销事由',
      render: (r) => (
        <span className="block max-w-[220px] truncate font-medium text-slate-800" title={r.reason || r.expenseDescription}>
          {r.reason || r.expenseDescription || '-'}
        </span>
      ),
    },
    {
      key: 'projectName', title: '所属项目',
      render: (r) => <span className="block max-w-[150px] truncate text-slate-600" title={r.projectName}>{r.projectName || '-'}</span>,
    },
    { key: 'applicant', title: '报销人', width: '90px' },
    { key: 'department', title: '报销部门', width: '110px' },
    { key: 'payeeName', title: '收款人', width: '90px' },
    { key: 'totalAmount', title: '合计金额', width: '120px', align: 'right', render: (r) => <span className="font-semibold text-indigo-600">{fmt(r.totalAmount)}</span> },
    {
      key: 'offset', title: '借款冲抵', width: '100px', align: 'right',
      render: (r) => r.offsetAmount
        ? <span className="font-medium text-violet-600" title={`冲抵借款单：${(r.offsetLoanIds || []).map((id) => loanRequests.find((l) => l.id === id)?.loanNo || id).join('、')}`}>{fmt(r.offsetAmount)}</span>
        : <span className="text-slate-300">-</span>,
    },
    {
      key: 'payStatus', title: '付款状态', width: '90px',
      render: (r) => r.status === 'approved' ? (
        (r.payStatus || 'unpaid') === 'paid'
          ? <Badge variant="success">已付款</Badge>
          : <Badge variant="warning">待付款</Badge>
      ) : <span className="text-slate-300">-</span>,
    },
    { key: 'createTime', title: '单据日期', width: '160px', render: (r) => r.createTime?.slice(0, 10) || r.reimburseDate },
    {
      key: 'status', title: '状态', width: '90px',
      render: (r) => <Badge variant={STATUS_BADGE[r.status]}>{REIMBURSE_STATUS_LABELS[r.status]}</Badge>,
    },
    {
      key: 'action', title: '操作', width: '260px', fixed: 'right',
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
            {r.status === 'approved' && (r.payStatus || 'unpaid') === 'unpaid' && (
              <TextButton onClick={() => markPaid(r)} className="text-emerald-600 hover:text-emerald-700">付款</TextButton>
            )}
            {(r.status === 'draft' || r.status === 'rejected') && (
              <TextButton onClick={() => handleDelete(r)} className="text-red-500 hover:text-red-600">删除</TextButton>
            )}
          </div>
        );
      },
    },
  ];

  const isDetail = !editing && !!form.id && form.status !== 'draft';
  const total = calcTotal(form);
  const formType = form.reimburseType;

  // ===== 明细表格公共单元格样式 =====
  const cellInput = 'w-full bg-transparent px-1.5 py-1 rounded text-[13px] focus:bg-white focus:ring-1 focus:ring-indigo-400 focus:outline-none border border-transparent hover:border-slate-200 disabled:text-slate-500';
  const cellNum = `${cellInput} text-right`;

  return (
    <Card>
      <div className="p-5">
        {/* 顶部汇总卡 */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">报销单笔数</div>
            <div className="text-xl font-bold mt-1 bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">{totals.count}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">报销总金额</div>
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
            const empty = { reimburseNo: '', keyword: '', type: '', applicantKw: '', department: '', status: '', payStatus: '', dateFrom: '', dateTo: '', amountMin: '', amountMax: '' };
            setF(empty); setApplied(empty);
          }}
        >
          <SearchField label="单据编号" placeholder="BX-xxxx" value={f.reimburseNo} onChange={(v) => setF({ ...f, reimburseNo: v })} />
          <SearchField label="报销事由" placeholder="事由关键字" value={f.keyword} onChange={(v) => setF({ ...f, keyword: v })} />
          <SearchField
            label="报销类型" type="select" value={f.type} onChange={(v) => setF({ ...f, type: v })}
            options={[
              { value: '', label: '全部' },
              ...Object.entries(REIMBURSE_TYPE_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
          <SearchField label="报销人" placeholder="报销人 / 收款人" value={f.applicantKw} onChange={(v) => setF({ ...f, applicantKw: v })} />
          <SearchField
            label="报销部门" type="select" value={f.department} onChange={(v) => setF({ ...f, department: v })}
            options={[{ value: '', label: '全部' }, ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))]}
          />
          <SearchField
            label="审批状态" type="select" value={f.status} onChange={(v) => setF({ ...f, status: v })}
            options={Object.entries(REIMBURSE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <SearchField
            label="付款状态" type="select" value={f.payStatus} onChange={(v) => setF({ ...f, payStatus: v })}
            options={[
              { value: '', label: '全部' },
              { value: 'unpaid', label: '待付款' },
              { value: 'paid', label: '已付款' },
            ]}
          />
          <SearchField label="单据日期从" type="date" value={f.dateFrom} onChange={(v) => setF({ ...f, dateFrom: v })} />
          <SearchField label="至" type="date" value={f.dateTo} onChange={(v) => setF({ ...f, dateTo: v })} />
          <SearchField label="金额≥" placeholder="最低金额" value={f.amountMin} onChange={(v) => setF({ ...f, amountMin: v })} width="w-[130px]" />
          <SearchField label="金额≤" placeholder="最高金额" value={f.amountMax} onChange={(v) => setF({ ...f, amountMax: v })} width="w-[130px]" />
        </SearchBar>

        {/* 操作按钮区 */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>共 {filteredData.length} 笔报销单（按模板出具明细：差旅费/业务招待费/办公费/后勤费；审批通过后标记付款）</span>
            <FeatureHelpButton content={PROCUREMENT_HELP.expenseReimbursement} />
          </div>
          <PrimaryButton onClick={openAdd}>+ 新增费用报销</PrimaryButton>
        </div>

        {/* 数据表格 */}
        <DataTable data={filteredData} columns={columns} pageSize={10} showPageSizeSelect striped compact />
      </div>

      {/* 新增/编辑/详情弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isDetail ? `报销单详情 ${form.reimburseNo || ''}` : editing ? '编辑报销单（草稿）' : '新增费用报销付款申请'}
        size="xl"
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
          {/* 审批流节点条（详情展示） */}
          {isDetail && (
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-4 py-3 flex items-center">
              <div className="flex items-center gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center">—</span>
                <div>
                  <div className="text-[13px] font-semibold text-slate-800">{form.applicant}</div>
                  <div className="text-[11px] text-slate-400">{form.createTime || ''}</div>
                  <div className="text-[11px] text-emerald-600">提交</div>
                </div>
              </div>
              <div className="w-10 h-0.5 bg-emerald-500 mx-3"></div>
              {form.status === 'pending' ? (
                <div className="flex items-center gap-2.5 opacity-60">
                  <span className="w-6 h-6 rounded-full bg-red-300 text-white text-[11px] font-bold flex items-center justify-center">?</span>
                  <div>
                    <div className="text-[13px] font-semibold text-slate-800">待审批</div>
                    <div className="text-[11px] text-slate-400">等待财务审批</div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className={`w-6 h-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center ${form.status === 'approved' ? 'bg-emerald-500' : 'bg-rose-500'}`}>
                    {form.status === 'approved' ? '✓' : '✕'}
                  </span>
                  <div>
                    <div className="text-[13px] font-semibold text-slate-800">{form.approver || '-'}</div>
                    <div className="text-[11px] text-slate-400">{form.approveTime || ''}</div>
                    <div className={`text-[11px] ${form.status === 'approved' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {form.status === 'approved' ? `批准${form.approveRemark ? ' ' + form.approveRemark : ''}` : `驳回${form.approveRemark ? ' ' + form.approveRemark : ''}`}
                    </div>
                  </div>
                </div>
              )}
              {form.status === 'approved' && (
                <div className="ml-auto text-[12px] text-slate-500">
                  付款状态：<b className={(form.payStatus || 'unpaid') === 'paid' ? 'text-emerald-600' : 'text-amber-600'}>
                    {(form.payStatus || 'unpaid') === 'paid' ? '已付款' : '待付款'}
                  </b>
                  {form.payStatus === 'paid' && <span className="ml-2 text-slate-400">{form.payer} {form.payTime}</span>}
                </div>
              )}
            </div>
          )}

          {/* ===== 一、报销类型 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>一、报销类型（选择后按模板出具明细表格）
            </div>
            {isDetail || editing ? (
              <div className="flex items-center gap-2">
                <span className={`inline-block px-2.5 py-1 rounded text-xs font-medium ${formType ? TYPE_BADGE[formType] : ''}`}>
                  {formType ? REIMBURSE_TYPE_LABELS[formType] : '-'}
                </span>
                {editing && <span className="text-xs text-slate-400">（编辑态不可更换报销类型）</span>}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-3">
                {(Object.keys(REIMBURSE_TYPE_LABELS) as ReimburseType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTypeChange(t)}
                    className={`text-left px-3 py-2.5 rounded-lg border transition-all ${
                      formType === t
                        ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-400'
                        : 'border-slate-200 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-800">{REIMBURSE_TYPE_LABELS[t]}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {t === 'travel' && '交通 / 住宿 / 补贴多组明细'}
                      {t === 'hospitality' && '招待事由 + 费用明细'}
                      {t === 'office' && '办公用品 / 耗材'}
                      {t === 'logistics' && '保洁 / 绿化 / 维修'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ===== 二、单据基础信息 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>二、单据信息{formType === 'travel' ? '（出差信息）' : formType === 'hospitality' ? '（招待信息）' : ''}
            </div>
            <div className="grid grid-cols-3 gap-4">
              <Input label="单据日期" type="date" value={form.reimburseDate || ''} onChange={(e) => update({ reimburseDate: e.target.value })} disabled={isDetail} />
              <Input label="报销人" value={form.applicant || ''} onChange={(e) => update({ applicant: e.target.value })} disabled={isDetail} />
              <Select
                label="报销人部门 *"
                value={form.department || ''}
                onChange={(e) => update({ department: e.target.value || undefined })}
                disabled={isDetail}
                options={[{ value: '', label: '请选择' }, ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))]}
              />
              {/* 🆕 出账户名（付款账户）：从财务付款管理 > 付款账户管理下拉选择，仅带出户名 */}
              <Select
                label="出账户名（付款账户）"
                value={paymentAccounts.find((a) => a.accountName === form.company)?.id || ''}
                onChange={(e) => {
                  const acc = paymentAccounts.find((a) => a.id === e.target.value);
                  update({ company: acc?.accountName || undefined });
                }}
                disabled={isDetail}
                options={[
                  { value: '', label: '请选择出账户名（仅启用账户）' },
                  ...paymentAccounts
                    .filter((a) => (a.status || 'active') === 'active')
                    .map((a) => ({ value: a.id, label: `${a.alias ? a.alias + ' · ' : ''}${a.accountName}` })),
                ]}
              />
              {/* 🆕 所属项目：费用报销无合同选择环节，纯手输，非必填 */}
              <Input
                label="所属项目"
                value={form.projectName || ''}
                onChange={(e) => update({ projectName: e.target.value || undefined })}
                disabled={isDetail}
                placeholder="报销归属项目名称（选填）"
              />
              {formType === 'travel' && (
                <>
                  <div className="col-span-3">
                    <label className="block text-sm font-medium text-slate-700 mb-1">出差事由<span className="text-red-500">*</span></label>
                    <textarea
                      disabled={isDetail}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[54px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                      value={form.reason || ''}
                      onChange={(e) => update({ reason: e.target.value })}
                      placeholder="出差事由、参与项目等"
                    />
                  </div>
                  <Input label="出差人数" type="number" min={1} value={form.travelPeople ?? ''} onChange={(e) => update({ travelPeople: e.target.value === '' ? undefined : Number(e.target.value) })} disabled={isDetail} />
                  <Input label="出差天数" type="number" min={0} step="0.5" value={form.travelDays ?? ''} onChange={(e) => update({ travelDays: e.target.value === '' ? undefined : Number(e.target.value) })} disabled={isDetail} />
                </>
              )}
              {formType === 'hospitality' && (
                <>
                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">费用说明（招待事由）<span className="text-red-500">*</span></label>
                    <textarea
                      disabled={isDetail}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[54px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                      value={form.expenseDescription || ''}
                      onChange={(e) => update({ expenseDescription: e.target.value })}
                      placeholder="如：接待××商会商务用餐"
                    />
                  </div>
                  <Select
                    label="费用承担部门"
                    value={form.expenseBearDepartment || ''}
                    onChange={(e) => update({ expenseBearDepartment: e.target.value || undefined })}
                    disabled={isDetail}
                    options={[{ value: '', label: '请选择' }, ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))]}
                  />
                </>
              )}
              {(formType === 'office' || formType === 'logistics') && (
                <div className="col-span-3">
                  <label className="block text-sm font-medium text-slate-700 mb-1">报销事由</label>
                  <textarea
                    disabled={isDetail}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[54px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                    value={form.reason || ''}
                    onChange={(e) => update({ reason: e.target.value })}
                    placeholder="报销事由说明"
                  />
                </div>
              )}
              {!formType && (
                <div className="col-span-3 text-xs text-slate-400 bg-slate-50 rounded-lg px-3 py-2.5">
                  请先在上方选择报销类型，再填写对应模板的单据信息与费用明细。
                </div>
              )}
            </div>
          </div>

          {/* ===== 三、费用明细（按模板分组） ===== */}
          {formType && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>三、费用明细（按「{REIMBURSE_TYPE_LABELS[formType]}」模板分组，合计自动汇总）
              </div>
              <div className="space-y-3">
                {formType === 'travel' && (
                  <>
                    {/* ① 长途交通票 */}
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-3 px-3.5 py-2 bg-slate-50/80 border-b border-slate-100">
                        <span className="text-[13px] font-bold text-slate-700">① 长途交通票</span>
                        <span className="text-xs text-slate-400">共 {(form.travelTickets || []).length} 张，合计 <b className="text-red-600">{fmt((form.travelTickets || []).reduce((s, r) => s + r.amount, 0))}</b></span>
                        {!isDetail && <button onClick={addTicketRow} className="ml-auto text-emerald-600 hover:text-emerald-700 text-sm font-medium">＋ 添加行</button>}
                      </div>
                      <table className="w-full text-[13px]">
                        <thead className="text-slate-500 text-xs">
                          <tr><th className="px-2 py-2 text-left">出发日期</th><th className="px-2 py-2 text-left">到达日期</th><th className="px-2 py-2 text-left">出发地点</th><th className="px-2 py-2 text-left">到达地点</th><th className="px-2 py-2 text-left">交通工具</th><th className="px-2 py-2 text-right">税金</th><th className="px-2 py-2 text-right">金额(含税)</th><th className="w-10"></th></tr>
                        </thead>
                        <tbody>
                          {(form.travelTickets || []).length === 0 && (
                            <tr><td colSpan={8} className="py-4 text-center text-slate-300 text-xs">暂无行程，点击「添加行」录入长途交通票</td></tr>
                          )}
                          {(form.travelTickets || []).map((row) => (
                            <tr key={row.id} className="border-t border-slate-50">
                              <td className="px-1 py-1"><input type="date" disabled={isDetail} value={row.departDate} onChange={(e) => updateTicketRow(row.id, { departDate: e.target.value })} className={cellInput} /></td>
                              <td className="px-1 py-1"><input type="date" disabled={isDetail} value={row.arriveDate} onChange={(e) => updateTicketRow(row.id, { arriveDate: e.target.value })} className={cellInput} /></td>
                              <td className="px-1 py-1"><input disabled={isDetail} value={row.from} onChange={(e) => updateTicketRow(row.id, { from: e.target.value })} className={cellInput} placeholder="出发地" /></td>
                              <td className="px-1 py-1"><input disabled={isDetail} value={row.to} onChange={(e) => updateTicketRow(row.id, { to: e.target.value })} className={cellInput} placeholder="到达地" /></td>
                              <td className="px-1 py-1">
                                <select disabled={isDetail} value={row.vehicle} onChange={(e) => updateTicketRow(row.id, { vehicle: e.target.value })} className={cellInput}>
                                  {VEHICLES.map((v) => <option key={v} value={v}>{v}</option>)}
                                </select>
                              </td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.tax} onChange={(e) => updateTicketRow(row.id, { tax: Number(e.target.value) || 0 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.amount} onChange={(e) => updateTicketRow(row.id, { amount: Number(e.target.value) || 0 })} className={cellNum + ' font-semibold text-indigo-600'} /></td>
                              <td className="text-center">{!isDetail && <button onClick={() => removeRow('travelTickets', row.id)} className="text-red-400 hover:text-red-600">✕</button>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* ② 住宿费用 */}
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-3 px-3.5 py-2 bg-slate-50/80 border-b border-slate-100">
                        <span className="text-[13px] font-bold text-slate-700">② 住宿费用</span>
                        <span className="text-xs text-slate-400">共 {(form.hotelItems || []).length} 张，合计 <b className="text-red-600">{fmt((form.hotelItems || []).reduce((s, r) => s + r.amount, 0))}</b></span>
                        {!isDetail && <button onClick={addHotelRow} className="ml-auto text-emerald-600 hover:text-emerald-700 text-sm font-medium">＋ 添加行</button>}
                      </div>
                      <table className="w-full text-[13px]">
                        <thead className="text-slate-500 text-xs">
                          <tr><th className="px-2 py-2 text-center">是否增值税专票</th><th className="px-2 py-2 text-right">税金</th><th className="px-2 py-2 text-right">住宿金额(含税)</th><th className="w-10"></th></tr>
                        </thead>
                        <tbody>
                          {(form.hotelItems || []).length === 0 && (
                            <tr><td colSpan={4} className="py-4 text-center text-slate-300 text-xs">暂无住宿发票，点击「添加行」录入</td></tr>
                          )}
                          {(form.hotelItems || []).map((row) => (
                            <tr key={row.id} className="border-t border-slate-50">
                              <td className="px-1 py-1 text-center">
                                <select disabled={isDetail} value={row.isSpecialInvoice ? 'yes' : 'no'} onChange={(e) => updateHotelRow(row.id, { isSpecialInvoice: e.target.value === 'yes' })} className={cellInput}>
                                  <option value="yes">是</option><option value="no">否</option>
                                </select>
                              </td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.tax} onChange={(e) => updateHotelRow(row.id, { tax: Number(e.target.value) || 0 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.amount} onChange={(e) => updateHotelRow(row.id, { amount: Number(e.target.value) || 0 })} className={cellNum + ' font-semibold text-indigo-600'} /></td>
                              <td className="text-center">{!isDetail && <button onClick={() => removeRow('hotelItems', row.id)} className="text-red-400 hover:text-red-600">✕</button>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* ③ 出差补贴 */}
                    <div className="rounded-lg border border-slate-200 overflow-hidden">
                      <div className="flex items-center gap-3 px-3.5 py-2 bg-slate-50/80 border-b border-slate-100">
                        <span className="text-[13px] font-bold text-slate-700">③ 出差补贴</span>
                        <span className="text-xs text-slate-400">合计 <b className="text-red-600">{fmt((form.allowanceItems || []).reduce((s, r) => s + r.amount, 0))}</b></span>
                        <span className="text-[11px] text-slate-400">（改人数/天数/标准自动试算 = 人数 × 天数 × (伙食 + 市内)，金额可手改）</span>
                        {!isDetail && <button onClick={addAllowanceRow} className="ml-auto text-emerald-600 hover:text-emerald-700 text-sm font-medium">＋ 添加行</button>}
                      </div>
                      <table className="w-full text-[13px]">
                        <thead className="text-slate-500 text-xs">
                          <tr><th className="px-2 py-2 text-right">伙食补贴(人/天)</th><th className="px-2 py-2 text-right">市内交通补贴(人/天)</th><th className="px-2 py-2 text-right">出差人数</th><th className="px-2 py-2 text-right">出差天数</th><th className="px-2 py-2 text-right">出差补贴</th><th className="w-10"></th></tr>
                        </thead>
                        <tbody>
                          {(form.allowanceItems || []).length === 0 && (
                            <tr><td colSpan={6} className="py-4 text-center text-slate-300 text-xs">暂无补贴，点击「添加行」录入</td></tr>
                          )}
                          {(form.allowanceItems || []).map((row) => (
                            <tr key={row.id} className="border-t border-slate-50">
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.mealAllowance} onChange={(e) => updateAllowanceRow(row.id, { mealAllowance: Number(e.target.value) || 0 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.localTransportAllowance} onChange={(e) => updateAllowanceRow(row.id, { localTransportAllowance: Number(e.target.value) || 0 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="1" disabled={isDetail} value={row.people} onChange={(e) => updateAllowanceRow(row.id, { people: Number(e.target.value) || 1 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.5" disabled={isDetail} value={row.days} onChange={(e) => updateAllowanceRow(row.id, { days: Number(e.target.value) || 0 })} className={cellNum} /></td>
                              <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.amount} onChange={(e) => updateAllowanceRow(row.id, { amount: Number(e.target.value) || 0 })} className={cellNum + ' font-semibold text-indigo-600'} /></td>
                              <td className="text-center">{!isDetail && <button onClick={() => removeRow('allowanceItems', row.id)} className="text-red-400 hover:text-red-600">✕</button>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                {/* 通用费用明细（其他费用 / 业务招待 / 办公 / 后勤） */}
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <div className="flex items-center gap-3 px-3.5 py-2 bg-slate-50/80 border-b border-slate-100">
                    <span className="text-[13px] font-bold text-slate-700">{formType === 'travel' ? '④ 其他费用' : '费用明细'}</span>
                    <span className="text-xs text-slate-400">共 {(form.generalItems || []).length} 张，合计 <b className="text-red-600">{fmt((form.generalItems || []).reduce((s, r) => s + r.amount, 0))}</b></span>
                    {!isDetail && <button onClick={addGeneralRow} className="ml-auto text-emerald-600 hover:text-emerald-700 text-sm font-medium">＋ 添加行</button>}
                  </div>
                  <table className="w-full text-[13px]">
                    <thead className="text-slate-500 text-xs">
                      <tr><th className="px-2 py-2 text-left">费用项目</th><th className="px-2 py-2 text-center">是否增值税专票</th><th className="px-2 py-2 text-right">税金</th><th className="px-2 py-2 text-right">金额(含税)</th><th className="px-2 py-2 text-left">费用说明</th><th className="w-10"></th></tr>
                    </thead>
                    <tbody>
                      {(form.generalItems || []).length === 0 && (
                        <tr><td colSpan={6} className="py-4 text-center text-slate-300 text-xs">暂无明细，点击「添加行」录入费用</td></tr>
                      )}
                      {(form.generalItems || []).map((row) => (
                        <tr key={row.id} className="border-t border-slate-50">
                          <td className="px-1 py-1">
                            {isDetail ? (
                              <span className="px-1.5 text-slate-700">{row.expenseItem || '-'}</span>
                            ) : (
                              <input disabled={isDetail} value={row.expenseItem} onChange={(e) => updateGeneralRow(row.id, { expenseItem: e.target.value })} className={cellInput} placeholder={formType === 'hospitality' ? '业务招待费' : '费用项目'} />
                            )}
                          </td>
                          <td className="px-1 py-1 text-center">
                            <select disabled={isDetail} value={row.isSpecialInvoice ? 'yes' : 'no'} onChange={(e) => updateGeneralRow(row.id, { isSpecialInvoice: e.target.value === 'yes' })} className={cellInput}>
                              <option value="yes">是</option><option value="no">否</option>
                            </select>
                          </td>
                          <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.tax} onChange={(e) => updateGeneralRow(row.id, { tax: Number(e.target.value) || 0 })} className={cellNum} /></td>
                          <td className="px-1 py-1"><input type="number" min="0" step="0.01" disabled={isDetail} value={row.amount} onChange={(e) => updateGeneralRow(row.id, { amount: Number(e.target.value) || 0 })} className={cellNum + ' font-semibold text-indigo-600'} /></td>
                          <td className="px-1 py-1"><input disabled={isDetail} value={row.description || ''} onChange={(e) => updateGeneralRow(row.id, { description: e.target.value })} className={cellInput} placeholder="费用说明（选填）" /></td>
                          <td className="text-center">{!isDetail && <button onClick={() => removeRow('generalItems', row.id)} className="text-red-400 hover:text-red-600">✕</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ===== 四、收款信息 ===== */}
          {formType && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>四、收款信息
              </div>
              <div className="grid grid-cols-4 gap-4">
                <Select
                  label="收款对象"
                  value={form.payeeKind || 'employee'}
                  onChange={(e) => handlePayeeKindChange(e.target.value as 'employee' | 'supplier')}
                  disabled={isDetail}
                  options={[
                    { value: 'employee', label: '员工（报销人本人）' },
                    { value: 'supplier', label: '供应商' },
                  ]}
                />
                {form.payeeKind === 'supplier' ? (
                  <Select
                    label="供应商 *"
                    value={form.supplierId || ''}
                    onChange={(e) => handleSupplierChange(e.target.value)}
                    disabled={isDetail}
                    options={[{ value: '', label: '请选择' }, ...suppliers.map((s) => ({ value: s.id, label: s.name }))]}
                  />
                ) : (
                  <Input label="收款户名 *（收款人）" value={form.payeeName || ''} onChange={(e) => update({ payeeName: e.target.value })} disabled={isDetail} placeholder="个人姓名或单位名称" />
                )}
                <Input label="收款银行账号 *" value={form.bankAccount || ''} onChange={(e) => update({ bankAccount: e.target.value })} disabled={isDetail} placeholder="银行卡号 / 对公账号" />
                <Input label="开户行名称 *" value={form.bankName || ''} onChange={(e) => update({ bankName: e.target.value })} disabled={isDetail} placeholder="如：中国银行长沙窑岭支行" />
                <Input label="联系方式" value={form.contactPhone || ''} onChange={(e) => update({ contactPhone: e.target.value })} disabled={isDetail} />
                <Input label="供应商（选填，备注供应商开票信息）" value={form.supplierName || ''} onChange={(e) => update({ supplierName: e.target.value })} disabled={isDetail || form.payeeKind === 'supplier'} placeholder="无" />
              </div>
              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">合计金额（自动汇总）</label>
                  <div className="h-9 px-3 flex items-center border border-slate-200 rounded-lg bg-slate-50 text-sm font-bold text-red-600">
                    {formType ? fmt(total) : '-'}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">合计金额大写（自动生成）</label>
                  <div className="h-9 px-3 flex items-center border border-slate-200 rounded-lg bg-slate-50 text-sm font-bold text-red-600">
                    {formType && total > 0 ? numberToChineseAmount(total) : '-'}
                  </div>
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">备注</label>
                <textarea
                  disabled={isDetail}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[54px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                  value={form.remark || ''}
                  onChange={(e) => update({ remark: e.target.value })}
                  placeholder="付款说明、报销补充说明等"
                />
              </div>
            </div>
          )}

          {/* ===== 五、借款冲抵（选填）：勾选未还清借款单，报销合计全额优先冲抵，超出部分打款 ===== */}
          <div>
            <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>五、借款冲抵（选填：报销金额优先冲抵借款，多退少补）
            </div>
            {(() => {
              // 详情态只展示已勾选的借款单；编辑/新增展示全部未还清借款单
              const list: ILoanRequest[] = isDetail
                ? (offsetIds.map((id) => loanRequests.find((l) => l.id === id)).filter(Boolean) as ILoanRequest[])
                : outstandingLoans;
              if (list.length === 0) {
                return (
                  <div className="text-xs text-slate-400 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    当前没有未还清的借款单（借款申请审批通过后可在此勾选冲抵）。
                  </div>
                );
              }
              return (
                <>
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <table className="w-full text-[13px]">
                      <thead>
                        <tr className="bg-slate-50 text-slate-600">
                          <th className="px-3 py-2 text-left w-10">{!isDetail ? '冲抵' : ''}</th>
                          <th className="px-3 py-2 text-left">借款单号</th>
                          <th className="px-3 py-2 text-left">经办人（部门）</th>
                          <th className="px-3 py-2 text-right">借款金额</th>
                          <th className="px-3 py-2 text-right">剩余未还款</th>
                          <th className="px-3 py-2 text-right">本次冲抵金额</th>
                        </tr>
                      </thead>
                      <tbody>
                        {list.map((l) => {
                          const checked = offsetIds.includes(l.id);
                          const plan = offsetPlan.rows.find((row) => row.loan.id === l.id);
                          return (
                            <tr key={l.id} className="border-t border-slate-100 hover:bg-violet-50/30">
                              <td className="px-3 py-1.5">
                                {!isDetail && (
                                  <input type="checkbox" checked={checked} onChange={() => toggleOffset(l.id)} className="accent-indigo-600" />
                                )}
                              </td>
                              <td className="px-3 py-1.5 font-mono text-xs text-indigo-600">{l.loanNo}</td>
                              <td className="px-3 py-1.5 text-slate-700">{l.handler}（{l.department}）</td>
                              <td className="px-3 py-1.5 text-right text-slate-600">{fmt(l.loanAmount)}</td>
                              <td className="px-3 py-1.5 text-right text-rose-600">{fmt(Math.max(0, (l.loanAmount || 0) - (l.repaidAmount || 0)))}</td>
                              <td className="px-3 py-1.5 text-right font-medium text-violet-600">{checked && plan ? fmt(plan.amount) : '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-2 flex items-center justify-end gap-6 text-[13px] flex-wrap">
                    <span className="text-slate-600">报销合计：<b className="text-slate-800">{fmt(offsetPlan.total)}</b></span>
                    <span className="text-slate-600">冲抵借款金额：<b className="text-violet-600">{fmt(offsetPlan.offsetAmount)}</b></span>
                    <span className="text-slate-600">本次实付金额：<b className="text-indigo-600">{fmt(offsetPlan.payable)}</b></span>
                  </div>
                  <div className="mt-1 text-[11px] text-amber-600">冲抵在报销审批通过时核销（累计借款单已还款金额）；本次实付金额 = 报销合计 - 冲抵借款金额，仅差额打款。</div>
                </>
              );
            })()}
          </div>

          {/* ===== 六、报销附件 ===== */}
          {formType && (
            <div>
              <div className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full"></span>五、报销附件（行程单/验收单等证明材料，最多 10 个）
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs text-amber-700 mb-2">
                <b>票据类附件（发票 PDF / 发票 XML / 票据影像）请在列表操作项点【影像】上传</b>，发票需 PDF + XML 成对上传，上传后汇入「财务付款管理 &gt; 发票管理」。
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
                    <tr className="border-t border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-700">报销附件</td>
                      <td className="px-3 py-2">
                        {(form.attachments || []).filter((a) => a.type === 'payment_material').length === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {(form.attachments || []).filter((a) => a.type === 'payment_material').map((a) => (
                              <span key={a.file.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-indigo-50 border border-indigo-100 text-xs text-indigo-700">
                                📄 {a.file.fileName}（{fmtSize(a.file.fileSize)}）
                                {!isDetail && (
                                  <button onClick={() => update({ attachments: (form.attachments || []).filter((x) => x.file.id !== a.file.id) })} className="text-red-400 hover:text-red-600">✕</button>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {!isDetail && (
                          <>
                            <button onClick={() => fileRef.current?.click()} className="text-indigo-600 hover:text-indigo-700 text-sm font-medium">⬆ 上传</button>
                            <input ref={fileRef} type="file" multiple className="hidden" onChange={handleUpload} />
                          </>
                        )}
                        {isDetail && <span className="text-slate-300 text-xs">只读</span>}
                      </td>
                    </tr>
                    {/* 票据类附件（发票 PDF/XML/影像）——只读展示，上传走操作项【影像】 */}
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
                报销附件 {(form.attachments || []).filter((a) => a.type === 'payment_material').length}/10 个；票据附件 {((form.attachments || []).filter((a) => a.type !== 'payment_material')).length}/20 个；文件保存在浏览器本地（演示原型）
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* 审批弹窗 */}
      <Modal
        open={!!approveModal}
        onClose={() => setApproveModal(null)}
        title={approveAction === 'approved' ? '报销单 · 审批通过' : '报销单 · 审批驳回'}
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
              <div>单据编号：<b className="text-indigo-600">{approveModal.reimburseNo}</b></div>
              <div>报销类型：{REIMBURSE_TYPE_LABELS[approveModal.reimburseType]}</div>
              <div>报销人：{approveModal.applicant}（{approveModal.department}）</div>
              <div>报销事由：{approveModal.reason || approveModal.expenseDescription || '-'}</div>
              <div>合计金额：<b className="text-indigo-600">{fmt(approveModal.totalAmount)}</b>（{numberToChineseAmount(approveModal.totalAmount)}）</div>
              <div>收款人：{approveModal.payeeName} · {approveModal.bankName}</div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                审批意见 {approveAction === 'rejected' && <span className="text-red-500">*</span>}
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={approveRemark}
                onChange={(e) => setApproveRemark(e.target.value)}
                placeholder={approveAction === 'approved' ? '同意报销（可填写付款安排）' : '请填写驳回原因'}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* 影像弹窗（操作项【影像】）：票据附件上传/查看，发票 PDF+XML 成对，OCR 演示占位 */}
      <Modal
        open={!!imageRow}
        onClose={() => setImageRow(null)}
        title={imageRow ? `票据影像 · ${imageRow.reimburseNo}` : '票据影像'}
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
