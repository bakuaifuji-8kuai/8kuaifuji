import { useState, useMemo, useRef } from 'react';
import { ColumnDef } from '@/components/common/DataTable';
import DataTable from '@/components/common/DataTable';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import Badge from '@/components/common/Badge';
import Card from '@/components/common/Card';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import Modal from '@/components/common/Modal';
import Input from '@/components/common/Input';
import { Eye, Download, FileImage, Trash2, Plus } from 'lucide-react';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { useStore } from '@/store/useStore';
import type { Attachment, PaymentAttachmentType, IManualInvoice } from '@/types';

/**
 * 发票管理（财务付款管理 > 发票管理）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 本页为**文件级发票台账**，两个来源合并展示：
 *    · 付款单汇入：实时聚合三类付款申请（合同付款/非合同付款/费用报销）操作项【影像】上传的
 *      发票 PDF（invoice_pdf）/ 发票 XML（invoice_xml）/ 票据影像（invoice_image）——不独立存储，
 *      source of truth = 付款单附件，删除付款单附件自动从本页消失，本页不可删（去源头管理）
 *    · 直传登记：本页「上传发票」登记不挂付款单的自有发票（独立底座 manualInvoices），
 *      可登记发票要素（发票号码/开票日期/销方/金额/税额/备注选填），本页可删除
 * 2. 数电票归档口径：每张发票需 PDF + XML 两个文件成对上传（影像项与直传弹窗均有成对软提示）
 * 3. 查看与下载：文件本体存浏览器本地（blob/data），仅同浏览器可查看，演示原型限制
 * 4. OCR 识别为预留能力：影像项「OCR 识别」按钮为演示占位，未接入真实识别
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage/内存，仅同浏览器同源演示。
 */

const fmtSize = (bytes: number) => (bytes < 1024 * 1024 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / (1024 * 1024)).toFixed(1) + ' MB');

const helpContent = {
  title: '发票管理 - 功能操作说明',
  description: '发票管理是财务付款管理的发票文件台账，两个来源合并展示：①三类付款申请（合同付款/非合同付款/费用报销）通过操作项【影像】上传的发票 PDF、发票 XML 与票据影像（实时聚合，本页不可删）；②本页「上传发票」直传登记的自有发票（可登记发票要素、可删除）。',
  sections: [
    {
      heading: '一、发票台账概述',
      items: [
        '付款单汇入：实时聚合三类付款单据的票据类附件（发票 PDF / 发票 XML / 票据影像），不独立存储，来源付款单列显示单据编号',
        '直传登记：本页「上传发票」登记不挂付款单的自有发票（如纸质发票扫描件/进项发票），来源页面显示「发票管理直传」，可登记发票要素（发票号码/开票日期/销方单位/金额/税额/备注选填）',
        '文件级记录：每个文件一条记录，展示来源付款单、所属合同/事由、上传人、上传时间',
        '归档口径：每张发票需 PDF + XML 两个文件成对上传（数电票双格式归档要求），直传 PDF 后同样提示成对登记 XML',
        '同步机制：付款单上删除票据附件后本页记录实时消失（单一数据源）；直传发票删除后即时消失'
      ]
    },
    {
      heading: '二、格式类型说明',
      items: [
        '发票 PDF（红色标签）：发票版式文件，数电票 PDF 格式',
        '发票 XML（蓝色标签）：数电票 XML 数据文件，与 PDF 成对归档',
        '票据影像（紫色标签）：发票拍照/截图等图片文件'
      ]
    },
    {
      heading: '三、操作说明',
      items: [
        '上传发票（直传登记）：页头按钮弹窗登记自有发票——选格式类型（PDF/XML/影像）→ 选文件 → 填发票要素（选填）→ 保存，登记后可在本页删除',
        '查看：新窗口打开文件预览（文件存浏览器本地，仅同浏览器可看）',
        '下载：以原文件名保存到本地',
        '删除：仅直传登记的发票可删；付款单【影像】汇入的发票不可删，请到对应付款申请单的【影像】里管理',
        'OCR 识别：影像上传弹窗预留 OCR 按钮，演示版未接入真实识别能力'
      ]
    }
  ]
};

/** 票据类附件类型 → 展示配置 */
const KIND_META: Record<Exclude<PaymentAttachmentType, 'payment_material'>, { label: string; badge: 'danger' | 'info' | 'primary' }> = {
  invoice_pdf: { label: '发票 PDF', badge: 'danger' },
  invoice_xml: { label: '发票 XML', badge: 'info' },
  invoice_image: { label: '票据影像', badge: 'primary' },
};

/** 聚合后的发票文件记录 */
interface InvoiceItem {
  fileId: string;
  file: Attachment;
  kind: Exclude<PaymentAttachmentType, 'payment_material'>;
  sourceLabel: string;   // 来源页面：合同付款申请 / 非合同付款申请 / 费用报销付款申请
  requestNo: string;     // 来源付款单编号
  bizName: string;       // 所属合同名称 / 报销事由
  applicant?: string;
  uploadTime: string;
  manualId?: string;   // 直传登记ID（有值=本页直传登记，可删除；无值=付款单汇入，不可删）
  invoiceNo?: string;  // 直传登记：发票号码
  sellerName?: string; // 直传登记：销方单位
}

export default function InvoiceManagementPage() {
  const paymentRequests = useStore((s) => s.paymentRequests);
  const nonContractPayments = useStore((s) => s.nonContractPayments);
  const expenseReimbursements = useStore((s) => s.expenseReimbursements);
  const manualInvoices = useStore((s) => s.manualInvoices);
  const addManualInvoice = useStore((s) => s.addManualInvoice);
  const deleteManualInvoice = useStore((s) => s.deleteManualInvoice);
  const currentUser = useStore((s) => s.currentUser);

  // ========== 实时聚合三类付款单据的票据附件（一切数据皆有源：来自付款单附件） ==========
  const invoiceItems = useMemo<InvoiceItem[]>(() => {
    const items: InvoiceItem[] = [];
    const collect = (
      list: { attachments?: { type: PaymentAttachmentType; file: Attachment }[] }[],
      sourceLabel: string,
      noOf: (r: any) => string,
      bizOf: (r: any) => string,
      applicantOf: (r: any) => string | undefined,
    ) => {
      list.forEach((r: any) => {
        (r.attachments || []).forEach((a: any) => {
          if (a.type && a.type !== 'payment_material' && a.file) {
            items.push({
              fileId: a.file.id,
              file: a.file,
              kind: a.type as Exclude<PaymentAttachmentType, 'payment_material'>,
              sourceLabel,
              requestNo: noOf(r),
              bizName: bizOf(r) || '-',
              applicant: applicantOf(r),
              uploadTime: a.file.uploadTime || '',
            });
          }
        });
      });
    };
    collect(paymentRequests as any, '合同付款申请', (r) => r.paymentNo, (r) => r.contractName, (r) => r.applicant);
    collect(nonContractPayments as any, '非合同付款申请', (r) => r.requestNo, (r) => r.contractName, (r) => r.applicant);
    collect(expenseReimbursements as any, '费用报销付款申请', (r) => r.reimburseNo, (r) => r.reason, (r) => r.applicant);
    // 直传登记合并（独立底座 manualInvoices：不挂付款单的自有发票，本页可删除）
    manualInvoices.forEach((m) => {
      items.push({
        fileId: m.file.id,
        file: m.file,
        kind: m.kind,
        sourceLabel: '发票管理直传',
        requestNo: '-',
        bizName: m.remark || m.invoiceNo || '-',
        applicant: m.uploader,
        uploadTime: m.uploadTime || m.file.uploadTime || '',
        manualId: m.id,
        invoiceNo: m.invoiceNo,
        sellerName: m.sellerName,
      });
    });
    return items.sort((a, b) => (b.uploadTime || '').localeCompare(a.uploadTime || ''));
  }, [paymentRequests, nonContractPayments, expenseReimbursements, manualInvoices]);

  // ========== 顶部汇总 ==========
  const summary = useMemo(() => ({
    total: invoiceItems.length,
    pdf: invoiceItems.filter((i) => i.kind === 'invoice_pdf').length,
    xml: invoiceItems.filter((i) => i.kind === 'invoice_xml').length,
    image: invoiceItems.filter((i) => i.kind === 'invoice_image').length,
  }), [invoiceItems]);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({ keyword: '', kind: '', source: '', dateFrom: '', dateTo: '' });
  const [applied, setApplied] = useState({ keyword: '', kind: '', source: '', dateFrom: '', dateTo: '' });

  const filteredData = useMemo(() => {
    return invoiceItems.filter((r) => {
      if (applied.keyword) {
        const kw = applied.keyword.toLowerCase();
        const hit = r.file.fileName.toLowerCase().includes(kw) ||
          r.requestNo.toLowerCase().includes(kw) ||
          r.bizName.toLowerCase().includes(kw) ||
          (r.invoiceNo || '').toLowerCase().includes(kw) ||
          (r.sellerName || '').toLowerCase().includes(kw);
        if (!hit) return false;
      }
      if (applied.kind && r.kind !== applied.kind) return false;
      if (applied.source && r.sourceLabel !== applied.source) return false;
      const d = (r.uploadTime || '').slice(0, 10);
      if (applied.dateFrom && d < applied.dateFrom) return false;
      if (applied.dateTo && d > applied.dateTo) return false;
      return true;
    });
  }, [invoiceItems, applied]);

  const viewFile = (file: Attachment) => {
    if (!file.filePath) { alert('文件引用丢失，无法查看！'); return; }
    window.open(file.filePath, '_blank');
  };

  const downloadFile = (file: Attachment) => {
    const a = document.createElement('a');
    a.href = file.filePath;
    a.download = file.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  // ========== 直传登记（上传发票）：登记不挂付款单的自有发票 ==========
  const manualFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState<Partial<IManualInvoice>>({ kind: 'invoice_pdf' });
  const updateUpload = (patch: Partial<IManualInvoice>) => setUploadForm((prev) => ({ ...prev, ...patch }));

  const manualKindAccept = (kind: IManualInvoice['kind']) =>
    kind === 'invoice_pdf' ? '.pdf' : kind === 'invoice_xml' ? '.xml' : 'image/*';

  const handleManualFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    updateUpload({
      file: {
        id: 'ATT' + Date.now() + Math.random().toString(36).slice(2, 6),
        fileName: file.name,
        filePath: URL.createObjectURL(file),
        fileSize: file.size,
        fileType: file.type,
        uploadTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      } as Attachment,
    });
    e.target.value = '';
  };

  const closeUpload = () => {
    setUploadOpen(false);
    setUploadForm({ kind: 'invoice_pdf' });
  };

  const handleManualSave = () => {
    if (!uploadForm.file) { alert('请先选择发票文件！'); return; }
    const isPdf = uploadForm.kind === 'invoice_pdf';
    addManualInvoice({
      id: 'MI-' + Date.now() + Math.random().toString(36).slice(2, 4),
      kind: uploadForm.kind || 'invoice_pdf',
      file: uploadForm.file,
      invoiceNo: uploadForm.invoiceNo,
      issueDate: uploadForm.issueDate,
      sellerName: uploadForm.sellerName,
      amount: uploadForm.amount,
      taxAmount: uploadForm.taxAmount,
      remark: uploadForm.remark,
      uploader: currentUser?.name || '测试用户',
      uploadTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
    });
    closeUpload();
    if (isPdf) alert('发票 PDF 已登记。数电票归档要求 PDF + XML 成对上传，请再点【上传发票】补登对应的 XML 数据文件！');
    else alert('发票已登记至发票管理（直传），可在本列表查看 / 下载 / 删除。');
  };

  const handleDeleteManual = (row: InvoiceItem) => {
    if (!row.manualId) return;
    if (!confirm(`确认删除直传登记的发票文件「${row.file.fileName}」？删除后不可恢复！`)) return;
    deleteManualInvoice(row.manualId);
  };

  // ========== 列定义 ==========
  const columns: ColumnDef<InvoiceItem>[] = [
    {
      key: 'fileName',
      title: '文件名',
      render: (row) => <span className="text-slate-700 font-medium break-all">{row.file.fileName}</span>,
    },
    {
      key: 'kind',
      title: '格式类型',
      width: '110px',
      align: 'center',
      render: (row) => <Badge variant={KIND_META[row.kind]?.badge || 'default'}>{KIND_META[row.kind]?.label || row.kind}</Badge>,
    },
    {
      key: 'sourceLabel',
      title: '来源页面',
      width: '140px',
      render: (row) => <span className="text-slate-600">{row.sourceLabel}</span>,
    },
    {
      key: 'requestNo',
      title: '来源付款单',
      width: '150px',
      render: (row) => <span className="font-mono text-[13px] text-slate-600">{row.requestNo || '-'}</span>,
    },
    {
      key: 'bizName',
      title: '所属合同/事由',
      render: (row) => <span className="text-slate-600 break-all">{row.bizName}</span>,
    },
    {
      key: 'applicant',
      title: '上传人',
      width: '90px',
      render: (row) => row.applicant || <span className="text-slate-400">-</span>,
    },
    {
      key: 'uploadTime',
      title: '上传时间',
      width: '160px',
      render: (row) => <span className="text-slate-400 text-xs">{row.uploadTime || '-'}</span>,
    },
    {
      key: 'actions',
      title: '操作',
      width: '170px',
      render: (row) => (
        <div className="flex items-center gap-1">
          <TextButton onClick={() => viewFile(row.file)}>
            <Eye size={14} /> 查看
          </TextButton>
          <TextButton onClick={() => downloadFile(row.file)}>
            <Download size={14} /> 下载
          </TextButton>
          {row.manualId && (
            <TextButton size="sm" variant="danger" onClick={() => handleDeleteManual(row)}>
              <Trash2 size={14} /> 删除
            </TextButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#303133]">发票管理</h2>
          <FeatureHelpButton content={helpContent} />
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-400">付款单汇入的发票实时聚合展示（本页不可删），自有发票可直传登记管理</div>
          <PrimaryButton onClick={() => setUploadOpen(true)}>
            <Plus size={16} /> 上传发票
          </PrimaryButton>
        </div>
      </div>

      {/* 汇总卡片 */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">发票文件总数</div>
            <div className="text-2xl font-bold text-slate-800">{summary.total}</div>
          </div>
        </Card>
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">发票 PDF</div>
            <div className="text-2xl font-bold text-rose-600">{summary.pdf}</div>
          </div>
        </Card>
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">发票 XML</div>
            <div className="text-2xl font-bold text-blue-600">{summary.xml}</div>
          </div>
        </Card>
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">票据影像</div>
            <div className="text-2xl font-bold text-indigo-600">{summary.image}</div>
          </div>
        </Card>
      </div>

      <SearchBar
        onSearch={() => setApplied({ ...f })}
        onReset={() => {
          setF({ keyword: '', kind: '', source: '', dateFrom: '', dateTo: '' });
          setApplied({ keyword: '', kind: '', source: '', dateFrom: '', dateTo: '' });
        }}
      >
        <SearchField
          label="关键词"
          placeholder="搜索文件名/付款单号/合同事由"
          value={f.keyword}
          onChange={(v: string) => setF({ ...f, keyword: v })}
          type="input"
          width="w-[240px]"
        />
        <SearchField
          label="格式类型"
          value={f.kind}
          onChange={(v: string) => setF({ ...f, kind: v })}
          options={[
            { value: '', label: '全部' },
            { value: 'invoice_pdf', label: '发票 PDF' },
            { value: 'invoice_xml', label: '发票 XML' },
            { value: 'invoice_image', label: '票据影像' },
          ]}
          type="select"
        />
        <SearchField
          label="来源页面"
          value={f.source}
          onChange={(v: string) => setF({ ...f, source: v })}
          options={[
            { value: '', label: '全部' },
            { value: '合同付款申请', label: '合同付款申请' },
            { value: '非合同付款申请', label: '非合同付款申请' },
            { value: '费用报销付款申请', label: '费用报销付款申请' },
            { value: '发票管理直传', label: '发票管理直传' },
          ]}
          type="select"
        />
        <SearchField label="上传开始日期" value={f.dateFrom} onChange={(v: string) => setF({ ...f, dateFrom: v })} type="date" />
        <SearchField label="上传结束日期" value={f.dateTo} onChange={(v: string) => setF({ ...f, dateTo: v })} type="date" />
      </SearchBar>

      <DataTable
        data={filteredData}
        columns={columns}
        pageSize={10}
        showPageSizeSelect
        striped
        emptyText="暂无发票文件——可在本页点【上传发票】直传登记自有发票，或到「合同付款申请 / 非合同付款申请 / 费用报销付款申请」列表操作项点【影像】上传发票（PDF + XML 成对）"
      />

      {/* 上传发票（直传登记）弹窗 */}
      <Modal
        open={uploadOpen}
        title="上传发票（直传登记）"
        width="md"
        onClose={closeUpload}
        footer={
          <div className="flex justify-between items-center w-full">
            <span className="text-xs text-slate-400">要素均选填；文件保存在浏览器本地（演示原型），登记后在本列表可查看 / 下载 / 删除</span>
            <div className="flex gap-2">
              <DefaultButton onClick={closeUpload}>取消</DefaultButton>
              <PrimaryButton onClick={handleManualSave}>保存登记</PrimaryButton>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* 格式类型 + 文件选择 */}
          <div className="rounded-lg border border-slate-200 px-4 py-3">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <div className="text-sm font-semibold text-slate-700">格式类型 <span className="text-red-500">*</span></div>
              {uploadForm.file
                ? <span className="text-xs text-emerald-600">已选：{uploadForm.file.fileName}（{fmtSize(uploadForm.file.fileSize)}）</span>
                : <span className="text-xs text-slate-400">尚未选择文件</span>}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {(['invoice_pdf', 'invoice_xml', 'invoice_image'] as IManualInvoice['kind'][]).map((kind) => (
                <button
                  key={kind}
                  onClick={() => setUploadForm((prev) => ({ ...prev, kind, file: undefined }))}
                  className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${uploadForm.kind === kind ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'}`}
                >
                  {KIND_META[kind].label}
                </button>
              ))}
              <button
                onClick={() => manualFileRef.current?.click()}
                className="px-3 py-1.5 rounded-lg text-sm bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-sm"
              >
                ⬆ 选择{KIND_META[uploadForm.kind || 'invoice_pdf'].label}文件
              </button>
              <input
                ref={manualFileRef} type="file" className="hidden"
                accept={manualKindAccept(uploadForm.kind || 'invoice_pdf')}
                onChange={handleManualFile}
              />
            </div>
            {uploadForm.kind === 'invoice_pdf' && (
              <div className="mt-2 text-xs text-amber-600">提示：数电票归档要求 PDF 与 XML 成对上传，登记 PDF 后请再补登对应 XML 文件。</div>
            )}
          </div>

          {/* 发票要素（选填） */}
          <div className="rounded-lg border border-slate-200 px-4 py-3">
            <div className="text-sm font-semibold text-slate-700 mb-3">发票要素（选填，便于台账检索与核对）</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Input label="发票号码" value={uploadForm.invoiceNo || ''} onChange={(e) => updateUpload({ invoiceNo: e.target.value })} placeholder="如 25301100005555666677" />
              <Input label="开票日期" type="date" value={uploadForm.issueDate || ''} onChange={(e) => updateUpload({ issueDate: e.target.value })} />
              <Input label="销方单位" value={uploadForm.sellerName || ''} onChange={(e) => updateUpload({ sellerName: e.target.value })} placeholder="发票销售方名称" />
              <Input label="金额（元，含税）" type="number" value={uploadForm.amount == null ? '' : String(uploadForm.amount)} onChange={(e) => updateUpload({ amount: e.target.value === '' ? undefined : Number(e.target.value) })} placeholder="0.00" />
              <Input label="税额（元）" type="number" value={uploadForm.taxAmount == null ? '' : String(uploadForm.taxAmount)} onChange={(e) => updateUpload({ taxAmount: e.target.value === '' ? undefined : Number(e.target.value) })} placeholder="0.00" />
              <Input label="备注" value={uploadForm.remark || ''} onChange={(e) => updateUpload({ remark: e.target.value })} placeholder="如：广告策划服务费专票，待付款时勾选" />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
