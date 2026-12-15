import type { IPaymentAccount } from '@/types';

/**
 * 付款账户基本户演示数据（基础资料 > 付款账户管理）
 * 一切数据皆有源：基本户三要素与现有付款申请演示单（PR-CG 系列 / NHT / BX）付款侧完全一致，勾稽闭环
 */
export const MOCK_PAYMENT_ACCOUNTS: IPaymentAccount[] = [
  {
    id: 'PAYACC-001',
    alias: '基本户',
    accountName: '长沙国际会展中心管理有限公司',
    bankName: '中国工商银行长沙会展支行',
    bankAccountNo: '1901002109200000001',
    isPrimary: true,
    status: 'active',
    remark: '日常付款主账户（基本户）',
    createTime: '2026-10-12 09:00:00',
  },
  {
    id: 'PAYACC-002',
    alias: '一般户-建行',
    accountName: '长沙国际会展中心管理有限公司',
    bankName: '中国建设银行长沙湘江支行',
    bankAccountNo: '4300150119200000002',
    isPrimary: false,
    status: 'active',
    remark: '专项资金账户（一般户）',
    createTime: '2026-10-12 09:05:00',
  },
  {
    id: 'PAYACC-003',
    alias: '一般户-中行',
    accountName: '长沙国际会展中心管理有限公司',
    bankName: '中国银行长沙岳麓支行',
    bankAccountNo: '4563512119200000003',
    isPrimary: false,
    status: 'disabled',
    remark: '已销户停用，仅留档',
    createTime: '2026-10-12 09:10:00',
  },
];
