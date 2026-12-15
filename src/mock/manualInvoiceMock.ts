import type { IManualInvoice } from '@/types';
import { MANUAL_INVOICE_DEMO_FILES } from './invoiceDemoFiles';

/**
 * 发票管理直传演示数据（2026-12-15 新增）：
 * - 直传发票为独立登记行为（不挂付款单，无上游付款单据），要素与文件勾稽一致：
 *   25301100005555666677 广告策划费专票 6%，价税合计 5000 = 不含税 4716.98 + 税额 283.02（PDF+XML 成对）
 * - 直传发票可在发票管理页删除；付款单【影像】汇入的发票不在此存储（实时聚合自付款单）
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

export const MOCK_MANUAL_INVOICES: IManualInvoice[] = [
  {
    id: 'MI-01',
    kind: MANUAL_INVOICE_DEMO_FILES.pdf.kind,
    file: { ...MANUAL_INVOICE_DEMO_FILES.pdf.file },
    invoiceNo: MANUAL_INVOICE_DEMO_FILES.pdf.invoiceNo,
    issueDate: MANUAL_INVOICE_DEMO_FILES.pdf.issueDate,
    sellerName: MANUAL_INVOICE_DEMO_FILES.pdf.sellerName,
    amount: MANUAL_INVOICE_DEMO_FILES.pdf.amount,
    taxAmount: MANUAL_INVOICE_DEMO_FILES.pdf.taxAmount,
    remark: MANUAL_INVOICE_DEMO_FILES.pdf.remark,
    uploader: '测试用户',
    uploadTime: MANUAL_INVOICE_DEMO_FILES.pdf.file.uploadTime,
  },
  {
    id: 'MI-02',
    kind: MANUAL_INVOICE_DEMO_FILES.xml.kind,
    file: { ...MANUAL_INVOICE_DEMO_FILES.xml.file },
    invoiceNo: MANUAL_INVOICE_DEMO_FILES.xml.invoiceNo,
    issueDate: MANUAL_INVOICE_DEMO_FILES.xml.issueDate,
    sellerName: MANUAL_INVOICE_DEMO_FILES.xml.sellerName,
    amount: MANUAL_INVOICE_DEMO_FILES.xml.amount,
    taxAmount: MANUAL_INVOICE_DEMO_FILES.xml.taxAmount,
    remark: MANUAL_INVOICE_DEMO_FILES.xml.remark,
    uploader: '测试用户',
    uploadTime: MANUAL_INVOICE_DEMO_FILES.xml.file.uploadTime,
  },
];
