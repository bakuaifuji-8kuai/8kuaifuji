import type {
  ExpenseReimbursement,
  TravelTicketItem,
  HotelItem,
  AllowanceItem,
  GeneralExpenseItem,
} from '@/types';
import { ATT_DEMO_BX001 } from './invoiceDemoFiles';

/**
 * 费用报销付款申请演示数据（一切数据皆有源）：
 * - 5 条报销单覆盖 4 类报销模板（差旅/业务招待/办公/后勤）与 4 种审批状态（草稿/审批中/已通过/已驳回）
 * - 差旅单明细四组（长途交通票/住宿费用/出差补贴/其他费用）合计 = 各组金额之和
 * - 付款环节独立闭环：审批通过后报销单自身标记付款状态（payStatus），不进入合同付款申请表
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

const tk = (id: string, departDate: string, arriveDate: string, from: string, to: string, vehicle: string, tax: number, amount: number): TravelTicketItem =>
  ({ id, departDate, arriveDate, from, to, vehicle, tax, amount });
const ho = (id: string, isSpecialInvoice: boolean, tax: number, amount: number): HotelItem =>
  ({ id, isSpecialInvoice, tax, amount });
const al = (id: string, mealAllowance: number, localTransportAllowance: number, people: number, days: number, amount: number): AllowanceItem =>
  ({ id, mealAllowance, localTransportAllowance, people, days, amount });
const ge = (id: string, expenseItem: string, isSpecialInvoice: boolean, tax: number, amount: number, description?: string): GeneralExpenseItem =>
  ({ id, expenseItem, isSpecialInvoice, tax, amount, description });

// 链路：差旅报销单 BX-20261210-001（交通票 13,070 + 住宿 2,280 + 补贴 1,500 + 其他 1,960 = 18,810）
const ER_TRAVEL_01: ExpenseReimbursement = {
  id: 'ER-20261210-001', reimburseNo: 'BX-20261210-001',
  reimburseType: 'travel', reimburseDate: '2026-12-10',
  applicant: '王若思', department: '销售运营部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '王若思',
  projectName: '全国重点参展项目对接', // 手填所属项目
  bankAccount: '621446787236912843', bankName: '长沙银行股份有限公司广电支行', contactPhone: '13580478000',
  reason: '赴北京对接全国重点参展项目主办方，沟通 26、27 年临展参展事宜',
  travelPeople: 3, travelDays: 3,
  travelTickets: [
    tk('TK-01', '2026-12-08', '2026-12-08', '长沙', '北京', '飞机', 488.81, 5970),
    tk('TK-02', '2026-12-10', '2026-12-10', '北京', '长沙', '飞机', 582.11, 7100),
  ],
  hotelItems: [ho('HO-01', true, 129.06, 2280)],
  allowanceItems: [al('AL-01', 100, 80, 3, 3, 1500)],
  generalItems: [ge('GE-01', '其他', false, 0, 1960, '机票保险费、市内打车')],
  totalAmount: 18810,
  attachments: ATT_DEMO_BX001, remark: '同行人员：张一、周刚；住宿为标准间两晚。',
  status: 'approved', payStatus: 'paid', payTime: '2026-12-11 10:00:00', payer: '财务主管-钱',
  approver: '财务主管-钱', approveTime: '2026-12-11 09:30:00', approveRemark: '同意报销，票据齐全。',
  createTime: '2026-12-10 14:33:00',
};

// 链路：业务招待费报销单 BX-20261207-002（招待用餐 1,528）
const ER_HOSP_02: ExpenseReimbursement = {
  id: 'ER-20261207-002', reimburseNo: 'BX-20261207-002',
  reimburseType: 'hospitality', reimburseDate: '2026-12-07',
  applicant: '刘霏琪', department: '会议餐饮部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '刘霏琪',
  projectName: '2026 秋季展销会', // 手填所属项目
  bankAccount: '6213662174608424342', bankName: '中国银行股份有限公司长沙窑岭支行', contactPhone: '13308464902',
  expenseDescription: '接待中国会展行商会一行 8 人商务用餐',
  expenseBearDepartment: '会议餐饮部',
  generalItems: [ge('GE-11', '业务招待费', false, 0, 1528)],
  totalAmount: 1528,
  attachments: [], remark: '招待标准已按公司业务招待制度执行。',
  status: 'pending',
  createTime: '2026-12-07 11:11:40',
};

// 链路：办公费报销单 BX-20261205-003（办公耗材 680）
const ER_OFF_03: ExpenseReimbursement = {
  id: 'ER-20261205-003', reimburseNo: 'BX-20261205-003',
  reimburseType: 'office', reimburseDate: '2026-12-05',
  applicant: '张一', department: '行政部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '张一',
  projectName: '展馆日常运营', // 手填所属项目
  bankAccount: '6215592300178845212', bankName: '中国工商银行长沙会展支行', contactPhone: '18627319988',
  reason: '12 月办公室耗材采购（打印纸、硒鼓）',
  generalItems: [
    ge('GE-21', '办公费', true, 40.71, 360, 'A4 打印纸 10 箱'),
    ge('GE-22', '办公费', true, 36.28, 320, '激光打印机硒鼓 2 支'),
  ],
  totalAmount: 680,
  attachments: [], remark: '',
  status: 'approved', payStatus: 'unpaid',
  approver: '财务主管-钱', approveTime: '2026-12-06 10:15:00', approveRemark: '同意报销。',
  createTime: '2026-12-05 16:20:00',
};

// 链路：后勤费报销单 BX-20261203-004（展馆绿化养护 1,080，草稿）
const ER_LOG_04: ExpenseReimbursement = {
  id: 'ER-20261203-004', reimburseNo: 'BX-20261203-004',
  reimburseType: 'logistics', reimburseDate: '2026-12-03',
  applicant: '陈伟', department: '保洁绿化部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '陈伟',
  projectName: '展馆日常运营', // 手填所属项目
  bankAccount: '6217003010023894451', bankName: '中国建设银行长沙劳动路支行', contactPhone: '13873412266',
  reason: '展馆绿化带冬季养护（防冻保温材料）',
  generalItems: [ge('GE-31', '后勤费', false, 0, 1080, '绿化带防冻保温材料与工时')],
  totalAmount: 1080,
  attachments: [], remark: '待养护验收后再提交审批。',
  status: 'draft',
  createTime: '2026-12-03 09:00:00',
};

// 链路：差旅报销单 BX-20261128-005（广州展会勘察 3,730，已驳回）
const ER_TRAVEL_05: ExpenseReimbursement = {
  id: 'ER-20261128-005', reimburseNo: 'BX-20261128-005',
  reimburseType: 'travel', reimburseDate: '2026-11-28',
  applicant: '周刚', department: '展览部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '周刚',
  projectName: '广州展会联合参展计划', // 手填所属项目
  bankAccount: '6212263100299188377', bankName: '招商银行长沙芙蓉支行', contactPhone: '15084912372',
  reason: '广州展会现场勘察',
  travelPeople: 1, travelDays: 2,
  travelTickets: [tk('TK-51', '2026-11-26', '2026-11-26', '长沙', '广州', '高铁', 260.09, 2850)],
  hotelItems: [ho('HO-51', false, 49.56, 880)],
  allowanceItems: [al('AL-51', 100, 80, 1, 2, 360)],
  totalAmount: 3730,
  attachments: [], remark: '',
  status: 'rejected', payStatus: 'unpaid',
  approver: '财务主管-钱', approveTime: '2026-11-29 14:50:00',
  approveRemark: '行程日期与出差审批单不符，请补充说明后重新提交。',
  createTime: '2026-11-28 17:40:00',
};

// 链路：办公费报销单 BX-20261212-006（差旅尾差 2,000，审批通过时全额冲抵借款 JK-20261201-001，实付 0）
const ER_OFF_06: ExpenseReimbursement = {
  id: 'ER-20261212-006', reimburseNo: 'BX-20261212-006',
  reimburseType: 'office', reimburseDate: '2026-12-12',
  applicant: '张一', department: '行政部', company: '长沙国际会展中心管理有限公司',
  payeeKind: 'employee', payeeName: '张一',
  bankAccount: '621446787236912843', bankName: '长沙银行股份有限公司广电支行', contactPhone: '13580478000',
  reason: '北京差旅实际支出低于预借备用金，尾差经领导确认转办公费报销并全额冲抵借款',
  generalItems: [ge('GE-61', '其他', false, 0, 2000, '差旅实际支出与预借备用金尾差，全额冲抵借款 JK-20261201-001')],
  totalAmount: 2000,
  // 🆕 借款冲抵：报销合计 2,000 全额优先冲抵 JK-20261201-001 剩余未还款（当时余额 5,000），实付 0
  offsetLoanIds: ['L-01'], offsetAmount: 2000,
  attachments: [], remark: '报销金额全额冲抵借款 JK-20261201-001（无实付打款），财务核销。',
  status: 'approved', payStatus: 'paid', payTime: '2026-12-12 16:30:00', payer: '财务主管-钱（借款冲抵，无实付）',
  approver: '财务主管-钱', approveTime: '2026-12-12 16:30:00', approveRemark: '同意，冲抵借款 JK-20261201-001。',
  createTime: '2026-12-12 15:00:00',
};

export const MOCK_EXPENSE_REIMBURSEMENTS: ExpenseReimbursement[] = [
  ER_TRAVEL_01,
  ER_HOSP_02,
  ER_OFF_03,
  ER_LOG_04,
  ER_TRAVEL_05,
  ER_OFF_06,
];
