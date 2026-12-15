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
import type { IRepaymentRequest, LoanStatus, Attachment, ILoanRequest } from '@/types';

/**
 * 还款申请（财务付款管理 > 还款申请，2026-12-15 新增）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 员工归还借款：必须关联一张未还清的借款单（JK）核销，HK 单号自动生成；列表列=部门/经办人/关联借款单/还款金额/事由/附件
 * 2. 还款金额默认带出所选借款单剩余未还款（可改），校验不超过剩余未还款金额
 * 3. 审批流：草稿 → 提交待审批 → 通过/驳回（复用费用报销审批模式）；
 *    审批通过时核销——累计借款单已还款金额（repaidAmount），借款还清后不再出现在关联候选中
 * 4. 还款为公司收款（资金流入），不产生付款打款，独立底座不进合同付款申请表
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

const remainingOf = (l: ILoanRequest) => Math.max(0, (l.loanAmount || 0) - (l.repaidAmount || 0));

export default function RepaymentRequestPage() {
  const repaymentRequests = useStore((s) => s.repaymentRequests);
  const addRepaymentRequest = useStore((s) => s.addRepaymentRequest);
  const updateRepaymentRequest = useStore((s) => s.updateRepaymentRequest);
  const deleteRepaymentRequest = useStore((s) => s.deleteRepaymentRequest);
  const loanRequests = useStore((s) => s.loanRequests);
  const updateLoanRequest = useStore((s) => s.updateLoanRequest);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 未还清借款单候选（审批通过且剩余 > 0） ==========
  const outstandingLoans = useMemo(
    () => loanRequests.filter((l) => l.status === 'approved' && remainingOf(l) > 0),
    [loanRequests],
  );
  const loanOf = (loanId?: string) => loanRequests.find((l) => l.id === loanId);

  // ========== 顶部汇总 ==========
  const totals = useMemo(() => {
    const sum = (list: IRepaymentRequest[]) => list.reduce((s, r) => s + (r.repayAmount || 0), 0);
    return {
      count: repaymentRequests.length,
      amount: sum(repaymentRequests),
      settled: sum(repaymentRequests.filter((r) => r.status === 'approved')),
      pending: sum(repaymentRequests.filter((r) => r.status === 'pending')),
    };
  }, [repaymentRequests]);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({
    repayNo: '', loanNoKw: '', department: '', handlerKw: '', status: '',
    dateFrom: '', dateTo: '',
  });
  const [applied, setApplied] = useState<typeof f>({
    repayNo: '', loanNoKw: '', department: '', handlerKw: '', status: '',
    dateFrom: '', dateTo: '',
  });

  const filteredData = useMemo(() => {
    return [...repaymentRequests]
      .sort((a, b) => (b.createTime || '').localeCompare(a.createTime || ''))
      .filter((r) => {
        if (applied.repayNo && !r.repayNo.toLowerCase().includes(applied.repayNo.toLowerCase())) return false;
        if (applied.loanNoKw && !(r.loanNo || '').toLowerCase().includes(applied.loanNoKw.toLowerCase())) return false;
        if (applied.department && r.department !== applied.department) return false;
        if (applied.handlerKw && !(r.handler || '').includes(applied.handlerKw)) return false;
        if (applied.status && r.status !== applied.status) return false;
        const ct = (r.repayDate || '').slice(0, 10);
        if (applied.dateFrom && ct < applied.dateFrom) return false;
        if (applied.dateTo && ct > applied.dateTo) return false;
        return true;
      });
  }, [repaymentRequests, applied]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IRepaymentRequest | null>(null);
  const [form, setForm] = useState<Partial<IRepaymentRequest>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<IRepaymentRequest>) => setForm((p) => ({ ...p, ...patch }));

  const openAdd = () => {
    setEditing(null);
    setForm({
      repayDate: new Date().toISOString().slice(0, 10),
      handler: currentUser?.name || '',
      department: currentUser?.department || '',
      status: 'draft',
    });
    setModalOpen(true);
  };

  const openEdit = (row: IRepaymentRequest) => {
    if (row.status !== 'draft' && row.status !== 'rejected') { alert('只有草稿/已驳回状态的还款申请可以编辑！'); return; }
    setEditing(row);
    setForm({ ...row });
    setModalOpen(true);
  };

  const openDetail = (row: IRepaymentRequest) => {
    setEditing(null);
    setForm({ ...row });
    setModalOpen(true);
  };

  // ========== 关联借款单：带出经办人/部门快照，还款金额默认剩余未还款 ==========
  const handleLoanChange = (loanId: string) => {
    const loan = outstandingLoans.find((l) => l.id === loanId);
    if (!loan) {
      update({ loanId: undefined, loanNo: undefined, repayAmount: undefined });
      return;
    }
    update({
      loanId: loan.id,
      loanNo: loan.loanNo,
      handler: loan.handler,
      department: loan.department,
      repayAmount: remainingOf(loan),
    });
  };

  /** 还款金额：校验不超过所选借款单剩余未还款 */
  const handleAmountChange = (v: string) => {
    const amount = v === '' ? undefined : Number(v);
    const loan = loanOf(form.loanId);
    if (loan && amount != null && amount > remainingOf(loan)) {
      alert(`还款金额不能超过该借款单剩余未还款金额 ${fmt(remainingOf(loan))}！`);
      update({ repayAmount: remainingOf(loan) });
      return;
    }
    update({ repayAmount: amount });
  };

  // ========== 附件上传（转账回单/收据等还款凭证，最多 10 个） ==========
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const cur = form.attachments || [];
    if (cur.length + files.length > 10) { alert('还款凭证附件最多上传 10 个文件！'); return; }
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
    if (!(form.loanId || '').trim()) { alert('请选择关联借款单（还款必须核销到未还清的借款单）！'); return; }
    if (!(form.department || '').trim()) { alert('请选择经办人部门！'); return; }
    if (!(form.handler || '').trim()) { alert('请填写经办人！'); return; }
    if (form.repayAmount == null || form.repayAmount <= 0) { alert('请填写还款金额（元），必须大于 0！'); return; }
    const loan = loanOf(form.loanId);
    if (loan && form.repayAmount > remainingOf(loan)) { alert(`还款金额不能超过该借款单剩余未还款金额 ${fmt(remainingOf(loan))}！`); return; }
    if (!(form.reason || '').trim()) { alert('请填写还款事由！'); return; }
    if (!(form.repayDate || '').trim()) { alert('请选择还款日期！'); return; }
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const finalForm: Partial<IRepaymentRequest> = { ...form, status: submit ? 'pending' : 'draft' };
    if (editing) {
      updateRepaymentRequest(editing.id, finalForm);
    } else {
      const existingNos = repaymentRequests.map((r) => r.repayNo).filter(Boolean);
      const autoNo = genSerialNo(SERIAL_CONFIG.REPAYMENT, existingNos);
      addRepaymentRequest({
        ...(finalForm as IRepaymentRequest),
        id: 'R' + Date.now() + Math.random().toString(36).slice(2, 6),
        repayNo: autoNo,
        applicant: currentUser?.name || '测试用户',
        createTime: now,
      });
    }
    setModalOpen(false);
  };

  // ========== 审批 / 删除 / 提交 ==========
  const [approveModal, setApproveModal] = useState<IRepaymentRequest | null>(null);
  const [approveAction, setApproveAction] = useState<'approved' | 'rejected'>('approved');
  const [approveRemark, setApproveRemark] = useState('');

  const openApprove = (row: IRepaymentRequest, action: 'approved' | 'rejected') => {
    setApproveAction(action);
    setApproveRemark('');
    setApproveModal(row);
  };

  const doApprove = () => {
    if (!approveModal) return;
    if (approveAction === 'rejected' && !approveRemark.trim()) { alert('驳回时请填写审批意见！'); return; }
    updateRepaymentRequest(approveModal.id, {
      status: approveAction,
      approver: currentUser?.name || '财务主管',
      approveTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      approveRemark: approveRemark || undefined,
    });
    // 🆕 核销：审批通过时累计借款单已还款金额（防御性校验不超剩余）
    if (approveAction === 'approved') {
      const loan = loanOf(approveModal.loanId);
      if (loan) {
        const add = Math.min(approveModal.repayAmount || 0, remainingOf(loan));
        updateLoanRequest(loan.id, { repaidAmount: (loan.repaidAmount || 0) + add });
      }
    }
    setApproveModal(null);
  };

  const handleDelete = (row: IRepaymentRequest) => {
    if (row.status === 'pending' || row.status === 'approved') {
      alert('待审批/已通过的还款申请不能删除！');
      return;
    }
    if (confirm(`确定删除还款申请「${row.repayNo}」吗？`)) {
      deleteRepaymentRequest(row.id);
    }
  };

  const handleSubmit = (row: IRepaymentRequest) => {
    if (row.status !== 'draft') return;
    if (confirm(`确定提交还款申请「${row.repayNo}」进入审批流吗？提交后不可编辑。`)) {
      updateRepaymentRequest(row.id, { status: 'pending' });
    }
  };

  // ========== 表格列 ==========
  const columns: ColumnDef<IRepaymentRequest>[] = [
    { key: 'repayNo', title: '还款单号', width: '145px', render: (r) => <span className="font-medium text-indigo-600">{r.repayNo}</span> },
    { key: 'repayDate', title: '还款日期', width: '100px' },
    { key: 'department', title: '部门', width: '100px' },
    { key: 'handler', title: '经办人', width: '90px' },
    {
      key: 'loanNo', title: '关联借款单', width: '145px',
      render: (r) => <span className="font-mono text-xs text-violet-600">{r.loanNo || '-'}</span>,
    },
    { key: 'repayAmount', title: '还款金额', width: '115px', align: 'right', render: (r) => <span className="font-semibold text-emerald-600">{fmt(r.repayAmount)}</span> },
    {
      key: 'reason', title: '事由',
      render: (r) => <span className="block max-w-[220px] truncate text-slate-700" title={r.reason}>{r.reason || '-'}</span>,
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
          {r.status === 'draft' ? '草稿' : r.status === 'pending' ? '审批中' : r.status === 'approved' ? '已核销' : '已驳回'}
        </Badge>
      ),
    },
    {
      key: 'action', title: '操作', width: '190px', fixed: 'right',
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
            <span className="text-xs text-slate-400">已核销借款</span>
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
  const detailLoan = loanOf(form.loanId);

  return (
    <Card>
      <div className="p-5">
        {/* 顶部汇总卡 */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">还款笔数</div>
            <div className="text-xl font-bold mt-1 bg-gradient-to-r from-indigo-500 to-purple-600 bg-clip-text text-transparent">{totals.count}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">还款总金额</div>
            <div className="text-xl font-bold mt-1 text-slate-800">{fmt(totals.amount)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">已核销金额</div>
            <div className="text-xl font-bold mt-1 text-emerald-600">{fmt(totals.settled)}</div>
          </div>
          <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
            <div className="text-xs text-slate-400">审批中金额</div>
            <div className="text-xl font-bold mt-1 text-amber-600">{fmt(totals.pending)}</div>
          </div>
        </div>

        {/* 搜索筛选区 */}
        <SearchBar
          onSearch={() => setApplied({ ...f })}
          onReset={() => {
            const empty = { repayNo: '', loanNoKw: '', department: '', handlerKw: '', status: '', dateFrom: '', dateTo: '' };
            setF(empty); setApplied(empty);
          }}
        >
          <SearchField label="还款单号" placeholder="HK-xxxx" value={f.repayNo} onChange={(v) => setF({ ...f, repayNo: v })} />
          <SearchField label="借款单号" placeholder="JK-xxxx" value={f.loanNoKw} onChange={(v) => setF({ ...f, loanNoKw: v })} />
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
              { value: 'approved', label: '已核销' },
              { value: 'rejected', label: '已驳回' },
            ]}
          />
          <SearchField label="还款日期从" type="date" value={f.dateFrom} onChange={(v) => setF({ ...f, dateFrom: v })} />
          <SearchField label="至" type="date" value={f.dateTo} onChange={(v) => setF({ ...f, dateTo: v })} />
        </SearchBar>

        {/* 操作按钮区 */}
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span>共 {filteredData.length} 笔还款（必须关联未还清借款单，审批通过时核销借款）</span>
            <FeatureHelpButton content={PROCUREMENT_HELP.repaymentRequest} />
          </div>
          <PrimaryButton onClick={openAdd}>+ 还款申请</PrimaryButton>
        </div>

        {/* 数据表格 */}
        <DataTable data={filteredData} columns={columns} pageSize={10} showPageSizeSelect striped compact />
      </div>

      {/* 新增/编辑/详情弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={isDetail ? `还款申请详情 ${form.repayNo || ''}` : editing ? '编辑还款申请（草稿）' : '新增还款申请'}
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
            <Input label="还款日期" type="date" value={form.repayDate || ''} onChange={(e) => update({ repayDate: e.target.value })} disabled={isDetail} />
            <div className="col-span-2">
              <Select
                label="关联借款单（必须核销到未还清借款单） *"
                value={form.loanId || ''}
                onChange={(e) => !isDetail && handleLoanChange(e.target.value)}
                disabled={isDetail}
                options={[
                  { value: '', label: '请选择未还清的借款单' },
                  ...outstandingLoans.map((l) => ({ value: l.id, label: `${l.loanNo} · ${l.handler}（${l.department}）· 借款 ${fmt(l.loanAmount)} · 剩余 ${fmt(remainingOf(l))}` })),
                ]}
              />
            </div>
            <Input label="部门" value={form.department || ''} onChange={(e) => update({ department: e.target.value || undefined })} disabled={isDetail} placeholder="选借款单后自动带出" />
            <Input label="经办人" value={form.handler || ''} onChange={(e) => update({ handler: e.target.value || undefined })} disabled={isDetail} placeholder="选借款单后自动带出" />
            <Input label="还款金额（元）" type="number" value={form.repayAmount ?? ''} onChange={(e) => handleAmountChange(e.target.value)} disabled={isDetail} placeholder="默认剩余未还款，可修改" />
            {form.loanId && (
              <div className="col-span-3 -mt-1 text-xs text-slate-500">
                所选借款单 {form.loanNo}：借款 {fmt(detailLoan?.loanAmount)} · 已还款 {fmt(detailLoan?.repaidAmount || 0)} · 剩余未还款 <b className="text-rose-600">{fmt(remainingOf(detailLoan as ILoanRequest))}</b>
              </div>
            )}
            <div className="col-span-3">
              <label className="block text-sm font-medium text-slate-700 mb-1">还款事由<span className="text-red-500">*</span></label>
              <textarea
                disabled={isDetail}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[60px] focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
                value={form.reason || ''}
                onChange={(e) => update({ reason: e.target.value })}
                placeholder="还款方式（现金/银行转账/报销冲抵）与说明"
              />
            </div>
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
              <label className="block text-sm font-medium text-slate-700 mb-1">还款凭证附件（转账回单/收据等，最多 10 个）</label>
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
        title={approveAction === 'approved' ? '还款申请 · 审批通过（核销借款）' : '还款申请 · 审批驳回'}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <DefaultButton onClick={() => setApproveModal(null)}>取消</DefaultButton>
            <PrimaryButton
              onClick={doApprove}
              className={approveAction === 'rejected' ? 'bg-gradient-to-r from-red-500 to-rose-500' : ''}
            >
              {approveAction === 'approved' ? '确认通过并核销' : '确认驳回'}
            </PrimaryButton>
          </div>
        }
      >
        {approveModal && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-[13px] space-y-1">
              <div>还款单号：<b className="text-indigo-600">{approveModal.repayNo}</b></div>
              <div>关联借款单：<b className="text-violet-600">{approveModal.loanNo}</b></div>
              <div>经办人：{approveModal.handler}（{approveModal.department}）</div>
              <div>还款金额：<b className="text-emerald-600">{fmt(approveModal.repayAmount)}</b></div>
              {approveAction === 'approved' && (
                <div className="text-amber-600">通过后将自动核销：累计该借款单已还款金额。</div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                审批意见 {approveAction === 'rejected' && <span className="text-red-500">*</span>}
              </label>
              <textarea
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm min-h-[70px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={approveRemark}
                onChange={(e) => setApproveRemark(e.target.value)}
                placeholder={approveAction === 'approved' ? '确认收到还款（可填写核销说明）' : '请填写驳回原因'}
              />
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
