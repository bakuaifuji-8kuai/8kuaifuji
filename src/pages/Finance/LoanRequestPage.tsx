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
import type { ILoanRequest, LoanStatus, Attachment } from '@/types';

/**
 * 借款申请（财务付款管理 > 借款申请，2026-12-15 新增）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 员工因公事前预借备用金（差旅预借/活动备用金等）：源头单据（无上游单据），JK 单号自动生成
 * 2. 列表必列字段：部门/经办人/借款金额/事由/附件/已还款金额/剩余未还款金额（另有借款日期/预计还款日期/状态）
 * 3. 已还款金额 = 还款申请（审批通过）+ 报销冲抵（审批通过）累计核销；剩余未还款 = 借款金额 - 已还款金额（实时计算）
 * 4. 审批流：草稿 → 提交待审批 → 通过/驳回（复用费用报销审批模式）；审批通过后可标记付款（打款给经办人本人）
 * 5. 收款账户三要素（打款给经办人本人）复用费用报销收款信息模式；附件最多 10 个（借款审批单/借据等）
 * 6. 付款独立闭环（payStatus），不进合同付款申请表
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

const EXPENSE_DEPARTMENTS = ['展览部', '市场部', '宣传部', '活动部', '行政部', '技术部', '工程部', '招商部', '采购部', '财务部', '销售运营部', '会议餐饮部', '保洁绿化部', '综合管理部'];

const STATUS_BADGE: Record<LoanStatus, 'default' | 'warning' | 'success' | 'danger'> = {
  draft: 'default',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

const fmt = (v?: number) => (v == null ? '-' : `¥${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const fmtSize = (bytes: number) => (bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB');

/** 剩余未还款金额（实时计算：借款金额 - 已还款金额） */
const remainingOf = (l: ILoanRequest) => Math.max(0, (l.loanAmount || 0) - (l.repaidAmount || 0));

export default function LoanRequestPage() {
  const loanRequests = useStore((s) => s.loanRequests);
  const addLoanRequest = useStore((s) => s.addLoanRequest);
  const updateLoanRequest = useStore((s) => s.updateLoanRequest);
  const deleteLoanRequest = useStore((s) => s.deleteLoanRequest);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 顶部汇总 ==========
  const totals = useMemo(() => {
    const sum = (list: ILoanRequest[], key: 'loanAmount' | 'repaidAmount') => list.reduce((s, r) => s + (r[key] || 0), 0);
    return {
      count: loanRequests.length,
      loanAmount: sum(loanRequests, 'loanAmount'),
      repaidAmount: sum(loanRequests, 'repaidAmount'),
      outstanding: loanRequests.reduce((s, r) => s + remainingOf(r), 0),
    };
  }, [loanRequests]);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({
    loanNo: '', department: '', handlerKw: '', status: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });
  const [applied, setApplied] = useState<typeof f>({
    loanNo: '', department: '', handlerKw: '', status: '',
    dateFrom: '', dateTo: '', amountMin: '', amountMax: '',
  });

  const filteredData = useMemo(() => {
    return [...loanRequests]
      .sort((a, b) => (b.createTime || '').localeCompare(a.createTime || ''))
      .filter((r) => {
        if (applied.loanNo && !r.loanNo.toLowerCase().includes(applied.loanNo.toLowerCase())) return false;
        if (applied.department && r.department !== applied.department) return false;
        if (applied.handlerKw && !(r.handler || '').includes(applied.handlerKw)) return false;
        if (applied.status && r.status !== applied.status) return false;
        const ct = (r.loanDate || '').slice(0, 10);
        if (applied.dateFrom && ct < applied.dateFrom) return false;
        if (applied.dateTo && ct > applied.dateTo) return false;
        if (applied.amountMin && (r.loanAmount || 0) < Number(applied.amountMin)) return false;
        if (applied.amountMax && (r.loanAmount || 0) > Number(applied.amountMax)) return false;
        return true;
      });
  }, [loanRequests, applied]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ILoanRequest | null>(null);
  const [form, setForm] = useState<Partial<ILoanRequest>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<ILoanRequest>) => setForm((p) => ({ ...p, ...patch }));

  const openAdd = () => {
    setEditing(null);
    setForm({
      loanDate: new Date().toISOString().slice(0, 10),
      handler: currentUser?.name || '',
      department: currentUser?.department || '',
      receiptAccountName: currentUser?.name || '',
      repaidAmount: 0,
      status: 'draft',
    });
    setModalOpen(true);
  };

  const openEdit = (row: ILoanRequest) => {
    if (row.status !== 'draft' && row.status !== 'rejected') { alert('只有草稿/已驳回状态的借款申请可以编辑！'); return; }
    setEditing(row);
    setForm({ ...row });
    setModalOpen(true);
  };

  const openDetail = (row: ILoanRequest) => {
    setEditing(null);
    setForm({ ...row });
    setModalOpen(true);
  };

  // ========== 附件上传（借款审批单/借据等证明材料，最多 10 个） ==========
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const cur = form.attachments || [];
    if (cur.length + files.length > 10) { alert('借款附件最多上传 10 个文件！'); return; }
    const added: Attachment[] = Array.from(files).map((file) => ({
      id: 'ATT' + Date.now() + Math.random().toString(36).slice(2, 6),
      fileName: file.name,
      filePath: URL.createObjectURL(file),
      fileSize: file.size,
      fileType: file.type,
      uploadTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
    }));
    update({ attachments: [...cur, ...added] });
    e.target.value = '';
  };

  const removeFile = (fileId: string) => {
    update({ attachments: (form.attachments || []).filter((a) => a.id !== fileId) });
  };

  // ========== 保存（草稿 / 提交审批） ==========
  const save = (submit: boolean) => {
    if (!(form.department || '').trim()) { alert('请选择经办人部门！'); return; }
    if (!(form.handler || '').trim()) { alert('请填写经办人！'); return; }
    if (form.loanAmount == null || form.loanAmount <= 0) { alert('请填写借款金额（元），必须大于 0！'); return; }
    if (!(form.reason || '').trim()) { alert('请填写借款事由！'); return; }
    if (!(form.loanDate || '').trim()) { alert('请选择借款日期！'); return; }
    if (submit) {
      if (!(form.receiptBankAccountNo || '').trim()) {
        if (!confirm('收款银行账号为空，确定不填写直接提交吗？')) return;
      }
    }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const finalForm: Partial<ILoanRequest> = {
      ...form,
      status: submit ? 'pending' : 'draft',
    };
    if (editing) {
      updateLoanRequest(editing.id, finalForm);
    } else {
      const existingNos = loanRequests.map((r) => r.loanNo).filter(Boolean);
      const autoNo = genSerialNo(SERIAL_CONFIG.LOAN, existingNos);
      addLoanRequest({
        ...(finalForm as ILoanRequest),
        id: 'L' + Date.now() + Math.random().toString(36).slice(2, 6),
        loanNo: autoNo,
        repaidAmount: 0,
        applicant: currentUser?.name || '测试用户',
        createTime: now,
      });
    }
    setModalOpen(false);
  };

  // ========== 审批 / 删除 / 提交 / 标记付款 ==========
  const [approveModal, setApproveModal] = useState<ILoanRequest | null>(null);
  const [approveAction, setApproveAction] = useState<'approved' | 'rejected'>('approved');
  const [approveRemark, setApproveRemark] = useState('');

  const openApprove = (row: ILoanRequest, action: 'approved' | 'rejected') => {
    setApproveAction(action);
    setApproveRemark('');
    setApproveModal(row);
  };

  const doApprove = () => {
    if (!approveModal) return;
    if (approveAction === 'rejected' && !approveRemark.trim()) { alert('驳回时请填写审批意见！'); return; }
    updateLoanRequest(approveModal.id, {
      status: approveAction,
      approver: currentUser?.name || '财务主管',
      approveTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      approveRemark: approveRemark || undefined,
    });
    setApproveModal(null);
  };

  const handleDelete = (row: ILoanRequest) => {
    if (row.status === 'pending' || row.status === 'approved') {
      alert('待审批/已通过的借款申请不能删除！');
      return;
    }
    if (confirm(`确定删除借款申请「${row.loanNo}」吗？`)) {
      deleteLoanRequest(row.id);
    }
  };

  const handleSubmit = (row: ILoanRequest) => {
    if (row.status !== 'draft') return;
    if (confirm(`确定提交借款申请「${row.loanNo}」进入审批流吗？提交后不可编辑。`)) {
      updateLoanRequest(row.id, { status: 'pending' });
    }
  };

  const handleMarkPaid = (row: ILoanRequest) => {
    if (row.status !== 'approved' || (row.payStatus || 'unpaid') === 'paid') return;
    if (confirm(`确认借款「${row.loanNo}」${fmt(row.loanAmount)} 已打款给经办人 ${row.handler} 吗？`)) {
      updateLoanRequest(row.id, {
        payStatus: 'paid',
        payTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
        payer: currentUser?.name || '财务主管',
      });
    }
  };

  // ========== 表格列 ==========
  const columns: ColumnDef<ILoanRequest>[] = [
    { key: 'loanNo', title: '借款单号', width: '145px', render: (r) => <span className="font-medium text-indigo-600">{r.loanNo}</span> },
    { key: 'loanDate', title: '借款日期', width: '100px' },
    { key: 'department', title: '部门', width: '100px' },
    { key: 'handler', title: '经办人', width: '90px' },
    { key: 'loanAmount', title: '借款金额', width: '115px', align: 'right', render: (r) => <span className="font-semibold text-indigo-600">{fmt(r.loanAmount)}</span> },
    {
      key: 'repaidAmount', title: '已还款金额', width: '115px', align: 'right',
      render: (r) => <span className={r.repaidAmount > 0 ? 'text-emerald-600 font-medium' : 'text-slate-300'}>{fmt(r.repaidAmount || 0)}</span>,
    },
    {
      key: 'remaining', title: '剩余未还款金额', width: '135px', align: 'right',
      render: (r) => {
        const rem = remainingOf(r);
        return rem > 0
          ? <span className="font-semibold text-rose-600">{fmt(rem)}</span>
          : <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-600 border border-emerald-200">已还清</span>;
      },
    },
    { key: 'expectedRepayDate', title: '预计还款日期', width: '110px', render: (r) => r.expectedRepayDate || '-' },
    {
      key: 'reason', title: '事由',
      render: (r) => <span className="block max-w-[200px] truncate text-slate-700" title={r.reason}>{r.reason || '-'}</span>,
    },
    {
      key: 'attachments', title: '附件', width: '80px', align: 'center',
      render: (r) => {
        const list = r.attachments || [];
        return list.length === 0 ? <span className="text-slate-300">-</span> : (
          <button onClick={() => window.open(list[0].filePath, '_blank')} className="text-xs text-indigo-600 hover:text-indigo-700 underline" title={list.map((a) => a.fileName).join('\n')}>
            {list.length} 个
          </button>
        );
      },
    },
    { key: 'createTime', title: '申请时间', width: '160px' },
    {
      key: 'status', title: '状态', width: '90px',
      render: (r) => (
        <Badge variant={STATUS_BADGE[r.status]}>
          {r.status === 'draft' ? '草稿' : r.status === 'pending' ? '审批中' : r.status === 'approved' ? '已通过' : '已驳回'}
        </Badge>
      ),
    },
    {
      key: 'action', title: '操作', width: '210px', fixed: 'right',
      render: (r) => (
        <div className="flex items-center gap-1 whitespace-nowrap">
          {r.status === 'draft' || r.status === 'rejected' ? (
            <>
              <TextButton onClick={() => openEdit(r)}>编辑</TextButton>
              {r.status === 'draft' && <TextButton onClick={() => handleSubmit(r)}>提交</TextButton>}
            </>
          ) : r.status === 'pending' ? (
            <>
              <TextButton onClick={() => openApprove(r, 'approved')} className="text-emerald-600 hover:text-emerald-700">通过</TextButton>
              <TextButton onClick={() => openApprove(r, 'rejected')} className="text-red-500 hover:text-red-600">驳回</TextButton>
            </>
          ) : (
            <TextButton onClick={() => handleMarkPaid(r)} disabled={(r.payStatus || 'unpaid') === 'paid'}>
              {(r.payStatus || 'unpaid') === 'paid' ? '已付款' : '标记付款'}
            </TextButton>
          )}
          <TextButton onClick={() => openDetail(r)}>详情</TextButton>
          {(r.status === 'draft' || r.status === 'rejected') && (
            <TextButton onClick={() => handleDelete(r)} className="text-red-500 hover:text-red-600">删除</TextButton>
          )}
        </div>
      ),
    },
  ];

  const isDetail = !editing && !!form.id && form.status !== 'draft';

  return (
    <Card>
      <div className="p-5">
        {/* 顶部汇总卡 */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">借款笔数</div>
            <div className="text-xl font-bold mt-1 bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">{totals.count}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">借款总金额</div>
            <div className="text-xl font-bold mt-1 text-slate-800">{fmt(totals.loanAmount)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">已还款金额</div>
            <div className="text-xl font-bold mt-1 text-emerald-600">{fmt(totals.repaidAmount)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">剩余未还款金额</div>
            <div className="text-xl font-bold mt-1 text-rose-600">{fmt(totals.outstanding)}</div>
          </div>
        </div>

        {/* 搜索筛选区 */}
        <SearchBar
          onSearch={() => setApplied({ ...f })}
          onReset={() => {
            const empty = { loanNo: '', department: '', handlerKw: '', status: '', dateFrom: '', dateTo: '', amountMin: '', amountMax: '' };
            setF(empty); setApplied(empty);
          }}
        >
          <SearchField label="借款单号" placeholder="JK-xxxx" value={f.loanNo} onChange={(v) => setF({ ...f, loanNo: v })} />
          <SearchField
            label="部门" type="select" value={f.department} onChange={(v) => setF({ ...f, department: v })}
            options={[{ value: '', label: '全部' }, ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))]}
          />
          <SearchField label="经办人" placeholder="姓名" value={f.handlerKw} onChange={(v) => setF({ ...f, handlerKw: v })} />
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
          <SearchField label="借款日期从" type="date" value={f.dateFrom} onChange={(v) => setF({ ...f, dateFrom: v })} />
          <SearchField label="至" type="date" value={f.dateTo} onChange={(v) => setF({ ...f, dateTo: v })} />
          <SearchField label="借款金额≥" placeholder="如 5000" value={f.amountMin} onChange={(v) => setF({ ...f, amountMin: v })} />
          <SearchField label="≤" placeholder="如 20000" value={f.amountMax} onChange={(v) => setF({ ...f, amountMax: v })} />
        </SearchBar>

        {/* 操作按钮区 */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>共 {filteredData.length} 笔借款（已还款 = 还款申请 + 报销冲抵审批通过后累计核销）</span>
            <FeatureHelpButton content={PROCUREMENT_HELP.loanRequest} />
          </div>
          <PrimaryButton onClick={openAdd}>+ 借款申请</PrimaryButton>
        </div>

        {/* 数据表格 */}
        <DataTable data={filteredData} columns={columns} pageSize={10} showPageSizeSelect striped compact />
      </div>

      {/* 新增/编辑/详情弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isDetail ? `借款申请详情 ${form.loanNo || ''}` : editing ? '编辑借款申请（草稿）' : '新增借款申请'}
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
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <Input label="借款日期" type="date" value={form.loanDate || ''} onChange={(e) => update({ loanDate: e.target.value })} disabled={isDetail} />
            <Select
              label="部门" value={form.department || ''} onChange={(e) => update({ department: e.target.value })} disabled={isDetail}
              options={[{ value: '', label: '请选择部门' }, ...EXPENSE_DEPARTMENTS.map((d) => ({ value: d, label: d }))]}
            />
            <Input label="经办人" value={form.handler || ''} onChange={(e) => update({ handler: e.target.value || undefined })} disabled={isDetail} placeholder="借款员工本人" />
            <Input label="借款金额（元）" type="number" value={form.loanAmount ?? ''} onChange={(e) => update({ loanAmount: e.target.value === '' ? undefined : Number(e.target.value) })} disabled={isDetail} placeholder="预借备用金金额" />
            <Input label="预计还款日期" type="date" value={form.expectedRepayDate || ''} onChange={(e) => update({ expectedRepayDate: e.target.value || undefined })} disabled={isDetail} />
            <div className="col-span-3">
              <label className="block text-sm font-medium text-slate-700 mb-1">借款事由<span className="text-red-500">*</span></label>
              <textarea
                disabled={isDetail}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                value={form.reason || ''}
                onChange={(e) => update({ reason: e.target.value })}
                placeholder="借款用途、依据等说明"
              />
            </div>
            {/* 收款账户三要素（打款给经办人本人） */}
            <Input label="收款户名" value={form.receiptAccountName || ''} onChange={(e) => update({ receiptAccountName: e.target.value || undefined })} disabled={isDetail} placeholder="默认经办人本人" />
            <Input label="收款开户行" value={form.receiptBankName || ''} onChange={(e) => update({ receiptBankName: e.target.value || undefined })} disabled={isDetail} placeholder="开户行（含支行）" />
            <Input label="收款银行账号" value={form.receiptBankAccountNo || ''} onChange={(e) => update({ receiptBankAccountNo: e.target.value || undefined })} disabled={isDetail} placeholder="本人借记卡账号" />
            {isDetail && (
              <>
                <div className="text-[13px] text-slate-600">已还款金额：<b className="text-emerald-600">{fmt(form.repaidAmount || 0)}</b></div>
                <div className="text-[13px] text-slate-600">剩余未还款金额：<b className="text-rose-600">{fmt(remainingOf(form as ILoanRequest))}</b></div>
                <div className="text-[13px] text-slate-600">
                  付款状态：
                  {(form.payStatus || 'unpaid') === 'paid'
                    ? <b className="text-emerald-600">已付款（{form.payTime || '-'} · {form.payer || '-'}）</b>
                    : <b className="text-amber-600">待付款</b>}
                </div>
              </>
            )}
            <div className="col-span-3">
              <label className="block text-sm font-medium text-slate-700 mb-1">备注</label>
              <textarea
                disabled={isDetail}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[40px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                value={form.remark || ''}
                onChange={(e) => update({ remark: e.target.value })}
                placeholder="选填"
              />
            </div>
            {/* 附件 */}
            <div className="col-span-3">
              <label className="block text-sm font-medium text-slate-700 mb-1">借款附件（借款审批单/借据等，最多 10 个）</label>
              <input ref={fileRef} type="file" multiple className="hidden" onChange={handleUpload} />
              {!isDetail && (
                <DefaultButton onClick={() => fileRef.current?.click()}>📎 上传附件</DefaultButton>
              )}
              {(form.attachments || []).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {(form.attachments || []).map((a) => (
                    <div key={a.id} className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      <button onClick={() => window.open(a.filePath, '_blank')} className="hover:text-indigo-600" title="点击查看">📄 {a.fileName}（{fmtSize(a.fileSize)}）</button>
                      {!isDetail && (
                        <button onClick={() => removeFile(a.id)} className="text-red-400 hover:text-red-600" title="删除">✕</button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </Modal>

      {/* 审批弹窗 */}
      <Modal
        open={!!approveModal}
        onClose={() => setApproveModal(null)}
        title={approveAction === 'approved' ? '借款申请 · 审批通过' : '借款申请 · 审批驳回'}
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
              <div>借款单号：<b className="text-indigo-600">{approveModal.loanNo}</b></div>
              <div>经办人：{approveModal.handler}（{approveModal.department}）</div>
              <div>借款金额：<b className="text-indigo-600">{fmt(approveModal.loanAmount)}</b></div>
              <div>借款事由：{approveModal.reason}</div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                审批意见 {approveAction === 'rejected' && <span className="text-red-500">*</span>}
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={approveRemark}
                onChange={(e) => setApproveRemark(e.target.value)}
                placeholder={approveAction === 'approved' ? '同意借款（可填写还款要求）' : '请填写驳回原因'}
              />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
