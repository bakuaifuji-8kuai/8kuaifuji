import { useState, useMemo } from 'react';
import { ColumnDef } from '@/components/common/DataTable';
import DataTable from '@/components/common/DataTable';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import Badge from '@/components/common/Badge';
import Card from '@/components/common/Card';
import { TextButton } from '@/components/common/Button';
import { Eye, Download, FileImage } from 'lucide-react';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { useStore } from '@/store/useStore';
import type { Attachment, PaymentAttachmentType } from '@/types';

/**
 * 发票管理（财务付款管理 > 发票管理）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 本页为**文件级发票台账**：实时聚合三类付款单据附件中「票据类」文件——
 *    合同付款申请 / 非合同付款申请 / 费用报销付款申请 的操作项【影像】上传的
 *    发票 PDF（invoice_pdf）/ 发票 XML（invoice_xml）/ 票据影像（invoice_image）
 * 2. 不独立存储发票记录，全部来自付款单据附件（source of truth = 付款单），删除付款单附件自动从本页消失
 * 3. 数电票归档口径：每张发票需 PDF + XML 两个文件成对上传（影像项内校验提示）
 * 4. 查看与下载：文件本体存浏览器本地（blob/data），仅同浏览器可查看，演示原型限制
 * 5. OCR 识别为预留能力：影像项「OCR 识别」按钮为演示占位，未接入真实识别
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage/内存，仅同浏览器同源演示。
 */

const helpContent = {
  title: '发票管理 - 功能操作说明',
  description: '发票管理是财务付款管理的发票文件台账，集中汇总三类付款申请（合同付款/非合同付款/费用报销）通过操作项【影像】上传的发票 PDF、发票 XML 与票据影像，支持集中查看与下载。',
  sections: [
    {
      heading: '一、发票台账概述',
      items: [
        '数据来源：实时聚合三类付款单据的票据类附件（发票 PDF / 发票 XML / 票据影像），本页不独立存储',
        '文件级记录：每个文件一条记录，展示来源付款单、所属合同/事由、上传人、上传时间',
        '归档口径：每张发票需 PDF + XML 两个文件成对上传（数电票双格式归档要求）',
        '同步机制：付款单上删除票据附件后，本页记录实时消失（单一数据源，无对账问题）'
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
        '查看：新窗口打开文件预览（文件存浏览器本地，仅同浏览器可看）',
        '下载：以原文件名保存到本地',
        '上传入口：不直接在本页上传——请到对应付款申请单的操作项【影像】上传',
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
}

export default function InvoiceManagementPage() {
  const paymentRequests = useStore((s) => s.paymentRequests);
  const nonContractPayments = useStore((s) => s.nonContractPayments);
  const expenseReimbursements = useStore((s) => s.expenseReimbursements);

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
    return items.sort((a, b) => (b.uploadTime || '').localeCompare(a.uploadTime || ''));
  }, [paymentRequests, nonContractPayments, expenseReimbursements]);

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
          r.bizName.toLowerCase().includes(kw);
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
      width: '130px',
      render: (row) => (
        <div className="flex items-center gap-1">
          <TextButton onClick={() => viewFile(row.file)}>
            <Eye size={14} /> 查看
          </TextButton>
          <TextButton onClick={() => downloadFile(row.file)}>
            <Download size={14} /> 下载
          </TextButton>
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
        <div className="text-xs text-slate-400">发票文件来自各付款申请操作项【影像】上传，本页集中查看/下载</div>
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
        emptyText="暂无发票文件——请到「合同付款申请 / 非合同付款申请 / 费用报销付款申请」列表操作项点【影像】上传发票（PDF + XML 成对）"
      />
    </div>
  );
}
