import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  Warehouse, Position, ProductCategory, Product, Supplier, SupplierAccount, SupplierAssessment, Customer,
  Inventory, InboundOrder, InboundApplication, OutboundOrder, CheckOrder, TransferOrder, ReturnOrder, PendingReturn,
  AssetEquipment, ScrappedRecord, DamagedRecord,
  BatchInventory, BatchOutboundDetail, StockTransaction, Employee, PurchaseOrder,
  ProductApplication, Contract, ProductContract, ExhibitionProject,
  WorkOrderProductConfig, Project, StockTransfer,
  // 采购管理类型
  ProcurementPlan, ProcurementDemand,
  ContractLedger, ContractArchive, ArchiveChecklist, ContractStatus, ContractEvaluationBinding, EvaluationType,
  ProcurementOrder, ProcurementOrderChange, ProcurementInspection,
  Bidding, SupplierQuote, WebsiteInfo, ContractTemplate, ContractWarning,
  ApprovalFlowConfig, ApprovalFlowInstance, SupplierQualification, SupplierChangeRequest,
  // 合同采购订单
  ContractPurchaseOrder, ContractPurchaseOrderChangeRecord,
  // 项目冻结
  FrozenExhibition, FreezeLog,
  // 合同文本管理
  ContractText, ContractTextVersion, TextAnnotation, TextSupplement, Attachment,
  // 履约评估
  EvaluationTemplate, EvaluationRecord, EvaluationIndicator,
  // 🆕 代理商档案 + 付款申请
  SupplierAgent, PaymentRequest, IPaymentAccount,
  ExpenseReimbursement, NonContractPayment, ILoanRequest, IRepaymentRequest, IManualInvoice,
  // 合同提醒设置
  ContractReminderSettings,
  // 非工程类-服务独立类型（B 方案）
  ServiceCategory, Service, ServiceApplication,
  // 库存快照
  InventorySnapshot,
} from '@/types';
import { DEFAULT_CONTRACT_REMINDER_SETTINGS } from '@/types';
import * as mockData from '@/mock/data';
import {
  MOCK_BIDDINGS,
  MOCK_SUPPLIER_QUOTES,
  MOCK_PROCUREMENT_DEMANDS,
  MOCK_PROCUREMENT_ORDERS,
  MOCK_PROCUREMENT_INSPECTIONS,
  MOCK_CONTRACT_LEDGERS,
  MOCK_CONTRACT_PURCHASE_ORDERS,
  MOCK_SUPPLIERS,
  MOCK_PROCUREMENT_INBOUNDS,
  MOCK_PROCUREMENT_BATCH_INVENTORIES,
  MOCK_PROCUREMENT_STOCK_TXNS,
  MOCK_SUPPLIER_AGENTS,
  MOCK_PAYMENT_REQUESTS,
  MOCK_AGENT_CONTRACTS,
} from '@/mock/biddingMockData';
import { MOCK_EXPENSE_REIMBURSEMENTS } from '@/mock/expenseReimburseMock';
import { MOCK_LOAN_REQUESTS } from '@/mock/loanMock';
import { MOCK_REPAYMENT_REQUESTS } from '@/mock/repaymentMock';
import { MOCK_MANUAL_INVOICES } from '@/mock/manualInvoiceMock';
import { MOCK_NON_CONTRACT_PAYMENTS } from '@/mock/nonContractPaymentMock';
import { MOCK_PAYMENT_ACCOUNTS } from '@/mock/paymentAccountsMock';
import {
  INSPECTION_DEMO_CONTRACTS,
  INSPECTION_DEMO_DEMANDS,
  INSPECTION_DEMO_ORDERS,
  INSPECTION_DEMO_INBOUNDS,
  INSPECTION_DEMO_BATCH_INVENTORIES,
  INSPECTION_DEMO_STOCK_TXNS,
} from '@/mock/inspectionDemoData';
import { SUPPLEMENT_DEMO_DATA } from '@/mock/procurementDemoSupplement';

/**
 * 根据三个门控字段自动向合同台账注入考核绑定（审批通过时触发）。
 * 规则：
 *   guaranteeEvaluation.isOpen === true   → kind='contract_performance'
 *   assessmentManagement 数组里包含 xxx   → kind='monthly'/'quarterly'/'project_single'
 *   yearlyEvaluation === true            → kind='yearly'
 * 去重：同 kind 已存在则不重复加。
 */
function autoInjectBindings(ledger: ContractLedger): ContractLedger {
  const existing = ledger.contractEvaluations || [];
  const existingKinds = new Set(existing.map((b) => b.kind));
  const toAdd: EvaluationType[] = [];

  if (ledger.guaranteeEvaluation?.isOpen) toAdd.push('contract_performance');
  const am = ledger.assessmentManagement || [];
  if (am.includes('monthly')) toAdd.push('monthly');
  if (am.includes('quarterly')) toAdd.push('quarterly');
  if (am.includes('single_project')) toAdd.push('project_single');
  if (ledger.yearlyEvaluation) toAdd.push('yearly');

  const newBindings: ContractEvaluationBinding[] = toAdd
    .filter((kind) => !existingKinds.has(kind))
    .map((kind) => ({
      id: 'CEB' + Date.now() + Math.random().toString(36).slice(2, 7),
      kind,
      templateId: '', // 模板 ID 由用户后续在考核绑定弹窗里选
      templateName: '',
      frequency: kind === 'contract_performance' ? 'contract_end' : kind === 'yearly' ? 'yearly' : kind === 'monthly' ? 'monthly' : kind === 'quarterly' ? 'quarterly' : 'once',
      nextRemindDate: '',
      advanceDays: 7,
      remark: '审批通过时自动注入（来自表单门控字段）',
      createTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
    }));

  if (newBindings.length === 0) return ledger;
  return { ...ledger, contractEvaluations: [...existing, ...newBindings] };
}

interface WarehouseState {
  // 当前登录账号
  currentUser: { id: string; name: string; role: string; department?: string; phone?: string; email?: string };
  setCurrentUser: (user: { id: string; name: string; role: string }) => void;

  // 仓库
  warehouses: Warehouse[];
  setWarehouses: (data: Warehouse[]) => void;
  addWarehouse: (warehouse: Warehouse) => void;
  updateWarehouse: (id: string, warehouse: Partial<Warehouse>) => void;
  deleteWarehouse: (id: string) => void;

  // 仓位
  positions: Position[];
  setPositions: (data: Position[]) => void;
  addPosition: (position: Position) => void;
  updatePosition: (id: string, position: Partial<Position>) => void;
  deletePosition: (id: string) => void;

  // 货品分类
  categories: ProductCategory[];
  setCategories: (data: ProductCategory[]) => void;
  addCategory: (category: ProductCategory) => void;
  updateCategory: (id: string, category: Partial<ProductCategory>) => void;
  deleteCategory: (id: string) => void;

  // 货品
  products: Product[];
  setProducts: (data: Product[]) => void;
  addProduct: (product: Product) => void;
  updateProduct: (id: string, product: Partial<Product>) => void;
  deleteProduct: (id: string) => void;

  // 供应商
  suppliers: Supplier[];
  setSuppliers: (data: Supplier[]) => void;
  addSupplier: (supplier: Supplier) => void;
  updateSupplier: (id: string, supplier: Partial<Supplier>) => void;
  deleteSupplier: (id: string) => void;

  // 供应商账号（管理员创建，账号无自助改密）
  supplierAccounts: SupplierAccount[];
  setSupplierAccounts: (data: SupplierAccount[]) => void;
  addSupplierAccount: (acc: SupplierAccount) => void;
  updateSupplierAccount: (id: string, data: Partial<SupplierAccount>) => void;
  deleteSupplierAccount: (id: string) => void;

  // 供应商考核评估
  supplierAssessments: SupplierAssessment[];
  setSupplierAssessments: (data: SupplierAssessment[]) => void;
  addSupplierAssessment: (assessment: SupplierAssessment) => void;
  updateSupplierAssessment: (id: string, data: Partial<SupplierAssessment>) => void;
  deleteSupplierAssessment: (id: string) => void;

  // 供应商资质证书
  supplierQualifications: SupplierQualification[];
  setSupplierQualifications: (data: SupplierQualification[]) => void;
  addSupplierQualification: (q: SupplierQualification) => void;
  updateSupplierQualification: (id: string, data: Partial<SupplierQualification>) => void;
  deleteSupplierQualification: (id: string) => void;

  // 供应商变更申请
  supplierChangeRequests: SupplierChangeRequest[];
  setSupplierChangeRequests: (data: SupplierChangeRequest[]) => void;
  addSupplierChangeRequest: (req: SupplierChangeRequest) => void;
  updateSupplierChangeRequest: (id: string, data: Partial<SupplierChangeRequest>) => void;

  // 客户
  customers: Customer[];
  setCustomers: (data: Customer[]) => void;
  addCustomer: (customer: Customer) => void;
  updateCustomer: (id: string, customer: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;

  // 员工（保管人、验收人、业务员等下拉数据源）
  employees: Employee[];
  setEmployees: (data: Employee[]) => void;

  // 物资申请单
  productApplications: ProductApplication[];
  setProductApplications: (data: ProductApplication[]) => void;
  addProductApplication: (application: ProductApplication) => void;
  updateProductApplication: (id: string, application: Partial<ProductApplication>) => void;
  deleteProductApplication: (id: string) => void;

  // ===== 非工程类-服务独立状态（B 方案） =====
  // 服务分类
  serviceCategories: ServiceCategory[];
  setServiceCategories: (data: ServiceCategory[]) => void;
  addServiceCategory: (category: ServiceCategory) => void;
  updateServiceCategory: (id: string, category: Partial<ServiceCategory>) => void;
  deleteServiceCategory: (id: string) => void;

  // 服务档案
  services: Service[];
  setServices: (data: Service[]) => void;
  addService: (service: Service) => void;
  updateService: (id: string, service: Partial<Service>) => void;
  deleteService: (id: string) => void;

  // 服务申请单
  serviceApplications: ServiceApplication[];
  setServiceApplications: (data: ServiceApplication[]) => void;
  addServiceApplication: (application: ServiceApplication) => void;
  updateServiceApplication: (id: string, application: Partial<ServiceApplication>) => void;
  deleteServiceApplication: (id: string) => void;

  // 采购合同
  contracts: Contract[];
  setContracts: (data: Contract[]) => void;

  // 物资合同关联
  productContracts: ProductContract[];
  setProductContracts: (data: ProductContract[]) => void;

  // 展会项目
  exhibitionProjects: ExhibitionProject[];
  setExhibitionProjects: (data: ExhibitionProject[]) => void;

  // 采购单
  purchaseOrders: PurchaseOrder[];
  setPurchaseOrders: (data: PurchaseOrder[]) => void;
  addPurchaseOrder: (order: PurchaseOrder) => void;
  updatePurchaseOrder: (id: string, order: Partial<PurchaseOrder>) => void;
  deletePurchaseOrder: (id: string) => void;

  // 库存
  inventories: Inventory[];
  setInventories: (data: Inventory[]) => void;
  updateInventory: (id: string, inventory: Partial<Inventory>) => void;
  addInventory: (inventory: Inventory) => void;

  // 批次库存（FIFO）
  batchInventories: BatchInventory[];
  setBatchInventories: (data: BatchInventory[]) => void;
  addBatchInventory: (batch: BatchInventory) => void;
  updateBatchInventory: (id: string, data: Partial<BatchInventory>) => void;
  deleteBatchInventory: (id: string) => void;

  // 入库单
  inboundOrders: InboundOrder[];
  setInboundOrders: (data: InboundOrder[]) => void;
  addInboundOrder: (order: InboundOrder) => void;
  updateInboundOrder: (id: string, order: Partial<InboundOrder>) => void;
  deleteInboundOrder: (id: string) => void;

  // 入库申请单
  inboundApplications: InboundApplication[];
  setInboundApplications: (data: InboundApplication[]) => void;
  addInboundApplication: (app: InboundApplication) => void;
  updateInboundApplication: (id: string, data: Partial<InboundApplication>) => void;
  deleteInboundApplication: (id: string) => void;

  // 出库单
  outboundOrders: OutboundOrder[];
  setOutboundOrders: (data: OutboundOrder[]) => void;
  addOutboundOrder: (order: OutboundOrder) => void;
  updateOutboundOrder: (id: string, order: Partial<OutboundOrder>) => void;
  deleteOutboundOrder: (id: string) => void;

  // 调拨单
  transferOrders: TransferOrder[];
  setTransferOrders: (data: TransferOrder[]) => void;
  addTransferOrder: (order: TransferOrder) => void;
  updateTransferOrder: (id: string, order: Partial<TransferOrder>) => void;
  deleteTransferOrder: (id: string) => void;

  // 退库单
  returnOrders: ReturnOrder[];
  setReturnOrders: (data: ReturnOrder[]) => void;
  addReturnOrder: (order: ReturnOrder) => void;
  updateReturnOrder: (id: string, order: Partial<ReturnOrder>) => void;
  deleteReturnOrder: (id: string) => void;

  // 待归还记录
  pendingReturns: PendingReturn[];
  setPendingReturns: (data: PendingReturn[]) => void;
  updatePendingReturn: (id: string, data: Partial<PendingReturn>) => void;
  addPendingReturn: (data: PendingReturn) => void;
  deletePendingReturn: (id: string) => void;

  // 盘点单
  checkOrders: CheckOrder[];
  setCheckOrders: (data: CheckOrder[]) => void;
  addCheckOrder: (order: CheckOrder) => void;
  updateCheckOrder: (id: string, order: Partial<CheckOrder>) => void;
  deleteCheckOrder: (id: string) => void;

  // 资产设备档案
  assetEquipments: AssetEquipment[];
  setAssetEquipments: (data: AssetEquipment[]) => void;
  addAssetEquipment: (asset: AssetEquipment) => void;
  updateAssetEquipment: (id: string, data: Partial<AssetEquipment>) => void;
  deleteAssetEquipment: (id: string) => void;

  // 报废记录
  scrappedRecords: ScrappedRecord[];
  setScrappedRecords: (data: ScrappedRecord[]) => void;
  addScrappedRecord: (record: ScrappedRecord) => void;
  updateScrappedRecord: (id: string, data: Partial<ScrappedRecord>) => void;
  deleteScrappedRecord: (id: string) => void;

  // 报损记录
  damagedRecords: DamagedRecord[];
  setDamagedRecords: (data: DamagedRecord[]) => void;
  addDamagedRecord: (record: DamagedRecord) => void;
  updateDamagedRecord: (id: string, data: Partial<DamagedRecord>) => void;
  deleteDamagedRecord: (id: string) => void;

  // 库存流水记录
  stockTransactions: StockTransaction[];
  setStockTransactions: (data: StockTransaction[]) => void;
  addStockTransaction: (transaction: StockTransaction) => void;

  // 库存快照（历史快照功能）
  inventorySnapshots: InventorySnapshot[];
  addInventorySnapshot: (snapshot: InventorySnapshot) => void;
  deleteInventorySnapshot: (id: string) => void;

  // 库存校验和反确认辅助方法
  checkInventoryEnough: (warehouseId: string, productId: string, quantity: number) => boolean;
  canAllowNegativeInventory: (warehouseId: string) => boolean;
  getProductInventory: (warehouseId: string, productId: string) => number;
  reverseInboundOrder: (orderId: string) => { success: boolean; message: string };
  reverseOutboundOrder: (orderId: string) => { success: boolean; message: string };
  reverseScrappedRecord: (recordId: string) => { success: boolean; message: string };
  reverseDamagedRecord: (recordId: string) => { success: boolean; message: string };
  reverseStockTransfer: (transferId: string) => { success: boolean; message: string };

  // 仓库调拨单
  stockTransfers: StockTransfer[];
  setStockTransfers: (data: StockTransfer[]) => void;
  addStockTransfer: (transfer: StockTransfer) => void;
  updateStockTransfer: (id: string, data: Partial<StockTransfer>) => void;
  deleteStockTransfer: (id: string) => void;

  // 工单物资配置
  workOrderConfigs: WorkOrderProductConfig[];
  setWorkOrderConfigs: (data: WorkOrderProductConfig[]) => void;

  // ==================== 项目管理 ====================
  // 实施项目
  implementationProjects: Project[];
  setImplementationProjects: (data: Project[]) => void;
  addImplementationProject: (project: Project) => void;
  updateImplementationProject: (id: string, data: Partial<Project>) => void;
  deleteImplementationProject: (id: string) => void;

  // 服务项目
  serviceProjects: Project[];
  setServiceProjects: (data: Project[]) => void;
  addServiceProject: (project: Project) => void;
  updateServiceProject: (id: string, data: Partial<Project>) => void;
  deleteServiceProject: (id: string) => void;

  // ==================== 采购管理系统 ====================

  // 采购计划
  procurementPlans: ProcurementPlan[];
  setProcurementPlans: (data: ProcurementPlan[]) => void;
  addProcurementPlan: (plan: ProcurementPlan) => void;
  updateProcurementPlan: (id: string, data: Partial<ProcurementPlan>) => void;
  deleteProcurementPlan: (id: string) => void;

  // 审批流程配置
  approvalFlowConfigs: ApprovalFlowConfig[];
  setApprovalFlowConfigs: (data: ApprovalFlowConfig[]) => void;
  addApprovalFlowConfig: (config: ApprovalFlowConfig) => void;
  updateApprovalFlowConfig: (id: string, data: Partial<ApprovalFlowConfig>) => void;
  deleteApprovalFlowConfig: (id: string) => void;

  // 自由审批流程实例
  approvalFlowInstances: ApprovalFlowInstance[];
  setApprovalFlowInstances: (data: ApprovalFlowInstance[]) => void;
  addApprovalFlowInstance: (inst: ApprovalFlowInstance) => void;
  updateApprovalFlowInstance: (id: string, data: Partial<ApprovalFlowInstance>) => void;
  deleteApprovalFlowInstance: (id: string) => void;

  // 采购需求申请
  procurementDemands: ProcurementDemand[];
  setProcurementDemands: (data: ProcurementDemand[]) => void;
  addProcurementDemand: (demand: ProcurementDemand) => void;
  updateProcurementDemand: (id: string, data: Partial<ProcurementDemand>) => void;
  deleteProcurementDemand: (id: string) => void;

  // 合同台账
  contractLedgers: ContractLedger[];
  setContractLedgers: (data: ContractLedger[]) => void;
  addContractLedger: (ledger: ContractLedger) => void;
  updateContractLedger: (id: string, data: Partial<ContractLedger>) => void;
  deleteContractLedger: (id: string) => void;
  /** 招采类合同（contractNature='procurement'） */
  contractProcurementLedgers: ContractLedger[];
  /** 非招采类合同（contractNature='non_procurement'） */
  contractNonProcurementLedgers: ContractLedger[];

  // 🆕 代理商档案（代理合同的对方单位 + 付款申请收款账户来源）
  supplierAgents: SupplierAgent[];
  setSupplierAgents: (data: SupplierAgent[]) => void;
  addSupplierAgent: (agent: SupplierAgent) => void;
  updateSupplierAgent: (id: string, data: Partial<SupplierAgent>) => void;
  deleteSupplierAgent: (id: string) => void;

  // 🆕 付款账户基本户管理（我方出账账户档案，付款申请付款三要素默认带出基本户）
  paymentAccounts: IPaymentAccount[];
  addPaymentAccount: (acc: IPaymentAccount) => void;
  updatePaymentAccount: (id: string, data: Partial<IPaymentAccount>) => void;
  deletePaymentAccount: (id: string) => void;
  setPrimaryPaymentAccount: (id: string) => void;

  // 🆕 付款申请（按合同付款：自办展/合办展 + 代理合同）
  paymentRequests: PaymentRequest[];
  setPaymentRequests: (data: PaymentRequest[]) => void;
  addPaymentRequest: (req: PaymentRequest) => void;
  updatePaymentRequest: (id: string, data: Partial<PaymentRequest>) => void;
  deletePaymentRequest: (id: string) => void;

  // 🆕 费用报销付款申请（报销模板化明细，独立底座，不进合同付款申请表）
  expenseReimbursements: ExpenseReimbursement[];
  addExpenseReimbursement: (r: ExpenseReimbursement) => void;
  updateExpenseReimbursement: (id: string, data: Partial<ExpenseReimbursement>) => void;
  deleteExpenseReimbursement: (id: string) => void;

  // 🆕 非合同付款申请（招采履约评价合格 + 非招采收取履约保证金，独立底座）
  nonContractPayments: NonContractPayment[];
  addNonContractPayment: (r: NonContractPayment) => void;
  updateNonContractPayment: (id: string, data: Partial<NonContractPayment>) => void;
  deleteNonContractPayment: (id: string) => void;

  // 🆕 借款申请（员工备用金预借，JK 单号；还款/报销冲抵审批通过时核销 repaidAmount）
  loanRequests: ILoanRequest[];
  addLoanRequest: (r: ILoanRequest) => void;
  updateLoanRequest: (id: string, data: Partial<ILoanRequest>) => void;
  deleteLoanRequest: (id: string) => void;

  // 🆕 还款申请（核销借款，HK 单号；必须关联未还清借款单）
  repaymentRequests: IRepaymentRequest[];
  addRepaymentRequest: (r: IRepaymentRequest) => void;
  updateRepaymentRequest: (id: string, data: Partial<IRepaymentRequest>) => void;
  deleteRepaymentRequest: (id: string) => void;

  // 🆕 发票管理直传登记（不挂付款单的自有发票；与付款单【影像】汇入的发票在发票管理页合并展示）
  manualInvoices: IManualInvoice[];
  addManualInvoice: (r: IManualInvoice) => void;
  updateManualInvoice: (id: string, data: Partial<IManualInvoice>) => void;
  deleteManualInvoice: (id: string) => void;

  // 合同归档记录（跨台账/归档板块共享）
  contractArchives: ContractArchive[];
  addContractArchive: (archive: ContractArchive) => void;
  updateContractArchive: (id: string, data: Partial<ContractArchive>) => void;

  // 采购订单
  procurementOrders: ProcurementOrder[];
  setProcurementOrders: (data: ProcurementOrder[]) => void;
  addProcurementOrder: (order: ProcurementOrder) => void;
  updateProcurementOrder: (id: string, data: Partial<ProcurementOrder>) => void;
  deleteProcurementOrder: (id: string) => void;

  // 采购订单变更
  procurementOrderChanges: ProcurementOrderChange[];
  setProcurementOrderChanges: (data: ProcurementOrderChange[]) => void;
  addProcurementOrderChange: (change: ProcurementOrderChange) => void;
  updateProcurementOrderChange: (id: string, data: Partial<ProcurementOrderChange>) => void;

  // 验收记录
  procurementInspections: ProcurementInspection[];
  setProcurementInspections: (data: ProcurementInspection[]) => void;
  addProcurementInspection: (inspection: ProcurementInspection) => void;
  updateProcurementInspection: (id: string, data: Partial<ProcurementInspection>) => void;
  deleteProcurementInspection: (id: string) => void;

  // 竞价采购
  biddings: Bidding[];
  setBiddings: (data: Bidding[]) => void;
  addBidding: (bidding: Bidding) => void;
  updateBidding: (id: string, data: Partial<Bidding>) => void;
  deleteBidding: (id: string) => void;

  // 供应商报价单
  supplierQuotes: SupplierQuote[];
  setSupplierQuotes: (data: SupplierQuote[]) => void;
  addSupplierQuote: (quote: SupplierQuote) => void;
  updateSupplierQuote: (id: string, data: Partial<SupplierQuote>) => void;
  deleteSupplierQuote: (id: string) => void;

  // 网站信息报送登记表
  websiteInfos: WebsiteInfo[];
  setWebsiteInfos: (data: WebsiteInfo[]) => void;
  addWebsiteInfo: (info: WebsiteInfo) => void;
  updateWebsiteInfo: (id: string, data: Partial<WebsiteInfo>) => void;
  deleteWebsiteInfo: (id: string) => void;

  // 合同模板
  contractTemplates: ContractTemplate[];
  setContractTemplates: (data: ContractTemplate[]) => void;
  addContractTemplate: (template: ContractTemplate) => void;
  updateContractTemplate: (id: string, data: Partial<ContractTemplate>) => void;
  deleteContractTemplate: (id: string) => void;

  // 合同预警
  contractWarnings: ContractWarning[];
  setContractWarnings: (data: ContractWarning[]) => void;
  addContractWarning: (warning: ContractWarning) => void;
  updateContractWarning: (id: string, data: Partial<ContractWarning>) => void;
  markContractWarningRead: (id: string) => void;
  handleContractWarning: (id: string, handler: string) => void;

  // 合同采购订单
  contractPurchaseOrders: ContractPurchaseOrder[];
  setContractPurchaseOrders: (data: ContractPurchaseOrder[]) => void;
  addContractPurchaseOrder: (order: ContractPurchaseOrder) => void;
  updateContractPurchaseOrder: (id: string, data: Partial<ContractPurchaseOrder>) => void;
  deleteContractPurchaseOrder: (id: string) => void;
  // 采购订单变更
  contractPurchaseOrderChanges: ContractPurchaseOrderChangeRecord[];
  addContractPurchaseOrderChange: (change: ContractPurchaseOrderChangeRecord) => void;
  updateContractPurchaseOrderChange: (id: string, data: Partial<ContractPurchaseOrderChangeRecord>) => void;
  approveContractPurchaseOrderChange: (orderId: string, changeId: string, approver: string) => void;
  rejectContractPurchaseOrderChange: (orderId: string, changeId: string, approver: string) => void;

  // 展会冻结
  frozenExhibitions: FrozenExhibition[];
  freezeLogs: FreezeLog[];
  freezeExhibitions: (exhibitionNames: string[], operator: string, remark?: string) => void;
  unfreezeExhibitions: (exhibitionNames: string[], operator: string, remark?: string) => void;
  isExhibitionFrozen: (exhibitionName: string) => boolean;
  isWorkOrderFrozen: (workOrderId: string) => boolean;

  // 合同文本管理
  contractTexts: ContractText[];
  setContractTexts: (data: ContractText[]) => void;
  addContractText: (text: ContractText) => void;
  updateContractText: (id: string, data: Partial<ContractText>) => void;
  deleteContractText: (id: string) => void;
  contractTextVersions: ContractTextVersion[];
  addContractTextVersion: (version: ContractTextVersion) => void;
  getContractTextVersions: (textId: string) => ContractTextVersion[];
  addTextAnnotation: (textId: string, annotation: TextAnnotation) => void;
  updateTextAnnotation: (textId: string, annotationId: string, data: Partial<TextAnnotation>) => void;

  // 履约评估
  evaluationTemplates: EvaluationTemplate[];
  setEvaluationTemplates: (data: EvaluationTemplate[]) => void;
  addEvaluationTemplate: (template: EvaluationTemplate) => void;
  updateEvaluationTemplate: (id: string, data: Partial<EvaluationTemplate>) => void;
  deleteEvaluationTemplate: (id: string) => void;
  evaluationRecords: EvaluationRecord[];
  setEvaluationRecords: (data: EvaluationRecord[]) => void;
  addEvaluationRecord: (record: EvaluationRecord) => void;
  updateEvaluationRecord: (id: string, data: Partial<EvaluationRecord>) => void;
  deleteEvaluationRecord: (id: string) => void;
  // 合同提醒设置
  contractReminderSettings: ContractReminderSettings;
  setContractReminderSettings: (settings: Partial<ContractReminderSettings>) => void;
}

export const useStore = create<WarehouseState>()(
  persist<WarehouseState>(
    (set, get) => ({
  // 仓库
  warehouses: mockData.warehouses,
  setWarehouses: (data) => set({ warehouses: data }),
  addWarehouse: (warehouse) => set((state) => ({ warehouses: [...state.warehouses, warehouse] })),
  updateWarehouse: (id, warehouse) => set((state) => ({
    warehouses: state.warehouses.map((w) => w.id === id ? { ...w, ...warehouse } : w)
  })),
  deleteWarehouse: (id) => set((state) => ({
    warehouses: state.warehouses.filter((w) => w.id !== id)
  })),

  // 仓位
  positions: mockData.positions,
  setPositions: (data) => set({ positions: data }),
  addPosition: (position) => set((state) => ({ positions: [...state.positions, position] })),
  updatePosition: (id, position) => set((state) => ({
    positions: state.positions.map((p) => p.id === id ? { ...p, ...position } : p)
  })),
  deletePosition: (id) => set((state) => ({
    positions: state.positions.filter((p) => p.id !== id)
  })),

  // 货品分类
  categories: mockData.productCategories,
  setCategories: (data) => set({ categories: data }),
  addCategory: (category) => set((state) => ({ categories: [...state.categories, category] })),
  updateCategory: (id, category) => set((state) => ({
    categories: state.categories.map((c) => c.id === id ? { ...c, ...category } : c)
  })),
  deleteCategory: (id) => set((state) => ({
    categories: state.categories.filter((c) => c.id !== id)
  })),

  // 货品
  products: mockData.products,
  setProducts: (data) => set({ products: data }),
  addProduct: (product) => set((state) => ({ products: [...state.products, product] })),
  updateProduct: (id, product) => set((state) => ({
    products: state.products.map((p) => p.id === id ? { ...p, ...product } : p)
  })),
  deleteProduct: (id) => set((state) => ({
    products: state.products.filter((p) => p.id !== id)
  })),

  // 供应商
  suppliers: [...(mockData.suppliers || []), ...MOCK_SUPPLIERS, ...SUPPLEMENT_DEMO_DATA.suppliers],
  setSuppliers: (data) => set({ suppliers: data }),
  addSupplier: (supplier) => set((state) => ({ suppliers: [...state.suppliers, supplier] })),
  updateSupplier: (id, supplier) => set((state) => ({
    suppliers: state.suppliers.map((s) => s.id === id ? { ...s, ...supplier } : s)
  })),
  deleteSupplier: (id) => set((state) => ({
    suppliers: state.suppliers.filter((s) => s.id !== id)
  })),

  // 供应商账号
  supplierAccounts: mockData.supplierAccounts || [],
  setSupplierAccounts: (data) => set({ supplierAccounts: data }),
  addSupplierAccount: (acc) => set((state) => ({ supplierAccounts: [...state.supplierAccounts, acc] })),
  updateSupplierAccount: (id, data) => set((state) => ({
    supplierAccounts: state.supplierAccounts.map((a) => a.id === id ? { ...a, ...data } : a)
  })),
  deleteSupplierAccount: (id) => set((state) => ({
    supplierAccounts: state.supplierAccounts.filter((a) => a.id !== id)
  })),

  // 客户
  customers: mockData.customers,
  setCustomers: (data) => set({ customers: data }),
  addCustomer: (customer) => set((state) => ({ customers: [...state.customers, customer] })),
  updateCustomer: (id, customer) => set((state) => ({
    customers: state.customers.map((c) => c.id === id ? { ...c, ...customer } : c)
  })),
  deleteCustomer: (id) => set((state) => ({
    customers: state.customers.filter((c) => c.id !== id)
  })),

  // 员工
  employees: mockData.employees,
  setEmployees: (data) => set({ employees: data }),

  // 物资申请单
  productApplications: mockData.productApplications || [],
  setProductApplications: (data) => set({ productApplications: data }),
  addProductApplication: (application) => set((state) => ({ productApplications: [...state.productApplications, application] })),
  updateProductApplication: (id, application) => set((state) => ({
    productApplications: state.productApplications.map((a) => a.id === id ? { ...a, ...application } : a)
  })),
  deleteProductApplication: (id) => set((state) => ({
    productApplications: state.productApplications.filter((a) => a.id !== id)
  })),

  // ===== 非工程类-服务独立状态实现（B 方案） =====
  serviceCategories: mockData.serviceCategories || [],
  setServiceCategories: (data) => set({ serviceCategories: data }),
  addServiceCategory: (category) => set((state) => ({ serviceCategories: [...state.serviceCategories, category] })),
  updateServiceCategory: (id, category) => set((state) => ({
    serviceCategories: state.serviceCategories.map((c) => c.id === id ? { ...c, ...category } : c)
  })),
  deleteServiceCategory: (id) => set((state) => ({
    serviceCategories: state.serviceCategories.filter((c) => c.id !== id)
  })),

  services: mockData.services || [],
  setServices: (data) => set({ services: data }),
  addService: (service) => set((state) => ({ services: [...state.services, service] })),
  updateService: (id, service) => set((state) => ({
    services: state.services.map((s) => s.id === id ? { ...s, ...service } : s)
  })),
  deleteService: (id) => set((state) => ({
    services: state.services.filter((s) => s.id !== id)
  })),

  serviceApplications: mockData.serviceApplications || [],
  setServiceApplications: (data) => set({ serviceApplications: data }),
  addServiceApplication: (application) => set((state) => ({ serviceApplications: [...state.serviceApplications, application] })),
  updateServiceApplication: (id, application) => set((state) => ({
    serviceApplications: state.serviceApplications.map((a) => a.id === id ? { ...a, ...application } : a)
  })),
  deleteServiceApplication: (id) => set((state) => ({
    serviceApplications: state.serviceApplications.filter((a) => a.id !== id)
  })),

  // 采购合同
  contracts: mockData.contracts || [],
  setContracts: (data) => set({ contracts: data }),

  // 物料合同关联
  productContracts: mockData.productContracts || [],
  setProductContracts: (data) => set({ productContracts: data }),

  // 展会项目
  exhibitionProjects: mockData.exhibitionProjects || [],
  setExhibitionProjects: (data) => set({ exhibitionProjects: data }),

  // 采购单
  purchaseOrders: mockData.purchaseOrders || [],
  setPurchaseOrders: (data) => set({ purchaseOrders: data }),
  addPurchaseOrder: (order) => set((state) => ({ purchaseOrders: [...state.purchaseOrders, order] })),
  updatePurchaseOrder: (id, order) => set((state) => ({
    purchaseOrders: state.purchaseOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deletePurchaseOrder: (id) => set((state) => ({
    purchaseOrders: state.purchaseOrders.filter((o) => o.id !== id)
  })),

  // 库存
  inventories: mockData.inventories,
  setInventories: (data) => set({ inventories: data }),
  updateInventory: (id, inventory) => set((state) => ({
    inventories: state.inventories.map((i) => i.id === id ? { ...i, ...inventory } : i)
  })),
  addInventory: (inventory) => set((state) => ({ inventories: [...state.inventories, inventory] })),

  // 批次库存（FIFO）：基础 mock + 招采验收演示批次（MOCK + DEMO）
  batchInventories: [
    ...(mockData.batchInventories as BatchInventory[]),
    ...MOCK_PROCUREMENT_BATCH_INVENTORIES,
    ...INSPECTION_DEMO_BATCH_INVENTORIES,
  ],
  setBatchInventories: (data) => set({ batchInventories: data }),
  addBatchInventory: (batch) => set((state) => ({ batchInventories: [...state.batchInventories, batch] })),
  updateBatchInventory: (id, data) => set((state) => ({
    batchInventories: state.batchInventories.map((b) => b.id === id ? { ...b, ...data } : b)
  })),
  deleteBatchInventory: (id) => set((state) => ({
    batchInventories: state.batchInventories.filter((b) => b.id !== id)
  })),

  // 入库单：基础 mock + 招采链路演示入库单（MOCK + DEMO，均为 confirmed 全量入库）
  inboundOrders: [
    ...(mockData.inboundOrders || []),
    ...MOCK_PROCUREMENT_INBOUNDS,
    ...INSPECTION_DEMO_INBOUNDS,
  ],
  setInboundOrders: (data) => set({ inboundOrders: data }),
  addInboundOrder: (order) => set((state) => ({ inboundOrders: [...state.inboundOrders, order] })),
  updateInboundOrder: (id, order) => set((state) => ({
    inboundOrders: state.inboundOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deleteInboundOrder: (id) => set((state) => ({
    inboundOrders: state.inboundOrders.filter((o) => o.id !== id)
  })),

  // 入库申请单
  inboundApplications: mockData.inboundApplications || [],
  setInboundApplications: (data) => set({ inboundApplications: data }),
  addInboundApplication: (app) => set((state) => ({ inboundApplications: [...state.inboundApplications, app] })),
  updateInboundApplication: (id, data) => set((state) => ({
    inboundApplications: state.inboundApplications.map((a) => a.id === id ? { ...a, ...data } : a)
  })),
  deleteInboundApplication: (id) => set((state) => ({
    inboundApplications: state.inboundApplications.filter((a) => a.id !== id)
  })),

  // 出库单
  outboundOrders: mockData.outboundOrders,
  setOutboundOrders: (data) => set({ outboundOrders: data }),
  addOutboundOrder: (order) => set((state) => ({ outboundOrders: [...state.outboundOrders, order] })),
  updateOutboundOrder: (id, order) => set((state) => ({
    outboundOrders: state.outboundOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deleteOutboundOrder: (id) => set((state) => ({
    outboundOrders: state.outboundOrders.filter((o) => o.id !== id)
  })),

  // 调拨单
  transferOrders: mockData.transferOrders,
  setTransferOrders: (data) => set({ transferOrders: data }),
  addTransferOrder: (order) => set((state) => ({ transferOrders: [...state.transferOrders, order] })),
  updateTransferOrder: (id, order) => set((state) => ({
    transferOrders: state.transferOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deleteTransferOrder: (id) => set((state) => ({
    transferOrders: state.transferOrders.filter((o) => o.id !== id)
  })),

  // 退库单
  returnOrders: mockData.returnOrders,
  setReturnOrders: (data) => set({ returnOrders: data }),
  addReturnOrder: (order) => set((state) => ({ returnOrders: [...state.returnOrders, order] })),
  updateReturnOrder: (id, order) => set((state) => ({
    returnOrders: state.returnOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deleteReturnOrder: (id) => set((state) => ({
    returnOrders: state.returnOrders.filter((o) => o.id !== id)
  })),

  // 待归还记录
  pendingReturns: mockData.pendingReturns,
  setPendingReturns: (data) => set({ pendingReturns: data }),
  updatePendingReturn: (id, data) => set((state) => ({
    pendingReturns: state.pendingReturns.map((p) => p.id === id ? { ...p, ...data } : p)
  })),
  addPendingReturn: (data) => set((state) => ({ pendingReturns: [...state.pendingReturns, data] })),
  deletePendingReturn: (id) => set((state) => ({
    pendingReturns: state.pendingReturns.filter((p) => p.id !== id)
  })),

  // 盘点单
  checkOrders: mockData.checkOrders,
  setCheckOrders: (data) => set({ checkOrders: data }),
  addCheckOrder: (order) => set((state) => ({ checkOrders: [...state.checkOrders, order] })),
  updateCheckOrder: (id, order) => set((state) => ({
    checkOrders: state.checkOrders.map((o) => o.id === id ? { ...o, ...order } : o)
  })),
  deleteCheckOrder: (id) => set((state) => ({
    checkOrders: state.checkOrders.filter((o) => o.id !== id)
  })),

  // 资产设备档案
  assetEquipments: mockData.assetEquipments,
  setAssetEquipments: (data) => set({ assetEquipments: data }),
  addAssetEquipment: (asset) => set((state) => ({ assetEquipments: [...state.assetEquipments, asset] })),
  updateAssetEquipment: (id, data) => set((state) => ({
    assetEquipments: state.assetEquipments.map((a) => a.id === id ? { ...a, ...data } : a)
  })),
  deleteAssetEquipment: (id) => set((state) => ({
    assetEquipments: state.assetEquipments.filter((a) => a.id !== id)
  })),

  // 报废记录
  scrappedRecords: mockData.scrappedRecords,
  setScrappedRecords: (data) => set({ scrappedRecords: data }),
  addScrappedRecord: (record) => set((state) => ({ scrappedRecords: [...state.scrappedRecords, record] })),
  updateScrappedRecord: (id, data) => set((state) => ({
    scrappedRecords: state.scrappedRecords.map((r) => r.id === id ? { ...r, ...data } : r)
  })),
  deleteScrappedRecord: (id) => set((state) => ({
    scrappedRecords: state.scrappedRecords.filter((r) => r.id !== id)
  })),

  // 报损记录
  damagedRecords: mockData.damagedRecords,
  setDamagedRecords: (data) => set({ damagedRecords: data }),
  addDamagedRecord: (record) => set((state) => ({ damagedRecords: [...state.damagedRecords, record] })),
  updateDamagedRecord: (id, data) => set((state) => ({
    damagedRecords: state.damagedRecords.map((r) => r.id === id ? { ...r, ...data } : r)
  })),
  deleteDamagedRecord: (id) => set((state) => ({
    damagedRecords: state.damagedRecords.filter((r) => r.id !== id)
  })),

  // 库存流水记录：基础 mock + 招采验收入库流水（MOCK + DEMO）
  stockTransactions: [
    ...(mockData.stockTransactions as StockTransaction[]),
    ...MOCK_PROCUREMENT_STOCK_TXNS,
    ...INSPECTION_DEMO_STOCK_TXNS,
  ],
  setStockTransactions: (data) => set({ stockTransactions: data }),
  addStockTransaction: (transaction) => set((state) => ({ stockTransactions: [transaction, ...state.stockTransactions] })),

  // 库存快照（历史快照功能）
  inventorySnapshots: [],
  addInventorySnapshot: (snapshot) => set((state) => ({ inventorySnapshots: [snapshot, ...state.inventorySnapshots] })),
  deleteInventorySnapshot: (id) => set((state) => ({ inventorySnapshots: state.inventorySnapshots.filter((s) => s.id !== id) })),

  // 库存校验和反确认辅助方法
  checkInventoryEnough: (warehouseId, productId, quantity) => {
    const state = useStore.getState();
    const warehouse = state.warehouses.find(w => w.id === warehouseId);
    if (warehouse?.allowNegativeInventory) return true;
    const inventory = state.inventories.find(i => i.warehouseId === warehouseId && i.productId === productId);
    return (inventory?.quantity || 0) >= quantity;
  },
  canAllowNegativeInventory: (warehouseId) => {
    const state = useStore.getState();
    const warehouse = state.warehouses.find(w => w.id === warehouseId);
    return warehouse?.allowNegativeInventory || false;
  },
  getProductInventory: (warehouseId, productId) => {
    const state = useStore.getState();
    const inventory = state.inventories.find(i => i.warehouseId === warehouseId && i.productId === productId);
    return inventory?.quantity || 0;
  },
  reverseInboundOrder: (orderId) => {
    const state = useStore.getState();
    const order = state.inboundOrders.find(o => o.id === orderId);
    if (!order) return { success: false, message: '入库单不存在' };
    if (!['submitted', 'confirmed'].includes(order.status)) return { success: false, message: '只有已提交或已确认的单据才能反确认' };

    if (order.status === 'confirmed') {
      for (const detail of order.details) {
        const batchInventoriesForProduct = state.batchInventories.filter(
          b => b.warehouseId === order.warehouseId && b.productId === detail.productId && b.quantity > 0
        );
        const totalQuantity = batchInventoriesForProduct.reduce((sum, b) => sum + b.quantity, 0);
        
        const warehouse = state.warehouses.find(w => w.id === order.warehouseId);
        if (!warehouse?.allowNegativeInventory && (totalQuantity - detail.quantity) < 0) {
          return { success: false, message: `反确认后物资 ${detail.productName} 库存不足（当前库存: ${totalQuantity}, 需要扣减: ${detail.quantity}）` };
        }
      }

      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const transactionNo = 'TX' + now.replace(/-/g, '').replace(/:/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 8).toUpperCase();

      const newTransactions: StockTransaction[] = [];
      for (const detail of order.details) {
        const originalTransactions = state.stockTransactions.filter(t => 
          t.sourceOrderId === orderId && t.productId === detail.productId && t.transactionType === 'inbound'
        );
        const originalId = originalTransactions[0]?.id;

        newTransactions.push({
          id: 'RT' + Date.now() + Math.random().toString(36).slice(2, 7),
          transactionNo,
          transactionTime: now,
          transactionType: 'reversal',
          productId: detail.productId,
          productCode: detail.productCode,
          productName: detail.productName,
          warehouseId: order.warehouseId,
          warehouseName: order.warehouseName,
          positionId: '',
          positionName: '',
          quantity: -detail.quantity,
          sourceOrderId: orderId,
          sourceOrderNo: order.orderNo,
          sourceType: order.type === 'purchase' ? '采购入库冲销' : order.type === 'production' ? '自制入库冲销' : '退库冲销',
          batchNo: (detail as any).batchNo || '',
          operator: state.currentUser.name,
          remark: `反确认入库单 ${order.orderNo}`,
          reverseTransactionId: originalId,
        });
      }

      let remainingDetails = [...order.details];
      const updatedBatchInventories = state.batchInventories.map(batch => {
        if (batch.warehouseId !== order.warehouseId) return batch;
        const detailIndex = remainingDetails.findIndex(
          d => d.productId === batch.productId && d.quantity > 0
        );
        if (detailIndex === -1) return batch;
        
        const detail = remainingDetails[detailIndex];
        if (batch.quantity >= detail.quantity) {
          remainingDetails[detailIndex] = { ...detail, quantity: 0 };
          return { ...batch, quantity: batch.quantity - detail.quantity };
        } else {
          remainingDetails[detailIndex] = { ...detail, quantity: detail.quantity - batch.quantity };
          return { ...batch, quantity: 0 };
        }
      }).filter(b => b.quantity > 0);

      set({
        inboundOrders: state.inboundOrders.map(o => o.id === orderId ? { ...o, status: 'pending' as const, confirmTime: undefined, confirmer: undefined } : o),
        batchInventories: updatedBatchInventories,
        stockTransactions: [...newTransactions, ...state.stockTransactions],
      });
    } else {
      set({
        inboundOrders: state.inboundOrders.map(o => o.id === orderId ? { ...o, status: 'pending' as const } : o),
      });
    }

    return { success: true, message: '反确认成功' };
  },
  reverseOutboundOrder: (orderId) => {
    const state = useStore.getState();
    const order = state.outboundOrders.find(o => o.id === orderId);
    if (!order) return { success: false, message: '出库单不存在' };
    if (!['submitted', 'confirmed'].includes(order.status)) return { success: false, message: '只有已提交或已确认的单据才能反确认' };

    if (order.status === 'confirmed') {
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const transactionNo = 'TX' + now.replace(/-/g, '').replace(/:/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 8).toUpperCase();

      const newTransactions: StockTransaction[] = [];
      for (const detail of order.details) {
        const originalTransactions = state.stockTransactions.filter(t => 
          t.sourceOrderId === orderId && t.productId === detail.productId && t.transactionType === 'outbound'
        );
        const originalId = originalTransactions[0]?.id;

        newTransactions.push({
          id: 'RT' + Date.now() + Math.random().toString(36).slice(2, 7),
          transactionNo,
          transactionTime: now,
          transactionType: 'reversal',
          productId: detail.productId,
          productCode: detail.productCode,
          productName: detail.productName,
          warehouseId: order.warehouseId,
          warehouseName: order.warehouseName || '',
          positionId: '',
          positionName: '',
          quantity: detail.quantity,
          sourceOrderId: orderId,
          sourceOrderNo: order.orderNo,
          sourceType: order.type === 'lowvalue' ? '领用出库冲销' : '工单出库冲销',
          batchNo: (detail as any).batchNo || '',
          operator: state.currentUser.name,
          remark: `反确认出库单 ${order.orderNo}`,
          reverseTransactionId: originalId,
        });
      }

      set({
        outboundOrders: state.outboundOrders.map(o => o.id === orderId ? { ...o, status: 'pending' as const } : o),
        inventories: state.inventories.map(i => {
          const detail = order.details.find(d => d.productId === i.productId && order.warehouseId === i.warehouseId);
          if (detail) return { ...i, quantity: i.quantity + detail.quantity };
          return i;
        }),
        stockTransactions: [...newTransactions, ...state.stockTransactions],
      });
    } else {
      set({
        outboundOrders: state.outboundOrders.map(o => o.id === orderId ? { ...o, status: 'pending' as const } : o),
      });
    }

    return { success: true, message: '反确认成功' };
  },
  reverseScrappedRecord: (recordId) => {
    const state = useStore.getState();
    const record = state.scrappedRecords.find(r => r.id === recordId);
    if (!record) return { success: false, message: '报废记录不存在' };
    if (!['submitted', 'confirmed'].includes(record.status)) return { success: false, message: '只有已提交或已确认的报废记录才能反确认' };

    if (record.status === 'confirmed') {
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const transactionNo = 'TX' + now.replace(/-/g, '').replace(/:/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 8).toUpperCase();
      const details = (record as any).details || [];

      const newTransactions: StockTransaction[] = [];
      for (const d of details) {
        const originalTransactions = state.stockTransactions.filter(t => 
          t.sourceOrderId === recordId && t.productId === d.productId && t.transactionType === 'outbound'
        );
        const originalId = originalTransactions[0]?.id;

        newTransactions.push({
          id: 'RT' + Date.now() + Math.random().toString(36).slice(2, 7),
          transactionNo,
          transactionTime: now,
          transactionType: 'reversal',
          productId: d.productId,
          productCode: d.productCode,
          productName: d.productName,
          warehouseId: record.warehouseId,
          warehouseName: record.warehouseName,
          positionId: '',
          positionName: '',
          quantity: d.quantity,
          sourceOrderId: recordId,
          sourceOrderNo: record.recordNo,
          sourceType: '报废出库冲销',
          batchNo: '',
          operator: state.currentUser.name,
          remark: `反确认报废单 ${record.recordNo}`,
          reverseTransactionId: originalId,
        });
      }

      set({
        scrappedRecords: state.scrappedRecords.map(r => r.id === recordId ? { ...r, status: 'pending' as const } : r),
        inventories: state.inventories.map(i => {
          const d = details.find((detail: any) => detail.productId === i.productId && record.warehouseId === i.warehouseId);
          if (d) return { ...i, quantity: i.quantity + d.quantity };
          return i;
        }),
        stockTransactions: [...newTransactions, ...state.stockTransactions],
      });
    } else {
      set({
        scrappedRecords: state.scrappedRecords.map(r => r.id === recordId ? { ...r, status: 'pending' as const } : r),
      });
    }

    return { success: true, message: '反确认成功' };
  },
  reverseDamagedRecord: (recordId) => {
    const state = useStore.getState();
    const record = state.damagedRecords.find(r => r.id === recordId);
    if (!record) return { success: false, message: '报损记录不存在' };
    if (!['submitted', 'confirmed'].includes(record.status)) return { success: false, message: '只有已提交或已确认的报损记录才能反确认' };

    if (record.status === 'confirmed') {
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const transactionNo = 'TX' + now.replace(/-/g, '').replace(/:/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 8).toUpperCase();
      const details = (record as any).details || [];

      const newTransactions: StockTransaction[] = [];
      for (const d of details) {
        const originalTransactions = state.stockTransactions.filter(t => 
          t.sourceOrderId === recordId && t.productId === d.productId && t.transactionType === 'outbound'
        );
        const originalId = originalTransactions[0]?.id;

        newTransactions.push({
          id: 'RT' + Date.now() + Math.random().toString(36).slice(2, 7),
          transactionNo,
          transactionTime: now,
          transactionType: 'reversal',
          productId: d.productId,
          productCode: d.productCode,
          productName: d.productName,
          warehouseId: record.warehouseId,
          warehouseName: record.warehouseName,
          positionId: '',
          positionName: '',
          quantity: d.quantity,
          sourceOrderId: recordId,
          sourceOrderNo: record.recordNo,
          sourceType: '报损出库冲销',
          batchNo: '',
          operator: state.currentUser.name,
          remark: `反确认报损单 ${record.recordNo}`,
          reverseTransactionId: originalId,
        });
      }

      set({
        damagedRecords: state.damagedRecords.map(r => r.id === recordId ? { ...r, status: 'pending' as const } : r),
        inventories: state.inventories.map(i => {
          const d = details.find((detail: any) => detail.productId === i.productId && record.warehouseId === i.warehouseId);
          if (d) return { ...i, quantity: i.quantity + d.quantity };
          return i;
        }),
        stockTransactions: [...newTransactions, ...state.stockTransactions],
      });
    } else {
      set({
        damagedRecords: state.damagedRecords.map(r => r.id === recordId ? { ...r, status: 'pending' as const } : r),
      });
    }

    return { success: true, message: '反确认成功' };
  },
  reverseStockTransfer: (transferId) => {
    const state = useStore.getState();
    const transfer = state.stockTransfers.find(t => t.id === transferId);
    if (!transfer) return { success: false, message: '调拨单不存在' };
    if (transfer.status === 'pending') return { success: false, message: '待提交状态的调拨单无需反确认' };

    if (transfer.status === 'completed') {
      const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const transactionNo = 'TX' + now.replace(/-/g, '').replace(/:/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 8).toUpperCase();

      const newTransactions: StockTransaction[] = [];
      for (const detail of transfer.details) {
        newTransactions.push({
          id: 'RT' + Date.now() + Math.random().toString(36).slice(2, 7),
          transactionNo,
          transactionTime: now,
          transactionType: 'reversal',
          productId: detail.productId,
          productCode: detail.productCode,
          productName: detail.productName,
          warehouseId: transfer.sourceWarehouseId,
          warehouseName: transfer.sourceWarehouseName,
          positionId: '',
          positionName: '',
          quantity: detail.quantity,
          sourceOrderId: transferId,
          sourceOrderNo: transfer.transferNo,
          sourceType: '调拨冲销',
          batchNo: '',
          operator: state.currentUser.name,
          remark: `反确认调拨单 ${transfer.transferNo}`,
        });
      }

      const targetWarehouse = state.warehouses.find(w => w.id === transfer.targetWarehouseId);
      
      for (const detail of transfer.details) {
        if (!targetWarehouse?.allowNegativeInventory) {
          const targetInv = state.inventories.find(i => i.warehouseId === transfer.targetWarehouseId && i.productId === detail.productId);
          if (targetInv && (targetInv.quantity - detail.quantity) < 0) {
            return { success: false, message: `反确认后目标仓库物资 ${detail.productName} 库存不足` };
          }
        }
      }

      set({
        stockTransfers: state.stockTransfers.map(t => t.id === transferId ? { ...t, status: 'pending' as const } : t),
        inventories: state.inventories.map(i => {
          const detail = transfer.details.find(d => d.productId === i.productId);
          if (!detail) return i;
          if (i.warehouseId === transfer.sourceWarehouseId) {
            return { ...i, quantity: i.quantity + detail.quantity };
          }
          if (i.warehouseId === transfer.targetWarehouseId) {
            return { ...i, quantity: i.quantity - detail.quantity };
          }
          return i;
        }),
        stockTransactions: [...newTransactions, ...state.stockTransactions],
      });
    } else {
      set({
        stockTransfers: state.stockTransfers.map(t => t.id === transferId ? { ...t, status: 'pending' as const } : t),
      });
    }

    return { success: true, message: '反确认成功' };
  },

  // 仓库调拨单
  stockTransfers: mockData.stockTransfers || [],
  setStockTransfers: (data) => set({ stockTransfers: data }),
  addStockTransfer: (transfer) => set((state) => ({ stockTransfers: [...state.stockTransfers, transfer] })),
  updateStockTransfer: (id, data) => set((state) => ({
    stockTransfers: state.stockTransfers.map((t) => t.id === id ? { ...t, ...data } : t)
  })),
  deleteStockTransfer: (id) => set((state) => ({
    stockTransfers: state.stockTransfers.filter((t) => t.id !== id)
  })),

  // 工单物资配置
  workOrderConfigs: mockData.workOrderConfigs || [],
  setWorkOrderConfigs: (data) => set({ workOrderConfigs: data }),

  // ==================== 项目管理 ====================
  // 实施项目
  implementationProjects: mockData.implementationProjects || [],
  setImplementationProjects: (data) => set({ implementationProjects: data }),
  addImplementationProject: (project) => set((state) => ({ implementationProjects: [...state.implementationProjects, project] })),
  updateImplementationProject: (id, data) => set((state) => ({
    implementationProjects: state.implementationProjects.map((p) => p.id === id ? { ...p, ...data } : p)
  })),
  deleteImplementationProject: (id) => set((state) => ({
    implementationProjects: state.implementationProjects.filter((p) => p.id !== id)
  })),

  // 服务项目
  serviceProjects: mockData.serviceProjects || [],
  setServiceProjects: (data) => set({ serviceProjects: data }),
  addServiceProject: (project) => set((state) => ({ serviceProjects: [...state.serviceProjects, project] })),
  updateServiceProject: (id, data) => set((state) => ({
    serviceProjects: state.serviceProjects.map((p) => p.id === id ? { ...p, ...data } : p)
  })),
  deleteServiceProject: (id) => set((state) => ({
    serviceProjects: state.serviceProjects.filter((p) => p.id !== id)
  })),

  // ==================== 采购管理系统 ====================

  // 供应商考核评估
  supplierAssessments: mockData.supplierAssessments || [],
  setSupplierAssessments: (data) => set({ supplierAssessments: data }),
  addSupplierAssessment: (assessment) => set((state) => ({ supplierAssessments: [...state.supplierAssessments, assessment] })),
  updateSupplierAssessment: (id, data) => set((state) => ({
    supplierAssessments: state.supplierAssessments.map((a) => a.id === id ? { ...a, ...data } : a)
  })),
  deleteSupplierAssessment: (id) => set((state) => ({
    supplierAssessments: state.supplierAssessments.filter((a) => a.id !== id)
  })),

  // 供应商资质证书
  supplierQualifications: [],
  setSupplierQualifications: (data) => set({ supplierQualifications: data }),
  addSupplierQualification: (q) => set((state) => ({ supplierQualifications: [...state.supplierQualifications, q] })),
  updateSupplierQualification: (id, data) => set((state) => ({
    supplierQualifications: state.supplierQualifications.map((q) => q.id === id ? { ...q, ...data } : q)
  })),
  deleteSupplierQualification: (id) => set((state) => ({
    supplierQualifications: state.supplierQualifications.filter((q) => q.id !== id)
  })),

  // 供应商变更申请
  supplierChangeRequests: [],
  setSupplierChangeRequests: (data) => set({ supplierChangeRequests: data }),
  addSupplierChangeRequest: (req) => set((state) => ({ supplierChangeRequests: [...state.supplierChangeRequests, req] })),
  updateSupplierChangeRequest: (id, data) => set((state) => ({
    supplierChangeRequests: state.supplierChangeRequests.map((r) => r.id === id ? { ...r, ...data } : r)
  })),

  // 采购计划
  procurementPlans: [...(mockData.procurementPlans || []), ...SUPPLEMENT_DEMO_DATA.plans],
  setProcurementPlans: (data) => set({ procurementPlans: data }),
  addProcurementPlan: (plan) => set((state) => ({ procurementPlans: [...state.procurementPlans, plan] })),
  updateProcurementPlan: (id, data) => set((state) => ({
    procurementPlans: state.procurementPlans.map((p) => p.id === id ? { ...p, ...data } : p)
  })),
  deleteProcurementPlan: (id) => set((state) => ({
    procurementPlans: state.procurementPlans.filter((p) => p.id !== id)
  })),

  // 审批流程配置
  approvalFlowConfigs: mockData.approvalFlowConfigs || [],
  setApprovalFlowConfigs: (data) => set({ approvalFlowConfigs: data }),
  addApprovalFlowConfig: (config) => set((state) => ({ approvalFlowConfigs: [...state.approvalFlowConfigs, config] })),
  updateApprovalFlowConfig: (id, data) => set((state) => ({
    approvalFlowConfigs: state.approvalFlowConfigs.map((c) => c.id === id ? { ...c, ...data } : c)
  })),
  deleteApprovalFlowConfig: (id) => set((state) => ({
    approvalFlowConfigs: state.approvalFlowConfigs.filter((c) => c.id !== id)
  })),

  // 自由审批流程实例
  approvalFlowInstances: mockData.approvalFlowInstances || [],
  setApprovalFlowInstances: (data) => set({ approvalFlowInstances: data }),
  addApprovalFlowInstance: (inst) => set((state) => ({ approvalFlowInstances: [...state.approvalFlowInstances, inst] })),
  updateApprovalFlowInstance: (id, data) => set((state) => ({
    approvalFlowInstances: state.approvalFlowInstances.map((i) => i.id === id ? { ...i, ...data } : i)
  })),
  deleteApprovalFlowInstance: (id) => set((state) => ({
    approvalFlowInstances: state.approvalFlowInstances.filter((i) => i.id !== id)
  })),

  // 采购需求申请
  procurementDemands: [...(mockData.procurementDemands || []), ...MOCK_PROCUREMENT_DEMANDS, ...INSPECTION_DEMO_DEMANDS, ...SUPPLEMENT_DEMO_DATA.demands],
  setProcurementDemands: (data) => set({ procurementDemands: data }),
  addProcurementDemand: (demand) => set((state) => ({ procurementDemands: [...state.procurementDemands, demand] })),
  updateProcurementDemand: (id, data) => set((state) => ({
    procurementDemands: state.procurementDemands.map((d) => d.id === id ? { ...d, ...data } : d)
  })),
  deleteProcurementDemand: (id) => set((state) => ({
    procurementDemands: state.procurementDemands.filter((d) => d.id !== id)
  })),

  // 合同台账
  contractLedgers: [...(mockData.contractLedgers || []), ...MOCK_CONTRACT_LEDGERS, ...INSPECTION_DEMO_CONTRACTS, ...SUPPLEMENT_DEMO_DATA.contractLedgers, ...MOCK_AGENT_CONTRACTS],
  contractArchives: [...SUPPLEMENT_DEMO_DATA.contractArchives], // 合同归档记录（含 v11 补充演示单，用户提交的归档单继续追加）
  setContractLedgers: (data) => set({ contractLedgers: data }),
  addContractLedger: (ledger) => set((state) => ({
    contractLedgers: [
      ...state.contractLedgers,
      // 新建合同时如果状态已是 approved/active，自动注入考核绑定
      autoInjectBindings(ledger.status === 'approved' || ledger.status === 'active' ? ledger : ledger),
    ],
  })),
  /**
   * 更新合同台账。
   * 额外逻辑：当合同状态从非 approved/active 变成 approved/active 时，
   * 根据三个门控字段（履约评价/考核管理/年度评价）自动向 contractEvaluations 注入考核绑定。
   */
  updateContractLedger: (id, data) => set((state) => {
    const oldLedger = state.contractLedgers.find((l) => l.id === id);
    const newLedger = oldLedger ? { ...oldLedger, ...data } : ({ ...data, id } as ContractLedger);
    const approvedStatuses: ContractStatus[] = ['approved', 'active'];
    const oldStatus = oldLedger?.status;
    const newStatus = (data.status ?? oldLedger?.status) as ContractStatus | undefined;
    const justApproved =
      newStatus && approvedStatuses.includes(newStatus) && !approvedStatuses.includes(oldStatus!);

    const finalLedger = justApproved ? autoInjectBindings(newLedger) : newLedger;

    return {
      contractLedgers: state.contractLedgers.map((l) => (l.id === id ? (finalLedger as ContractLedger) : l)),
    };
  }),
  deleteContractLedger: (id) => set((state) => ({
    contractLedgers: state.contractLedgers.filter((l) => l.id !== id)
  })),

  // 🆕 代理商档案
  supplierAgents: MOCK_SUPPLIER_AGENTS,
  setSupplierAgents: (data) => set({ supplierAgents: data }),
  addSupplierAgent: (agent) => set((state) => ({
    supplierAgents: [...state.supplierAgents, agent],
  })),
  updateSupplierAgent: (id, data) => set((state) => ({
    supplierAgents: state.supplierAgents.map((a) => (a.id === id ? { ...a, ...data } : a)),
  })),
  deleteSupplierAgent: (id) => set((state) => ({
    supplierAgents: state.supplierAgents.filter((a) => a.id !== id),
  })),

  // 🆕 付款账户基本户管理（setPrimary 保证 isPrimary 全局唯一）
  paymentAccounts: MOCK_PAYMENT_ACCOUNTS,
  addPaymentAccount: (acc) => set((state) => ({
    paymentAccounts: [...state.paymentAccounts, acc],
  })),
  updatePaymentAccount: (id, data) => set((state) => ({
    paymentAccounts: state.paymentAccounts.map((a) => (a.id === id ? { ...a, ...data } : a)),
  })),
  deletePaymentAccount: (id) => set((state) => ({
    paymentAccounts: state.paymentAccounts.filter((a) => a.id !== id),
  })),
  setPrimaryPaymentAccount: (id) => set((state) => ({
    paymentAccounts: state.paymentAccounts.map((a) => ({ ...a, isPrimary: a.id === id })),
  })),

  // 🆕 付款申请
  paymentRequests: MOCK_PAYMENT_REQUESTS,

  // 🆕 费用报销付款申请
  expenseReimbursements: MOCK_EXPENSE_REIMBURSEMENTS,

  // 🆕 非合同付款申请
  nonContractPayments: MOCK_NON_CONTRACT_PAYMENTS,

  // 🆕 借款申请 / 还款申请
  loanRequests: MOCK_LOAN_REQUESTS,
  repaymentRequests: MOCK_REPAYMENT_REQUESTS,

  // 🆕 发票管理直传登记
  manualInvoices: MOCK_MANUAL_INVOICES,

  setPaymentRequests: (data) => set({ paymentRequests: data }),
  addPaymentRequest: (req) => set((state) => ({
    paymentRequests: [...state.paymentRequests, req],
  })),
  updatePaymentRequest: (id, data) => set((state) => ({
    paymentRequests: state.paymentRequests.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deletePaymentRequest: (id) => set((state) => ({
    paymentRequests: state.paymentRequests.filter((r) => r.id !== id),
  })),

  // 🆕 费用报销付款申请
  addExpenseReimbursement: (r) => set((state) => ({
    expenseReimbursements: [...state.expenseReimbursements, r],
  })),
  updateExpenseReimbursement: (id, data) => set((state) => ({
    expenseReimbursements: state.expenseReimbursements.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deleteExpenseReimbursement: (id) => set((state) => ({
    expenseReimbursements: state.expenseReimbursements.filter((r) => r.id !== id),
  })),

  // 🆕 非合同付款申请
  addNonContractPayment: (r) => set((state) => ({
    nonContractPayments: [...state.nonContractPayments, r],
  })),
  updateNonContractPayment: (id, data) => set((state) => ({
    nonContractPayments: state.nonContractPayments.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deleteNonContractPayment: (id) => set((state) => ({
    nonContractPayments: state.nonContractPayments.filter((r) => r.id !== id),
  })),

  // 🆕 借款申请
  addLoanRequest: (r) => set((state) => ({
    loanRequests: [...state.loanRequests, r],
  })),
  updateLoanRequest: (id, data) => set((state) => ({
    loanRequests: state.loanRequests.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deleteLoanRequest: (id) => set((state) => ({
    loanRequests: state.loanRequests.filter((r) => r.id !== id),
  })),

  // 🆕 还款申请
  addRepaymentRequest: (r) => set((state) => ({
    repaymentRequests: [...state.repaymentRequests, r],
  })),
  updateRepaymentRequest: (id, data) => set((state) => ({
    repaymentRequests: state.repaymentRequests.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deleteRepaymentRequest: (id) => set((state) => ({
    repaymentRequests: state.repaymentRequests.filter((r) => r.id !== id),
  })),

  // 🆕 发票管理直传登记
  addManualInvoice: (r) => set((state) => ({
    manualInvoices: [...state.manualInvoices, r],
  })),
  updateManualInvoice: (id, data) => set((state) => ({
    manualInvoices: state.manualInvoices.map((r) => (r.id === id ? { ...r, ...data } : r)),
  })),
  deleteManualInvoice: (id) => set((state) => ({
    manualInvoices: state.manualInvoices.filter((r) => r.id !== id),
  })),
  // contractNature 过滤快捷方法（每次调用从 state.contractLedgers 实时 filter）
  // 注意：必须用 creator 注入的 get()，不能引用 useStore.getState()——persist 默认 merge 在
  // store 创建完成前会展开当前 state（触发该 getter），此时 useStore 仍处于 TDZ，会导致
  // 初始水合抛 ReferenceError、持久化状态整包无法恢复。
  get contractProcurementLedgers() {
    // persist 对同步 storage 的水合同步发生在 store 创建期间，此时 get() 尚为 undefined；
    // 展开当前 state 会触发该 getter，此时以 this（初始 state 对象）兜底，避免水合中断。
    // 注意：TS accessor 不允许声明 this 参数（TS2784），用断言取得 this 类型。
    const self = this as unknown as WarehouseState | undefined;
    return (get() ?? (self as WarehouseState)).contractLedgers.filter((l) => l.contractNature === 'procurement');
  },
  get contractNonProcurementLedgers() {
    const self = this as unknown as WarehouseState | undefined;
    return (get() ?? (self as WarehouseState)).contractLedgers.filter((l) => l.contractNature === 'non_procurement');
  },

  // 合同归档 actions
  addContractArchive: (archive) => set((state) => ({
    contractArchives: [...state.contractArchives, archive],
  })),
  updateContractArchive: (id, data) => set((state) => ({
    contractArchives: state.contractArchives.map((a) => (a.id === id ? { ...a, ...data } : a)),
  })),

  // 采购订单
  procurementOrders: [...(mockData.procurementOrders || []), ...MOCK_PROCUREMENT_ORDERS, ...INSPECTION_DEMO_ORDERS],
  setProcurementOrders: (data) => set({ procurementOrders: data }),
  addProcurementOrder: (order) => set((state) => ({ procurementOrders: [...state.procurementOrders, order] })),
  updateProcurementOrder: (id, data) => set((state) => ({
    procurementOrders: state.procurementOrders.map((o) => o.id === id ? { ...o, ...data } : o)
  })),
  deleteProcurementOrder: (id) => set((state) => ({
    procurementOrders: state.procurementOrders.filter((o) => o.id !== id)
  })),

  // 采购订单变更
  procurementOrderChanges: [] as any[],
  setProcurementOrderChanges: (data) => set({ procurementOrderChanges: data }),
  addProcurementOrderChange: (change) => set((state) => ({ procurementOrderChanges: [...state.procurementOrderChanges, change] })),
  updateProcurementOrderChange: (id, data) => set((state) => ({
    procurementOrderChanges: state.procurementOrderChanges.map((c) => c.id === id ? { ...c, ...data } : c)
  })),

  // 验收记录
  procurementInspections: [...(mockData.procurementInspections || []), ...MOCK_PROCUREMENT_INSPECTIONS, ...SUPPLEMENT_DEMO_DATA.inspections],
  setProcurementInspections: (data) => set({ procurementInspections: data }),
  addProcurementInspection: (inspection) => set((state) => ({ procurementInspections: [...state.procurementInspections, inspection] })),
  updateProcurementInspection: (id, data) => set((state) => ({
    procurementInspections: state.procurementInspections.map((i) => i.id === id ? { ...i, ...data } : i)
  })),
  deleteProcurementInspection: (id) => set((state) => ({
    procurementInspections: state.procurementInspections.filter((i) => i.id !== id)
  })),

  // 竞价采购
  biddings: [...MOCK_BIDDINGS, ...SUPPLEMENT_DEMO_DATA.biddings],
  setBiddings: (data) => set({ biddings: data }),
  addBidding: (bidding) => set((state) => ({ biddings: [...state.biddings, bidding] })),
  updateBidding: (id, data) => set((state) => ({
    biddings: state.biddings.map((b) => b.id === id ? { ...b, ...data } : b)
  })),
  deleteBidding: (id) => set((state) => ({
    biddings: state.biddings.filter((b) => b.id !== id)
  })),

  // 供应商报价单
  supplierQuotes: [...MOCK_SUPPLIER_QUOTES, ...SUPPLEMENT_DEMO_DATA.supplierQuotes],
  setSupplierQuotes: (data) => set({ supplierQuotes: data }),
  addSupplierQuote: (quote) => set((state) => ({ supplierQuotes: [...state.supplierQuotes, quote] })),
  updateSupplierQuote: (id, data) => set((state) => ({
    supplierQuotes: state.supplierQuotes.map((q) => q.id === id ? { ...q, ...data } : q)
  })),
  deleteSupplierQuote: (id) => set((state) => ({
    supplierQuotes: state.supplierQuotes.filter((q) => q.id !== id)
  })),

  // 网站信息报送登记表
  websiteInfos: [],
  setWebsiteInfos: (data) => set({ websiteInfos: data }),
  addWebsiteInfo: (info) => set((state) => ({ websiteInfos: [...state.websiteInfos, info] })),
  updateWebsiteInfo: (id, data) => set((state) => ({
    websiteInfos: state.websiteInfos.map((w) => w.id === id ? { ...w, ...data } : w)
  })),
  deleteWebsiteInfo: (id) => set((state) => ({
    websiteInfos: state.websiteInfos.filter((w) => w.id !== id)
  })),

  // 合同模板（预置 2 条示例数据）
  contractTemplates: [
    ...SUPPLEMENT_DEMO_DATA.contractTemplates,
    {
      id: 'CTPL-MOCK-001',
      name: '展览服务合同示范文本 v1',
      category: 'exhibition_service',
      content: '',
      structure: [],
      version: 1,
      isDefault: true,
      createTime: '2026-08-15 09:30:00',
      creator: '系统管理员',
      updateTime: '2026-08-15 09:30:00',
      updater: '系统管理员',
      remark: '适用于展会策划、执行类服务合同',
      versions: [
        {
          id: 'V-MOCK-001-1',
          templateId: 'CTPL-MOCK-001',
          version: 1,
          content: '',
          createTime: '2026-08-15 09:30:00',
          creator: '系统管理员',
          changeLog: '初始版本',
        },
      ],
      annotations: [],
      dataSourceMappings: [],
      // 无 templateFile → 列表显示"📎 上传"空态
    },
    {
      id: 'CTPL-MOCK-002',
      name: '工程类货物采购合同示范文本 v1',
      category: 'procurement',
      content: '',
      structure: [],
      version: 1,
      isDefault: false,
      createTime: '2026-08-18 14:20:00',
      creator: '张三',
      updateTime: '2026-09-10 16:00:00',
      updater: '李四',
      remark: '适用于工程类-货物采购合同模板',
      versions: [
        {
          id: 'V-MOCK-002-1',
          templateId: 'CTPL-MOCK-002',
          version: 1,
          content: '',
          createTime: '2026-08-18 14:20:00',
          creator: '张三',
          changeLog: '初始版本',
        },
        {
          id: 'V-MOCK-002-2',
          templateId: 'CTPL-MOCK-002',
          version: 2,
          content: '',
          createTime: '2026-09-10 16:00:00',
          creator: '李四',
          changeLog: '补充货物验收条款',
        },
      ],
      annotations: [],
      dataSourceMappings: [],
      // 带 mock templateFile → 列表显示下载/删除按钮
      templateFile: {
        id: 'TF-MOCK-002',
        fileName: '工程类货物采购合同示范文本.docx',
        filePath: '#mock-file', // mock 占位，实际无真实文件
        fileSize: 245760, // 约 240KB
        fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        uploadTime: '2026-09-10 16:00:00',
      },
    },
  ],
  setContractTemplates: (data) => set({ contractTemplates: data }),
  addContractTemplate: (template) => set((state) => ({ contractTemplates: [...state.contractTemplates, template] })),
  updateContractTemplate: (id, data) => set((state) => ({
    contractTemplates: state.contractTemplates.map((t) => t.id === id ? { ...t, ...data } : t)
  })),
  deleteContractTemplate: (id) => set((state) => ({
    contractTemplates: state.contractTemplates.filter((t) => t.id !== id)
  })),

  // 合同预警
  contractWarnings: [],
  setContractWarnings: (data) => set({ contractWarnings: data }),
  addContractWarning: (warning) => set((state) => ({ contractWarnings: [...state.contractWarnings, warning] })),
  updateContractWarning: (id, data) => set((state) => ({
    contractWarnings: state.contractWarnings.map((w) => w.id === id ? { ...w, ...data } : w)
  })),
  markContractWarningRead: (id) => set((state) => ({
    contractWarnings: state.contractWarnings.map((w) => w.id === id ? { ...w, isRead: true } : w)
  })),
  handleContractWarning: (id, handler) => set((state) => ({
    contractWarnings: state.contractWarnings.map((w) => w.id === id ? { ...w, isHandled: true, handler, handleTime: new Date().toISOString().replace('T', ' ').slice(0, 19) } : w)
  })),

  // 合同采购订单
  contractPurchaseOrders: [...(mockData.contractPurchaseOrders || []), ...MOCK_CONTRACT_PURCHASE_ORDERS, ...SUPPLEMENT_DEMO_DATA.contractPurchaseOrders],
  setContractPurchaseOrders: (data) => set({ contractPurchaseOrders: data }),
  addContractPurchaseOrder: (order) => set((state) => ({ contractPurchaseOrders: [...state.contractPurchaseOrders, order] })),
  updateContractPurchaseOrder: (id, data) => set((state) => ({
    contractPurchaseOrders: state.contractPurchaseOrders.map((o) => o.id === id ? { ...o, ...data } : o)
  })),
  deleteContractPurchaseOrder: (id) => set((state) => ({
    contractPurchaseOrders: state.contractPurchaseOrders.filter((o) => o.id !== id)
  })),
  // 采购订单变更
  contractPurchaseOrderChanges: [],
  addContractPurchaseOrderChange: (change) => set((state) => ({ contractPurchaseOrderChanges: [...state.contractPurchaseOrderChanges, change] })),
  updateContractPurchaseOrderChange: (id, data) => set((state) => ({
    contractPurchaseOrderChanges: state.contractPurchaseOrderChanges.map((c) => c.id === id ? { ...c, ...data } : c)
  })),
  // 审批通过变更：更新变更记录状态，并更新订单明细
  approveContractPurchaseOrderChange: (orderId, changeId, approver) => set((state) => {
    const change = state.contractPurchaseOrderChanges.find(c => c.id === changeId);
    if (!change) return state;
    const approveTime = new Date().toISOString().replace('T', ' ').slice(0, 19);
    return {
      contractPurchaseOrderChanges: state.contractPurchaseOrderChanges.map(c =>
        c.id === changeId ? { ...c, status: 'approved', approveTime, approver } : c
      ),
      contractPurchaseOrders: state.contractPurchaseOrders.map(o =>
        o.id === orderId ? { ...o, details: change.afterDetails, changeHistory: [...(o.changeHistory || []), { ...change, status: 'approved', approveTime, approver }] } : o
      )
    };
  }),
  // 驳回变更：只更新变更记录状态
  rejectContractPurchaseOrderChange: (orderId, changeId, approver) => set((state) => {
    const approveTime = new Date().toISOString().replace('T', ' ').slice(0, 19);
    return {
      contractPurchaseOrderChanges: state.contractPurchaseOrderChanges.map(c =>
        c.id === changeId ? { ...c, status: 'rejected', approveTime, approver } : c
      )
    };
  }),

  // 展会冻结
  frozenExhibitions: [],
  freezeLogs: [],
  freezeExhibitions: (exhibitionNames, operator, remark) => set((state) => {
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const newFrozen = exhibitionNames.map((name, idx) => ({
      id: `FE${Date.now()}${idx}`,
      exhibitionName: name,
      operator,
      operateTime: now,
      remark,
    }));
    const log: FreezeLog = {
      id: `FL${Date.now()}`,
      exhibitionNames,
      operateType: 'freeze',
      operator,
      operateTime: now,
      remark,
    };
    const existingNames = new Set(state.frozenExhibitions.map(f => f.exhibitionName));
    const toAdd = newFrozen.filter(f => !existingNames.has(f.exhibitionName));
    return {
      frozenExhibitions: [...state.frozenExhibitions, ...toAdd],
      freezeLogs: [log, ...state.freezeLogs],
    };
  }),
  unfreezeExhibitions: (exhibitionNames, operator, remark) => set((state) => {
    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const unfrozen = state.frozenExhibitions.filter(f => exhibitionNames.includes(f.exhibitionName));
    const log: FreezeLog = {
      id: `FL${Date.now()}`,
      exhibitionNames,
      operateType: 'unfreeze',
      operator,
      operateTime: now,
      remark,
    };
    return {
      frozenExhibitions: state.frozenExhibitions.filter(f => !exhibitionNames.includes(f.exhibitionName)),
      freezeLogs: [log, ...state.freezeLogs],
    };
  }),
  isExhibitionFrozen: (exhibitionName) => {
    const state = useStore.getState();
    return state.frozenExhibitions.some(f => f.exhibitionName === exhibitionName);
  },
  isWorkOrderFrozen: (workOrderId) => {
    const state = useStore.getState();
    const config = state.workOrderConfigs.find(c => c.workOrderId === workOrderId);
    if (!config) return false;
    return state.frozenExhibitions.some(f => f.exhibitionName === config.exhibitionName);
  },

  // 当前登录账号（默认取第一个员工）
  currentUser: { id: 'EMP001', name: '管理员', role: '系统管理员', department: '综合管理部' },
  setCurrentUser: (user) => set({ currentUser: user }),

  // 合同文本管理
  contractTexts: [],
  setContractTexts: (data) => set({ contractTexts: data }),
  addContractText: (text) => set((state) => ({ contractTexts: [...state.contractTexts, text] })),
  updateContractText: (id, data) => set((state) => ({
    contractTexts: state.contractTexts.map((t) => t.id === id ? { ...t, ...data } : t)
  })),
  deleteContractText: (id) => set((state) => ({
    contractTexts: state.contractTexts.filter((t) => t.id !== id)
  })),
  contractTextVersions: [],
  addContractTextVersion: (version) => set((state) => ({ contractTextVersions: [...state.contractTextVersions, version] })),
  getContractTextVersions: (textId) => {
    const state = useStore.getState();
    return state.contractTextVersions.filter((v) => v.textId === textId).sort((a, b) => b.version - a.version);
  },
  addTextAnnotation: (textId, annotation) => set((state) => ({
    contractTexts: state.contractTexts.map((t) =>
      t.id === textId ? { ...t, annotations: [...t.annotations, annotation] } : t
    )
  })),
  updateTextAnnotation: (textId, annotationId, data) => set((state) => ({
    contractTexts: state.contractTexts.map((t) =>
      t.id === textId ? {
        ...t,
        annotations: t.annotations.map((a) => a.id === annotationId ? { ...a, ...data } : a)
      } : t
    )
  })),

  // 履约评估
  evaluationTemplates: [...(mockData.evaluationTemplates || []), ...SUPPLEMENT_DEMO_DATA.evaluationTemplates],
  setEvaluationTemplates: (data) => set({ evaluationTemplates: data }),
  addEvaluationTemplate: (template) => set((state) => ({ evaluationTemplates: [...state.evaluationTemplates, template] })),
  updateEvaluationTemplate: (id, data) => set((state) => ({
    evaluationTemplates: state.evaluationTemplates.map((t) => t.id === id ? { ...t, ...data } : t)
  })),
  deleteEvaluationTemplate: (id) => set((state) => ({
    evaluationTemplates: state.evaluationTemplates.filter((t) => t.id !== id)
  })),
  evaluationRecords: [...(mockData.evaluationRecords || []), ...SUPPLEMENT_DEMO_DATA.evaluationRecords],
  setEvaluationRecords: (data) => set({ evaluationRecords: data }),
  addEvaluationRecord: (record) => set((state) => ({ evaluationRecords: [...state.evaluationRecords, record] })),
  updateEvaluationRecord: (id, data) => set((state) => ({
    evaluationRecords: state.evaluationRecords.map((r) => r.id === id ? { ...r, ...data } : r)
  })),
  deleteEvaluationRecord: (id) => set((state) => ({
    evaluationRecords: state.evaluationRecords.filter((r) => r.id !== id)
  })),
  // 合同提醒设置
  contractReminderSettings: DEFAULT_CONTRACT_REMINDER_SETTINGS,
  setContractReminderSettings: (settings) => set((state) => ({
    contractReminderSettings: {
      ...state.contractReminderSettings,
      ...settings,
      eval: {
        ...state.contractReminderSettings.eval,
        ...(settings.eval || {}),
      },
    },
  })),
    }),
    {
      name: 'wms-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => {
        const keep: any = {};
        for (const [k, v] of Object.entries(state)) {
          if (Array.isArray(v) || (v && typeof v === 'object')) {
            keep[k] = v;
          }
        }
        return keep;
      },
      onRehydrateStorage: () => (state) => {
        console.log('[Zustand] store restored from localStorage:', state ? 'ok' : 'empty');
      },
      version: 47,
      migrate: (persistedState: any, version: number) => {
        if (version < 47) {
          // v46→v47：🆕 招采计划管理双部门填报改造（需求 #23）——计划演示单按 id 排重替换：
          // PL-DEMO2-01 改 dept_pending（月度绿列已填待综合部确认）/02..03 补月度模板绿色列 /
          // 04 报备制补确认记录与白色列 /05 年度按新分工（准备/采购阶段留空）/
          // 06 新增月度草稿完整绿色列示例；不覆盖用户自建计划。
          if (Array.isArray(persistedState.procurementPlans)) {
            const list = persistedState.procurementPlans as any[];
            for (const demo of SUPPLEMENT_DEMO_DATA.plans) {
              const i = list.findIndex((p) => p && p.id === demo.id);
              if (i >= 0) list[i] = JSON.parse(JSON.stringify(demo));
              else list.push(JSON.parse(JSON.stringify(demo)));
            }
          } else {
            persistedState.procurementPlans = JSON.parse(JSON.stringify(SUPPLEMENT_DEMO_DATA.plans));
          }
        }
        if (version < 46) {
          // v45→v46：🆕 发票管理直传登记上线——直传演示发票全量注入（模块首版）：
          // MI-01/02 广告策划费专票 PDF+XML 成对（发票号码 25301100005555666677，价税合计 5000/税额 283.02，不挂付款单）
          persistedState.manualInvoices = JSON.parse(JSON.stringify(MOCK_MANUAL_INVOICES));
        }
        if (version < 45) {
          // v44→v45：🆕 借款申请/还款申请模块上线（JK/HK 单号）——借款/还款演示单全量注入（模块首版无用户数据），
          // 报销冲抵演示单 BX-20261212-006 按 id 排重替换；核销构成：
          // JK-20261201-001 借款 8000 = HK-20261208-001 还款 3000 + BX-20261212-006 报销冲抵 2000 → 剩余 3000
          persistedState.loanRequests = JSON.parse(JSON.stringify(MOCK_LOAN_REQUESTS));
          persistedState.repaymentRequests = JSON.parse(JSON.stringify(MOCK_REPAYMENT_REQUESTS));
          if (Array.isArray(persistedState.expenseReimbursements)) {
            const list = persistedState.expenseReimbursements as any[];
            const demo = MOCK_EXPENSE_REIMBURSEMENTS.find((r) => r.id === 'ER-20261212-006');
            if (demo) {
              const i = list.findIndex((r) => r && r.id === demo.id);
              if (i >= 0) list[i] = JSON.parse(JSON.stringify(demo)); else list.push(JSON.parse(JSON.stringify(demo)));
            }
          }
        }
        if (version < 44) {
          // v43→v44：🆕 非合同付款申请选合同条件化（仅退还合同履约保证金需选合同）+ 付款类发票登记——
          // 注入 2 条无合同演示单（押金退款 NHT-20261209-005 / 付款类保洁费带发票 NHT-20261211-006，按 id 幂等）；
          // 合同四字段可选化对旧数据零影响（旧单全部挂合同），无需字段迁移
          if (Array.isArray(persistedState.nonContractPayments)) {
            const list = persistedState.nonContractPayments as any[];
            [MOCK_NON_CONTRACT_PAYMENTS.find((r) => r.id === 'NCP-20261209-005'), MOCK_NON_CONTRACT_PAYMENTS.find((r) => r.id === 'NCP-20261211-006')]
              .forEach((demo) => {
                if (demo && !list.some((r) => r && r.id === demo.id)) list.push(JSON.parse(JSON.stringify(demo)));
              });
          }
        }
        if (version < 43) {
          // v42→v43：🆕 财务付款填写口径调整——付款申请「支出部门 expenseDepartment」改名「经办部门 handlingDepartment」
          //（经办部门/经办人从所选合同带出可改）；「费用类型 expenseType」废止删除，旧单字段清理，禁止新旧混杂
          if (Array.isArray(persistedState.paymentRequests)) {
            persistedState.paymentRequests = (persistedState.paymentRequests as any[]).map((r: any) => {
              if (!r || typeof r !== 'object') return r;
              const next = { ...r };
              if (next.expenseDepartment && !next.handlingDepartment) next.handlingDepartment = next.expenseDepartment;
              delete next.expenseDepartment;
              delete next.expenseType;
              return next;
            });
          }
        }
        if (version < 42) {
          // v41→v42：🆕 付款账户基本户管理上线——演示账户按 id 排重替换 mock 最新版
          //（基本户 PAYACC-001 三要素与付款申请演示单付款侧勾稽一致：长沙国际会展中心管理有限公司 / 工行会展支行 / 1901002109200000001）
          persistedState.paymentAccounts = [
            ...((persistedState.paymentAccounts as any[]) || []).filter(
              (a: any) => !MOCK_PAYMENT_ACCOUNTS.some((m) => m.id === a.id),
            ),
            ...MOCK_PAYMENT_ACCOUNTS,
          ];
        }
        if (version < 41) {
          // v40→v41：🆕 需求新签合同超期预警上线——注入签约超期演示需求 DEMO2-DEM-17
          //（needContract='yes' 立项通过 2026-11-08，超 30 天阈值仍未签合同 → 预警中心触发「签约超期」；按 id 幂等合并，用户自建数据不受影响）
          const DEM17_ID = 'DEMO2-DEM-17';
          const dem17 = SUPPLEMENT_DEMO_DATA.demands.filter((d) => d.id === DEM17_ID);
          if (dem17.length > 0 && Array.isArray(persistedState.procurementDemands)) {
            persistedState.procurementDemands = [
              ...persistedState.procurementDemands.filter((d: any) => d?.id !== DEM17_ID),
              ...dem17,
            ];
          }
        }
        if (version < 40) {
          // v39→v40：🗑️ 下线自办展付款申请菜单页面——
          // ① paymentRequests 删除自办展/合办展代理分成付款演示单（PR-112801~803，无 paymentKind 旧形态）；
          // ② 同时清理 paymentKind='non_contract' 旧双轨单据（PaymentRequestPage 内嵌旧版非合同付款弹窗产物，
          //    已被 12-12 独立「非合同付款申请」页 nonContractPayments 底座取代）；
          // ③ 合同付款申请（contract_general）单据不受影响；支出台账已支付口径实时聚合自动归零
          persistedState.paymentRequests = ((persistedState.paymentRequests as any[]) || []).filter(
            (r: any) => !['PR-112801', 'PR-112802', 'PR-112803'].includes(r.id) && r.paymentKind !== 'non_contract',
          );
        }
        if (version < 39) {
          // v38→v39：🆕 付款申请发票登记（合同付款/自办展付款，价税分离）——
          // ① 发票字段为可选新字段，旧单据无需迁移（未登记发票信息保持空展示「-」）；
          // ② 付款演示单（PR 系列 15 条）按 id 排重替换为 mock 最新版（含发票登记字段）
          const PR_DEMO_IDS_V39 = ['PR-112801', 'PR-112802', 'PR-112803', 'PR-CG-101', 'PR-CG-102', 'PR-CG-103', 'PR-CG-104', 'PR-CG-105', 'PR-CG-106', 'PR-CG-107', 'PR-CG-108', 'PR-CG-109', 'PR-CG-110', 'PR-CG-111', 'PR-CG-112'];
          const newPrV39 = MOCK_PAYMENT_REQUESTS.filter((r) => PR_DEMO_IDS_V39.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r: any) => !newPrV39.some((m) => m.id === r.id),
            ),
            ...newPrV39,
          ];
        }
        if (version < 38) {
          // v37→v38：🆕 收付款账户对公三要素改造（户名/开户行/银行账号）——
          // ① 演示合同按 id 合并 payeeAccountName（对方收款户名，默认=对方单位名），只补字段不覆盖用户改动；
          // ② 旧付款单字段迁移：bankName/bankAccountNo/receiptBankAccount → 收款三要素，payBankAccount → 付款三要素，旧字段删除防新旧混杂；
          // ③ 旧非合同付款单 bankAccountOut/bankAccountIn → 付款/收款三要素；
          // ④ 付款/非合同付款演示单按 id 排重替换为 mock 最新版（含对公三要素）
          const payeePatchMap = new Map<string, Partial<ContractLedger>>();
          [
            ...MOCK_CONTRACT_LEDGERS,
            ...MOCK_AGENT_CONTRACTS,
            ...SUPPLEMENT_DEMO_DATA.contractLedgers,
          ].forEach((c) => {
            if (c.payeeAccountName) payeePatchMap.set(c.id, { payeeAccountName: c.payeeAccountName });
          });
          if (payeePatchMap.size > 0) {
            persistedState.contractLedgers = ((persistedState.contractLedgers as any[]) || []).map((c: any) => {
              const patch = payeePatchMap.get(c.id);
              return patch ? { ...c, ...patch } : c;
            });
          }
          const OUR_COMPANY = '长沙国际会展中心管理有限公司';
          // 付款申请旧单据：单字段 → 对公三要素（收款户名兜底=对方单位名；我方付款户名兜底=公司名）
          persistedState.paymentRequests = ((persistedState.paymentRequests as any[]) || []).map((r: any) => {
            const hasOld = r.bankName || r.bankAccountNo || r.receiptBankAccount || r.payBankAccount;
            if (!hasOld) return r;
            const next = { ...r };
            next.receiptBankName = next.receiptBankName || next.bankName || '';
            next.receiptBankAccountNo = next.receiptBankAccountNo || next.receiptBankAccount || next.bankAccountNo || '';
            next.receiptAccountName = next.receiptAccountName || next.counterpartyName || '';
            next.payBankAccountNo = next.payBankAccountNo || next.payBankAccount || '';
            next.payAccountName = next.payAccountName || OUR_COMPANY;
            delete next.bankName;
            delete next.bankAccountNo;
            delete next.receiptBankAccount;
            delete next.payBankAccount;
            return next;
          });
          // 非合同付款旧单据：bankAccountOut/bankAccountIn → 付款/收款三要素
          persistedState.nonContractPayments = ((persistedState.nonContractPayments as any[]) || []).map((r: any) => {
            const hasOld = r.bankAccountOut || r.bankAccountIn;
            if (!hasOld) return r;
            const next = { ...r };
            next.payBankAccountNo = next.payBankAccountNo || next.bankAccountOut || '';
            next.payAccountName = next.payAccountName || OUR_COMPANY;
            next.receiptBankAccountNo = next.receiptBankAccountNo || next.bankAccountIn || '';
            next.receiptAccountName = next.receiptAccountName || next.counterpartyName || '';
            delete next.bankAccountOut;
            delete next.bankAccountIn;
            return next;
          });
          // 付款/非合同付款演示单按 id 排重替换为 mock 最新版（补齐对公三要素）
          const PR_DEMO_IDS_V38 = ['PR-112801', 'PR-112802', 'PR-112803', 'PR-CG-101', 'PR-CG-102', 'PR-CG-103', 'PR-CG-104', 'PR-CG-105', 'PR-CG-106', 'PR-CG-107', 'PR-CG-108', 'PR-CG-109', 'PR-CG-110', 'PR-CG-111', 'PR-CG-112'];
          const newPrV38 = MOCK_PAYMENT_REQUESTS.filter((r) => PR_DEMO_IDS_V38.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r: any) => !newPrV38.some((m) => m.id === r.id),
            ),
            ...newPrV38,
          ];
          const NCP_DEMO_IDS_V38 = ['NCP-20261210-001', 'NCP-20261208-002', 'NCP-20261207-003', 'NCP-20261206-004'];
          const newNcpV38 = MOCK_NON_CONTRACT_PAYMENTS.filter((r) => NCP_DEMO_IDS_V38.includes(r.id));
          persistedState.nonContractPayments = [
            ...((persistedState.nonContractPayments as any[]) || []).filter(
              (r: any) => !newNcpV38.some((m) => m.id === r.id),
            ),
            ...newNcpV38,
          ];
        }
        if (version < 37) {
          // v36→v37：🆕 所属项目字段贯穿（合同→付款申请）——
          // ① 演示合同按 id 合并 projectName（招采取关联需求项目 / 非招采·自办展手填），只补字段不覆盖用户改动；
          // ② 三类付款演示单（PR 系列 15 条 / NHT 4 条 / BX 5 条）按 id 排重替换为 mock 最新版，保证付款单 projectName 与合同一致
          const projectPatchMap = new Map<string, Partial<ContractLedger>>();
          [
            ...MOCK_CONTRACT_LEDGERS,
            ...MOCK_AGENT_CONTRACTS,
            ...SUPPLEMENT_DEMO_DATA.contractLedgers,
          ].forEach((c) => {
            if (c.projectName) projectPatchMap.set(c.id, { projectName: c.projectName });
          });
          if (projectPatchMap.size > 0) {
            persistedState.contractLedgers = ((persistedState.contractLedgers as any[]) || []).map((c: any) => {
              const patch = projectPatchMap.get(c.id);
              return patch ? { ...c, ...patch } : c;
            });
          }
          const PR_DEMO_IDS_V37 = ['PR-112801', 'PR-112802', 'PR-112803', 'PR-CG-101', 'PR-CG-102', 'PR-CG-103', 'PR-CG-104', 'PR-CG-105', 'PR-CG-106', 'PR-CG-107', 'PR-CG-108', 'PR-CG-109', 'PR-CG-110', 'PR-CG-111', 'PR-CG-112'];
          const newPrV37 = MOCK_PAYMENT_REQUESTS.filter((r) => PR_DEMO_IDS_V37.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r) => !newPrV37.some((m) => m.id === r.id),
            ),
            ...newPrV37,
          ];
          const NCP_DEMO_IDS_V37 = ['NCP-20261210-001', 'NCP-20261208-002', 'NCP-20261207-003', 'NCP-20261206-004'];
          const newNcpV37 = MOCK_NON_CONTRACT_PAYMENTS.filter((r) => NCP_DEMO_IDS_V37.includes(r.id));
          persistedState.nonContractPayments = [
            ...((persistedState.nonContractPayments as any[]) || []).filter(
              (r) => !newNcpV37.some((m) => m.id === r.id),
            ),
            ...newNcpV37,
          ];
          const ER_DEMO_IDS_V37 = ['ER-20261210-001', 'ER-20261207-002', 'ER-20261205-003', 'ER-20261203-004', 'ER-20261128-005'];
          const newErV37 = MOCK_EXPENSE_REIMBURSEMENTS.filter((r) => ER_DEMO_IDS_V37.includes(r.id));
          persistedState.expenseReimbursements = [
            ...((persistedState.expenseReimbursements as any[]) || []).filter(
              (r) => !newErV37.some((m) => m.id === r.id),
            ),
            ...newErV37,
          ];
        }
        if (version < 36) {
          // v35→v36：🆕 合同付款申请改造（金额直填+敞口校验+对方收款信息）——
          // ① 演示合同按 id 合并新增字段（isOpenAmount 敞口标记 / payeeBankName+payeeBankAccountNo 对方收款信息），只补字段不覆盖用户改动；
          // ② PR-CG-101~112 演示单按 id 排重替换为 mock 最新版（删除旧比例字段、补充收款账号、累计金额按 approved 口径重算），避免新旧两套字段混杂
          const contractPatchMap = new Map<string, Partial<ContractLedger>>();
          [
            ...MOCK_CONTRACT_LEDGERS,
            ...MOCK_AGENT_CONTRACTS,
            ...SUPPLEMENT_DEMO_DATA.contractLedgers,
          ].forEach((c) => {
            if (c.isOpenAmount || c.payeeBankName || c.payeeBankAccountNo) {
              contractPatchMap.set(c.id, {
                isOpenAmount: c.isOpenAmount,
                payeeBankName: c.payeeBankName,
                payeeBankAccountNo: c.payeeBankAccountNo,
              });
            }
          });
          if (contractPatchMap.size > 0) {
            persistedState.contractLedgers = ((persistedState.contractLedgers as any[]) || []).map((c: any) => {
              const patch = contractPatchMap.get(c.id);
              return patch ? { ...c, ...patch } : c;
            });
          }
          const CG_DEMO_IDS_V36 = ['PR-CG-101', 'PR-CG-102', 'PR-CG-103', 'PR-CG-104', 'PR-CG-105', 'PR-CG-106', 'PR-CG-107', 'PR-CG-108', 'PR-CG-109', 'PR-CG-110', 'PR-CG-111', 'PR-CG-112'];
          const newCgRequestsV36 = MOCK_PAYMENT_REQUESTS.filter((r) => CG_DEMO_IDS_V36.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r) => !newCgRequestsV36.some((m) => m.id === r.id),
            ),
            ...newCgRequestsV36,
          ];
        }
        if (version < 35) {
          // v34→v35：🆕 非合同付款申请模块 —— 注入 4 条 NHT 演示单 + 1 份非招采「收取履约保证金」演示合同（HT-DEMO2-19），老缓存按 id 排重拼接
          const NCP_DEMO_IDS = ['NCP-20261210-001', 'NCP-20261208-002', 'NCP-20261207-003', 'NCP-20261206-004'];
          const newNcps = MOCK_NON_CONTRACT_PAYMENTS.filter((r) => NCP_DEMO_IDS.includes(r.id));
          persistedState.nonContractPayments = [
            ...((persistedState.nonContractPayments as any[]) || []).filter(
              (r) => !newNcps.some((m) => m.id === r.id),
            ),
            ...newNcps,
          ];
          const newBondContracts = SUPPLEMENT_DEMO_DATA.contractLedgers.filter((c) => c.id === 'HT-DEMO2-19');
          persistedState.contractLedgers = [
            ...((persistedState.contractLedgers as any[]) || []).filter(
              (c) => !newBondContracts.some((m) => m.id === c.id),
            ),
            ...newBondContracts,
          ];
        }
        if (version < 34) {
          // v33→v34：🆕 费用报销付款申请模块 —— 注入 5 条报销演示单（覆盖差旅/业务招待/办公/后勤 × 草稿/审批中/已通过/已驳回），老缓存排重拼接
          const ER_DEMO_IDS = ['ER-20261210-001', 'ER-20261207-002', 'ER-20261205-003', 'ER-20261203-004', 'ER-20261128-005'];
          const newErs = MOCK_EXPENSE_REIMBURSEMENTS.filter((r) => ER_DEMO_IDS.includes(r.id));
          persistedState.expenseReimbursements = [
            ...((persistedState.expenseReimbursements as any[]) || []).filter(
              (r) => !newErs.some((m) => m.id === r.id),
            ),
            ...newErs,
          ];
        }
        if (version < 33) {
          // v32→v33：合同付款申请演示数据扩充 —— 新增 8 条 contract_general 演示单（PR-CG-105~112，覆盖招采/非招采、待审批/已通过/已驳回/草稿四态），老缓存按 id 排重拼接
          const CG_DEMO_IDS_V33 = ['PR-CG-105', 'PR-CG-106', 'PR-CG-107', 'PR-CG-108', 'PR-CG-109', 'PR-CG-110', 'PR-CG-111', 'PR-CG-112'];
          const newCgRequestsV33 = MOCK_PAYMENT_REQUESTS.filter((r) => CG_DEMO_IDS_V33.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r) => !newCgRequestsV33.some((m) => m.id === r.id),
            ),
            ...newCgRequestsV33,
          ];
        }
        if (version < 32) {
          // v31→v32：🆕 合同付款申请（招采/非招采支出类执行中合同按比例付款）——注入 contract_general 演示单（挂 HT-DEMO2-10/11/17/18），老缓存按 id 排重拼接
          const CG_DEMO_IDS = ['PR-CG-101', 'PR-CG-102', 'PR-CG-103', 'PR-CG-104'];
          const newCgRequests = MOCK_PAYMENT_REQUESTS.filter((r) => CG_DEMO_IDS.includes(r.id));
          persistedState.paymentRequests = [
            ...((persistedState.paymentRequests as any[]) || []).filter(
              (r) => !newCgRequests.some((m) => m.id === r.id),
            ),
            ...newCgRequests,
          ];
        }
        if (version < 31) {
          // v30→v31：非合同付款演示数据补齐 —— 注入勾选履约评价的 2 份合同（质保金/履约保证金）+ 已审批通过的合约履约评估记录；
          // 同时把旧缓存里的 ER-DEMO2-CP1（pending 旧版）以 mock 最新版（approved）排重覆盖，保证老用户 HT-DEMO2-10 也可选
          const PERF_CONTRACT_IDS = ['HT-DEMO2-17', 'HT-DEMO2-18'];
          const PERF_RECORD_IDS = ['ER-DEMO2-CP1', 'ER-DEMO2-CP2', 'ER-DEMO2-CP3'];
          const newPerfContracts = SUPPLEMENT_DEMO_DATA.contractLedgers.filter((c) => PERF_CONTRACT_IDS.includes(c.id));
          persistedState.contractLedgers = [
            ...((persistedState.contractLedgers as any[]) || []).filter(
              (c) => !newPerfContracts.some((m) => m.id === c.id),
            ),
            ...newPerfContracts,
          ];
          const newPerfRecords = SUPPLEMENT_DEMO_DATA.evaluationRecords.filter((r) => PERF_RECORD_IDS.includes(r.id));
          persistedState.evaluationRecords = [
            ...((persistedState.evaluationRecords as any[]) || []).filter(
              (r) => !newPerfRecords.some((m) => m.id === r.id),
            ),
            ...newPerfRecords,
          ];
        }
        if (version < 30) {
          // v29→v30：🆕 付款申请 + 代理商档案新模块 —— 注入测试数据（代理商→代理合同→付款申请链路完整）
          persistedState.supplierAgents = MOCK_SUPPLIER_AGENTS;
          persistedState.paymentRequests = MOCK_PAYMENT_REQUESTS;
          // 代理合同 mock 注入（老用户 localStorage 里的合同台账不含新增的 2 条代理合同，按 id 排重后拼接）
          persistedState.contractLedgers = [
            ...((persistedState.contractLedgers as any[]) || []).filter(
              (c) => !MOCK_AGENT_CONTRACTS.some((m) => m.id === c.id),
            ),
            ...MOCK_AGENT_CONTRACTS,
          ];
        }
        if (version < 29) {
          // v28→v29：刷新 1125 测试数据（需求明细×多中标记录→按记录签约、3份合同、3家供应商档案），旧缓存数据整体废弃
          return undefined as any;
        }
        if (version < 2) {
          // v1→v2：内置考核模板刷新为最新 mock 数据（补齐月度考核模板等），用户自建模板保留
          const builtin = (mockData.evaluationTemplates || []).filter((t: any) => t.isBuiltin);
          const custom = ((persistedState?.evaluationTemplates as any[]) || []).filter((t: any) => !t?.isBuiltin);
          persistedState.evaluationTemplates = [...builtin, ...custom];
        }
        if (version < 3) {
          // v2→v3：招采执行全量刷新（修复旧 localStorage 中 items/offlineDetails 为空的问题）
          persistedState.biddings = MOCK_BIDDINGS;
          persistedState.supplierQuotes = MOCK_SUPPLIER_QUOTES;
          // 同步刷新招采上游/下游数据（全部来自 biddingMockData，保持 demandId → bidding → order → inspection 链路一致）
          persistedState.procurementDemands = MOCK_PROCUREMENT_DEMANDS;
          persistedState.procurementOrders = MOCK_PROCUREMENT_ORDERS;
          persistedState.procurementInspections = MOCK_PROCUREMENT_INSPECTIONS;
        }
        if (version < 4) {
          // v3→v4：补齐合约台账 + 合约招采订单 + 供应商，全部关联新招采链路
          persistedState.contractLedgers = MOCK_CONTRACT_LEDGERS;
          persistedState.contractPurchaseOrders = MOCK_CONTRACT_PURCHASE_ORDERS;
          persistedState.suppliers = MOCK_SUPPLIERS;
        }
        if (version < 5) {
          // v4→v5：新增合同提醒设置（按考核类型独立配置 + 持久化）
          persistedState.contractReminderSettings = DEFAULT_CONTRACT_REMINDER_SETTINGS;
        }
        if (version < 6) {
          // v5→v6：全景预警 mock 数据补齐 — 注入关键字段让 6 种预警都能触发
          // 注意：migrate 每次用户升级版本时只跑一次，所以用相对日期（基于今天）
          const today = new Date();
          const d = (days: number) => {
            const t = new Date(today.getTime() + days * 86400000);
            return t.toISOString().slice(0, 10);
          };

          // ========== 1) 合同台账 patch ==========
          if (Array.isArray(persistedState.contractLedgers)) {
            const cl: any[] = persistedState.contractLedgers;

            // 按索引循环，把 terminationDate 设成相对今天的值（覆盖 30 天内到期 + 已过期）
            cl.forEach((c, i) => {
              // ① 合同到期预警：前 N 条 active/approved 合同设 terminationDate 在近 30 天内
              if (i < 6 && (c.status === 'active' || c.status === 'approved' || c.status === 'draft')) {
                c.terminationDate = d(2 + i * 5);   // +2, +7, +12, +17, +22, +27 天
                c.endDate = c.terminationDate;
                c.expireDate = c.terminationDate;
              }
              // ② 归档逾期预警：至少 1 条合同终止后超 30 天仍未归档
              if (i === cl.length - 1) {
                c.status = 'terminated';
                c.terminationDate = d(-60);          // 60 天前终止
                c.endDate = c.terminationDate;
                c.archiveStatus = 'not_started';     // 未归档 → 触发归档逾期
              }
              // ③ 支付占比预警：至少 1 条合同 paidAmount 达到 96%
              if (i === 1) {
                if (typeof c.amount === 'number' && c.amount > 0) {
                  c.paidAmount = Math.round(c.amount * 0.96 * 100) / 100;
                }
              }
              // ④ 合同考核到期预警：给已有 contractEvaluations 的合同补 nextRemindDate
              if (Array.isArray(c.contractEvaluations) && c.contractEvaluations.length > 0) {
                c.contractEvaluations.forEach((ev: any, j: number) => {
                  // 让不同考核类型分散在不同紧迫度
                  const offsets = [0, 5, 12, 20];        // 今日、+5、+12、+20 天
                  ev.nextRemindDate = d(offsets[j % offsets.length]);
                });
              } else if (i === 0) {
                // 给第一条合同手动塞 3 条完整考核绑定（确保合同考核到期预警一定能触发）
                c.contractEvaluations = [
                  { id: 'ALERT-EV-1', kind: 'monthly',               templateId: '', templateName: '物业服务月度考核', frequency: 'monthly', nextRemindDate: d(0), advanceDays: 7, remark: 'v6 migrate mock' },
                  { id: 'ALERT-EV-2', kind: 'quarterly',             templateId: '', templateName: '物业季度综合评估', frequency: 'quarterly', nextRemindDate: d(5), advanceDays: 10, remark: 'v6 migrate mock' },
                  { id: 'ALERT-EV-3', kind: 'contract_performance',    templateId: '', templateName: '合同履约评价',   frequency: 'contract_end', nextRemindDate: d(15), advanceDays: 15, remark: 'v6 migrate mock' },
                ];
              }
            });
          }

          // ========== 2) 供应商 patch — 补 qualificationExpiryDate ==========
          if (Array.isArray(persistedState.suppliers)) {
            const sp: any[] = persistedState.suppliers;
            // 前 4 个供应商，2 个即将到期（+5、+18）+ 1 个今日到期 + 1 个已过期 20 天
            const offsets = [5, 18, 0, -20];
            sp.forEach((s, i) => {
              if (i < offsets.length) {
                s.qualificationExpiryDate = d(offsets[i]);
              } else if (!s.qualificationExpiryDate) {
                s.qualificationExpiryDate = d(90 + i * 30);  // 其余的设远期，不触发预警
              }
            });
          }

          // ========== 3) 招采执行 patch — 给 framework_catalog + approved 补 endTime ==========
          if (Array.isArray(persistedState.biddings)) {
            const bds: any[] = persistedState.biddings;
            // 取前几条 framework_catalog + approved，补 startTime 和 endTime
            let patched = 0;
            for (const b of bds) {
              if (patched >= 2) break;
              if (b.procurementMethod === 'framework_catalog' && b.approvalStatus === 'approved') {
                if (!b.startTime) b.startTime = d(-1);            // 昨天开始竞价
                if (!b.endTime) b.endTime = d(patched === 0 ? 0 : 1); // 今日截止 / 明日截止
                patched++;
              }
            }
            // 兜底：如果上面没命中（catalog+approved 数不够），再给前 2 条 catalog（不管 status）补 endTime
            if (patched < 2) {
              for (const b of bds) {
                if (patched >= 2) break;
                if (b.procurementMethod === 'framework_catalog') {
                  if (!b.endTime) b.endTime = d(patched === 0 ? 0 : 1);
                  patched++;
                }
              }
            }
          }

          // ========== 4) 合同归档 patch（可选） ==========
          // 归档逾期预警已经靠合同台账 patch 的 terminated + archiveStatus='not_started' 能触发
          // 这里不再额外 patch 归档记录

          console.log('[store migrate v6] 全景预警 mock 数据已注入 — 6 种预警类型全部可触发');
        }
        if (version < 7) {
          // v6→v7：验收功能演示数据 — 5 种类型完整链路
          // 需求 → 订单 → 合同 → (物资类) 入库单
          const dedupe = (arr: any[], key: string) => {
            const seen = new Set();
            return arr.filter((x) => {
              const k = x[key];
              if (!k || seen.has(k)) return !k; // 没 key 的也要（避免误删），有重复 key 的去掉
              seen.add(k); return true;
            });
          };

          if (Array.isArray(persistedState.contractLedgers)) {
            persistedState.contractLedgers = dedupe(
              [...persistedState.contractLedgers, ...INSPECTION_DEMO_CONTRACTS],
              'id',
            );
          }
          if (Array.isArray(persistedState.procurementDemands)) {
            persistedState.procurementDemands = dedupe(
              [...persistedState.procurementDemands, ...INSPECTION_DEMO_DEMANDS],
              'id',
            );
          }
          if (Array.isArray(persistedState.procurementOrders)) {
            persistedState.procurementOrders = dedupe(
              [...persistedState.procurementOrders, ...INSPECTION_DEMO_ORDERS],
              'id',
            );
          }
          if (Array.isArray(persistedState.inboundOrders)) {
            persistedState.inboundOrders = dedupe(
              [...persistedState.inboundOrders, ...INSPECTION_DEMO_INBOUNDS],
              'id',
            );
          }

          console.log('[store migrate v7] 验收演示数据已注入 — 5 种需求类型完整链路');
        }
        if (version < 8) {
          // v7→v8：清旧 DEMO 前缀数据，注入修正后的完整版本（补 contractId/category/productId 等必填字段）
          const isDemo = (x: any) => {
            const id = (x?.id || '').toString();
            return id.startsWith('CT-DEMO-') || id.startsWith('DEMO-DM-') || id.startsWith('ORD-DEMO-') || id.startsWith('INB-DEMO-');
          };
          if (Array.isArray(persistedState.contractLedgers)) {
            persistedState.contractLedgers = [
              ...persistedState.contractLedgers.filter((x: any) => !isDemo(x)),
              ...INSPECTION_DEMO_CONTRACTS,
            ];
          }
          if (Array.isArray(persistedState.procurementDemands)) {
            persistedState.procurementDemands = [
              ...persistedState.procurementDemands.filter((x: any) => !isDemo(x)),
              ...INSPECTION_DEMO_DEMANDS,
            ];
          }
          if (Array.isArray(persistedState.procurementOrders)) {
            persistedState.procurementOrders = [
              ...persistedState.procurementOrders.filter((x: any) => !isDemo(x)),
              ...INSPECTION_DEMO_ORDERS,
            ];
          }
          if (Array.isArray(persistedState.inboundOrders)) {
            persistedState.inboundOrders = [
              ...persistedState.inboundOrders.filter((x: any) => !isDemo(x)),
              ...INSPECTION_DEMO_INBOUNDS,
            ];
          }
          console.log('[store migrate v8] 验收演示数据已刷新 — 修正必填字段 + 完整链路');
        }
        if (version < 9) {
          // v8→v9：物资类验收测试数据补齐完整仓库链路
          // 需求 → 采购订单（明细已入库）→ 入库单(confirmed) → 批次库存 + 入库流水
          const mockOrderIds = new Set(MOCK_PROCUREMENT_ORDERS.map((o) => o.id));
          const mockDemandIds = new Set(MOCK_PROCUREMENT_DEMANDS.map((d) => d.id));
          const mockInboundIds = new Set([
            ...MOCK_PROCUREMENT_INBOUNDS.map((x) => x.id),
            ...INSPECTION_DEMO_INBOUNDS.map((x) => x.id),
          ]);
          const mockBatchIds = new Set([
            ...MOCK_PROCUREMENT_BATCH_INVENTORIES.map((x) => x.id),
            ...INSPECTION_DEMO_BATCH_INVENTORIES.map((x) => x.id),
          ]);
          const mockTxnIds = new Set([
            ...MOCK_PROCUREMENT_STOCK_TXNS.map((x) => x.id),
            ...INSPECTION_DEMO_STOCK_TXNS.map((x) => x.id),
          ]);
          const isDemoOrder = (x: any) => (x?.id || '').toString().startsWith('ORD-DEMO-');

          // 招采需求：MOCK 集合按 id 覆盖刷新（补明细等），用户自建需求保留
          if (Array.isArray(persistedState.procurementDemands)) {
            persistedState.procurementDemands = [
              ...persistedState.procurementDemands.filter((x: any) => !mockDemandIds.has(x.id)),
              ...MOCK_PROCUREMENT_DEMANDS,
            ];
          }
          // 采购订单：删除旧 MOCK 订单 + DEMO 订单后整体重注（物资类明细补 deliveredQuantity）
          if (Array.isArray(persistedState.procurementOrders)) {
            persistedState.procurementOrders = [
              ...persistedState.procurementOrders.filter((x: any) => !mockOrderIds.has(x.id) && !isDemoOrder(x)),
              ...MOCK_PROCUREMENT_ORDERS,
              ...INSPECTION_DEMO_ORDERS,
            ];
          }
          // 入库单：删除旧演示入库单后重注（含 MOCK 新链路 + DEMO 全量入库修正版）
          if (Array.isArray(persistedState.inboundOrders)) {
            persistedState.inboundOrders = [
              ...persistedState.inboundOrders.filter((x: any) => !mockInboundIds.has(x.id)),
              ...MOCK_PROCUREMENT_INBOUNDS,
              ...INSPECTION_DEMO_INBOUNDS,
            ];
          }
          // 批次库存：重注演示批次
          if (Array.isArray(persistedState.batchInventories)) {
            persistedState.batchInventories = [
              ...persistedState.batchInventories.filter((x: any) => !mockBatchIds.has(x.id)),
              ...MOCK_PROCUREMENT_BATCH_INVENTORIES,
              ...INSPECTION_DEMO_BATCH_INVENTORIES,
            ];
          } else {
            persistedState.batchInventories = [
              ...MOCK_PROCUREMENT_BATCH_INVENTORIES,
              ...INSPECTION_DEMO_BATCH_INVENTORIES,
            ];
          }
          // 入库流水：重注演示流水
          if (Array.isArray(persistedState.stockTransactions)) {
            persistedState.stockTransactions = [
              ...persistedState.stockTransactions.filter((x: any) => !mockTxnIds.has(x.id)),
              ...MOCK_PROCUREMENT_STOCK_TXNS,
              ...INSPECTION_DEMO_STOCK_TXNS,
            ];
          } else {
            persistedState.stockTransactions = [
              ...MOCK_PROCUREMENT_STOCK_TXNS,
              ...INSPECTION_DEMO_STOCK_TXNS,
            ];
          }
          console.log('[store migrate v9] 物资类验收仓库链路已补齐 — 订单入库数/入库单/批次/流水');
        }
        if (version < 10) {
          // v9→v10：修复验收单关联合同卡断链
          // procurementDemoData 覆盖 data.ts 数组时丢失了 DEM-002/DEM-010 的合同关联，
          // 合同 HT-002/HT-005 也缺少 demandId 反查字段，导致（尤其服务类）验收单不显示合同明细卡。
          const DEMAND_CONTRACT_LINKS: Record<string, { demandNo: string; contractId: string; contractNo: string }> = {
            'DEM-002': { demandNo: 'DMP-20260902', contractId: 'HT-002', contractNo: 'HT-202609002' },
            'DEM-010': { demandNo: 'DMP-20260910', contractId: 'HT-005', contractNo: 'HT-202609005' },
          };
          if (Array.isArray(persistedState.procurementDemands)) {
            const dArr: any[] = persistedState.procurementDemands;
            Object.entries(DEMAND_CONTRACT_LINKS).forEach(([id, link]) => {
              const idx = dArr.findIndex((x: any) => x?.id === id);
              if (idx >= 0) {
                if (dArr[idx].demandNo === link.demandNo) {
                  if (!dArr[idx].contractId) dArr[idx].contractId = link.contractId;
                  if (!dArr[idx].contractNoSnapshot) dArr[idx].contractNoSnapshot = link.contractNo;
                }
              } else {
                // 历史迁移路径缺失该种子需求 → 从最新 mock 补入
                const seed = (mockData.procurementDemands || []).find((x: any) => x.id === id && x.demandNo === link.demandNo);
                if (seed) dArr.push(seed);
              }
            });
          }
          const CONTRACT_DEMAND_LINKS: Record<string, { contractNo: string; demandId: string; demandNo: string }> = {
            'HT-002': { contractNo: 'HT-202609002', demandId: 'DEM-002', demandNo: 'DMP-20260902' },
            'HT-005': { contractNo: 'HT-202609005', demandId: 'DEM-010', demandNo: 'DMP-20260910' },
          };
          if (Array.isArray(persistedState.contractLedgers)) {
            const cArr: any[] = persistedState.contractLedgers;
            Object.entries(CONTRACT_DEMAND_LINKS).forEach(([id, link]) => {
              const idx = cArr.findIndex((x: any) => x?.id === id);
              if (idx >= 0) {
                if (cArr[idx].contractNo === link.contractNo) {
                  if (!cArr[idx].demandId) cArr[idx].demandId = link.demandId;
                  if (!cArr[idx].demandNo) cArr[idx].demandNo = link.demandNo;
                }
              } else {
                const seed = (mockData.contractLedgers || []).find((x: any) => x.id === id && x.contractNo === link.contractNo);
                if (seed) cArr.push(seed);
              }
            });
          }
          console.log('[store migrate v10] 验收单合同关联断链已修复 — DEM-002/HT-002、DEM-010/HT-005');
        }
        if (version < 11) {
          // v10→v11：招采及合约管理「全状态演示数据包」幂等注入
          // DEMO2 前缀全新 ID，不与历史/用户单据冲突；同 ID 用补充包最新版覆盖，
          // 用户自建数据全部保留；老用户无需清缓存即可看到各状态演示数据。
          const mergeSupplement = (existing: any, incoming: any[]) => {
            if (!Array.isArray(existing)) return existing; // undefined/非数组交给 initial state（已含补充包）
            const incomingIds = new Set(incoming.map((i) => i.id));
            return [...existing.filter((x: any) => !incomingIds.has(x?.id)), ...incoming];
          };
          const supplementPairs: Array<[keyof typeof SUPPLEMENT_DEMO_DATA, string]> = [
            ['plans', 'procurementPlans'],
            ['demands', 'procurementDemands'],
            ['biddings', 'biddings'],
            ['supplierQuotes', 'supplierQuotes'],
            ['contractLedgers', 'contractLedgers'],
            ['contractArchives', 'contractArchives'],
            ['contractPurchaseOrders', 'contractPurchaseOrders'],
            ['inspections', 'procurementInspections'],
            ['evaluationRecords', 'evaluationRecords'],
            ['suppliers', 'suppliers'],
            ['contractTemplates', 'contractTemplates'],
            ['evaluationTemplates', 'evaluationTemplates'],
          ];
          supplementPairs.forEach(([suppKey, stateKey]) => {
            persistedState[stateKey] = mergeSupplement(persistedState[stateKey], SUPPLEMENT_DEMO_DATA[suppKey] as any[]);
          });
          console.log('[store migrate v11] 招采及合约全状态演示数据已注入（计划/需求/工单/合同/归档/订单/验收/考核/模板）');
        }
        if (version < 12) {
          // v11→v12：招采需求「发起变更」功能下线，改为「撤销回草稿」
          // ① 清理废弃的变更单台账；② 所有需求清除 changeHistory；
          // ③ changed 状态归零：DEM-008（宣传物料，已有已发布工单 BID-008）→ 已立项通过保持链路闭合；
          //    其余 changed 需求 → approved（待立项，可重新撤销或推进立项）。用户自建数据保留。
          delete persistedState.procurementDemandChanges;
          if (Array.isArray(persistedState.procurementDemands)) {
            let changedCount = 0;
            persistedState.procurementDemands = persistedState.procurementDemands.map((d: any) => {
              const next: any = { ...d };
              delete next.changeHistory;
              if (d.status === 'changed') {
                changedCount++;
                next.status = (d.id === 'DEM-008' || d.demandNo === 'DMP-20260908')
                  ? 'confirm_approved'
                  : 'approved';
              }
              return next;
            });
            console.log(`[store migrate v12] 需求变更功能已下线：清理 ${changedCount} 条 changed 状态需求`);
          }
        }
        if (version < 13) {
          // v12→v13：新增库存快照（历史快照功能）
          if (!Array.isArray(persistedState.inventorySnapshots)) {
            persistedState.inventorySnapshots = [];
            console.log('[store migrate v13] inventorySnapshots 初始化为空数组');
          }
        }
        if (version < 14) {
          // v13→v14：展会调拨审批小程序上线，补齐 5 条展会专属调拨测试数据
          // 强制用 mockData 全量覆盖（localStorage 里旧数据只有 3 条，没有 WH004-007 虚拟仓调拨）
          persistedState.stockTransfers = mockData.stockTransfers;
          console.log('[store migrate v14] stockTransfers 刷新为最新 mock（含 5 条展会调拨测试数据）');
        }
        if (version < 15) {
          // v14→v15：新增 workItemName（作业项）+ boothNo（施工摊位号）字段
          persistedState.stockTransfers = mockData.stockTransfers;
          console.log('[store migrate v15] stockTransfers 刷新（含 workItemName + boothNo 字段）');
        }
        if (version < 16) {
          // v15→v16：assessmentManagement 从单值 null/string → 多选数组
          // 旧 null → []；旧字符串 → [字符串]
          if (Array.isArray(persistedState.contractLedgers)) {
            let migrated = 0;
            persistedState.contractLedgers.forEach((c: any) => {
              const v = c.assessmentManagement;
              if (v === null || v === undefined) {
                c.assessmentManagement = [];
                migrated++;
              } else if (typeof v === 'string') {
                c.assessmentManagement = [v];
                migrated++;
              }
            });
            console.log(`[store migrate v16] assessmentManagement 单值→数组，迁移 ${migrated} 条合同台账`);
          }
        }
        if (version < 17) {
          // v16→v17：服务/施工类验收单新增通用验收表字段（贴合 Word 模板）
          const list = persistedState.procurementInspections;
          if (Array.isArray(list)) {
            let migrated = 0;
            list.forEach((i: any) => {
              if (i.acceptanceType === 'service') {
                i.acceptanceItems ??= i.contractName || i.demandName || '';
                i.acceptanceTime ??= i.inspectionDate || '';
                i.acceptanceContent ??= '';
                i.isQualified ??= null;
                i.deptCountersignOpinion ??= '';
                i.adminDeptOpinion ??= '';
                i.leaderOpinion ??= '';
                migrated++;
              }
            });
            console.log(`[store migrate v17] 服务验收单补通用验收表字段，迁移 ${migrated} 条`);
          }
        }
        if (version < 18) {
          // v17→v18：服务/施工类验收单补 templateId（默认 'generic'）
          const list = persistedState.procurementInspections;
          if (Array.isArray(list)) {
            let migrated = 0;
            list.forEach((i: any) => {
              if (i.acceptanceType === 'service' && !i.templateId) {
                i.templateId = 'generic';
                migrated++;
              }
            });
            console.log(`[store migrate v18] 服务验收单补 templateId='generic'，迁移 ${migrated} 条`);
          }
        }
        if (version < 19) {
          // v18→v19：合同台账 status 非法值清洗
          // 合同真实合法状态（以台账主页面 ContractLedgerPage 业务流转为准）：
          //   draft(草稿) | pending(待审批) | approved(已审批) | active(执行中)
          //   expired(已到期) | terminated(已终止)
          // 非法状态全部映射为 active：
          //   completed(已完成) → active   // 早期页面容错+localStorage脏数据
          //   suspended(已暂停) → active   // 类型定义有但业务从未使用
          //   returned(已退回)  → active   // 页面硬编码但合同审批不支持退回
          //   invalid(已失效)   → active   // 类型定义+statusMap 死代码，无任何地方置为 invalid
          if (Array.isArray(persistedState.contractLedgers)) {
            let migrated = 0;
            const ILLEGAL_MAP: Record<string, string> = { completed: 'active', suspended: 'active', returned: 'active', invalid: 'active' };
            persistedState.contractLedgers.forEach((c: any) => {
              if (ILLEGAL_MAP[c.status]) {
                c.status = ILLEGAL_MAP[c.status];
                migrated++;
              }
            });
            console.log(`[store migrate v19] 合同台账非法状态清洗：${migrated} 条 (completed/suspended/returned/invalid → active)`);
          }
        }
        if (version < 20) {
          // v19→v20：全局预警设置扩字段（原来只管合同类 3 种，现在扩到全景预警 6 种）
          // 新增 supplierQualDays / biddingEndDays / archiveOverdueDays，用默认值兜底
          const s = persistedState.contractReminderSettings as any;
          const DEFAULTS = { supplierQualDays: 30, biddingEndDays: 3, archiveOverdueDays: 30 };
          if (s) {
            let patched = 0;
            Object.entries(DEFAULTS).forEach(([k, v]) => {
              if (s[k] === undefined || s[k] === null) { s[k] = v; patched++; }
            });
            if (patched > 0) console.log(`[store migrate v20] 全局预警设置补 ${patched} 个新字段默认值`);
          }
        }
        if (version < 21) {
          // v20→v21：工单物资配置 结构重构
          // 1. mainProducts + auxiliaryProducts 合并为 products
          // 2. 每条 quantity → ratio（默认 1，比例系数）
          // 3. OutboundOrderDetail / StockTransferDetail 删除 isMain 字段（前端读取时自动 fallback 忽略即可）
          const cfgs = (persistedState.workOrderConfigs as any[]) || [];
          cfgs.forEach((cfg: any) => {
            let products: any[] = [];
            const oldMain = cfg.mainProducts || [];
            const oldAux = cfg.auxiliaryProducts || [];
            products = [...oldMain, ...oldAux].map((p: any) => ({
              ...p,
              ratio: typeof p.ratio === 'number'
                ? p.ratio
                : (typeof p.quantity === 'number' && p.quantity > 0 ? 1 : 1), // 默认 1
            })).map(({ quantity, ...rest }) => rest); // 移除旧 quantity 字段
            cfg.products = products;
            delete cfg.mainProducts;
            delete cfg.auxiliaryProducts;
          });
          persistedState.workOrderConfigs = cfgs;
          console.log(`[store migrate v21] 工单配置合并：${cfgs.length} 条已迁移 (main+aux → products, quantity → ratio)`);
        }
        if (version < 22) {
          // v21→v22：PL-01 招采需求明细多合同关联 & 明细级聚合预警
          // 1. ContractLedger 补 detailLinks = []（可选字段，老合同空数组，零破坏）
          // 2. Bidding.items (CatalogCompareItem) 补 demandId/demandDetailId/winningSuppliers = undefined（可选）
          // 3. Bidding.offlineDetails (OfflineDetailItem) 同上
          // 全量遍历补字段；不主动写入业务外键（demandId/detailId 从前端招采执行页从需求导入时自动写入）
          const ledgers = (persistedState.contractLedgers as any[]) || [];
          let patchedLedgers = 0;
          ledgers.forEach((c: any) => {
            if (c.detailLinks === undefined || c.detailLinks === null) {
              c.detailLinks = [];
              patchedLedgers++;
            }
          });
          persistedState.contractLedgers = ledgers;

          const biddings = (persistedState.biddings as any[]) || [];
          let patchedBiddingItems = 0;
          let patchedOfflineDetails = 0;
          biddings.forEach((b: any) => {
            if (Array.isArray(b.items)) {
              b.items.forEach((item: any) => {
                if (item.demandId === undefined) item.demandId = undefined;
                if (item.demandDetailId === undefined) item.demandDetailId = undefined;
                if (!Array.isArray(item.winningSuppliers) && item.winningSupplierName) {
                  // 旧中标供应商单字段 → 包装成数组（旧字段保留兼容）
                  item.winningSuppliers = [{ supplierId: item.winningSupplierId || '', supplierName: item.winningSupplierName, unitPrice: item.supplierUnitPrice || item.unitPrice || 0 }];
                }
                patchedBiddingItems++;
              });
            }
            if (Array.isArray(b.offlineDetails)) {
              b.offlineDetails.forEach((d: any) => {
                if (d.demandId === undefined) d.demandId = undefined;
                if (d.demandDetailId === undefined) d.demandDetailId = undefined;
                if (!Array.isArray(d.winningSuppliers) && d.winningSupplierName) {
                  d.winningSuppliers = [{ supplierId: '', supplierName: d.winningSupplierName, unitPrice: d.unitPriceIncludingTax || 0 }];
                }
                patchedOfflineDetails++;
              });
            }
          });
          persistedState.biddings = biddings;

          console.log(`[store migrate v22] PL-01：合同补 detailLinks=${patchedLedgers}, bidding.items 补外键=${patchedBiddingItems}, offlineDetails=${patchedOfflineDetails}`);
        }
        if (version < 23) {
          // v22→v23：调拨出库父子组联动 — 注入新工单配置 + 新组合产品（幂等合并）
          const dedupeById = (arr: any[]) => {
            const seen = new Set();
            return arr.filter((x) => {
              if (seen.has(x.id)) return false;
              seen.add(x.id);
              return true;
            });
          };

          // 1. workOrderConfigs：注入父子组工单（001-1/001-2 电箱+智慧模块组合 + 002-1/002-2/002-3 同作业项多工单）
          const NEW_WORK_ORDER_ID_PREFIXES = ['WPC-BOND-', 'WPC-SAME-'];
          const newWorkOrders = (mockData.workOrderConfigs || []).filter((c: any) =>
            NEW_WORK_ORDER_ID_PREFIXES.some((p) => c.id.startsWith(p))
          );
          if (Array.isArray(persistedState.workOrderConfigs)) {
            persistedState.workOrderConfigs = dedupeById([
              ...persistedState.workOrderConfigs,
              ...newWorkOrders,
            ]);
          } else {
            persistedState.workOrderConfigs = newWorkOrders;
          }

          // 2. products：注入智慧电箱 PRD803（组合后真产品）
          const newProduct = (mockData.products || []).find((p: any) => p.id === 'PRD803');
          if (newProduct) {
            if (Array.isArray(persistedState.products)) {
              if (!persistedState.products.some((p: any) => p.id === 'PRD803')) {
                persistedState.products = [...persistedState.products, newProduct];
              }
            } else {
              persistedState.products = [newProduct];
            }
          }

          console.log(`[store migrate v23] 父子组工单联动：注入 workOrderConfigs +${newWorkOrders.length} 条, products +${newProduct ? 1 : 0} 条`);
        }
        if (version < 24) {
          // v23→v24：父子组格式 -1/-2 只给"电箱+智慧模块"组合场景，普通同作业项工单改独立长编码
          const SAME_CODE_MAP: Record<string, string> = {
            '002-1': 'WX2611010001',
            '002-2': 'WX2611010002',
            '002-3': 'WX2611010003',
          };
          let patched = 0;
          if (Array.isArray(persistedState.workOrderConfigs)) {
            persistedState.workOrderConfigs.forEach((c: any) => {
              if (SAME_CODE_MAP[c.workOrderCode]) {
                c.workOrderCode = SAME_CODE_MAP[c.workOrderCode];
                patched++;
              }
            });
          }
          console.log(`[store migrate v24] 普通工单 code 去父子组格式：更新 ${patched} 条`);
        }
        if (version < 25) {
          // v24→v25：注入多供应商中标测试数据（目录内比价完整结构，带 items+quotes）
          const NEW_BIDDING_ID = 'BID-MULTI-001';
          const newBidding = (mockData.biddings || []).find((b: any) => b.id === NEW_BIDDING_ID);
          if (newBidding) {
            if (Array.isArray(persistedState.biddings)) {
              if (!persistedState.biddings.some((b: any) => b.id === NEW_BIDDING_ID)) {
                persistedState.biddings = [newBidding, ...persistedState.biddings];
              }
            } else {
              persistedState.biddings = [newBidding];
            }
          }
          console.log(`[store migrate v25] 注入多供应商中标测试 bidding: ${newBidding ? newBidding.biddingNo : 'not found'}`);
        }
        if (version < 26) {
          // v25→v26：合同时间字段升级（effectDateTime + validityStart + validityEnd + isLongTerm）
          let patched = 0;
          if (Array.isArray(persistedState.contractLedgers)) {
            persistedState.contractLedgers.forEach((c: any) => {
              const needs = !c.effectDateTime || c.isLongTerm === undefined;
              if (!needs) return;
              // 从旧字段兜底：effectiveDate（纯 YYYY-MM-DD）→ 拼个 09:00 变成 datetime-local
              if (!c.effectDateTime && c.effectiveDate) {
                c.effectDateTime = `${c.effectiveDate}T09:00`;
              }
              if (!c.effectDateTime && c.signingDate) {
                c.effectDateTime = `${c.signingDate}T09:00`;
              }
              if (!c.validityStart && c.effectDateTime) {
                c.validityStart = c.effectDateTime;
              }
              if (c.isLongTerm === undefined) {
                // 有终止日期/到期日期 → 非长期；无 → 长期
                c.isLongTerm = !c.terminationDate && !c.endDate && !c.expireDate;
              }
              // 非长期 → 用旧终止/到期日期填充 validityEnd
              if (!c.isLongTerm && !c.validityEnd) {
                const oldEnd = c.terminationDate || c.expireDate || c.endDate;
                if (oldEnd) c.validityEnd = `${oldEnd}T18:00`;
              }
              patched++;
            });
          }
          console.log(`[store migrate v26] 合同时间字段升级：补齐 ${patched} 条`);
        }
        // 🆕 v26→v27：父子组联动 — 注入 A001 组（电箱380V/400A + 智能模块）+ 380V 规格产品
        if (version < 27) {
          // 1. 产品：幂等注入 PRD785 + PRD804
          const existingProducts = persistedState.products || [];
          const newProducts = [
            { id: 'PRD785', code: 'QD2016', name: '配电箱', categoryId: 'CAT002', unit: '个', specification: '380V/400A', origin: '', material: '', stockQuantity: 0, isContractItem: false, status: 'enabled' },
            { id: 'PRD804', code: 'QD2021', name: '智慧电箱', categoryId: 'CAT002', unit: '台', specification: '380V/400A 智慧款（含智慧模块）', origin: '', material: '配电箱+智慧模块套装', stockQuantity: 0, isContractItem: false, status: 'enabled' },
          ];
          const productIds = new Set(existingProducts.map((p: any) => p.id));
          const addedProducts = newProducts.filter((p) => !productIds.has(p.id));
          if (addedProducts.length > 0) {
            persistedState.products = [...existingProducts, ...addedProducts];
          }

          // 2. 工单配置：幂等注入 A001-1 / A001-2
          const cfgs = persistedState.workOrderConfigs || [];
          const existingIds = new Set(cfgs.map((c: any) => c.id));
          const newWorkOrders = [
            {
              id: 'WPC-BOND-A001-1', workOrderId: 'BONDA001-1', workOrderCode: 'A001-1', workOrderName: '电箱380V/400A',
              projectId: 'PROJ001', projectName: '会展电力配套项目', exhibitionName: '2026上海国际会展', constructionUnit: '中裕电力',
              category: '电力/电箱/动力',
              products: [{ id: 'WP-BOND-A101', productId: 'PRD785', productCode: 'QD2016', productName: '配电箱', categoryName: '低值易耗', specification: '380V/400A', unit: '个', ratio: 1 }],
              boothName: 'B馆', boothNo: 'B-06', workItemName: '电箱380V/400A', workItemQty: 10,
              createTime: '2026-11-24T09:00:00Z',
            },
            {
              id: 'WPC-BOND-A001-2', workOrderId: 'BONDA001-2', workOrderCode: 'A001-2', workOrderName: '智能模块',
              projectId: 'PROJ001', projectName: '会展电力配套项目', exhibitionName: '2026上海国际会展', constructionUnit: '中裕电力',
              category: '电力/智慧/模块',
              products: [],
              boothName: 'B馆', boothNo: 'B-06', workItemName: '智能模块', workItemQty: 8,
              createTime: '2026-11-24T09:01:00Z',
            },
          ];
          const addedOrders = newWorkOrders.filter((o) => !existingIds.has(o.id));
          if (addedOrders.length > 0) {
            persistedState.workOrderConfigs = [...cfgs, ...addedOrders];
          }

          console.log(`[store migrate v27] A001父子组联动：products +${addedProducts.length} 条, workOrderConfigs +${addedOrders.length} 条`);
        }
        // 🆕 v27→v28：虚拟仓补 exhibitionId/exhibitionName/constructionUnit 字段（展会+施工单位联动）
        if (version < 28) {
          const whs = persistedState.warehouses || [];
          const patches: Record<string, Partial<any>> = {
            WH004: { exhibitionId: 'PRJ004', exhibitionName: '2026北京科技博览会' },
            WH005: { exhibitionId: 'PRJ004', exhibitionName: '2026北京科技博览会', constructionUnit: '上海锦华' },
            WH006: { exhibitionId: 'PRJ004', exhibitionName: '2026北京科技博览会', constructionUnit: '湖南警安' },
            WH007: { exhibitionId: 'PRJ004', exhibitionName: '2026北京科技博览会', constructionUnit: '中裕电力' },
          };
          let patched = 0;
          persistedState.warehouses = whs.map((w: any) => {
            const p = patches[w.id];
            if (p && !w.exhibitionId) { patched++; return { ...w, ...p }; }
            return w;
          });
          console.log(`[store migrate v28] 虚拟仓补展会/施工单位字段：${patched} 条`);
        }
        return persistedState;
      },
    }
  )
);
