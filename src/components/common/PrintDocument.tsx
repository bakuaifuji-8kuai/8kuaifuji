import { useEffect, useRef } from 'react';

export interface PrintDetailRow {
  productCode?: string;
  productName?: string;
  specification?: string;
  unit?: string;
  quantity?: number;
  positionName?: string;
  batchNo?: string;
  transferOrderNo?: string;
  remark?: string;
  [key: string]: any;
}

export interface PrintDocumentProps {
  title: string;
  orderNo: string;
  orderType?: string;
  orderDate?: string;
  operator?: string;
  warehouseName?: string;
  custodian?: string;
  personInCharge?: string;
  inspector?: string;
  salesperson?: string;
  creator?: string;
  remark?: string;
  /** 🆕 自定义信息区追加条目（如 调入仓库/施工单位/所属展会），渲染在固定字段之后 */
  extraInfo?: { label: string; value: string }[];
  /** 🆕 主明细表标题（如"二、领取物资汇总"），不传则无标题 */
  detailsTitle?: string;
  /** 🆕 额外汇总表（如作业项汇总）；position=before 渲染在主明细表之前，默认 after */
  extraTables?: {
    title: string;
    position?: 'before' | 'after';
    columns: { key: string; label: string; align?: 'left' | 'center' | 'right' }[];
    rows: Record<string, any>[];
  }[];
  /** 🆕 是否显示数量合计行，默认 true */
  showTotal?: boolean;
  /** 🆕 签名区字段白名单（creator/custodian/inspector/personInCharge），默认四栏全显；空数组=不渲染签名区 */
  signatureFields?: string[];
  /** 🆕 审批流程节点（签名栏式），渲染在签名区之前 */
  approvalFlow?: { role: string; name?: string; date?: string }[];
  /** 🆕 页脚备注行（如出库确认信息），渲染在签名区/审批流程之后、打印时间之前 */
  footerNotes?: string[];
  details: PrintDetailRow[];
  detailColumns?: { key: string; label: string; align?: 'left' | 'center' | 'right' }[];
  batchInfo?: { batchNo: string; quantity: number; remainingQuantity: number }[];
  printTrigger?: number; // 用于触发打印的计数器，每次递增触发一次打印
  onPrintComplete?: () => void; // 打印完成回调
}

function buildPrintHTML(props: PrintDocumentProps): string {
  const {
    title, orderNo, orderType, orderDate, operator, warehouseName,
    custodian, personInCharge, inspector, salesperson, creator,
    remark, details, batchInfo,
    extraInfo, detailsTitle, extraTables, showTotal = true, signatureFields, approvalFlow, footerNotes,
    detailColumns = [
      { key: 'index', label: '序号', align: 'center' },
      { key: 'productCode', label: '物资编码' },
      { key: 'productName', label: '物资名称' },
      { key: 'specification', label: '规格型号' },
      { key: 'unit', label: '单位' },
      { key: 'quantity', label: '数量', align: 'right' },
      { key: 'batchNo', label: '批次号' },
    ],
  } = props;

  const totalQty = details.reduce((a, b) => a + (Number(b.quantity) || 0), 0);
  const quantityIndex = detailColumns.findIndex(c => c.key === 'quantity');

  const now = new Date();
  const printTime = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  // 构建单据信息区
  let infoRows = '';
  const items: { label: string; value: string }[] = [];
  if (orderType !== undefined) items.push({ label: '单据类型', value: orderType || '-' });
  if (warehouseName !== undefined) items.push({ label: '仓库', value: warehouseName || '-' });
  if (operator !== undefined) items.push({ label: '操作员', value: operator || '-' });
  if (custodian !== undefined) items.push({ label: '保管人', value: custodian || '-' });
  if (personInCharge !== undefined) items.push({ label: '负责人', value: personInCharge || '-' });
  if (inspector !== undefined) items.push({ label: '验收人', value: inspector || '-' });
  if (salesperson !== undefined) items.push({ label: '业务员', value: salesperson || '-' });
  if (creator !== undefined) items.push({ label: '制单人', value: creator || '-' });
  (extraInfo || []).forEach((e) => items.push({ label: e.label, value: e.value || '-' }));

  // 每行3列
  for (let i = 0; i < items.length; i += 3) {
    infoRows += `
      <tr>
        ${[0, 1, 2].map(offset => {
          const item = items[i + offset];
          if (!item) return '<td style="padding:8px 12px;border:none;"></td>';
          return `
            <td style="padding:8px 12px;border:none;white-space:nowrap;">
              <span style="color:#555;">${item.label}：</span>
              <span style="color:#333;font-weight:500;">${item.value}</span>
            </td>
          `;
        }).join('')}
      </tr>
    `;
  }

  if (remark !== undefined) {
    infoRows += `
      <tr>
        <td colspan="3" style="padding:8px 12px;border:none;">
          <span style="color:#555;">备注：</span>
          <span style="color:#333;">${remark || '-'}</span>
        </td>
      </tr>
    `;
  }

  // 🆕 单元格值渲染：支持 { text, sub } 两排结构（如 作业项目+作业分类）
  const renderCellValue = (v: any): string => {
    if (v && typeof v === 'object' && 'text' in v) {
      const sub = v.sub ? `<div style="color:#777;font-size:11px;margin-top:2px;">${v.sub}</div>` : '';
      return `<div>${v.text ?? ''}</div>${sub}`;
    }
    return typeof v === 'number' ? String(v) : (v ?? '');
  };
  const cellAlign = (c: { align?: 'left' | 'center' | 'right' }) =>
    c.align === 'right' ? 'right' : c.align === 'center' ? 'center' : 'left';

  // 🆕 额外汇总表构建（如作业项汇总）
  const buildExtraTable = (t: NonNullable<PrintDocumentProps['extraTables']>[number]): string => {
    let rowsHtml = '';
    t.rows.forEach((row, idx) => {
      rowsHtml += '<tr>';
      t.columns.forEach((c) => {
        let v: any;
        if (c.key === 'index') v = idx + 1;
        else v = row[c.key] ?? '';
        rowsHtml += `<td style="border:1px solid #666;padding:8px;text-align:${cellAlign(c)};font-size:12px;vertical-align:top;">${renderCellValue(v)}</td>`;
      });
      rowsHtml += '</tr>';
    });
    const titleHtml = t.title
      ? `<div style="font-size:13px;font-weight:600;margin:15px 0 6px;">${t.title}</div>`
      : '';
    return `
      <div>
        ${titleHtml}
        <table class="detail-table">
          <thead>
            <tr>
              ${t.columns.map((c) => `<th style="text-align:${cellAlign(c)};">${c.label}</th>`).join('')}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  };
  const beforeTables = (extraTables || [])
    .filter((t) => (t.position || 'after') === 'before')
    .map(buildExtraTable)
    .join('');
  const afterTables = (extraTables || [])
    .filter((t) => t.position === 'after')
    .map(buildExtraTable)
    .join('');

  // 构建明细表格
  let detailRows = '';
  details.forEach((d, idx) => {
    detailRows += '<tr>';
    detailColumns.forEach((c) => {
      let v: any;
      if (c.key === 'index') v = idx + 1;
      else v = d[c.key] ?? '';
      detailRows += `<td style="border:1px solid #666;padding:8px;text-align:${cellAlign(c)};font-size:12px;">${renderCellValue(v)}</td>`;
    });
    detailRows += '</tr>';
  });

  // 合计行（🆕 showTotal=false 时不渲染）
  if (showTotal) {
    const qtyIdx = quantityIndex >= 0 ? quantityIndex : detailColumns.length - 1;
    const totalCellCount = detailColumns.length - qtyIdx - 1;
    let totalRow = `<tr>
      <td colspan="${qtyIdx}" style="border:1px solid #666;padding:8px;background:#f5f5f5;font-weight:600;text-align:center;">合计</td>
      <td style="border:1px solid #666;padding:8px;text-align:right;background:#f5f5f5;font-weight:600;">${totalQty}</td>`;
    for (let i = 0; i < totalCellCount; i++) {
      totalRow += `<td style="border:1px solid #666;padding:8px;background:#f5f5f5;"></td>`;
    }
    totalRow += '</tr>';
    detailRows += totalRow;
  }

  // 🆕 签名区按白名单渲染；不传默认四栏（向后兼容），空数组=不渲染
  const sigDefs: Record<string, { label: string; value: string }> = {
    creator: { label: '制单人', value: creator || '' },
    custodian: { label: '保管人', value: custodian || '' },
    inspector: { label: '验收人', value: inspector || '' },
    personInCharge: { label: '负责人', value: personInCharge || '' },
  };
  const sigItems = (signatureFields ?? ['creator', 'custodian', 'inspector', 'personInCharge'])
    .map((k) => sigDefs[k])
    .filter(Boolean);
  const signaturesHtml =
    sigItems.length > 0
      ? `
        <div class="signatures">
          <div class="signature-row">
            ${sigItems
              .map(
                (s) => `
              <div class="signature-item">
                <span class="signature-label">${s.label}：</span>
                <span class="signature-line">${s.value}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
    : '';

  // 🆕 审批流程节点（签名栏式），渲染在签名区之前
  let approvalFlowHtml = '';
  if (approvalFlow && approvalFlow.length > 0) {
    const nodes = approvalFlow
      .map(
        (n) => `
        <div style="flex:1;border:1px solid #666;border-radius:6px;padding:8px 12px;">
          <div style="color:#555;font-size:12px;">${n.role}</div>
          <div style="border-bottom:1px solid #333;height:20px;margin-top:6px;font-size:12px;color:#333;">${n.name || ''}</div>
          <div style="color:#888;font-size:11px;margin-top:6px;">${n.date || '　年　月　日'}</div>
        </div>`
      )
      .join('<div style="align-self:center;color:#888;font-size:12px;">→</div>');
    approvalFlowHtml = `
      <div style="margin-top:20px;">
        <div style="font-size:13px;font-weight:600;margin-bottom:6px;">审批流程</div>
        <div style="display:flex;gap:8px;">${nodes}</div>
      </div>
    `;
  }

  // 🆕 页脚备注行（如出库确认信息）
  const footerNotesHtml =
    footerNotes && footerNotes.length > 0
      ? `<div style="margin-top:12px;font-size:12px;color:#555;">${footerNotes.map((n) => `<div>${n}</div>`).join('')}</div>`
      : '';

  // 批次信息
  let batchTable = '';
  if (batchInfo && batchInfo.length > 0) {
    const batchRows = batchInfo.map(b => `
      <tr>
        <td style="border:1px solid #666;padding:8px;font-size:12px;">${b.batchNo}</td>
        <td style="border:1px solid #666;padding:8px;text-align:right;font-size:12px;">${b.quantity}</td>
        <td style="border:1px solid #666;padding:8px;text-align:right;font-size:12px;">${b.remainingQuantity}</td>
      </tr>
    `).join('');

    batchTable = `
      <div style="margin-top:20px;">
        <div style="font-size:13px;font-weight:600;margin-bottom:6px;">批次信息</div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#f5f5f5;">
              <th style="border:1px solid #666;padding:8px;text-align:center;font-size:12px;">批次号</th>
              <th style="border:1px solid #666;padding:8px;text-align:right;font-size:12px;">入库数量</th>
              <th style="border:1px solid #666;padding:8px;text-align:right;font-size:12px;">剩余数量</th>
            </tr>
          </thead>
          <tbody>${batchRows}</tbody>
        </table>
      </div>
    `;
  }

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${title} - ${orderNo}</title>
      <style>
        @page {
          size: A4;
          margin: 12mm;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          margin: 0;
          padding: 0;
          color: #333;
          font-size: 12px;
        }
        .print-header {
          text-align: center;
          margin-bottom: 15px;
        }
        .print-header h1 {
          font-size: 22px;
          font-weight: 700;
          margin: 0 0 8px 0;
          letter-spacing: 4px;
        }
        .print-header .meta {
          font-size: 13px;
          color: #555;
          display: flex;
          justify-content: center;
          gap: 40px;
        }
        .info-table {
          width: 100%;
          border-collapse: collapse;
          border: 1px solid #666;
          margin-bottom: 15px;
          font-size: 12px;
        }
        .detail-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        .detail-table thead tr {
          background-color: #f0f0f0;
        }
        .detail-table th {
          border: 1px solid #666;
          padding: 8px;
          font-weight: 600;
          font-size: 12px;
          text-align: center;
        }
        .signatures {
          margin-top: 50px;
          padding-top: 20px;
          font-size: 12px;
        }
        .signature-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 15px;
        }
        .signature-item {
          display: flex;
          align-items: center;
          min-width: 180px;
        }
        .signature-label {
          color: #555;
          white-space: nowrap;
        }
        .signature-line {
          display: inline-block;
          min-width: 120px;
          border-bottom: 1px solid #333;
          margin-left: 6px;
          height: 20px;
        }
        .print-time {
          text-align: right;
          margin-top: 15px;
          font-size: 11px;
          color: #888;
        }
        @media print {
          body { margin: 0; padding: 0; }
        }
      </style>
    </head>
    <body>
      <div style="max-width:900px;margin:0 auto;">
        <div class="print-header">
          <h1>${title}</h1>
          <div class="meta">
            <span>${orderNo}</span>
            <span>开单日期：${orderDate || '-'}</span>
          </div>
        </div>

        <table class="info-table">
          <tbody>${infoRows}</tbody>
        </table>

        ${beforeTables}

        ${detailsTitle ? `<div style="font-size:13px;font-weight:600;margin:15px 0 6px;">${detailsTitle}</div>` : ''}
        <table class="detail-table">
          <thead>
            <tr>
              ${detailColumns.map(c => `
                <th style="text-align:${c.align === 'right' ? 'right' : c.align === 'center' ? 'center' : 'left'};">${c.label}</th>
              `).join('')}
            </tr>
          </thead>
          <tbody>${detailRows}</tbody>
        </table>

        ${afterTables}

        ${batchTable}

        ${approvalFlowHtml}

        ${signaturesHtml}

        ${footerNotesHtml}

        <div class="print-time">打印时间：${printTime}</div>
      </div>
    </body>
    </html>
  `;
}

const PrintDocument = (props: PrintDocumentProps) => {
  const lastPrintTriggerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    // 只在 printTrigger 变化时触发打印
    const { printTrigger, onPrintComplete } = props;
    
    // 如果 printTrigger 没有变化，不打印
    if (printTrigger === undefined || printTrigger === lastPrintTriggerRef.current) {
      return;
    }
    
    // 记录本次打印触发值
    lastPrintTriggerRef.current = printTrigger;
    
    const printHTML = buildPrintHTML(props);
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('无法打开打印窗口，请检查浏览器弹窗设置');
      return;
    }
    printWindow.document.write(printHTML);
    printWindow.document.close();
    printWindow.addEventListener('load', () => {
      printWindow.focus();
      printWindow.print();
    });
    
    // 打印窗口关闭后，调用回调清除 printItem
    printWindow.addEventListener('beforeunload', () => {
      if (onPrintComplete) {
        onPrintComplete();
      }
    });
  }, [props.printTrigger]);

  return null;
};

export default PrintDocument;
