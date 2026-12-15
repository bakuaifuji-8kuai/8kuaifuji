import type { ILoanRequest } from '@/types';

/**
 * 借款申请演示数据（一切数据皆有源）：
 * - 借款申请为源头单据（员工事前预借备用金，无上游单据）
 * - 已还款金额核销构成（审批通过口径）：
 *   · L-01（JK-20261201-001 借款 8,000）= HK-20261208-001 还款 3,000 + BX-20261212-006 报销冲抵 2,000 → 剩余 3,000（未还清）
 *   · L-02（JK-20261205-002 借款 15,000）未还清 → 可供还款/报销冲抵演示勾选
 *   · L-03（JK-20261120-003 借款 6,000）= HK-20261125-002 还款 6,000 → 剩余 0（已还清）
 * - 付款独立闭环（payStatus），不进合同付款申请表
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

export const MOCK_LOAN_REQUESTS: ILoanRequest[] = [
  // 链路：JK-20261201-001 借款 8,000 → HK-20261208-001 还款 3,000（核销）→ BX-20261212-006 报销冲抵 2,000（核销）→ 剩余 3,000
  {
    id: 'L-01', loanNo: 'JK-20261201-001',
    loanDate: '2026-12-01', handler: '张一', department: '行政部',
    loanAmount: 8000, expectedRepayDate: '2026-12-31',
    reason: '赴北京对接参展主办方差旅备用金（机票/住宿预付，回来后凭票报销冲抵）',
    receiptAccountName: '张一', receiptBankName: '长沙银行股份有限公司广电支行', receiptBankAccountNo: '621446787236912843',
    repaidAmount: 5000,
    status: 'approved', applicant: '测试用户', createTime: '2026-12-01 10:20:00',
    payStatus: 'paid', payTime: '2026-12-02 09:30:00', payer: '财务主管-钱',
    approver: '财务主管-钱', approveTime: '2026-12-01 16:40:00', approveRemark: '差旅预借标准内，同意借款。',
  },
  // 链路：JK-20261205-002 借款 15,000（未还清，供还款/报销冲抵演示勾选）
  {
    id: 'L-02', loanNo: 'JK-20261205-002',
    loanDate: '2026-12-05', handler: '周刚', department: '市场部',
    loanAmount: 15000, expectedRepayDate: '2027-01-15',
    reason: '春季展会招商洽谈活动备用金（现场物料补采/招待用，活动结束后凭票报销冲抵或归还）',
    receiptAccountName: '周刚', receiptBankName: '中国工商银行长沙会展支行', receiptBankAccountNo: '6222021901002233566',
    repaidAmount: 0,
    status: 'approved', applicant: '测试用户', createTime: '2026-12-05 14:00:00',
    payStatus: 'paid', payTime: '2026-12-06 10:00:00', payer: '财务主管-钱',
    approver: '财务主管-钱', approveTime: '2026-12-05 17:20:00', approveRemark: '按活动预算核拨，注意留存票据。',
  },
  // 链路：JK-20261120-003 借款 6,000 → HK-20261125-002 还款 6,000（核销）→ 剩余 0（已还清）
  {
    id: 'L-03', loanNo: 'JK-20261120-003',
    loanDate: '2026-11-20', handler: '李文', department: '技术部',
    loanAmount: 6000, expectedRepayDate: '2026-11-30',
    reason: '展馆网络设备应急采购定金（供应商要求现款提货，采购入库后凭发票报销冲抵）',
    receiptAccountName: '李文', receiptBankName: '中国建设银行长沙雨花支行', receiptBankAccountNo: '6217003000112233999',
    repaidAmount: 6000,
    status: 'approved', applicant: '测试用户', createTime: '2026-11-20 09:10:00',
    payStatus: 'paid', payTime: '2026-11-21 11:00:00', payer: '财务主管-钱',
    approver: '财务主管-钱', approveTime: '2026-11-20 15:30:00', approveRemark: '应急采购同意，及时核销。',
  },
];
