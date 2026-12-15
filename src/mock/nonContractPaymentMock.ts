import type { NonContractPayment } from '@/types';
import { ATT_DEMO_NHT001, ATT_DEMO_NHT005, ATT_DEMO_NHT006 } from './invoiceDemoFiles';

/**
 * 非合同付款申请演示数据（一切数据皆有源）：
 * - 候选合同两类来源（皆挂真实合同）：
 *   · 招采类（履约评价 + 履约评估考核合格）：HT-DEMO2-10（ER-DEMO2-CP1 合格）、HT-DEMO2-18（ER-DEMO2-CP3 合格）
 *   · 非招采类（勾选收取履约保证金）：HT-DEMO2-IN2（保证金 20,000 / 2025-11-05 收取）、HT-DEMO2-19（保证金 15,000 / 2026-10-25 收取）
 * - 6 条申请单覆盖招采/非招采来源、无合同场景（押金退款/付款类，2026-12-15 选合同条件化）、退款类/付款类两大类、草稿/审批中/已通过三态
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

export const MOCK_NON_CONTRACT_PAYMENTS: NonContractPayment[] = [
  // 链路：HT-DEMO2-IN2 非招采收取履约保证金（¥20,000）→ NHT-20261210-001 退还履约保证金
  {
    id: 'NCP-20261210-001', requestNo: 'NHT-20261210-001',
    contractSource: 'non_procurement_bond',
    contractId: 'HT-DEMO2-IN2', contractNo: 'HT-202610IN2', contractName: '展会主场配套服务收入合同（即将到期）',
    projectName: '展会主场配套服务项目',
    counterpartyName: '长沙橙果会展有限公司', contractAmount: 320000,
    bondAmount: 20000, bondReceiveDate: '2025-11-05',
    payCategory: 'refund', payType: '合同履约保证金',
    requestAmount: 20000,
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    receiptAccountName: '长沙橙果会展有限公司', receiptBankName: '中国建设银行长沙湘江支行', receiptBankAccountNo: '4300150119201128002',
    description: '展会主场配套服务合同已到期且履约完毕，按合同约定退还收取的履约保证金贰万元整。',
    attachments: ATT_DEMO_NHT001,
    status: 'approved', applicant: '测试用户', createTime: '2026-12-10 10:00:00',
    approver: '财务主管-钱', approveTime: '2026-12-11 09:30:00', approveRemark: '合同履约完毕，同意退还保证金。',
  },
  // 链路：HT-DEMO2-10 招采履约评价合格（ER-DEMO2-CP1）→ NHT-20261208-002 退还履约保证金
  {
    id: 'NCP-20261208-002', requestNo: 'NHT-20261208-002',
    contractSource: 'procurement_eval',
    contractId: 'HT-DEMO2-10', contractNo: 'HT-202610010', contractName: '年度会展综合服务框架合同',
    projectName: '展后观众数据分析增值服务（挂年度服务合同）',
    counterpartyName: '恒盛展览服务有限公司', contractAmount: 800000,
    perfRecordDate: '2026-10-12',
    payCategory: 'refund', payType: '合同履约保证金',
    requestAmount: 24000,
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    receiptAccountName: '恒盛展览服务有限公司', receiptBankName: '中国工商银行长沙会展支行', receiptBankAccountNo: '1901002109201128010',
    description: '年度会展综合服务框架合同履约评估考核合格，退还履约保证金。',
    status: 'approved', applicant: '测试用户', createTime: '2026-12-08 14:20:00',
    approver: '财务主管-钱', approveTime: '2026-12-09 11:00:00', approveRemark: '履约评估合格，同意退还。',
  },
  // 链路：HT-DEMO2-18 招采履约评价合格（ER-DEMO2-CP3）→ NHT-20261207-003 付款类·服务费
  {
    id: 'NCP-20261207-003', requestNo: 'NHT-20261207-003',
    contractSource: 'procurement_eval',
    contractId: 'HT-DEMO2-18', contractNo: 'HT-202610018', contractName: '展馆安消防系统年度维保合同（履约保证金）',
    projectName: '展馆安消防系统年度维保项目',
    counterpartyName: '西部材料科技', contractAmount: 320000,
    perfRecordDate: '2026-11-20',
    payCategory: 'payment', payType: '服务费',
    requestAmount: 16000,
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    receiptAccountName: '西部材料科技', receiptBankName: '中国工商银行长沙会展支行', receiptBankAccountNo: '1901002109201128018', // 与合同 HT-DEMO2-18 对方收款信息一致
    description: '安消防系统第三季度专项巡检服务费，考核合格后支付。',
    status: 'pending', applicant: '测试用户', createTime: '2026-12-07 15:40:00',
  },
  // 链路：HT-DEMO2-10 招采履约评价合格 → NHT-20261206-004 退款类·通用押金（草稿）
  {
    id: 'NCP-20261206-004', requestNo: 'NHT-20261206-004',
    contractSource: 'procurement_eval',
    contractId: 'HT-DEMO2-10', contractNo: 'HT-202610010', contractName: '年度会展综合服务框架合同',
    projectName: '展后观众数据分析增值服务（挂年度服务合同）',
    counterpartyName: '恒盛展览服务有限公司', contractAmount: 800000,
    perfRecordDate: '2026-10-12',
    payCategory: 'refund', payType: '通用押金',
    requestAmount: 8000,
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    receiptAccountName: '恒盛展览服务有限公司', receiptBankName: '中国工商银行长沙会展支行', receiptBankAccountNo: '1901002109201128010',
    description: '场馆设施使用押金退还（草稿，待核对押金收据后提交）。',
    status: 'draft', applicant: '测试用户', createTime: '2026-12-06 16:10:00',
  },
  // 链路：线下收取的展会档期押金（押金收据 No.DEP-20260301-08 为源，无合同）→ NHT-20261209-005 退还通用押金
  {
    id: 'NCP-20261209-005', requestNo: 'NHT-20261209-005',
    // 选合同条件化（2026-12-15）：押金/通用押金退还无需选合同，收款信息手填
    payCategory: 'refund', payType: '通用押金',
    requestAmount: 12000,
    counterpartyName: '长沙会客会展服务有限公司',
    receiptAccountName: '长沙会客会展服务有限公司', receiptBankName: '中国银行长沙岳麓支行', receiptBankAccountNo: '4563512119201128066',
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    description: '退还 2026 年春季档期收取的展会场地使用押金（线下收取，押金收据 No.DEP-20260301-08 为源）。档期使用完毕、场地验收无损坏，按约定全额退还押金。',
    attachments: ATT_DEMO_NHT005,
    status: 'approved', applicant: '测试用户', createTime: '2026-12-09 15:30:00',
    approver: '财务主管-钱', approveTime: '2026-12-10 10:20:00', approveRemark: '押金收据核对无误，同意退还。',
  },
  // 链路：展馆 12 月展期临时保洁增补服务（无合同按次结算，服务完成确认单为源）→ NHT-20261211-006 付款类·保洁费（专票 6% 税额 883.02）
  {
    id: 'NCP-20261211-006', requestNo: 'NHT-20261211-006',
    payCategory: 'payment', payType: '保洁费',
    requestAmount: 15600,
    counterpartyName: '长沙洁雅保洁服务有限公司',
    projectName: '12 月展期临时保洁增补',
    receiptAccountName: '长沙洁雅保洁服务有限公司', receiptBankName: '中国建设银行长沙雨花支行', receiptBankAccountNo: '4300150119201128077',
    payAccountName: '长沙国际会展中心管理有限公司', payBankName: '中国工商银行长沙会展支行', payBankAccountNo: '1901002109200000001',
    invoiceIsVat: true, invoiceTaxRate: 6, invoiceTaxAmount: 883.02, // 15600 ÷ 1.06 × 6% = 883.02，与所收专票勾稽
    description: '12 月展期临时保洁增补服务费（无合同，按次结算）：12 月 5 日-14 日展期高峰增派保洁 6 人 × 10 天，服务完成确认单已签字，已收取数电票专票（PDF+XML）。',
    attachments: ATT_DEMO_NHT006,
    status: 'pending', applicant: '测试用户', createTime: '2026-12-11 09:40:00',
  },
];
