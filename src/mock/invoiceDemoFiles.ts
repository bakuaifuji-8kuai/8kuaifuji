import type { PaymentAttachment } from '@/types';

/**
 * 演示发票样例文件（一切数据皆有源）：
 * - 数电票口径：发票附件需 PDF + XML 成对上传（PDF 查看打印、XML 交换入账），票据影像为扫描件
 * - PDF 为运行时生成的最小合规演示文件（含正确 xref，浏览器内置查看器可直接渲染，纯 ASCII 文本）
 * - XML 为数电票版式文件演示（发票要素与对应付款单勾稽）
 * - 影像为 1x1 演示 PNG
 * - 全部使用 data: URI 内联存储（blob: URL 刷新后会失效，演示单样例需永久可看）
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

/** 生成最小合规演示 PDF（对象偏移与 xref 均按实际字节数计算） */
function buildDemoPdf(title: string, detailLines: string[]): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content =
    ['BT /F1 15 Tf 60 780 Td (' + esc(title) + ') Tj ET']
      .concat(detailLines.map((l, i) => 'BT /F1 11 Tf 60 ' + (750 - i * 22) + ' Td (' + esc(l) + ') Tj ET'))
      .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += i + 1 + ' 0 obj\n' + body + '\nendobj\n';
  });
  const xrefStart = pdf.length;
  pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
  offsets.forEach((o) => { pdf += String(o).padStart(10, '0') + ' 00000 n \n'; });
  pdf += 'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefStart + '\n%%EOF';
  return pdf;
}

/** 1x1 演示 PNG（base64） */
const DEMO_PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const xmlSize = (s: string) => new TextEncoder().encode(s).length;

// ================= PR-CG-101 / FK-20261205-101（年度会展综合服务框架合同第三期，专票 6% 税额 6792.45，价税合计 120000） =================

const PDF_PR101 = buildDemoPdf('E-Invoice (Special VAT) Demo', [
  'E-Invoice No: 25301100001234567890',
  'Issue Date: 2026-12-05',
  'Type: Electronic Special VAT Invoice',
  'Seller: Hengsheng Exhibition Services Co., Ltd.',
  'Buyer: Changsha Intl Convention & Exhibition Center Co., Ltd.',
  'Amount (Excl. Tax): CNY 113,207.55',
  'Tax Rate: 6%',
  'Tax Amount: CNY 6,792.45',
  'Total (Incl. Tax): CNY 120,000.00',
  'Ref: FK-20261205-101 (HT-DEMO2-10)',
]);

const XML_PR101 = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<ElectronicInvoice xmlns="https://demo.example.com/einvoice">',
  '  <InvoiceNo>25301100001234567890</InvoiceNo>',
  '  <IssueDate>2026-12-05</IssueDate>',
  '  <InvoiceType>数电票（增值税专用发票）</InvoiceType>',
  '  <Seller><Name>恒盛展览服务有限公司</Name><TaxId>91430100MADEMO0001</TaxId></Seller>',
  '  <Buyer><Name>长沙国际会展中心管理有限公司</Name><TaxId>91430100MADEMO0002</TaxId></Buyer>',
  '  <AmountExcludingTax>113207.55</AmountExcludingTax>',
  '  <TaxRate>0.06</TaxRate>',
  '  <TaxAmount>6792.45</TaxAmount>',
  '  <TotalIncludingTax>120000.00</TotalIncludingTax>',
  '  <Remark>年度会展综合服务框架合同第三期服务费（FK-20261205-101）</Remark>',
  '</ElectronicInvoice>',
].join('\n');

// ================= BX-20261210-001（差旅住宿费 HO-01 专票 6% 税额 129.06，价税合计 2280） =================

const PDF_BX001 = buildDemoPdf('E-Invoice (Special VAT) Demo', [
  'E-Invoice No: 25301200009876543210',
  'Issue Date: 2026-12-09',
  'Type: Electronic Special VAT Invoice',
  'Seller: Beijing Jingyi Hotel Co., Ltd.',
  'Buyer: Changsha Intl Convention & Exhibition Center Co., Ltd.',
  'Amount (Excl. Tax): CNY 2,150.94',
  'Tax Rate: 6%',
  'Tax Amount: CNY 129.06',
  'Total (Incl. Tax): CNY 2,280.00',
  'Ref: BX-20261210-001 (HO-01)',
]);

const XML_BX001 = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<ElectronicInvoice xmlns="https://demo.example.com/einvoice">',
  '  <InvoiceNo>25301200009876543210</InvoiceNo>',
  '  <IssueDate>2026-12-09</IssueDate>',
  '  <InvoiceType>数电票（增值税专用发票）</InvoiceType>',
  '  <Seller><Name>北京京仪大酒店有限公司</Name><TaxId>91110108MADEMO0003</TaxId></Seller>',
  '  <Buyer><Name>长沙国际会展中心管理有限公司</Name><TaxId>91430100MADEMO0002</TaxId></Buyer>',
  '  <AmountExcludingTax>2150.94</AmountExcludingTax>',
  '  <TaxRate>0.06</TaxRate>',
  '  <TaxAmount>129.06</TaxAmount>',
  '  <TotalIncludingTax>2280.00</TotalIncludingTax>',
  '  <Remark>差旅住宿费（BX-20261210-001，明细 HO-01）</Remark>',
  '</ElectronicInvoice>',
].join('\n');

/** 合同付款申请 FK-20261205-101（PR-CG-101）：专票 PDF + XML 成对 + 影像扫描件 */
export const ATT_DEMO_PR101: PaymentAttachment[] = [
  {
    type: 'invoice_pdf',
    file: {
      id: 'ATT-DEMO-INV-01', fileName: '数电票（专用发票）25301100001234567890.pdf',
      filePath: 'data:application/pdf;base64,' + btoa(PDF_PR101),
      fileSize: PDF_PR101.length, fileType: 'application/pdf', uploadTime: '2026-12-05 11:20:00',
    },
  },
  {
    type: 'invoice_xml',
    file: {
      id: 'ATT-DEMO-INV-02', fileName: '数电票（专用发票）25301100001234567890.xml',
      filePath: 'data:text/xml;charset=utf-8,' + encodeURIComponent(XML_PR101),
      fileSize: xmlSize(XML_PR101), fileType: 'text/xml', uploadTime: '2026-12-05 11:21:00',
    },
  },
  {
    type: 'invoice_image',
    file: {
      id: 'ATT-DEMO-INV-03', fileName: '发票影像_正面扫描件01.png',
      filePath: 'data:image/png;base64,' + DEMO_PNG_BASE64,
      fileSize: 70, fileType: 'image/png', uploadTime: '2026-12-05 11:22:00',
    },
  },
];

/** 非合同付款申请 NHT-20261210-001（退还履约保证金）：保证金退还收据影像 */
export const ATT_DEMO_NHT001: PaymentAttachment[] = [
  {
    type: 'invoice_image',
    file: {
      id: 'ATT-DEMO-INV-04', fileName: '保证金退还收据影像_01.png',
      filePath: 'data:image/png;base64,' + DEMO_PNG_BASE64,
      fileSize: 70, fileType: 'image/png', uploadTime: '2026-12-10 10:05:00',
    },
  },
];

/** 费用报销付款申请 BX-20261210-001：差旅住宿专票 PDF + XML 成对 */
export const ATT_DEMO_BX001: PaymentAttachment[] = [
  {
    type: 'invoice_pdf',
    file: {
      id: 'ATT-DEMO-INV-05', fileName: '数电票（专用发票）25301200009876543210.pdf',
      filePath: 'data:application/pdf;base64,' + btoa(PDF_BX001),
      fileSize: PDF_BX001.length, fileType: 'application/pdf', uploadTime: '2026-12-10 14:40:00',
    },
  },
  {
    type: 'invoice_xml',
    file: {
      id: 'ATT-DEMO-INV-06', fileName: '数电票（专用发票）25301200009876543210.xml',
      filePath: 'data:text/xml;charset=utf-8,' + encodeURIComponent(XML_BX001),
      fileSize: xmlSize(XML_BX001), fileType: 'text/xml', uploadTime: '2026-12-10 14:41:00',
    },
  },
];

// ================= NHT-20261209-005（通用押金退还，无合同）：押金收取收据影像 =================

export const ATT_DEMO_NHT005: PaymentAttachment[] = [
  {
    type: 'invoice_image',
    file: {
      id: 'ATT-DEMO-INV-07', fileName: '押金收取收据影像_01.png',
      filePath: 'data:image/png;base64,' + DEMO_PNG_BASE64,
      fileSize: 70, fileType: 'image/png', uploadTime: '2026-12-09 15:10:00',
    },
  },
];

// ================= NHT-20261211-006（付款类·保洁费，无合同）：服务费专票 PDF+XML（6% 税额 883.02，价税合计 15600） =================

const PDF_NHT006 = buildDemoPdf('E-Invoice (Special VAT) Demo', [
  'E-Invoice No: 25301200001111222233',
  'Issue Date: 2026-12-11',
  'Type: Electronic Special VAT Invoice',
  'Seller: Changsha Jieya Cleaning Service Co., Ltd.',
  'Buyer: Changsha Intl Convention & Exhibition Center Co., Ltd.',
  'Amount (Excl. Tax): CNY 14,716.98',
  'Tax Rate: 6%',
  'Tax Amount: CNY 883.02',
  'Total (Incl. Tax): CNY 15,600.00',
  'Ref: NHT-20261211-006 (Temp Cleaning Service Fee)',
]);

const XML_NHT006 = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<ElectronicInvoice xmlns="https://demo.example.com/einvoice">',
  '  <InvoiceNo>25301200001111222233</InvoiceNo>',
  '  <IssueDate>2026-12-11</IssueDate>',
  '  <InvoiceType>数电票（增值税专用发票）</InvoiceType>',
  '  <Seller><Name>长沙洁雅保洁服务有限公司</Name><TaxId>91430100MADEMO0004</TaxId></Seller>',
  '  <Buyer><Name>长沙国际会展中心管理有限公司</Name><TaxId>91430100MADEMO0002</TaxId></Buyer>',
  '  <AmountExcludingTax>14716.98</AmountExcludingTax>',
  '  <TaxRate>0.06</TaxRate>',
  '  <TaxAmount>883.02</TaxAmount>',
  '  <TotalIncludingTax>15600.00</TotalIncludingTax>',
  '  <Remark>展馆临时保洁服务费（NHT-20261211-006，无合同按次结算）</Remark>',
  '</ElectronicInvoice>',
].join('\n');

/** 非合同付款申请 NHT-20261211-006（付款类·保洁费）：专票 PDF + XML 成对 */
export const ATT_DEMO_NHT006: PaymentAttachment[] = [
  {
    type: 'invoice_pdf',
    file: {
      id: 'ATT-DEMO-INV-08', fileName: '数电票（专用发票）25301200001111222233.pdf',
      filePath: 'data:application/pdf;base64,' + btoa(PDF_NHT006),
      fileSize: PDF_NHT006.length, fileType: 'application/pdf', uploadTime: '2026-12-11 09:50:00',
    },
  },
  {
    type: 'invoice_xml',
    file: {
      id: 'ATT-DEMO-INV-09', fileName: '数电票（专用发票）25301200001111222233.xml',
      filePath: 'data:text/xml;charset=utf-8,' + encodeURIComponent(XML_NHT006),
      fileSize: xmlSize(XML_NHT006), fileType: 'text/xml', uploadTime: '2026-12-11 09:51:00',
    },
  },
];

// ================= 发票管理直传演示（不挂付款单的自有发票登记）：广告策划费专票 PDF+XML（6% 税额 283.02，价税合计 5000） =================

const PDF_MANUAL_01 = buildDemoPdf('E-Invoice (Special VAT) Demo', [
  'E-Invoice No: 25301100005555666677',
  'Issue Date: 2026-12-13',
  'Type: Electronic Special VAT Invoice',
  'Seller: Changsha Xingtu Advertising Planning Co., Ltd.',
  'Buyer: Changsha Intl Convention & Exhibition Center Co., Ltd.',
  'Amount (Excl. Tax): CNY 4,716.98',
  'Tax Rate: 6%',
  'Tax Amount: CNY 283.02',
  'Total (Incl. Tax): CNY 5,000.00',
  'Ref: Invoice Management Manual Upload (Ad Planning Service Fee)',
]);

const XML_MANUAL_01 = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<ElectronicInvoice xmlns="https://demo.example.com/einvoice">',
  '  <InvoiceNo>25301100005555666677</InvoiceNo>',
  '  <IssueDate>2026-12-13</IssueDate>',
  '  <InvoiceType>数电票（增值税专用发票）</InvoiceType>',
  '  <Seller><Name>长沙星图广告策划有限公司</Name><TaxId>91430100MADEMO0005</TaxId></Seller>',
  '  <Buyer><Name>长沙国际会展中心管理有限公司</Name><TaxId>91430100MADEMO0002</TaxId></Buyer>',
  '  <AmountExcludingTax>4716.98</AmountExcludingTax>',
  '  <TaxRate>0.06</TaxRate>',
  '  <TaxAmount>283.02</TaxAmount>',
  '  <TotalIncludingTax>5000.00</TotalIncludingTax>',
  '  <Remark>广告策划服务费（发票管理直传登记，暂未关联付款单）</Remark>',
  '</ElectronicInvoice>',
].join('\n');

/** 发票管理直传演示：广告策划费专票 PDF + XML 成对（要素与文件勾稽一致） */
export const MANUAL_INVOICE_DEMO_FILES = {
  pdf: {
    kind: 'invoice_pdf' as const,
    file: {
      id: 'ATT-DEMO-INV-10', fileName: '数电票（专用发票）25301100005555666677.pdf',
      filePath: 'data:application/pdf;base64,' + btoa(PDF_MANUAL_01),
      fileSize: PDF_MANUAL_01.length, fileType: 'application/pdf', uploadTime: '2026-12-13 16:00:00',
    },
    invoiceNo: '25301100005555666677', issueDate: '2026-12-13', sellerName: '长沙星图广告策划有限公司',
    amount: 5000, taxAmount: 283.02,
    remark: '广告策划服务费专票直传登记（暂未关联付款单，待付款时勾选）',
  },
  xml: {
    kind: 'invoice_xml' as const,
    file: {
      id: 'ATT-DEMO-INV-11', fileName: '数电票（专用发票）25301100005555666677.xml',
      filePath: 'data:text/xml;charset=utf-8,' + encodeURIComponent(XML_MANUAL_01),
      fileSize: xmlSize(XML_MANUAL_01), fileType: 'text/xml', uploadTime: '2026-12-13 16:01:00',
    },
    invoiceNo: '25301100005555666677', issueDate: '2026-12-13', sellerName: '长沙星图广告策划有限公司',
    amount: 5000, taxAmount: 283.02,
    remark: '广告策划服务费专票直传登记（暂未关联付款单，待付款时勾选）',
  },
};
