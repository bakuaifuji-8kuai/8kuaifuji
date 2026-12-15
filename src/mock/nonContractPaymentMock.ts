import type { NonContractPayment } from '@/types';
import { ATT_DEMO_NHT001 } from './invoiceDemoFiles';

/**
 * 非合同付款申请演示数据（一切数据皆有源）：
 * - 候选合同两类来源（皆挂真实合同）：
 *   · 招采类（履约评价 + 履约评估考核合格）：HT-DEMO2-10（ER-DEMO2-CP1 合格）、HT-DEMO2-18（ER-DEMO2-CP3 合格）
 *   · 非招采类（勾选收取履约保证金）：HT-DEMO2-IN2（保证金 20,000 / 2025-11-05 收取）、HT-DEMO2-19（保证金 15,000 / 2026-10-25 收取）
 * - 4 条申请单覆盖招采/非招采来源、退款类/付款类两大类、草稿/审批中/已通过三态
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
];
