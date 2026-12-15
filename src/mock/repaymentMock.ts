import type { IRepaymentRequest } from '@/types';

/**
 * 还款申请演示数据（一切数据皆有源，必须关联借款单核销）：
 * - HK-20261208-001（还款 3,000）→ 核销 JK-20261201-001（借款 8,000，冲抵后剩余 3,000）
 * - HK-20261125-002（还款 6,000）→ 核销 JK-20261120-003（借款 6,000，已还清）
 * - 还款为公司收款（资金流入），审批通过时累计借款单 repaidAmount，不产生付款打款
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

export const MOCK_REPAYMENT_REQUESTS: IRepaymentRequest[] = [
  // 链路：JK-20261201-001 借款 8,000 → HK-20261208-001 现金归还 3,000（审批通过核销）
  {
    id: 'R-01', repayNo: 'HK-20261208-001',
    repayDate: '2026-12-08',
    loanId: 'L-01', loanNo: 'JK-20261201-001',
    handler: '张一', department: '行政部',
    repayAmount: 3000,
    reason: '差旅行程提前结束，现金归还部分备用金（余款待差旅报销后冲抵）',
    status: 'approved', applicant: '测试用户', createTime: '2026-12-08 11:30:00',
    approver: '财务主管-钱', approveTime: '2026-12-08 15:00:00', approveRemark: '现金收讫，核销借款。',
  },
  // 链路：JK-20261120-003 借款 6,000 → HK-20261125-002 银行转账归还 6,000（审批通过核销，借款结清）
  {
    id: 'R-02', repayNo: 'HK-20261125-002',
    repayDate: '2026-11-25',
    loanId: 'L-03', loanNo: 'JK-20261120-003',
    handler: '李文', department: '技术部',
    repayAmount: 6000,
    reason: '网络设备已采购入库并取得发票，预借定金全额归还结清',
    status: 'approved', applicant: '测试用户', createTime: '2026-11-25 10:00:00',
    approver: '财务主管-钱', approveTime: '2026-11-25 14:20:00', approveRemark: '全额归还，借款结清。',
  },
];
