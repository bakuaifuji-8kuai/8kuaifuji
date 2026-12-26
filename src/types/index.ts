// 仓库类别
export type WarehouseCategory = 'exhibition' | 'consumable' | 'fixed_asset';

// 仓库属性
export type WarehouseProperty = 'physical' | 'virtual';

// 仓库
export interface Warehouse {
  id: string;
  code: string; // 仓库编码（系统自动生成）
  warehouseNo: string; // 仓库编号（可编辑）
  name: string;
  category: WarehouseCategory; // 仓库类别
  categoryName?: string; // 类别名称（用于显示）
  property: WarehouseProperty; // 仓库属性
  propertyName?: string; // 属性名称（用于显示）
  address: string;
  manager: string; // 管理人员
  contactPhone?: string; // 联系电话
  status: 'enabled' | 'disabled';
  remark?: string;
  createTime: string;
  allowNegativeInventory?: boolean; // 是否允许库存为负
  // 虚拟仓专属字段
  exhibitionId?: string; // 所属展会ID
  exhibitionName?: string; // 所属展会名称（用于显示 + 自动生成仓库名）
  constructionUnit?: string; // 所属施工单位（用于显示 + 自动生成仓库名）
}

export interface Position {
  id: string;
  code: string;
  name: string;
  warehouseId: string;
  warehouseName?: string;
  parentId?: string;
  address?: string;
  status: 'enabled' | 'disabled';
}

export interface ProductCategory {
  id: string;
  code: string;
  name: string;
  parentId?: string;
  sort: number;
  codePrefix?: string;
  children?: ProductCategory[];
}

export interface Product {
  id: string;
  code: string;
  codePrefix?: string; // 用户自定义前缀，如"P"
  name: string;
  categoryId?: string;
  categoryName?: string;
  unit: string;
  specification?: string;
  imageUrl?: string;
  origin?: string;
  material?: string;
  weight?: string;
  dimensions?: string;
  stockQuantity?: number; // 库存数量（从库存查询中取）
  isContractItem?: boolean;
  status: 'enabled' | 'disabled';
}

// ============ 非工程类-服务 独立类型（物理隔离，B 方案） ============

export interface ServiceCategory {
  id: string;
  code: string;
  name: string;
  parentId?: string;
  sort: number;
  codePrefix?: string;
  children?: ServiceCategory[];
}

export interface Service {
  id: string;
  code: string;
  codePrefix?: string;
  name: string;
  categoryId?: string;
  categoryName?: string;
  unit: string;
  specification?: string;       // 规格型号/参数
  isContractItem?: boolean;     // 是否合同清单内
  status: 'enabled' | 'disabled';
  remark?: string;              // 备注
}

// 采购合同类型（采购订单模块用：买/服务/租）
export type PurchaseContractType = 'purchase' | 'service' | 'lease';

// 采购合同
export interface Contract {
  id: string;
  contractNo: string;
  contractName: string;
  supplierId?: string;
  supplierName?: string;
  type: PurchaseContractType;
  amount: number;
  startDate: string;
  endDate: string;
  status: 'active' | 'expired' | 'terminated';
  operator: string;
  createTime: string;
}

// 物资合同关联
export interface ProductContract {
  id: string;
  productId: string;
  contractId: string;
  contractNo?: string;
  contractName?: string;
  unitPrice?: number; // 合同含税单价
  taxRate?: number; // 税率（%），如 13
  quantity?: number;
  isContractItem: boolean;
  priceRemark?: string; // 单价说明
}
// 供应商
export interface Supplier {
  id: string;
  code: string;
  name: string;
  contact: string;
  phone: string;
  address: string;
  status: 'enabled' | 'disabled';
  // 扩展字段（采购管理）
  unifiedSocialCreditCode?: string; // 统一社会信用代码
  registeredAddress?: string; // 注册地址
  bankAccount?: string; // 银行账户
  businessScope?: string; // 经营范围
  qualificationExpiryDate?: string; // 资质到期日期
  createTime?: string;
  creator?: string;
  // 新增：供应商资质管理
  qualifications?: SupplierQualification[]; // 资质证书列表
}

// 供应商账号（由平台管理员创建，账号无自助改密能力）
export interface SupplierAccount {
  id: string;
  supplierId: string;           // 关联供应商
  supplierName?: string;

  username: string;              // 登录账号（同一供应商下唯一）
  displayName: string;           // 姓名
  initialPassword: string;       // 初始密码（管理员设置；首次创建展示，之后脱敏）

  status: 'enabled' | 'disabled';  // 启用/禁用
  lastLoginTime?: string;

  createTime: string;
  creator: string;
}

// 供应商考核记录
export interface SupplierAssessment {
  id: string;
  supplierId: string;
  supplierName?: string;
  assessmentType: 'quarterly' | 'project' | 'warranty'; // 季度考核/单次项目/质保履约
  projectName?: string;
  assessmentTime: string;
  assessor: string;
  scores: {
    internalManagement?: number; // 内部管理 15%
    qualityManagement?: number; // 质量管理 20%
    scheduleManagement?: number; // 进度管理 15%
    costManagement?: number; // 成本管理 15%
    safetyConstruction?: number; // 安全文明施工 20%
    constructionCooperation?: number; // 施工配合 15%
  };
  totalScore: number;
  comments?: string;
  hasSafetyAccident?: boolean; // 一票否决：安全生产事故
  hasUnreasonableWageClaim?: boolean; // 一票否决：无故讨薪
  attachments?: Attachment[];
  status: 'pending' | 'approved';
}

// 供应商资质证书
export type QualificationType =
  | 'business_license' // 营业执照（纸质）
  | 'tax_registration' // 税务登记证（纸质）
  | 'organization_code' // 组织机构代码证（纸质）
  | 'quality_certification' // ISO质量管理体系认证（纸质）
  | 'environmental_certification' // ISO环境管理体系认证（纸质）
  | 'safety_production' // 安全生产许可证（纸质）
  | 'construction_qualification' // 建筑业企业资质证书（纸质）
  | 'professional_qualification' // 专业资质证书（纸质）
  | 'bank_credit' // 银行资信证明（纸质）
  | 'other'; // 其他纸质证书

export interface SupplierQualification {
  id: string;
  supplierId: string;
  supplierName?: string;
  type: QualificationType; // 证书类型
  typeName: string; // 类型名称（显示用）
  certificateNo: string; // 证书编号
  issuingAuthority?: string; // 颁发机构
  issueDate?: string; // 颁发日期
  expiryDate?: string; // 有效期至（必填，用于预警）
  isPermanent?: boolean; // 是否长期有效（true时忽略expiryDate）
  attachment?: Attachment; // 证书扫描件
  remark?: string;
  createTime?: string;
}

// 供应商变更申请
export type ChangeFieldKey =
  | 'name' | 'code' | 'contact' | 'phone' | 'address'
  | 'unifiedSocialCreditCode' | 'registeredAddress' | 'bankAccount'
  | 'businessScope' | 'qualification';

export interface SupplierChangeRequest {
  id: string;
  supplierId: string;
  supplierName: string;
  applicant: string; // 申请人
  applyTime: string; // 申请时间
  changes: SupplierChangeItem[]; // 变更项列表
  reason: string; // 变更原因
  attachments?: Attachment[]; // 附件（变更证明材料）
  status: 'pending' | 'approved' | 'rejected'; // 审批状态
  approver?: string; // 审批人
  approveTime?: string; // 审批时间
  approveRemark?: string; // 审批意见
}

export interface SupplierChangeItem {
  field: ChangeFieldKey; // 变更字段
  fieldName: string; // 字段名称
  oldValue: string; // 原值
  newValue: string; // 新值
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  contact: string;
  phone: string;
  address: string;
  status: 'enabled' | 'disabled';
}

export interface Inventory {
  id: string;
  productId: string;
  productName?: string;
  productCode?: string;
  warehouseId: string;
  warehouseName?: string;
  positionId: string;
  positionName?: string;
  quantity: number;
  frozenQuantity: number;
  availableQuantity?: number;
  inboundTime: string;
}

// 批次库存（按 FIFO 管理）
export interface BatchInventory {
  id: string;
  batchNo: string; // 批次号
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  categoryId?: string;
  categoryName?: string;
  warehouseId: string;
  warehouseName?: string;
  positionId: string;
  positionName?: string;
  quantity: number; // 批次剩余数量
  originalQuantity: number; // 批次原始数量
  inboundOrderId?: string; // 关联入库单
  inboundOrderNo?: string; // 关联入库单号
  inboundTime: string; // 入库时间
  remark?: string;
  projectId?: string; // 所属项目ID
  projectName?: string; // 所属项目名称
}

// 库存快照（历史快照功能）
export interface InventorySnapshotItem {
  productCode: string;
  productName: string;
  specification: string;
  unit: string;
  warehouseName: string;
  positionName: string;
  totalQuantity: number;
}

export interface InventorySnapshot {
  id: string;
  name: string;              // 快照名称，默认 "2026-11-05 展会物资仓 快照"
  warehouseId: string;       // 仓库 ID（必填）
  warehouseName: string;     // 仓库名称
  filterSummary: string;     // 筛选条件摘要（如 "规格:会议用 | 状态:启用"）
  totalItems: number;        // 快照包含的物资条数
  totalQuantity: number;     // 快照包含的总库存数
  createdAt: string;         // ISO 时间戳
  items: InventorySnapshotItem[]; // 快照当时的汇总数据（物资+仓库+仓位维度聚合）
}

// 批次出库记录（追踪出库时批次消耗情况）
export interface BatchOutboundDetail {
  batchId: string;
  batchNo: string;
  quantity: number; // 从该批次扣减的数量
}

export type InboundOrderType = 'purchase' | 'production' | 'return' | 'workorder';
export type InboundOrderStatus = 'pending' | 'submitted' | 'confirmed';

export interface InboundDetail {
  id: string;
  inboundOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  unit?: string;
  positionId?: string;
  positionName?: string;
  quantity: number;
}

// ==================== 合同采购订单类型 ====================

// 合同采购订单明细（锁定字段：单价、规格、物料编码；可编辑：本次交付数量、交货日期）
export interface ContractPurchaseOrderDetail {
  id: string;
  orderId: string;
  productId: string;
  productCode: string;       // 锁定只读
  productName: string;
  specification?: string;    // 锁定只读
  unit: string;
  contractQuantity: number; // 合同约定总数量（锁定只读）
  deliveredQuantity: number; // 历史已交付数量（锁定只读）
  orderQuantity: number;     // 本次订单采购数量（可编辑）
  unitPrice: number;         // 合同约定单价（锁定只读）
  amount: number;            // 金额（锁定只读）
  deliveryDate?: string;     // 交货日期（可编辑）
  remark?: string;
}

// 合同采购订单状态
export type ContractPurchaseOrderStatus = 'draft' | 'submitted' | 'cancelled';

// 采购订单变更记录
export interface ContractPurchaseOrderChangeRecord {
  id: string;
  changeNo: string;           // 变更单号
  orderId: string;            // 关联订单ID
  orderNo: string;            // 关联订单编号
  changeReason: string;       // 变更原因
  changeTime: string;         // 变更时间
  changer: string;            // 变更人
  beforeDetails: ContractPurchaseOrderDetail[];  // 变更前明细
  afterDetails: ContractPurchaseOrderDetail[];   // 变更后明细
  status: 'pending' | 'approved' | 'rejected';   // 变更状态
  approveTime?: string;       // 审批时间
  approver?: string;          // 审批人
  remark?: string;
}

// 合同采购订单（基于合同生成）
export interface ContractPurchaseOrder {
  id: string;
  orderNo: string; // 采购订单编号 CPO+日期+序号
  // 合同信息（锁定只读）
  contractId: string;
  contractNo: string;
  contractName: string;
  supplierId: string;
  supplierName: string;
  totalDuration?: string;   // 总工期
  acceptanceStandard?: string; // 验收标准
  paymentTerms?: string;    // 付款条款
  // 采购需求关联（多对1关系）
  procurementDemandId?: string;   // 关联的采购需求ID
  procurementDemandNo?: string;   // 关联的采购需求编号
  // 项目关联
  projectId?: string;       // 项目ID（实施项目或服务项目）
  projectName?: string;     // 项目名称
  projectType?: 'implementation_project' | 'service_project'; // 项目类型
  // 订单基础信息
  status: ContractPurchaseOrderStatus;
  createTime: string;
  creator: string;
  submitTime?: string;
  remark?: string;
  details: ContractPurchaseOrderDetail[];
  // 变更历史
  changeHistory?: ContractPurchaseOrderChangeRecord[];
}

// 入库单关联采购订单
export interface InboundOrder {
  id: string;
  orderNo: string;
  type: InboundOrderType;
  supplierId?: string;
  supplierName?: string;
  warehouseId: string;
  warehouseName?: string;
  custodian?: string; // 保管人
  personInCharge?: string; // 负责人
  inspector?: string; // 验收人
  salesperson?: string; // 业务员
  creator?: string; // 制单人
  status: InboundOrderStatus;
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  confirmTime?: string;
  confirmer?: string;
  remark?: string;
  details: InboundDetail[];
  attachments?: Attachment[];
  // 项目关联
  projectId?: string;      // 所属项目ID
  projectName?: string;    // 所属项目名称
  // 关联采购订单
  purchaseOrderId?: string;   // 关联合同采购订单ID
  purchaseOrderNo?: string;   // 关联合同采购订单编号
  // 归还退库关联出库单
  sourceOutboundId?: string;     // 来源出库单ID
  sourceOutboundNo?: string;     // 来源出库单号
  sourceOutboundType?: string;   // 来源出库单类型（领用/报废/报损）
}

// 入库申请单状态
export type InboundApplicationStatus = 'pending' | 'approved' | 'rejected';

// 入库申请明细
export interface InboundApplicationDetail {
  id: string;
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  unit?: string;
  quantity: number; // 申请入库数量
  remark?: string;
}

// 入库申请单
export interface InboundApplication {
  id: string;
  applicationNo: string; // 申请单号
  applicant: string; // 申请人
  applicantDept?: string; // 申请部门
  warehouseId?: string; // 目标仓库
  warehouseName?: string;
  status: InboundApplicationStatus;
  createTime: string;
  approveTime?: string;
  approver?: string; // 审核人
  rejectReason?: string; // 拒绝原因
  remark?: string;
  details: InboundApplicationDetail[];
}

// 验收附件分类：现场照片 / 盖章资料 / 其他
export type InspectionAttachmentCategory = 'site_photo' | 'stamped_doc' | 'other';

export interface Attachment {
  id: string;
  fileName: string;
  // 存储引用：idb://<id> 走 IndexedDB 取 Blob；data:... 为降级时的内联 base64；http(s) 直链直接使用
  filePath: string;
  fileSize: number;
  fileType: string;
  uploadTime: string;
  category?: InspectionAttachmentCategory; // 旧数据（如合同归档附件）可无分类
}

// 采购单
export interface PurchaseOrderDetail {
  id: string;
  purchaseOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  unit?: string;
  quantity: number; // 采购数量
  receivedQuantity?: number; // 已入库数量
  unitPrice?: number; // 单价
  totalPrice?: number; // 总价
  remark?: string;
}

export type PurchaseOrderStatus = 'pending' | 'partial' | 'completed' | 'cancelled';

export interface PurchaseOrder {
  id: string;
  orderNo: string; // 采购单号 PO+日期+序号
  supplierId?: string;
  supplierName?: string;
  status: PurchaseOrderStatus;
  totalAmount?: number; // 总金额
  operator: string;
  createTime: string;
  expectedDate?: string; // 预计到货日期
  remark?: string;
  relatedDemandId?: string; // 关联的需求申请ID
  details: PurchaseOrderDetail[];
}

// 员工（用于下拉选择：保管人、验收人、业务员等）
export interface Employee {
  id: string;
  name: string;
  role?: string; // 角色：保管人/验收人/业务员 等
  department?: string; // 所属部门
  status: 'enabled' | 'disabled';
}

export type OutboundOrderType = 'lowvalue' | 'exhibition' | 'requisition' | 'production' | 'workorder' | 'scrap';
export type OutboundOrderStatus = 'pending' | 'submitted' | 'confirmed';

// 展会项目
export type ProjectStatus = 'planning' | 'preparing' | 'ongoing' | 'completed';

export interface ExhibitionProject {
  id: string;
  projectNo: string;
  projectName: string;
  startDate: string;
  endDate: string;
  location: string;
  manager: string;
  status: ProjectStatus;
  remark?: string;
}

export interface OutboundDetail {
  id: string;
  outboundOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  positionId?: string;
  positionName?: string;
  quantity: number;
  batchConsumptions?: BatchOutboundDetail[]; // FIFO 批次消耗记录
  transferOrderId?: string;   // 工单出库时关联的调拨单ID
  transferOrderNo?: string;   // 工单出库时关联的调拨单号
  workOrderId?: string;       // 工单出库时关联的工单ID
  workOrderCode?: string;     // 工单出库时关联的工单号
  workOrderName?: string;     // 工单出库时关联的工单名称
}

export interface OutboundOrder {
  id: string;
  orderNo: string;
  type: OutboundOrderType;
  customerId?: string;
  customerName?: string;
  warehouseId: string;
  warehouseName?: string;
  projectId?: string;
  projectName?: string;
  implementUnit?: string;
  status: OutboundOrderStatus;
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  details: OutboundDetail[];
}

export type CheckOrderStatus = 'pending' | 'submitted';
export type CheckDetailStatus = 'pending' | 'confirmed';

export interface CheckDetail {
  id: string;
  checkOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  unit?: string;
  positionId: string;
  positionName?: string;
  bookQuantity: number;
  checkQuantity: number;
  diffQuantity: number;
  status: CheckDetailStatus;
}

export interface CheckOrder {
  id: string;
  orderNo: string;
  warehouseId: string;
  warehouseName?: string;
  status: CheckOrderStatus;
  operator: string;
  createTime: string;
  completeTime?: string;
  remark?: string;
  details: CheckDetail[];
}

// 调拨单
export interface TransferDetail {
  id: string;
  transferOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  positionId: string;
  positionName?: string;
  quantity: number;
  usedQuantity?: number; // 已领用数量
}

export type TransferOrderStatus = 'pending' | 'approved' | 'partiallyUsed' | 'fullyUsed' | 'cancelled';

export interface TransferOrder {
  id: string;
  orderNo: string;
  supplierId?: string;
  supplierName?: string;
  fromWarehouseId: string;
  fromWarehouseName?: string;
  toWarehouseId: string;
  toWarehouseName?: string;
  status: TransferOrderStatus;
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  details: TransferDetail[];
}

// 仓库调拨单（同项目内仓库间调拨）
export interface StockTransferDetail {
  id: string;
  stockTransferId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  specification?: string;
  unit?: string;
  fromPositionId?: string;
  fromPositionName?: string;
  toPositionId?: string;
  toPositionName?: string;
  quantity: number;
  batchConsumptions?: BatchOutboundDetail[]; // 出库时的批次消耗记录
  workOrderId?: string; // 关联工单ID
  workOrderCode?: string; // 关联工单号
  workOrderName?: string; // 关联工单名称
  workItemId?: string; // 关联作业项ID
  workItemName?: string; // 关联作业项名称（展示用，替代工单名称）
  boothNo?: string; // 施工摊位号（如 A馆A-03、B馆B-12、整体）
  workOrderQty?: number; // 作业数量（同一作业项下所有物资共享，默认50）
  remark?: string; // 明细备注
}

export type StockTransferStatus = 'pending' | 'outbound_confirmed' | 'completed' | 'cancelled';

export interface StockTransfer {
  id: string;
  transferNo: string; // 调拨单号
  projectId?: string; // 所属项目
  projectName?: string;
  fromWarehouseId: string; // 调出仓库
  fromWarehouseName?: string;
  toWarehouseId: string; // 调入仓库
  toWarehouseName?: string;
  businessCategory?: 'with_workorder' | 'without_workorder'; // 业务分类：有工单/无工单
  constructionUnit?: string; // 施工单位（无工单模式必填；有工单模式从已选工单自动带出）
  managedWorkOrderIds?: string[]; // 管理工单关联（保存后在操作列"管理工单"弹框多选）
  workOrderId?: string; // 有工单模式下选定的工单（用于从工单物资配置自动填明细）
  workOrderCode?: string;
  workOrderName?: string;
  status: StockTransferStatus;
  creator: string; // 制单人
  createTime: string;
  outboundConfirmTime?: string; // 出库确认时间
  outboundConfirmer?: string; // 出库确认人
  inboundConfirmTime?: string; // 入库确认时间
  inboundConfirmer?: string; // 入库确认人
  remark?: string;
  details: StockTransferDetail[];
}

// 退库单
export interface ReturnDetail {
  id: string;
  returnOrderId: string;
  productId: string;
  productName?: string;
  productCode?: string;
  positionId: string;
  positionName?: string;
  warehouseId: string;
  warehouseName?: string;
  quantity: number;
  sourceType: 'requisition' | 'scrap';
  sourceOrderId?: string;
  sourceOrderNo?: string;
  workOrderId?: string;
  workOrderCode?: string;
  workOrderName?: string;
}

export type ReturnOrderStatus = 'pending' | 'submitted' | 'confirmed';

export interface ReturnOrder {
  id: string;
  orderNo: string;
  type: 'return' | 'writeoff'; // 退库 或 报损
  warehouseId: string;
  warehouseName?: string;
  status: ReturnOrderStatus;
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  details: ReturnDetail[];
  projectId?: string;
  projectName?: string;
  sourceType?: 'requisition' | 'scrap' | 'damaged';
  sourceOrderId?: string;
  sourceOrderNo?: string;
}

// 待归还记录（跟踪领用后的待归还数量）
export interface PendingReturn {
  id: string;
  outboundOrderId: string;
  outboundOrderNo: string;
  productId: string;
  productName?: string;
  productCode?: string;
  warehouseId: string;
  warehouseName?: string;
  positionId: string;
  positionName?: string;
  totalQuantity: number; // 领用总量
  pendingQuantity: number; // 待归还数量
  createTime: string;
}

// 资产变更日志
export interface AssetChangeLog {
  id: string;
  assetId: string;
  changeTime: string;
  changeType: 'create' | 'requisition' | 'return' | 'transfer' | 'scrap' | 'damaged';
  changeTypeName: string;
  operator: string;
  remark?: string;
  // 领用相关
  department?: string;
  employee?: string;
  // 调拨相关
  fromWarehouse?: string;
  toWarehouse?: string;
}

// 资产设备档案
export interface AssetEquipment {
  id: string;
  code: string;
  name: string;
  specification?: string;
  unit: string;
  amount: number;
  warehouseId: string;
  warehouseName?: string;
  positionId?: string;
  positionName?: string;
  storageLocation: string;
  // 资产标识：通用资产 / 固定资产 / 未标识
  assetTag?: 'general' | 'fixed';
  // 状态：在仓/领用中/已报废/已报损
  status: 'in_storage' | 'in_use' | 'scrapped' | 'written_off';
  // 领用信息
  requisitionDepartment?: string;
  requisitionEmployee?: string;
  requisitionDate?: string;
  // 变更日志
  changeLogs?: AssetChangeLog[];
  remark?: string;
  createTime: string;
}

// 报废记录
export interface ScrappedRecord {
  id: string;
  recordNo: string; // 记录编号 BF20240601001
  assetEquipmentId: string;
  assetCode: string; // 设备编码
  assetName: string;
  warehouseId: string;
  warehouseName: string;
  positionId: string;
  positionName: string;
  storageLocation: string; // 存放地点
  amount: number; // 报废金额
  scrapType: 'full' | 'partial'; // 全额报废 / 部分报废
  scrapQuantity: number; // 报废数量
  originalQuantity: number; // 原库存数量
  reason: string;
  status: 'pending' | 'submitted' | 'confirmed';
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  projectId?: string;
  projectName?: string;
}

// 报损记录
export interface DamagedRecord {
  id: string;
  recordNo: string;
  productId: string;
  productCode: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  positionId: string;
  positionName: string;
  quantity: number;
  amount: number;
  reason: string;
  status: 'pending' | 'submitted' | 'confirmed';
  operator: string;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  projectId?: string;
  projectName?: string;
}

// 库存流水记录
export type StockTransactionType = 'inbound' | 'outbound' | 'check_diff' | 'reversal';

export interface StockTransaction {
  id: string;
  transactionNo: string; // 流水号
  transactionTime: string; // 异动时间
  transactionType: StockTransactionType; // 异动类型
  productId: string;
  productCode: string;
  productName: string;
  specification?: string;
  warehouseId: string;
  warehouseName: string;
  positionId: string;
  positionName: string;
  quantity: number; // 正数=入库 负数=出库
  sourceOrderId?: string; // 来源单据id
  sourceOrderNo?: string; // 来源单据号
  sourceType?: string; // 来源单据类型（采购入库/领用出库/盘点差异 等）
  batchNo?: string; // 批次号
  operator: string;
  remark?: string;
  projectId?: string; // 所属项目ID
  projectName?: string; // 所属项目名称
  reverseTransactionId?: string; // 被冲销的原流水ID（反确认时记录）
}

// 物资申请单明细
export interface ProductApplicationDetail {
  id: string;
  applicationId: string;
  productName: string; // 物资名称
  categoryId?: string; // 物资类别ID
  categoryName?: string; // 物资分类名称
  specification?: string; // 规格型号
  unit?: string; // 单位
  reason?: string; // 申请理由
}

// 审批记录
export interface ApprovalRecord {
  approver: string;
  approveTime: string;
  result: 'approved' | 'rejected' | 'returned' | 'commented';
  comment?: string;
  nodeName?: string; // 审批节点名称
  returnedToNode?: string; // 退回至哪个节点
}

// 审批流程配置节点
export interface ApprovalFlowNode {
  id: string;
  nodeName: string; // 节点名称
  nodeOrder: number; // 节点顺序
  approverRole: string; // 审批角色
  approverName?: string; // 具体审批人
  description?: string; // 节点说明
  isRequired: boolean; // 是否必经节点
  // 可选：审批人字段（支持指定具体人或角色）
}

// 审批流程配置
export interface ApprovalFlowConfig {
  id: string;
  flowName: string; // 流程名称
  businessType: 'procurement_plan' | 'procurement_demand' | 'procurement_order' | 'procurement_contract' | 'other'; // 业务类型
  businessSubType?: string; // 业务子类型（月度/年度）
  applicableDepartment?: string; // 适用部门（为空表示全部）
  nodes: ApprovalFlowNode[]; // 流程节点
  isActive: boolean; // 是否启用
  description?: string;
  createTime: string;
  creator: string;
  updateTime?: string;
  updater?: string;
}

// 自由审批流程实例状态
export type ApprovalFlowInstanceStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'returned';

// 审批流程实例节点执行记录
export interface ApprovalFlowInstanceNodeRecord {
  nodeId: string;
  nodeName: string;
  nodeOrder: number;
  approverRole: string;
  approverName?: string;
  status: 'pending' | 'approved' | 'rejected' | 'returned' | 'skipped';
  approveTime?: string;
  comment?: string;
}

// 审批流程实例（用户发起的自由审批申请）
export interface ApprovalFlowInstance {
  id: string;
  instanceNo: string;              // LC + 年月日 + 3位序号
  flowConfigId: string;            // 关联的流程配置
  flowName: string;                // 冗余流程名，便于直接展示
  businessType: string;

  title: string;
  content: string;
  attachments?: string[];

  applicant: string;
  applicantDept?: string;
  applyTime: string;

  status: ApprovalFlowInstanceStatus;
  currentNodeOrder: number;        // 当前流转到第几个节点（1-based）

  nodeRecords: ApprovalFlowInstanceNodeRecord[];

  returnReason?: string;
  rejectReason?: string;
}

// 物资申请单状态
export type ProductApplicationStatus = 'draft' | 'pending' | 'approved' | 'rejected';

// 物资申请单
export interface ProductApplication {
  id: string;
  applicationNo: string; // 申请单号
  applicant: string; // 申请人
  applicantDept?: string; // 申请部门
  status: ProductApplicationStatus;
  applyDate: string; // 申请日期
  expectedDate?: string; // 期望日期
  remark?: string;
  createTime: string;
  details: ProductApplicationDetail[];
  // 附件
  attachments?: Attachment[];
  // 审批信息
  approver?: string; // 当前审批人
  approveTime?: string; // 审批时间
  approveRemark?: string; // 审批意见
  approvalHistory?: ApprovalRecord[]; // 审批历史
}

// 服务申请单明细（独立）
export interface ServiceApplicationDetail {
  id: string;
  applicationId: string;
  productName: string;
  serviceName?: string;
  categoryId?: string;
  categoryName?: string;
  specification?: string;
  unit?: string;
  reason?: string;
}

// 服务申请单状态（独立）
export type ServiceApplicationStatus = 'draft' | 'pending' | 'approved' | 'rejected';

// 服务申请单（独立）
export interface ServiceApplication {
  id: string;
  applicationNo: string;
  applicant: string;
  applicantDept?: string;
  status: ServiceApplicationStatus;
  applyDate: string;
  expectedDate?: string;
  remark?: string;
  createTime: string;
  details: ServiceApplicationDetail[];
  attachments?: Attachment[];
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
  approvalHistory?: ApprovalRecord[];
}

// 作业项目
export interface WorkOrderItem {
  id: string;
  code: string;
  name: string;
  category: string;
  status: 'enabled' | 'disabled';
  createTime: string;
}

// 工单物资配置明细
export interface WorkOrderProductItem {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  categoryName: string;
  specification?: string;
  unit: string;
  ratio: number; // 比例系数，默认 1:1；实际调度数量 = workOrderQty × ratio
}

// 工单物资配置
export interface WorkOrderProductConfig {
  id: string;
  workOrderId: string;
  workOrderCode: string;
  workOrderName: string;
  projectId: string;
  projectName: string;
  exhibitionName?: string;
  constructionUnit?: string; // 施工单位（上海锦华 / 湖南警安 / 中裕电力）
  boothName?: string; // 展馆（A馆 / W馆 / 整体）
  boothNo?: string; // 施工档位号（A-03 / W馆A-12 / 整体）
  workItemName?: string; // 作业项目（电箱220V室内）
  workItemQty?: number; // 作业数量
  category: string;
  products: WorkOrderProductItem[]; // 合并了原 mainProducts + auxiliaryProducts；数量字段已改为 ratio
  remark?: string;
  createTime: string;
  updateTime?: string;
}

// ==================== 采购管理系统类型 ====================

// 采购计划类型
export type ProcurementPlanType = 'monthly' | 'annual';

// 采购计划状态
export type ProcurementPlanStatus = 'draft' | 'dept_pending' | 'pending' | 'approved' | 'archived' | 'returned' | 'rejected_by_modify';
// dept_pending：需求部门已提交、待综合管理部确认（补白色字段）——需求 #23 双部门填报流转

// 项目性质（统一收敛为 5 类，全项目通用）
export type ProjectNature =
  | '工程类/施工'
  | '工程类/服务'
  | '工程类/货物（含材料和设备）'
  | '非工程类/服务'
  | '非工程类/货物（含材料和设备）';

// 采购方式（与招采执行页对齐，11 种）
export type ProcurementMethod =
  | '法定招标'
  | '自愿招标'
  | '询比采购-公开'
  | '询比采购-邀请'
  | '竞价采购'
  | '谈判采购-公开'
  | '谈判采购-邀请'
  | '直接采购'
  | '框架协议采购-目录内比价'
  | '框架协议采购-随机抽取'
  | '电子商城采购';

// 评标办法
export type BidEvaluationMethod = '综合评分法' | '最低价法' | '性价比法';

// 采购计划明细
export interface ProcurementPlanDetail {
  id: string;
  planId: string;
  seq: number; // 序号
  projectName: string; // 项目名称
  projectNature: ProjectNature | ''; // 项目类别（服务/工程/物资）
  projectOverview: string; // 项目概况
  budgetAmount: number; // 项目估（预）算（万元）
  // ==================== 招标采购前置阶段 ====================
  userRequirementDocDate?: string; // 用户需求书编制计划完成时间
  budgetApprovalDate?: string; // 预算编制审批计划完成时间
  contractReviewDate?: string; // 合同前置审核计划完成时间
  // ==================== 招标采购阶段 ====================
  planProcurementStartDate?: string; // 计划采购启动时间
  planProcurementEndDate?: string; // 计划采购完成时间
  approvalSupportDocs?: Attachment[]; // 需求审批全套佐证资料附件（支持多条）
  // ==================== 原有保留字段 ====================
  estimatedCost?: number; // 项目控制价（万元）
  plannedStartDate?: string; // 计划启动时间
  approvalDate?: string; // 立项时间
  approvalFileNo?: string; // 立项文件号
  plannedCompletionDate?: string; // 计划完成时间
  procurementMethod?: ProcurementMethod | ''; // 采购方式
  bidEvaluationMethod?: BidEvaluationMethod | ''; // 评标办法
  expertComposition?: string; // 专家组成
  isOwnerMainJudge?: boolean; // 是否委托业主主评委
  ownerJudge?: string; // 业主评委
  ownerCategory?: string; // 业主类别
  directEntrustUnit?: string; // 直接委托单位
  invitedSupplierUnits?: string; // 邀请供应商单位
  supplierCategory?: string; // 供应商目录类别
  isEntrustAgent?: boolean; // 是否委托招标代理
  tenderStartDate?: string; // 招选启动时间
  bidOpeningDate?: string; // 开标时间（预计）
  estimatedEntryDate?: string; // 预计进场时间
  remark?: string;
  approvalResult?: string; // 立项批复
  requirementDocument?: string; // 用户需求书/方案
  contractAndTechStandard?: string; // 合同及技术标准
  controlPrice?: number; // 项目控制价（万元）
  // ==================== 月度计划模板字段（需求 #23：按客户 30 列模板对齐，审查制/报备制同构） ====================
  // 🟩 绿色列=需求部门填报；⬜ 白色列=综合管理部填报（详见 docs/requirements.md 需求 #23）
  initProjectName?: string;          // 立项项目名称 🟩
  projectImplementDept?: string;     // 项目实施单位 🟩
  procurementLeadDept?: string;      // 采购实施（牵头）单位 🟩
  contractSubject?: string;          // 合同主体 🟩
  planName?: string;                 // 计划名称 🟩
  fundingSource?: string;            // 资金来源 🟩（企业自筹/政府投资）
  hasResourcePool?: '是' | '否';     // 是否建有资源库 🟩
  projectManager?: string;           // 项目负责人 🟩
  isFrameworkAgreement?: '是' | '否'; // 是否框架协议采购 🟩
  frameworkStage?: string;           // 框架协议阶段 🟩（一阶段/二阶段）
  monthlyProcurementMethod?: string; // 招采方式 🟩（国企采购：××× 长枚举，与年度 procurementMethod 分离）
  supplierCollectionMethod?: string; // 供应商征集方式 🟩（公开/邀请）
  supplierExtractPool?: string;      // 供应商抽取库 ⬜
  directPurchaseScenario?: string;   // 直接采购情形 🟩（集团内部单位间直接采购/董事办公会审批）
  isDownstreamPurchase?: '是' | '否'; // 是否为承接经营项目后向下游的再次采购 🟩（代建业务选择否）
  // 复用已有字段对应模板列：projectName=AC 项目名称🟩 / projectNature=G 项目类别🟩 / budgetAmount=H 投资预算🟩 /
  // plannedStartDate=K 计划启动时间🟩 / plannedCompletionDate=L 计划完成时间🟩 / directEntrustUnit=W 直接委托单位🟩 /
  // invitedSupplierUnits=X 邀请供应商单位🟩 / bidEvaluationMethod=R 评标办法⬜ / expertComposition=S 专家组成⬜ /
  // isOwnerMainJudge=T 是否委托业主评委⬜ / ownerJudge=U 业主评委⬜ / ownerCategory=V 业主评委类别⬜ /
  // isEntrustAgent=Z 是否委托招标代理⬜ / remark=AD 备注🟩
}

// 采购计划
export interface ProcurementPlan {
  id: string;
  planNo: string; // 计划编号
  planType: ProcurementPlanType; // 月度/年度
  planMode?: 'approval' | 'filing'; // 审批制 / 报备制
  year: string; // 年份
  month?: string; // 月份（月度计划）
  department: string; // 需求部门
  status: ProcurementPlanStatus;
  createTime: string;
  creator: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  details: ProcurementPlanDetail[];
  attachments?: Attachment[];
  approvalHistory?: ApprovalRecord[];
  // 节点流程相关
  currentNodeId?: string; // 当前审批节点ID
  currentNodeName?: string; // 当前节点名称
  flowConfigId?: string; // 关联的审批流程配置ID
  isModifiedDuringApproval?: boolean; // 审批过程中是否被修改过
  // 双部门填报流转（需求 #23）
  confirmUser?: string;  // 综合管理部确认人（dept_pending → pending 时记录）
  confirmTime?: string;  // 综合管理部确认时间
  confirmRemark?: string; // 确认/驳回意见
}

// 采购需求申请类型
export type ProcurementDemandType =
  | 'material'
  | 'implementation_project'
  | 'service_project'
  | 'service_non_engineering'     // 非工程类-服务（渲染服务清单内/外两张表）
  | 'material_non_engineering';   // 非工程类-货物（渲染货物明细，从 products 取数据）
// 物资采购 / 实施项目 / 服务项目 / 非工程类-服务 / 非工程类-货物

// ====================================================================
// 采购需求申请 — 框架合同清单内/外采购类型
// ====================================================================
// 需求背景：采购需求申请表单的核心选择，决定了"选择物资"弹窗里能看到哪些商品
// - within_framework（清单内）：只能选有有效框架合同的物资 → 后续走 framework 采购链路
// - outside_framework（清单外）：只能选无有效框架合同的物资 → 后续走完整招采流程
// - new_supplier（新增供应商目录）：清单内+清单外全部可选
//
// ⚠️ 重要业务规则：framework（框架合同清单内/外）的采购，在合约管理模块只与【合同台账】
//   关联（自动生成一条轻量台账记录记账），不跟【合同审批、归档、履约评估】流程关联。
//   非 framework 采购维持完整链路：手工建合同 → 审批 → 归档 → 履约 → 评估。
// ====================================================================
export type ProcurementType = 'within_framework' | 'outside_framework' | 'new_supplier';
// within_framework：清单内，只能选有有效框架合同的物资
// outside_framework：清单外，只能选无有效框架合同的物资
// new_supplier：新增供应商目录，清单内+清单外物资全部可选

// 采购需求申请状态
export type ProcurementMode = 'meeting' | 'sign_report' | 'application_form';
// 会议审批 / 签报审批 / 采购项目申请表

// 服务/工程类采购需求：多行项目明细行
export interface ProjectRow {
  id: string;
  dept: string;              // 需求部门
  projectName: string;      // 项目名称
  mainContent?: string;     // 主要内容（仅采购项目申请表）
  budgetAmount: number;      // 不含税预算总金额（全场景统一口径）
  budgetControlAmount: number; // 不含税预算审定总金额（预算审核后审定值）
  approvalMeetingName?: string; // 立项审批会议名称（仅会议审批）
  approvalDate: string;     // 立项审批日期
  remark?: string;          // 备注（采购项目申请表 + 服务类）
  // 附件占位（后续如需 per-row 附件管理可扩展）
  meetingMinutes?: string;   // 会议纪要及上会材料
  userRequirementDoc?: string; // 用户需求书 / 施工方案
  budgetAuditDoc?: string;   // 预算审核文件
  signReportDoc?: string;    // 签报审批相关文件
  // 合资公司字段（仅 物资类 material + 会议审批 meeting 组合才显示）
  jointMeetingMinutes?: string;   // 合资公司会议纪要及上会材料
  jointMeetingName?: string;      // 合资公司立项审批会议名称
  jointApprovalDate?: string;     // 合资公司立项审批日期
}

export type ProcurementDemandStatus =
  | 'draft'               // 申请草稿（含撤销/驳回后回到此状态，可编辑删除重提）
  | 'pending'             // 申请审批中
  | 'approved'            // 申请审批通过（等待立项确认，未立项前可撤销回草稿）
  | 'rejected'            // 申请审批驳回
  | 'confirm_pending'     // 立项审批中
  | 'confirm_approved'    // 立项审批通过（下游可见，可生成订单）
  | 'confirm_rejected';   // 立项审批驳回（可重提）

// 采购需求明细
export interface ProcurementDemandDetail {
  id: string;
  demandId: string;
  productId?: string; // 产品ID
  projectId?: string; // 项目ID（实施项目/服务项目）
  projectNo?: string; // 项目编号
  projectName?: string; // 项目名称
  projectType?: 'implementation' | 'service'; // 项目类型
  productCode: string; // 商品编码
  productName: string; // 产品名称
  productType?: string; // 产品类型
  productAttribute?: string; // 产品属性
  specification?: string; // 规格型号/参数
  unit: string; // 单位
  isInContractList?: boolean; // 是否在合同清单内
  isContractItem?: boolean; // 是否合同物料
  unitPriceExcludingTax?: number; // 单价（不含税）
  unitPriceIncludingTax?: number; // 单价（含税）
  taxRate?: number; // 税率
  unitPriceRemark?: string; // 单价备注
  quantity: number; // 采购数量
  amountExcludingTax?: number; // 不含税金额
  taxAmount?: number; // 税额
  amountIncludingTax?: number; // 含税金额
  stockQuantity?: number; // 库存数量
  costAuditUnitPriceExcludingTax?: number; // 成本审核-单价（不含税）
  costAuditUnitPriceIncludingTax?: number; // 成本审核-单价（含税）
  costAuditAmountIncludingTax?: number; // 成本审核-含税金额
  contractId?: string; // 合同编号
  contractNo?: string; // 合同编号
  contractExpiryDate?: string; // 合同有效期
  procurementDescription?: string; // 采购情况说明
  remark?: string;
}

// 采购需求申请
export interface ProcurementDemand {
  id: string;
  demandNo: string; // 采购编号
  demandType: ProcurementDemandType;
  businessCategory?: 'engineering' | 'non_engineering'; // 业务分类：工程类 / 非工程类
  subType?: 'construction' | 'service' | 'goods'; // 细分：施工 / 服务 / 货物
  procurementType?: ProcurementType | ''; // 框架合同清单内/外采购：清单内/清单外/新增供应商目录（可空，保存前必填校验）
  procurementMode?: ProcurementMode; // 需求立项方式：会议审批/签报审批/采购项目申请表
  applicant: string; // 申请人
  applicantDept: string; // 申请部门
  applyDate: string; // 申请日期
  projectName: string; // 采购项目名称
  projectDescription?: string; // 型号/描述
  technicalRequirements?: string; // 技术要求
  estimatedAmount?: number; // 预估金额
  requiredDeliveryDate?: string; // 要求到货日期
  reason: string; // 申请事由
  status: ProcurementDemandStatus;
  createTime: string;
  approveTime?: string;
  approver?: string;
  remark?: string;
  details: ProcurementDemandDetail[];
  projectRows?: ProjectRow[]; // 服务/工程类采购需求的多行项目明细
  attachments?: Attachment[];
  approvalHistory?: ApprovalRecord[];
  relatedOrderId?: string; // 关联的采购工单ID
  budgetAudit?: {
    budgetAmount: number;
    auditAmount: number;
    auditDepartment?: string;
    auditTime?: string;
  };
  // 立项确认阶段字段（两阶段拆分后，procurementMode/projectRows 移至此阶段填写）
  confirmSubmitter?: string;    // 立项提交人
  confirmSubmitTime?: string;   // 立项提交时间
  confirmApprover?: string;     // 立项审批人
  confirmApproveTime?: string;  // 立项审批通过时间
  confirmRejectReason?: string; // 立项驳回原因
  confirmRejectTime?: string;   // 立项驳回时间
  // 立项阶段全局字段
  isThreeImportant?: boolean;   // 是否属于"三重一大"（三种立项方式都需勾选）
  // ============== 立项确认阶段 — 合同关联 ==============
  /** 是否需签订合同：yes=走标准链路；no_link=不签新合同、挂已有执行中合同；no_none=不签也不关联、需求到入库核销就结束 */
  needContract?: 'yes' | 'no_link' | 'no_none' | null;
  /** needContract='no' 时：关联的已有合同台账 ID（必须 status='active' 执行中） */
  contractId?: string;
  /** 合同编号快照（防合同删除后找不到，UI 自动带出合同名用） */
  contractNoSnapshot?: string;
}

// ==================== 采购实施过程类型 ====================

/**
 * 招采执行-采购方式（10 种，对齐 916 文档《招采管理系统表盘模版》L18）
 *
 * 分两大体系：
 *   【国企采购 8 种】— 有对应表盘模板
 *     inquiry/competitive_bidding/negotiation_open/negotiation_invited/direct/framework_catalog/framework_random/e_mall
 *   【招标 2 种】— 无专属表盘，走线下录入模式
 *     legal_bidding（法定招标）/ voluntary_bidding（自愿招标）
 *
 * 线上 vs 线下：
 *   ✅ framework_catalog 是唯一"目录内比价（线上报价）"模式
 *   ✅ framework_random 是框架协议采购-随机抽取（线下录入，6 字段单条记录模式）
 *   其他 8 种全是线下录入
 *
 * 需求背景：916 文档 L18 列了 9 种采购方式枚举，项目初始版本只有 7 种国企采购
 *          → 2026-09-17 补齐法定招标+自愿招标，用户反馈下拉要做全但选不中
 *          → 2026-09-21 框架协议采购拆为目录内比价 / 随机抽取两种子模式
 */
export type BiddingProcurementMethod =
  | 'inquiry_open'           // 询比采购-公开（线下录入，字段同邀请）
  | 'inquiry_invited'        // 询比采购-邀请（线下录入，字段同公开）
  | 'competitive_bidding'   // 竞价采购（线下录入）
  | 'negotiation_open'      // 谈判采购-公开（线下录入）
  | 'negotiation_invited'   // 谈判采购-邀请（线下录入）
  | 'direct'                // 直接采购（线下录入，最简单）
  | 'framework_catalog'     // 框架协议采购-目录内比价（线上报价，唯一）
  | 'framework_random'     // 框架协议采购-随机抽取（线下录入，单条记录）
  | 'e_mall'                // 电子商城采购（线下录入）
  | 'legal_bidding'         // 法定招标（线下录入，无专属表盘）
  | 'voluntary_bidding';    // 自愿招标（线下录入，无专属表盘）

/** @deprecated 旧枚举，兼容历史数据（自动归为 framework_catalog） */
type _DeprecatedFramework = 'framework';

/** 采购方式中文名 */
export const BIDDING_METHOD_LABEL: Record<BiddingProcurementMethod, string> = {
  inquiry_open: '询比采购-公开',
  inquiry_invited: '询比采购-邀请',
  competitive_bidding: '竞价采购',
  negotiation_open: '谈判采购-公开',
  negotiation_invited: '谈判采购-邀请',
  direct: '直接采购',
  framework_catalog: '框架协议采购-目录内比价',
  framework_random: '框架协议采购-随机抽取',
  e_mall: '电子商城采购',
  legal_bidding: '法定招标',
  voluntary_bidding: '自愿招标',
};

/**
 * 旧竞价类型（已废弃，兼容历史数据）
 * @deprecated 请使用 procurementMethod
 */
export type BiddingType = 'market' | 'library';

/**
 * 工单审批状态
 * draft → submitted → approved/rejected → 后续业务状态
 */
export type BiddingApprovalStatus = 'draft' | 'submitted' | 'approved' | 'rejected';

/**
 * 工单完整状态 = 审批状态 + 业务推进状态
 * 线下录入类（询比/竞价/谈判/直接/电子商城）走审批状态
 * 目录内比价（线上报价）走完整业务状态
 */
export type BiddingStatus =
  | BiddingApprovalStatus
  | 'published'   // 审核通过后发布（仅目录内比价）
  | 'bidding'     // 招标进行中
  | 'evaluated'   // 已评审
  | 'completed'   // 已完成
  | 'cancelled';  // 已取消

// ============== 明细结构 ==============

/**
 * 明细类型枚举
 * 一个工单只会填其中一种明细
 */
export type BiddingDetailKind =
  | 'catalog_compare'  // 目录内比价-线上报价（旧 BiddingItem 扩展版）
  | 'offline';         // 线下录入明细（询比/竞价/谈判/直接/电子商城）

/**
 * 目录内比价-线上报价明细
 * 字段同旧 BiddingItem，加含税/不含税双线
 */
export interface CatalogCompareItem {
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  specification?: string;
  contractScope?: 'in' | 'out';       // 合同清单内/外
  priceDesc?: string;                 // 单价说明（固定单价/上限单价）
  // 上限（不含税/含税双线）
  unitPriceLimitExcludingTax?: number;
  unitPriceLimitIncludingTax?: number;
  taxRate?: number;                   // 税率（如 0.13）
  demandUnitPriceIncludingTax?: number;
  demandUnitPriceExcludingTax?: number;
  costAuditUnitPriceIncludingTax?: number;
  costAuditUnitPriceExcludingTax?: number;
  /** @deprecated 旧字段，等同 unitPriceLimitIncludingTax，兼容历史数据 */
  singlePriceLimit?: number;

  /** 🆕 招采执行确认的不含税单价（可编辑；须 ≤ demandUnitPriceExcludingTax 预算审定） */
  execUnitPriceExcludingTax?: number;
  /** 🆕 招采执行确认的含税单价（可编辑；自动联动或手工填） */
  execUnitPriceIncludingTax?: number;

  // ===== 框架协议采购专属字段（对齐 916 文档"框架协议采购-目录内项目内比价"）=====
  projectName?: string;               // 项目名称（可覆盖 productName）
  description?: string;               // 项目概况/物料名称
  contractRatePerMonth?: number;      // 合同费率（元/月）
  priceDescription?: string;          // 单价说明（固定单价 / 费率结算 / 按量结算 / 按次计费）
  biddingFile?: Attachment;           // 竞价文件（附件，必填）
  supplierUnitPriceExTax?: number;    // 供应商不含税单价
  supplierAmountExTax?: number;       // 供应商不含税金额（自动算）
  winningSupplierName?: string;       // 中标供应商名称
  contractNo?: string;                // 关联合同编号
  /** 🆕 PL-01: 精确关联需求明细（招采执行从需求导入时自动写入） */
  demandId?: string;
  demandDetailId?: string;
  /** 🆕 PL-01: 多中标供应商数组（目录内比价可多家同时中标；旧 winningSupplierName 保留兼容） */
  winningSuppliers?: Array<{
    supplierId: string;
    supplierName: string;
    /** ⚠️ 已废弃（旧数据兼容保留）：单价改由清单明细行填写（每条明细一个执行价，所有中标供应商共用），供应商差异只在税率口径 */
    unitPrice?: number;
    /** 🆕 税率口径：有值 = 该供应商按含税价签合同；为空 = 按不含税价签。清单外/新增供应商在中标供应商列表填写；框架清单内从合同自动带出 */
    taxRate?: number;
    quoteId?: string;
    confirmedAt?: string;
  }>;
}

/**
 * 线下录入明细（询比/竞价/谈判/直接/电子商城）
 * 采购方自己填单价，含税/不含税双线
 */

/** 报名单位（询比采购专属：open + invited 共用） */
export interface BidderInfo {
  name: string;
  contactPerson?: string;
  phone?: string;
  remark?: string;
}

export interface OfflineDetailItem {
  rowNo: number;
  itemName: string;                   // 项目名称/物料名称
  description?: string;               // 项目概况
  quantity: number;
  unit: string;
  taxRate?: number;                   // 税率（询比/竞价/谈判用）
  /** 🆕 预算审定不含税单价（灰底只读，来源于采购需求） */
  demandUnitPriceExcludingTax?: number;
  /** 🆕 预算审定含税单价（可选，备用） */
  demandUnitPriceIncludingTax?: number;
  /** 🆕 招采执行确认的不含税单价（可编辑；须 ≤ demandUnitPriceExcludingTax 预算审定） */
  unitPriceExcludingTax?: number;
  /** 🆕 招采执行确认的含税单价（可编辑；自动联动或手工填） */
  unitPriceIncludingTax?: number;
  priceRemark?: string;               // 单价备注（询比需求）
  amountExcludingTax?: number;        // 不含税金额
  amountIncludingTax?: number;         // 含税金额
  taxAmount?: number;                 // 税额
  supplierId?: string;                // 🆕 供应商档案ID（明细行供应商从供应商管理搜索选择，禁止手输）
  supplierName?: string;              // 供应商名称（直接/电子商城/询比；随档案选择自动带出）

  // ===== 框架协议采购专属 =====
  contractRatePerMonth?: number;      // 合同费率（元/月）
  priceDescription?: string;          // 单价说明（固定单价 / 费率结算 / 按量结算 …）
  biddingFile?: Attachment;           // 竞价文件（附件，必填）
  supplierUnitPriceExTax?: number;    // 供应商不含税单价
  supplierAmountExTax?: number;       // 供应商不含税金额（= supplierUnitPriceExTax × quantity，自动算）
  winningSupplierName?: string;       // 中标供应商名称
  contractNo?: string;                // 关联合同编号
  /** 🆕 PL-01: 精确关联需求明细 */
  demandId?: string;
  demandDetailId?: string;
  /** 🆕 PL-01: 多中标供应商数组（旧 winningSupplierName 保留兼容） */
  winningSuppliers?: Array<{
    supplierId: string;
    supplierName: string;
    /** ⚠️ 已废弃（旧数据兼容保留）：单价改由清单明细行填写（每条明细一个执行价，所有中标供应商共用），供应商差异只在税率口径 */
    unitPrice?: number;
    /** 🆕 税率口径：有值 = 该供应商按含税价签合同；为空 = 按不含税价签。清单外/新增供应商在中标供应商列表填写；框架清单内从合同自动带出 */
    taxRate?: number;
    quoteId?: string;
    confirmedAt?: string;
  }>;
}

// ============== 旧报价结构（兼容） ==============

/** 目录内比价-供应商报价明细（按物资） */
export interface BiddingQuoteDetail {
  productCode: string;
  productName: string;
  specification?: string;
  unit: string;
  quantity: number;
  unitPrice: number;              // 供应商报的含税单价
  unitPriceExcludingTax?: number;
  taxRate?: number;
  amount: number;                 // 含税金额
  taxAmount?: number;
  amountExcludingTax?: number;
  isOverSingleLimit: boolean;
}

/** 目录内比价-供应商报价单 */
export interface BiddingQuote {
  id: string;
  biddingId: string;
  supplierId: string;
  supplierName: string;
  contactPerson?: string;
  contactPhone?: string;
  taxRate?: number;
  taxAmount?: number;
  details: BiddingQuoteDetail[];
  totalAmount: number;
  totalAmountExcludingTax?: number;
  isOverSingleLimit: boolean;
  isOverTotalLimit: boolean;
  submittedAt: string;
  isQualified: boolean;
  remark?: string;
  attachments?: Attachment[];
  confirmedSupplierId?: string;
  confirmedSupplierName?: string;
  confirmedAt?: string;
}

/**
 * 旧 BiddingItem（@deprecated，用 CatalogCompareItem 替代）
 */
export interface BiddingItem {
  productCode: string;
  productName: string;
  unit: string;
  quantity: number;
  specification?: string;
  singlePriceLimit: number;
  demandUnitPriceIncludingTax?: number;
  demandUnitPriceExcludingTax?: number;
  costAuditUnitPriceIncludingTax?: number;
  costAuditUnitPriceExcludingTax?: number;

  // ===== 框架协议采购专属字段（对齐 916 文档"框架协议采购-目录内项目内比价"）=====
  projectName?: string;               // 项目名称（可覆盖 productName）
  description?: string;               // 项目概况/物料名称
  contractRatePerMonth?: number;      // 合同费率（元/月）
  priceDescription?: string;          // 单价说明（固定单价 / 费率结算 / 按量结算 / 按次计费）
  biddingFile?: Attachment;           // 竞价文件（附件，必填）
  supplierUnitPriceExTax?: number;    // 供应商不含税单价
  supplierAmountExTax?: number;       // 供应商不含税金额（= supplierUnitPriceExTax × quantity，自动算）
  winningSupplierName?: string;       // 中标供应商名称
  contractNo?: string;                // 关联合同编号
}

// ============== 主工单接口 ==============

/** 采购实施工单（招采执行） */
export interface Bidding {
  id: string;
  biddingNo: string;                 // 工单编号（保存时生成）
  projectName?: string;               // 项目名称（从需求带出，可编辑）
  biddingName?: string;              // @deprecated 同 projectName，兼容旧数据
  /** 采购方式（6 种国企采购） */
  procurementMethod?: BiddingProcurementMethod;
  /** @deprecated 旧的 market/library，兼容历史数据 */
  biddingType?: BiddingType;

  // ====== 关联采购需求 ======
  demandId?: string;
  demandNo?: string;

  // ====== 两种明细（根据采购方式只填一种）======
  /** 目录内比价-线上报价明细（原 BiddingItem 扩展） */
  items?: CatalogCompareItem[];
  /** 线下录入明细（询比/竞价/谈判/直接/电子商城） */
  offlineDetails?: OfflineDetailItem[];

  // ====== 金额汇总（不含税/含税双线） ======
  totalAmountExcludingTax?: number;  // 不含税金额合计（保存时由系统根据明细计算，用于下游展示）
  totalAmountIncludingTax?: number;   // 含税金额合计（保存时由系统根据明细计算，用于下游展示）
  totalTaxAmount?: number;            // 税额合计（保存时由系统根据明细计算）
  /** @deprecated 旧字段，含税上限 */
  totalPriceLimit?: number;

  // ====== 线下录入类：页面手填合计值（至少填一项，保存时与明细合计比对，必须一致） ======
  totalAmountExcludingTaxInput?: number;  // 页面手填的不含税总金额
  totalAmountIncludingTaxInput?: number;   // 页面手填的含税总金额

  // ====== 目录内比价特有 ======
  startTime?: string;
  endTime?: string;
  inviteSupplierIds?: string[];       // 受邀供应商（目录内比价才需要）
  quotes?: BiddingQuote[];            // 供应商线上报价

  // ====== 审批状态 & 业务状态 ======
  approvalStatus?: BiddingApprovalStatus; // 审批状态（draft/submitted/approved/rejected）
  status: BiddingStatus;                 // 展示用完整状态

  // ====== 非目录内比价-审批材料（Excel Row 13/25/38/42 附加字段）======
  procurementApprovalMethod?: string;   // 采购方式审批方式
  procurementApprovalDate?: string;    // 采购方式审批日期
  procurementApprovalFile?: Attachment[]; // 采购方式审批文件资料（直接采购必填）
  meetingMinutes?: Attachment[];        // 会议纪要（询比必须）
  onMeetingMaterials?: Attachment[];   // 上会材料（询比必须）
  demandMaterial?: Attachment[];       // 需求立项材料（竞价/谈判/直接）
  preContractReview?: Attachment[];    // 前置审核合同文本
  jointMeetingMinutes?: Attachment[];  // 合资公司会议纪要（可选）
  jointOnMeetingMaterials?: Attachment[]; // 合资公司上会材料（可选）

  // ====== 询比采购专属：报名单位 ======
  bidderList?: BidderInfo[];               // 报名单位列表（询比 open/invited 共用）

  // ====== 直接采购 + 电子商城采购专属 ======
  supplierId?: string;                      // 🆕 供应商档案ID（直接/电子商城从供应商管理搜索选择，禁止手输）
  supplier?: string;                        // 供应商名称（直接/电子商城；随档案选择自动带出）
  taxTotalAmount?: number;                 // 含税总金额（direct/ecommerce 页面输入，比对用）
  taxExclusiveTotalAmount?: number;         // 不含税总金额（direct/ecommerce 页面输入，比对用）

  tenderer?: string;                    // 招标人
  implementationUnit?: string;         // 招采实施单位
  projectImplementationUnit?: string;  // 项目实施单位
  procurementHandler?: string;          // 招采经办人
  hasAgent?: boolean;                  // 是否有招标代理机构（询比/竞价/谈判，门控开关）
  agentName?: string;                   // 招标代理机构名称（询比/竞价/谈判，hasAgent=true 时可填）
  agentDrawResult?: Attachment[];      // 招标代理抽取结果表（询比/竞价/谈判）
  ownerRepresentative?: string;        // @deprecated 旧单值，兼容历史数据
  ownerRepresentatives?: string[];     // 业主代表列表（询比，新多值字段）
  hasDispute?: '是' | '否';            // 是否存在答疑/质疑/投诉（门控字段）
  disputeReason?: string;              // 答疑/质疑/投诉说明（hasDispute='是' 时可填）
  isFailed?: boolean;                  // 是否流标（询比/竞价/谈判-公开，门控字段）
  failedReason?: string;               // 流标原因（多行，isFailed=true 时可填）
  hasOwnerJudge?: boolean;             // 是否委派业主评委（询比）
  judgeMethod?: string;                 // 评标办法

  // ====== 框架协议采购-目录内比价：比价结果 ======
  frameworkCompareAmountExcludingTaxInput?: number; // 页面手填不含税总金额（保存时与items.supplierAmountExTax合计比对）

  winningSupplierId?: string;           // 中标供应商（旧单值，取 winningSuppliers[0] 兜底）
  winningSupplierName?: string;         // 旧单值兜底
  /** 🆕 需求级多家中标供应商名单（贯穿全需求所有明细；单价统一在清单明细填写，供应商差异只在税率口径） */
  winningSuppliers?: Array<{
    supplierId: string;
    supplierName: string;
    /** ⚠️ 已废弃（旧数据兼容保留）：单价改由清单明细行填写（每条明细一个执行价，所有中标供应商共用），供应商差异只在税率口径 */
    unitPrice?: number;
    /** 🆕 税率口径：有值 = 该供应商按含税价签合同；为空 = 按不含税价签。清单外/新增供应商在中标供应商列表填写；框架清单内从合同自动带出 */
    taxRate?: number;
    confirmedAt?: string;
  }>;
  winningSupplierLegalPerson?: string; // 中标单位法人名字
  winningSupplierScore?: number;        // 中标单位得分
  losingSupplier1Name?: string;         // 未中标单位1
  losingSupplier1LegalPerson?: string;
  losingSupplier1Score?: number;
  losingSupplier2Name?: string;         // 未中标单位2
  losingSupplier2LegalPerson?: string;
  losingSupplier2Score?: number;
  announcementPublishTime?: string;     // 招采公告发布时间
  bidOpeningTime?: string;              // 开标时间
  awardTime?: string;                   // 中标时间
  contractAmount?: number;              // 中标/合同金额（元）
  processArchive?: Attachment[];        // 招采过程备案/资料
  awardNotice?: Attachment[];            // 成交通知书文件
  remark?: string;

  // ====== 框架协议采购-随机抽取特有（6 字段 + 开关）======
  drawTime?: string;                       // 抽取时间
  randomSupplierId?: string;               // 随机抽取-供应商ID
  randomSupplierName?: string;             // 随机抽取-供应商名称
  randomSupplierContact?: string;          // 随机抽取-供应商单位联系人
  randomContractId?: string;               // 随机抽取-关联合同ID
  randomContractNo?: string;               // 随机抽取-关联合同编号
  linkDemand?: boolean;                    // 是否关联采购需求（默认 true，关掉则不显示 demand 选择）

  // ====== 其他 ======
  creator: string;
  createTime: string;
  attachments?: Attachment[];           // 评定结果附件
  biddingAnnouncement?: Attachment[];   // 竞价公告附件（目录内比价）
  biddingDocuments?: Attachment[];      // 竞价文件附件（目录内比价）
}

// ==================== 供应商报价单类型 ====================

// 供应商报价单明细（按物料）
export interface SupplierQuoteDetail {
  productCode: string;
  productName: string;
  specification?: string;
  unit: string;
  quantity: number;
  unitPrice: number; // 供应商报的含税单价
  taxRate?: number; // 税率（如 0.13 表示 13%，不填默认含税）
  amount: number; // 金额 = 单价 × 数量（含税）
  taxAmount?: number; // 税额 = 含税金额 / (1 + 税率) × 税率
  deliveryDate?: string; // 交货日期
  remark?: string;
  /** 采纳状态镜像（2026-11-30 起报价按整张报价单整体中标）：整单采纳/驳回时统一写入全部明细，不再按单条物资独立裁决 */
  adoptionStatus?: 'pending' | 'accepted' | 'rejected';
  adoptedAt?: string; // 🆕 采纳/驳回时间留痕
}

// 供应商报价单（APP端上传）
export interface SupplierQuote {
  id: string;
  quoteNo: string; // 报价单编号
  biddingId: string; // 关联采购工单ID
  biddingNo: string; // 采购工单编号
  biddingName: string; // 采购工单名称
  supplierId: string;
  supplierName: string;
  contactPerson?: string; // 联系人
  contactPhone?: string; // 联系电话
  totalAmount: number; // 报价总金额（含税）
  taxRate?: number; // 税率（如 0.13 表示 13%，不填默认含税）
  taxAmount?: number; // 税额合计
  quoteDate: string; // 报价日期
  submittedAt: string; // 提交时间
  // 报价状态（2026-11-30 起按整张报价单整体中标）：submitted=已提交（供应商动作）；accepted/rejected 为采购方整单裁决结果，由明细 adoptionStatus 推导
  // ⚠️ partial（部分采纳）已废弃：2026-11-30 起不再按物资明细维度裁决，旧数据 partial 由状态推导自动归一到三态
  status: 'submitted' | 'accepted' | 'rejected' | 'partial';
  details: SupplierQuoteDetail[]; // 物料明细
  attachments?: Attachment[]; // 附件（可上传扫描件等）
  remark?: string;
}

// ==================== 实施项目与服务项目类型 ====================

// 实施项目/服务项目
export interface Project {
  id: string;
  projectNo: string; // 项目编号
  projectName: string; // 项目名称
  type: 'implementation' | 'service'; // 项目类型：实施项目/服务项目
  status: 'enabled' | 'disabled'; // 状态
  updater?: string; // 更新人
  updateTime?: string; // 更新时间
  createTime: string; // 创建时间
  creator: string; // 创建人
  remark?: string; // 备注
}

// ==================== 合同模板类型 ====================

// 组件类型枚举
export type ComponentType =
  | 'heading' | 'paragraph' | 'text' | 'textarea' | 'number'
  | 'date' | 'select' | 'checkbox' | 'radio' | 'checkboxGroup'
  | 'attachment' | 'image' | 'signature' | 'stamp' | 'table'
  | 'divider' | 'alert'
  | 'col2' | 'col3' | 'section' | 'tab'
  | 'contractNo' | 'signDate' | 'partyA' | 'partyB'
  | 'contractAmount' | 'contractPeriod' | 'paymentTerms'
  | 'liquidatedDamages' | 'disputeResolution' | 'signArea';

// 组件分类
export type ComponentCategory = 'basic' | 'advanced' | 'layout' | 'contract';

// 组件元数据（用于组件库展示）
export interface ComponentMeta {
  type: ComponentType;
  label: string;
  category: ComponentCategory;
  icon: string;
  description: string;
  defaultProps: Record<string, any>;
}

// 校验规则
export interface ValidationRule {
  type: 'required' | 'minLength' | 'maxLength' | 'min' | 'max' |
        'pattern' | 'email' | 'phone' | 'idCard' | 'fileType' | 'fileSize';
  value?: any;
  message: string;
}

// 模板组件
export interface TemplateComponent {
  id: string;
  type: ComponentType;
  props: Record<string, any>;
  validation?: ValidationRule[];
  children?: TemplateComponent[];
  order: number;
  locked?: boolean;
}

// 表格列配置
export interface TableColumnConfig {
  key: string;
  title: string;
  type: 'text' | 'number' | 'date' | 'select';
  required: boolean;
  options?: string[];
}

// 条件显示规则
export interface VisibleWhenRule {
  field: string;
  operator: 'equals' | 'notEquals' | 'contains';
  value: any;
}

// 模板结构
export interface TemplateStructure {
  components: TemplateComponent[];
  styles: {
    fontFamily: string;
    fontSize: number;
    lineHeight: number;
    themeColor: string;
  };
}

// 组件属性接口
export interface ComponentProps {
  // 通用属性
  label: string;
  fieldName: string;
  placeholder: string;
  description: string;
  required: boolean;
  requiredMessage: string;
  width: 'full' | 'half' | 'third';
  visible: boolean;
  disabled: boolean;
  readOnly: boolean;
  defaultValue: any;
  visibleWhen?: VisibleWhenRule;
  
  // 数字框
  min?: number;
  max?: number;
  decimal?: number;
  unit?: string;
  allowNegative?: boolean;
  format?: 'number' | 'currency' | 'percent';
  
  // 日期框
  dateFormat?: 'YYYY-MM-DD' | 'YYYY/MM/DD' | 'YYYY年MM月DD日';
  minDate?: string;
  maxDate?: string;
  defaultToday?: boolean;
  
  // 选择框
  options?: { label: string; value: string }[];
  multiple?: boolean;
  searchable?: boolean;
  clearable?: boolean;
  
  // 附件
  acceptTypes?: string[];
  maxFileSize?: number;
  maxFileCount?: number;
  minFileCount?: number;
  autoUpload?: boolean;
  requireAllTypes?: boolean;
  
  // 图片
  maxWidth?: number;
  maxHeight?: number;
  allowCrop?: boolean;
  
  // 签字板
  penColor?: string;
  penWidth?: number;
  allowClear?: boolean;
  
  // 表格
  columns?: TableColumnConfig[];
  minRows?: number;
  maxRows?: number;
  allowAddRow?: boolean;
  allowDeleteRow?: boolean;
  sumColumn?: string;
  
  // 提示框
  alertType?: 'info' | 'warning' | 'success' | 'error';
  
  // 标题
  level?: 1 | 2 | 3;
  
  // 段落
  content?: string;
  
  // 合同专属
  partyRole?: '甲方' | '乙方';
  contactFields?: boolean;
  amountInWords?: boolean;
  interestRate?: number;
  paymentNodes?: { label: string; ratio: number }[];
  disputeType?: 'arbitration' | 'litigation';
}

// 合同模板批注
export interface TemplateAnnotation {
  id: string;
  templateId: string;
  version: number;
  position?: string;
  content: string;
  author: string;
  createTime: string;
  isResolved: boolean;
  resolvedBy?: string;
  resolvedTime?: string;
}

// ==================== 数据源映射类型 ====================

// 数据源类型
export type DataSourceType = 'bidding' | 'demand' | 'supplier' | 'custom';

// 数据源字段映射配置
export interface DataSourceMapping {
  id: string;
  componentId: string; // 模板组件ID
  dataSource: DataSourceType; // 数据源类型
  sourceField: string; // 数据源字段名
  sourceFieldLabel: string; // 数据源字段标签（显示用）
  targetField: string; // 目标字段（组件的fieldName）
  transform?: string; // 转换函数名（可选）
  defaultValue?: string; // 默认值（数据源无值时使用）
}

// 采购工单可映射字段配置
export const BIDDING_FIELDS = [
  { key: 'biddingNo', label: '竞价编号' },
  { key: 'biddingName', label: '竞价名称' },
  { key: 'projectName', label: '项目名称' },
  { key: 'creator', label: '创建人' },
  { key: 'winningSupplierName', label: '成交供应商' },
  { key: 'totalPriceLimit', label: '整单上限总价' },
  { key: 'createTime', label: '创建时间' },
  { key: 'status', label: '工单状态' },
  { key: 'procurementMethod', label: '采购方式' },
  { key: 'bidEvaluationMethod', label: '评标办法' },
];

// 需求单可映射字段配置
export const DEMAND_FIELDS = [
  { key: 'demandNo', label: '需求编号' },
  { key: 'title', label: '需求标题' },
  { key: 'demandType', label: '需求类型' },
  { key: 'department', label: '需求部门' },
  { key: 'creator', label: '创建人' },
  { key: 'budget', label: '预算金额' },
  { key: 'createTime', label: '创建时间' },
];

// 供应商可映射字段配置
export const SUPPLIER_FIELDS = [
  { key: 'supplierCode', label: '供应商编码' },
  { key: 'supplierName', label: '供应商名称' },
  { key: 'contactPerson', label: '联系人' },
  { key: 'contactPhone', label: '联系电话' },
  { key: 'contactEmail', label: '联系邮箱' },
  { key: 'address', label: '地址' },
  { key: 'bankAccount', label: '银行账号' },
  { key: 'taxNumber', label: '税号' },
];

// 合同模板（扩展支持拖拽结构和数据源映射）
export interface ContractTemplate {
  id: string;
  name: string;
  category: ContractCategory;
  content: string;
  structure?: TemplateComponent[];
  version: number;
  isDefault: boolean;
  createTime: string;
  creator: string;
  updateTime?: string;
  updater?: string;
  remark?: string;
  versions?: ContractTemplateVersion[];
  annotations?: TemplateAnnotation[];
  dataSourceMappings?: DataSourceMapping[]; // 数据源映射配置
  templateFile?: Attachment;   // 模板原件（.docx / .pdf / .doc），可选
}

// 历史记录状态
export interface HistoryState {
  past: TemplateComponent[][];
  present: TemplateComponent[];
  future: TemplateComponent[][];
}

// 合同模板版本记录
export interface ContractTemplateVersion {
  id: string;
  templateId: string;
  version: number;
  content: string;
  createTime: string;
  creator: string;
  changeLog?: string; // 变更说明
}

// 合同预警
export interface ContractWarning {
  id: string;
  contractId: string;
  contractNo: string;
  contractName: string;
  warningType: 'expiring' | 'amount_reached' | 'expired'; // 即将到期 / 金额封顶 / 已到期
  warningDate: string;
  content: string;
  isRead: boolean;
  isHandled: boolean;
  handler?: string;
  handleTime?: string;
}

// ==================== 网站（宣传）信息报送审核发布登记表 ====================

// 审批节点
export interface WebsiteApprovalNode {
  nodeName: string; // 节点名称（如: 部门负责人、分管领导、部门审核等）
  approver: string; // 审批人
  approvalDate?: string; // 审批日期
  opinion: string; // 审批意见
  result: 'approved' | 'rejected' | 'pending'; // 审批结果
}

// 网站信息报送登记表
export interface WebsiteInfo {
  id: string;
  infoNo: string; // 登记编号
  // 第一区块：信息报送单位填写
  submitTime: string; // 报送时间
  submitUnit: string; // 报送单位
  submitDepartment: string; // 报送部门
  submitColumn: string; // 报送栏目
  infoCategory: string; // 信息类别
  applicant: string; // 申请人
  contactPhone: string; // 联系电话
  title: string; // 标题
  provideForm: string; // 提供形式
  validityType: 'short' | 'long'; // 有效期类型：1.短期 / 2.长期
  validityStartDate?: string; // 短期开始日期
  validityEndDate?: string; // 短期结束日期
  // 第二区块：审核单位填写（各节点审批意见）
  approvalNodes?: WebsiteApprovalNode[];
  // 第三区块：签收与发布单位填写
  receiveTime?: string; // 接收时间
  receiver: string; // 接收人
  publishTime?: string; // 上网时间
  publishColumn?: string; // 上网栏目
  archived: 'yes' | 'no'; // 是否存档
  publisherConfirm: string; // 信息发布人确认
  // 通用
  status: 'draft' | 'submitted' | 'in_approval' | 'approved' | 'rejected' | 'published';
  creator: string;
  createTime: string;
}

// 合同类型
export type ContractCategory = 
  | 'exhibition_service'
  | 'exhibition_display' 
  | 'procurement' 
  | 'investment' 
  | 'other';

// 招采类合同形成方式（Excel 合约管理备注3）
export type ProcurementFormation =
  | 'legal_bidding'          // 法定招标
  | 'voluntary_bidding'      // 自愿招标
  | 'state_owned_xunbi'      // 国企采购-询比采购
  | 'state_owned_jingjia'    // 国企采购-竞价采购
  | 'state_owned_tanpan'     // 国企采购-谈判采购
  | 'state_owned_direct'     // 国企采购-直接采购
  | 'state_owned_framework'  // 国企采购-框架协议采购
  | 'state_owned_mall';      // 国企采购-电子商城采购

// 非招采类合同形成方式（Excel 非招采类备注2）
export type NonProcurementFormation =
  | 'exhibition_host'        // 展览服务-主办合同
  | 'exhibition_venue'       // 展览服务-主场合同
  | 'exhibitor_contract'     // 展览服务-参展商合同
  | 'exhibition_display'     // 展览展示服务
  | 'investment_contract'    // 招商合同
  | 'agency_contract'        // 代理合同（展会业务通过代理商签订，对方单位=代理商档案）
  | 'other';                 // 其他

// 合同形成方式（联合类型，根据 contractNature 动态取对应枚举）
export type ContractFormation = ProcurementFormation | NonProcurementFormation;

// 招采类合同类型（Excel 招采类备注2：从前期需求自动带入）
export type ProcurementContractType =
  | 'engineering'            // 工程类
  | 'non_engineering';       // 非工程类

// 非招采类合同类型（Excel 非招采类备注1）
export type NonProcurementContractType =
  | 'engineering_construction'   // 工程类-施工
  | 'engineering_service'        // 工程类-服务
  | 'engineering_goods'          // 工程类-货物（含材料设备）
  | 'non_engineering_service'    // 非工程类-服务
  | 'non_engineering_goods'      // 非工程类-货物（含材料设备）
  | 'self_host'                  // 自办展合同（会展业务自办展览的合同）
  | 'joint_host';                // 合办展合同（会展业务合作方合办展览的合同）

// 合同类型（联合类型）
export type ContractType = ProcurementContractType | NonProcurementContractType;

// 合同性质（顶层区分：招采类 vs 非招采类）
export type ContractNature = 'procurement' | 'non_procurement';

// 合同状态
export type ContractStatus = 'draft' | 'pending' | 'approved' | 'active' | 'expired' | 'terminated';

// ====================================================================
// 合同台账记录
// ====================================================================
// 需求背景：
//   1. 列顺序严格对齐 916 文档 L50-52（26 列），其中"合同性质(contractNature)"为本项目自增区分列
//      （916L50 无但实际业务需要区分招采类 vs 非招采类合同）
//   2. "合同主要内容(mainContent)"和"合同履约评估情况(contractEvaluations)"为 916L50 有但原项目缺失的字段
//      → 2026-09-17 台账列对齐时补齐
//   3. 合同编号(contractNo) 改为手工输入，不再自动生成（commit 9d1d88b 初次改，7d88379 清理残留死函数）
//
// ⚠️ framework 采购隔离规则（重要）：
//   framework（框架协议/清单内比价）来源的采购数据，在合约管理只与"合同台账"关联（自动生成轻量记账台账），
//   不进入合同审批流、不走归档、不走履约评估。只有非 framework 采购维持完整链路：
//   招采工单 → 手工建合同 → 合同审批 → 合同台账 → 归档 → 履约评估 → 供应商考核
// ====================================================================

/** 合同归档审批面单勾选 */
export interface ArchiveChecklist {
  hasApprovalSheet: boolean;             // 审批面单
  hasReviewCopy: boolean;                // 呈阅件
  hasLegalReview: boolean;               // 律审稿
  hasApprovalDoc: boolean;               // 审批件
  hasSealedCopy: boolean;                // 盖章件
  hasBasisFile: 'yes' | 'no' | 'n/a';    // 合同签订依据文件
}

/** 合同归档记录（跨台账/归档板块共享） */
export interface ContractArchive {
  id: string;
  archiveNo: string;
  contractIds: string[];
  contractNos: string[];
  applicant: string;
  applyTime: string;
  signingDate?: string;
  effectiveDate?: string;
  terminationDate?: string;
  attachments: Attachment[];
  status: 'draft' | 'pending' | 'approved' | 'rejected';
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
  archiveChecklist?: ArchiveChecklist;
}

/** 合同预警临时忽略记录 — 合约管理员对某类预警手动忽略 N 天 */
export interface AlertOverride {
  /** 预警类型：支付占比 / 到期 / 考核 */
  type: 'paid' | 'expire' | 'eval';
  /** 忽略截止时间（ISO 日期字符串）— 过期后自动恢复预警 */
  ignoredUntil: string;
  /** 忽略原因（可选）— 合约管理员备注：如"新招选中，预计2周内落地" */
  reason?: string;
  /** 忽略人 */
  ignoredBy?: string;
  /** 忽略时间 */
  ignoredAt?: string;
}

export interface ContractLedger {
  id: string;
  contractId: string;
  contractNo: string; // 合同编码 —— ⚠️ 手工输入，不自动生成
  contractName: string; // 合同名称
  /** 合同性质（顶层区分：招采类 vs 非招采类） */
  contractNature: ContractNature;
  // ====== 主合同 / 补充协议 关系字段 ======
  /** 合同层级：主合同 / 补充协议 — 合同台账去重依据，默认 primary */
  contractTier?: 'primary' | 'supplement';
  /** 补充协议指向的主合同 id — 补充协议必填，主合同 undefined */
  parentContractId?: string;
  /** 补充协议关联的主合同编号（冗余存储方便列表显示） */
  parentContractNo?: string;
  /** 补充协议序号（如 1/2/3，冗余存储方便显示"补充#1"） */
  supplementIndex?: number;
  /** 补充协议的补充金额（可正可负）— 仅补充协议有效，主合同为 undefined */
  supplementAmount?: number;
  /** 补充类型 */
  supplementType?: 'price_change' | 'date_change' | 'scope_change' | 'other';
  // ====== 关联招采数据 ======
  demandId?: string;        // 关联采购需求 ID（合同表单"关联采购需求"下拉自动带）
  demandNo?: string;        // 关联采购需求编号
  category: ContractCategory; // 分类
  /** 合同类型（根据 contractNature 动态取对应枚举） */
  contractType: ProcurementContractType | NonProcurementContractType;
  /** 合同形成方式（根据 contractNature 动态取对应枚举） */
  formation: ContractFormation;
  winningDate?: string;          // 中标时间（招采类有效）
  isModelText?: boolean;         // 示范文本（是/否）
  demandDepartment?: string;     // 我方-需求部门
  handlingDepartment?: string;   // 我方-经办部门
  handler?: string;              // 我方-经办人
  handlerContact?: string;       // 我方单位-联系方式 🆕
  counterpartyName?: string;     // 对方单位-单位名称
  counterpartyContact?: string;  // 对方单位-负责人
  supplierId?: string;           // 关联供应商档案 ID（招采类合同从工单自动带入，非招采类手动选）
  /** 🆕 合同全局签约口径：按含税价签 or 按不含税价签（合同金额按口径自动换算） */
  priceType?: 'incl_tax' | 'excl_tax';
  /** 🆕 合同税率（用于不含税价换算；默认 0.13） */
  taxRate?: number;
  /** 🆕 物资档案默认有效合同：同一需求的多份合同（按中标供应商各签一份）只能有一份开启，可更换；物资档案/需求明细取合同价时优先取被标记的这份 */
  isProductDefault?: boolean;
  mainContent?: string;          // 合同主要内容
  signingDate?: string;          // 合同签订日期（纯 YYYY-MM-DD，向后兼容）
  effectiveDate?: string;        // 合同约定生效日期（纯 YYYY-MM-DD，向后兼容；推荐用 effectDateTime）
  terminationDate?: string;      // 合同约定终止日期
  endDate?: string;              // 合同结束日期
  expireDate?: string;           // 合同到期日期

  // 🆕 精确到时分的合同时间字段（方案 A 新增，与旧纯日期字段并存）
  /** 合同生效时间（精确到时分，如 "2026-11-24T09:30"） */
  effectDateTime?: string;
  /** 合同有效期-起始（精确到时分，长期有效时必填） */
  validityStart?: string;
  /** 合同有效期-结束（精确到时分，长期有效时为 null/undefined） */
  validityEnd?: string;
  /** 是否长期有效（默认 false；true 时 validityEnd 不填） */
  isLongTerm?: boolean;
  /** 合同到期预警开关 — 默认 true，为 false 时合同台账顶部到期预警条跳过该合同 */
  enableExpireAlert?: boolean;
  /** 合同已支付占比预警开关 — 默认 true */
  enablePaidAlert?: boolean;
  /** 合同考核到期提醒开关 — 默认 true */
  enableEvalAlert?: boolean;
  /** 合约管理员临时忽略的预警记录 — 过期自动恢复 */
  ignoredAlerts?: AlertOverride[];
  amount?: number;               // 合同金额（万元）
  /** 合同已支付金额（万元）— ⚠️ 展示值 = paidAmountBase + Σ(linkedDemandIds 需求预估金额)，聚合函数在 utils/contractAggregate.ts */
  paidAmount?: number;
  /** paidAmount 的手动基础值（万元），needContract='no' 挂账需求会自动累加 */
  paidAmountBase?: number;
  settlementAmount?: number;     // 合同结算金额（万元）
  performanceStatus?: string;    // 合同履行情况
  requisitionAmount?: number;    // 采购申请金额（元）🆕 预留，无采购申请模块时为空
  paymentDescription?: string;   // 付款情况说明
  approvalMethod?: string;       // 立项方式
  approvalRemark?: string;       // 立项方式备注
  isSettlementAudited?: boolean; // 结算审核（是/否）
  /** 是否销售合同（业务场景标记，独立于 businessCategory 资金流向分类）— 非招采类合同常用；true 时合同自动纳入「收入合同台账」 */
  isSalesContract?: boolean;
  businessCategory?: 'expense' | 'income' | 'other'; // 资金流向分类
  subType?: 'exhibition_display' | 'procurement' | 'investment'; // 细分类型
  subRemark?: string;            // 细分备注
  isOriginalSigned?: boolean;    // 原件是否签收
  archivedAttachments?: string;  // 存档附件资料
  archiveStatus?: 'not_started' | 'in_progress' | 'archived'; // 合同归档情况 🆕
  remark?: string;
  /** 是否展会现场相关（招采类合同专用）— 如：展会搭建合同、现场服务合同 */
  isOnsite?: boolean;
  status: ContractStatus;
  // 关联采购工单（招采类合同常用）
  biddingId?: string;            // 关联采购工单ID
  biddingNo?: string;            // 关联采购工单编号
  projectName?: string;          // 项目名称（从工单带入）
  /** 合同考核绑定（一个合同可加多种考核，招采类合同常用） */
  contractEvaluations?: ContractEvaluationBinding[];
  // ===== 招采类合同独有字段（contractNature='procurement' 时有效） =====
  /** 履约评价（保证金/质保金）：是则自动关联履约评价流程 */
  guaranteeEvaluation?: { isOpen: boolean; guaranteeType?: string };
  /** 考核管理：可多选（单个项目考核 / 月度 / 季度）— 自动关联供应商考核流程 */
  assessmentManagement?: ('single_project' | 'monthly' | 'quarterly')[];
  /** 年度评价：是则自动关联供应商年度评价流程 */
  yearlyEvaluation?: boolean;
  // ===== 非招采类合同独有字段（contractNature='non_procurement' 时有效） =====
  /** 履约保证金（Excel 非招采类备注3：只有合同形成方式='exhibition_service' 时此门控才生效） */
  performanceBond?: {
    /** 门控：合同形成方式是否为展览服务（由非招采类表单自动控制） */
    gateByFormation: boolean;
    /** 开关：是否收取履约保证金 */
    isEnabled: boolean;
    amount?: number;       // 保证金金额（万元）
    receiveDate?: string;  // 收款时间
  };
  /** 🆕 是否敞口合同：勾选后合同付款申请的支付金额可超过合同总金额（如框架类持续采购合同）；不勾选则累计付款不得超过合同总金额 */
  isOpenAmount?: boolean;
  /** 🆕 对方收款信息（对公三要素，非必填，三处合同表单可填，付款申请时自动带出） */
  payeeAccountName?: string;      // 对方开户户名（对公户名，默认=对方单位名）
  payeeBankName?: string;         // 对方开户行名称
  payeeBankAccountNo?: string;    // 对方银行账号
  /**
   * 反查：needContract='no' 且挂在本合同上的采购需求 ID 列表
   * 立项确认 needContract='no' + 选合同时自动追加；解绑时移除
   * 用于 paidAmount 自动聚合 + 合同详情 tab 展示关联需求
   */
  linkedDemandIds?: string[];
  /** 🆕 PL-01: 精确关联到需求明细行（可选，老合同自动空数组；多条合同可关联同一明细） */
  detailLinks?: Array<{
    demandId: string;
    demandNo?: string;
    detailId: string;
    /** 🆕 按中标记录签约：该合同选用的中标供应商 ID */
    supplierId?: string;
    /** 🆕 按中标记录签约：该家中标单价（合同金额 = Σ 单价×数量 的取数依据） */
    unitPrice?: number;
    /** 🆕 签约口径：按含税价签（用 unitPrice 原值）或按不含税价签（unitPrice / (1 + taxRate)） */
    priceType?: 'incl_tax' | 'excl_tax';
    /** 🆕 不含税单价（不含税签时 = unitPrice / (1 + taxRate)，含税签时空） */
    unitPriceExcludingTax?: number;
  }>;
}

// ===== 合约管理 label 常量（Excel 原始选项）=====
export const PROCUREMENT_FORMATION_LABELS: Record<ProcurementFormation, string> = {
  legal_bidding: '法定招标',
  voluntary_bidding: '自愿招标',
  state_owned_xunbi: '国企采购-询比采购',
  state_owned_jingjia: '国企采购-竞价采购',
  state_owned_tanpan: '国企采购-谈判采购',
  state_owned_direct: '国企采购-直接采购',
  state_owned_framework: '国企采购-框架协议采购',
  state_owned_mall: '国企采购-电子商城采购',
};

export const NON_PROCUREMENT_FORMATION_LABELS: Record<NonProcurementFormation, string> = {
  exhibition_host: '展览服务-主办合同',
  exhibition_venue: '展览服务-主场合同',
  exhibitor_contract: '展览服务-参展商合同',
  exhibition_display: '展览展示服务',
  investment_contract: '招商合同',
  agency_contract: '代理合同',
  other: '其他',
};

export const PROCUREMENT_CONTRACT_TYPE_LABELS: Record<ProcurementContractType, string> = {
  engineering: '工程类',
  non_engineering: '非工程类',
};

export const NON_PROCUREMENT_CONTRACT_TYPE_LABELS: Record<NonProcurementContractType, string> = {
  engineering_construction: '工程类-施工',
  engineering_service: '工程类-服务',
  engineering_goods: '工程类-货物（含材料设备）',
  non_engineering_service: '非工程类-服务',
  non_engineering_goods: '非工程类-货物（含材料设备）',
  self_host: '自办展合同',
  joint_host: '合办展合同',
};

export const ARCHIVE_STATUS_LABELS: Record<'not_started' | 'in_progress' | 'archived', string> = {
  not_started: '未开始',
  in_progress: '进行中',
  archived: '已归档',
};

export const BUSINESS_CATEGORY_LABELS: Record<'expense' | 'income' | 'other', string> = {
  expense: '支出合同',
  income: '收入合同',
  other: '其他合同',
};

// ==================== 代理商档案 ====================
/**
 * 代理商（展会业务代理合作方，独立于供应商档案的独立模块）
 * 代理合同（NonProcurementFormation='agency_contract'）的对方单位从这里下拉选择；
 * 付款申请的收款账户信息（开户行/账号）也从这里带出
 */
export interface SupplierAgent {
  id: string;
  code: string;                 // 代理商编号（手工输入）
  name: string;                 // 代理商名称
  contact: string;              // 联系人
  phone: string;                // 联系电话
  address: string;              // 地址
  bankName?: string;            // 开户行（付款申请收款账户带出用）
  bankAccountNo?: string;       // 银行账号
  businessScope?: string;       // 代理范围/经营范围
  status: 'enabled' | 'disabled';
  remark?: string;
  createTime: string;
  creator?: string;
}

// ==================== 付款申请 ====================
/** 付款申请状态：草稿 → 提交待审批 → 通过/驳回（与合同归档审批模式一致） */
export type PaymentRequestStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export const PAYMENT_REQUEST_STATUS_LABELS: Record<PaymentRequestStatus, string> = {
  draft: '草稿',
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
};

/** 付款申请附件分类：payment_material=付款说明材料（合同条款/进度单/结算单）；invoice_image=票据影像（图片）；invoice_pdf=发票 PDF；invoice_xml=发票 XML（数电票 PDF+XML 双格式归档） */
export type PaymentAttachmentType = 'payment_material' | 'invoice_image' | 'invoice_pdf' | 'invoice_xml';

export const PAYMENT_ATTACHMENT_TYPE_LABELS: Record<PaymentAttachmentType, string> = {
  payment_material: '付款说明材料',
  invoice_image: '票据影像',
  invoice_pdf: '发票 PDF',
  invoice_xml: '发票 XML',
};

/** 付款申请附件条目（分类 + 文件，文件复用项目 Attachment idb 存储体系） */
export interface PaymentAttachment {
  type: PaymentAttachmentType;
  file: Attachment;
}

/**
 * 直传发票登记（财务付款管理 > 发票管理，2026-12-15 新增）
 * 不挂付款单的自有发票登记（纸质发票扫描件/进项发票等）：独立底座 manualInvoices，
 * 与付款单【影像】汇入的发票在发票管理页合并展示；直传发票可删除，付款单汇入的不可删（去源头管理）。
 * 要素（发票号码/开票日期/销方单位/金额/税额/备注）均选填，仅用于检索与展示。
 */
export interface IManualInvoice {
  id: string;
  kind: Exclude<PaymentAttachmentType, 'payment_material'>; // 发票 PDF / 发票 XML / 票据影像
  file: Attachment;
  invoiceNo?: string;                // 发票号码
  issueDate?: string;                // 开票日期
  sellerName?: string;               // 销方单位
  amount?: number;                   // 金额（元，含税）
  taxAmount?: number;                // 税额（元）
  remark?: string;                   // 备注
  uploader?: string;                 // 上传人
  uploadTime: string;                // 上传时间
}

/**
 * 付款申请（按合同付款）
 * 范围限定：自办展/合办展合同 + 形成方式=代理合同（收款方=代理商）
 * 对方单位信息与收款账户从代理商档案自动带出并留存快照（档案后续修改不影响已提交申请）
 */
export interface PaymentRequest {
  id: string;
  paymentNo: string;              // 付款申请编号（自动生成 FK+YYYYMMDD+3位）
  contractId: string;             // 关联合同 ID
  contractNo: string;             // 合同编号
  contractName: string;           // 合同名称
  contractType?: string;          // 合同类型（self_host/joint_host）
  formation?: string;             // 合同形成方式（agency_contract）
  agentId?: string;               // 代理商档案 ID
  counterpartyName: string;       // 对方名称（=代理商名称）
  counterpartyAddress?: string;   // 对方地址
  counterpartyContact?: string;   // 对方联系人
  counterpartyPhone?: string;     // 对方联系电话
  bankName?: string;              // 对方开户行（收款账户）
  bankAccountNo?: string;         // 对方银行账号（收款账户）
  contractAmount: number;         // 合同金额（元）
  paidPercent?: number;           // 本次付款比例（%）：历史自办展付款申请（已下线）使用；合同付款申请金额直填不写入，仅旧单据展示
  requestAmount: number;          // 本次申请付款 = 合同金额 × 比例（元，自动计算）
  /** 经办信息：openAdd 默认取当前登录账号（部门=账号部门、经办人=账号姓名，可改）；选/换合同不覆盖（2026-12-17 用户拍板口径）；原「支出部门 expenseDepartment/费用类型 expenseType」已废止（persist v43 迁移） */
  handlingDepartment?: string;    // 经办部门（默认当前账号，可改）
  handler?: string;               // 经办人（默认当前账号，可改）
  /** 🆕 所属项目：选合同后从合同 projectName 带出快照（招采合同取关联需求项目，非招采/自办展手填），可编辑，非必填 */
  projectName?: string;
  summary?: string;               // 合同摘要
  remark?: string;                // 备注
  attachments?: PaymentAttachment[]; // 付款说明材料（合同付款条款/进度确认单/结算单等）
  /** 🆕 付款类型：contract=按合同付款（历史自办展代理合同比例付款，页面已下线）；non_contract=非合同付款（质保金/履约保证金）；contract_general=合同付款申请（招采/非招采支出类执行中合同，金额直填+敞口校验） */
  paymentKind?: 'contract' | 'non_contract' | 'contract_general';
  /** 🆕 合同付款申请：收付款账户对公三要素（收款侧可从合同「对方收款信息」带出；付款侧为我方出账账户） */
  receiptAccountName?: string;    // 收款户名（对方开户名称）
  receiptBankName?: string;       // 收款开户行
  receiptBankAccountNo?: string;  // 收款银行账号
  payAccountName?: string;        // 付款户名（我方出账名称）
  payBankName?: string;           // 付款开户行（我方）
  payBankAccountNo?: string;      // 付款银行账号（我方出账）
  /** 🆕 发票登记（合同付款申请，非必填；原自办展付款申请已下线、非合同付款退款性质不登记）：价税分离口径 税额=付款金额÷(1+税率)×税率 */
  invoiceIsVat?: boolean;         // 是否增值税专用发票
  invoiceTaxRate?: number;        // 税率（%，如 13/9/6/3/0）
  invoiceTaxAmount?: number;      // 税额（元，按付款金额自动价税分离可手改）
  /** 🆕 非合同付款的保证金类型：warranty=质保金；performance_bond=履约保证金 */
  bondType?: 'warranty' | 'performance_bond';
  totalAppliedAmount?: number;    // 累计申请付款（保存时自动聚合该合同全部已提交申请，含本笔）
  status: PaymentRequestStatus;
  applicant?: string;
  createTime?: string;
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
}

// ==================== 费用报销付款申请 ====================

/** 报销类型（模板）：差旅费 / 业务招待费 / 办公费 / 后勤费（配置化，可扩展） */
export type ReimburseType = 'travel' | 'hospitality' | 'office' | 'logistics';

export const REIMBURSE_TYPE_LABELS: Record<ReimburseType, string> = {
  travel: '差旅费',
  hospitality: '业务招待费',
  office: '办公费',
  logistics: '后勤费',
};

/** 报销单审批状态（与付款申请审批流一致） */
export type ReimburseStatus = 'draft' | 'pending' | 'approved' | 'rejected';

export const REIMBURSE_STATUS_LABELS: Record<ReimburseStatus, string> = {
  draft: '草稿',
  pending: '审批中',
  approved: '已通过',
  rejected: '已驳回',
};

/** 收款对象：员工（报销人本人）/ 供应商 */
export type ReimbursePayeeKind = 'employee' | 'supplier';

/** 差旅 · 长途交通票明细行 */
export interface TravelTicketItem {
  id: string;
  departDate: string;      // 出发日期
  arriveDate: string;      // 到达日期
  from: string;            // 出发地点
  to: string;              // 到达地点
  vehicle: string;         // 交通工具：飞机/高铁/火车/汽车/轮船/其他
  tax: number;             // 税金
  amount: number;          // 金额(含税)
}

/** 差旅 · 住宿费用明细行 */
export interface HotelItem {
  id: string;
  isSpecialInvoice: boolean; // 是否开出增值税专用发票
  tax: number;               // 税金
  amount: number;            // 住宿金额(含税)
}

/** 差旅 · 出差补贴明细行（金额支持自动试算 + 手改） */
export interface AllowanceItem {
  id: string;
  mealAllowance: number;            // 伙食补贴(人/天)
  localTransportAllowance: number;  // 市内交通补贴(人/天)
  people: number;                   // 出差人数
  days: number;                     // 出差天数
  amount: number;                   // 出差补贴金额
}

/** 通用费用明细行（其他费用 / 业务招待 / 办公 / 后勤共用） */
export interface GeneralExpenseItem {
  id: string;
  expenseItem: string;         // 费用项目
  isSpecialInvoice: boolean;   // 是否开出增值税专用发票
  tax: number;                 // 税金
  amount: number;              // 金额(含税)
  description?: string;        // 费用说明
}

/** 费用报销付款申请单（按报销类型模板出具分组明细） */
export interface ExpenseReimbursement {
  id: string;
  reimburseNo: string;             // 单据编号（BX 前缀）
  reimburseType: ReimburseType;
  reimburseDate: string;           // 单据日期
  applicant: string;               // 报销人
  department: string;              // 报销人部门
  company: string;                 // 报销单位
  payeeKind: ReimbursePayeeKind;   // 收款对象
  payeeName: string;               // 收款人
  bankAccount?: string;            // 收款人银行账户
  bankName?: string;               // 开户行名称
  contactPhone?: string;           // 联系方式
  supplierId?: string;             // 供应商（收款对象=供应商时）
  supplierName?: string;
  reason?: string;                 // 报销事由 / 出差事由
  /** 🆕 所属项目：费用报销无合同选择环节，纯手输，可编辑，非必填 */
  projectName?: string;
  // 差旅专用
  travelPeople?: number;           // 出差人数
  travelDays?: number;             // 出差天数
  // 业务招待专用
  expenseDescription?: string;     // 费用说明（招待事由）
  expenseBearDepartment?: string;  // 费用承担部门
  // 明细（按模板渲染）
  travelTickets?: TravelTicketItem[];
  hotelItems?: HotelItem[];
  allowanceItems?: AllowanceItem[];
  generalItems?: GeneralExpenseItem[];
  totalAmount: number;             // 合计金额（自动汇总）
  attachments?: PaymentAttachment[]; // 报销附件（发票/行程单/验收单等，最多 10 个）
  /** 🆕 借款冲抵（2026-12-15）：报销审批通过时报销合计全额优先冲抵所选借款单剩余未还款（不超过余额），实付金额 = totalAmount - offsetAmount */
  offsetLoanIds?: string[];          // 勾选冲抵的借款单 id（审批通过时按顺序分摊核销借款单 repaidAmount）
  offsetAmount?: number;             // 冲抵金额快照（审批通过时核销，草稿/审批中仅预占校验）
  remark?: string;
  status: ReimburseStatus;
  // 付款（审批通过后独立闭环标记，不进入合同付款申请表）
  payStatus?: 'unpaid' | 'paid';
  payTime?: string;
  payer?: string;
  // 审批
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
  createTime?: string;
}

// ==================== 借款申请 / 还款申请（财务付款管理） ====================

/** 借款/还款申请审批状态（复用费用报销审批流：草稿 → 提交待审批 → 通过/驳回） */
export type LoanStatus = 'draft' | 'pending' | 'approved' | 'rejected';

/**
 * 借款申请（财务付款管理 > 借款申请，2026-12-15 新增）
 * 员工因公事前预借备用金（差旅预借/活动备用金等）：源头单据（无上游单据）；
 * 已还款金额 = 还款申请（审批通过）+ 报销冲抵（审批通过）实时累计；剩余未还款 = 借款金额 - 已还款金额
 */
export interface ILoanRequest {
  id: string;
  loanNo: string;                    // 借款申请编号（JK + YYYYMMDD + 3位）
  loanDate: string;                  // 借款日期
  handler: string;                   // 经办人（借款员工本人）
  department: string;                // 经办人部门
  loanAmount: number;                // 借款金额（元）
  expectedRepayDate?: string;        // 预计还款日期
  reason: string;                    // 借款事由
  // 收款账户三要素（借款打款给经办人本人，复用费用报销收款信息模式）
  receiptAccountName?: string;       // 收款户名（默认经办人）
  receiptBankName?: string;          // 收款开户行
  receiptBankAccountNo?: string;     // 收款银行账号
  /** 已还款金额：还款申请/报销冲抵审批通过时累计（核销），初始 0 */
  repaidAmount: number;
  attachments?: Attachment[];        // 借款附件（借款审批单/借据等，最多 10 个）
  remark?: string;
  status: LoanStatus;
  applicant?: string;                // 提单人
  createTime?: string;
  // 付款（审批通过后独立付款闭环，同费用报销，不进合同付款申请表）
  payStatus?: 'unpaid' | 'paid';
  payTime?: string;
  payer?: string;
  // 审批
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
}

/**
 * 还款申请（财务付款管理 > 还款申请，2026-12-15 新增）
 * 员工归还借款：必须关联一张未还清借款单核销；审批通过时累计借款单已还款金额。
 * 还款为公司收款（资金流入），不产生付款打款。
 */
export interface IRepaymentRequest {
  id: string;
  repayNo: string;                   // 还款申请编号（HK + YYYYMMDD + 3位）
  repayDate: string;                 // 还款日期
  loanId: string;                    // 关联借款单 id（必须未还清）
  loanNo: string;                    // 借款单号快照
  handler: string;                   // 经办人（还款员工本人）
  department: string;                // 经办人部门
  repayAmount: number;               // 还款金额（≤借款单剩余未还款）
  reason: string;                    // 还款事由
  attachments?: Attachment[];        // 还款凭证附件（转账回单/收据等，最多 10 个）
  remark?: string;
  status: LoanStatus;
  applicant?: string;
  createTime?: string;
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
}

// ==================== 非合同付款申请 ====================

/** 候选合同来源：招采类（履约评价 + 履约评估考核合格）/ 非招采类（勾选收取履约保证金） */
export type NonContractPaySource = 'procurement_eval' | 'non_procurement_bond';

/** 付款大类：退款类（退还收取的保证金/押金）/ 付款类（正常支付） */
export type NonContractPayCategory = 'refund' | 'payment';

/** 退款类型（退款类下固定三选） */
export const NON_CONTRACT_REFUND_TYPES = ['合同履约保证金', '押金', '通用押金'] as const;

/** 付款类型（付款类下举例下拉，后续可调整选项） */
export const NON_CONTRACT_PAYMENT_TYPES = ['服务费', '货款', '工程款', '设备款', '其他'] as const;

/** 非合同付款申请单（独立数据底座，不进 paymentRequests） */
export interface NonContractPayment {
  id: string;
  requestNo: string;                 // 申请编号（NHT 前缀）
  /** 合同来源：仅退款类型=「合同履约保证金」时必选合同带出；押金/通用押金退款与付款类不选合同（2026-12-15 选合同条件化） */
  contractSource?: NonContractPaySource;
  contractId?: string;
  contractNo?: string;
  contractName?: string;
  counterpartyName?: string;         // 供应商单位（挂合同时从合同带出；无合同单保存时回填收款户名）
  contractAmount?: number;
  /** 🆕 所属项目：选合同后从合同 projectName 带出快照，合同无值可手填，可编辑，非必填 */
  projectName?: string;
  // 合同履约评价 / 保证金信息快照
  perfRecordDate?: string;           // 招采类：合格履约评估记录日期
  bondAmount?: number;               // 非招采类：保证金金额（默认付款金额来源）
  bondReceiveDate?: string;          // 非招采类：保证金收款时间
  // 付款信息
  payCategory: NonContractPayCategory;
  payType: string;                   // 退款类型（固定三选）或付款类型（举例下拉）
  requestAmount: number;             // 本次付款金额（非招采默认=保证金金额）
  /** 🆕 收付款账户对公三要素（收款侧可从合同「对方收款信息」带出；付款侧为我方出账账户） */
  receiptAccountName?: string;       // 收款户名（对方开户名称）
  receiptBankName?: string;          // 收款开户行
  receiptBankAccountNo?: string;     // 收款银行账号
  payAccountName?: string;           // 付款户名（我方出账名称）
  payBankName?: string;              // 付款开户行（我方）
  payBankAccountNo?: string;         // 付款银行账号（我方出账）
  description?: string;              // 付款说明
  /** 🆕 发票登记三字段（仅付款类，2026-12-15 财务口径：专票选税率自动算税额可手改、普票税率禁用清空税额手填且金额变化不重算；
   *  发票 PDF+XML 走操作项【影像】成对上传并汇入发票管理；退款类不涉及发票） */
  invoiceIsVat?: boolean;
  invoiceTaxRate?: number;
  invoiceTaxAmount?: number;
  /** 🆕 附件（付款说明材料/票据影像/发票 PDF+XML，2026-12-15 影像项上线；票据类文件汇入发票管理） */
  attachments?: PaymentAttachment[];
  status: 'draft' | 'pending' | 'approved' | 'rejected';
  applicant?: string;
  createTime?: string;
  approver?: string;
  approveTime?: string;
  approveRemark?: string;
}

// ==================== 合同考核绑定 ====================

export type ContractEvaluationFrequency =
  | 'once'         // 单次（如项目结束后考核）
  | 'monthly'      // 月度
  | 'quarterly'    // 季度
  | 'yearly'       // 年度
  | 'contract_end'; // 合同到期前 N 天

/** 合同-考核绑定（一个合同可绑定多种考核） */
export interface ContractEvaluationBinding {
  id: string;
  /** 考核类型 */
  kind: EvaluationType;
  /** 绑定的模板 ID */
  templateId: string;
  templateName?: string;
  /** 提醒频率 */
  frequency: ContractEvaluationFrequency;
  /** 下次提醒时间 */
  nextRemindDate?: string;
  /** 最后一次考核日期 */
  lastEvaluatedDate?: string;
  /** 下次提醒前提前天数（默认 7） */
  advanceDays?: number;
  /** 备注 */
  remark?: string;
  createTime: string;
  creator?: string;
}

// ==================== 合同提醒设置 ====================

/** 单种考核类型的提醒配置 */
export interface EvalReminderConfig {
  enabled: boolean;
  /** 提前多少天开始提醒 */
  days: number;
}

/** 全局预警设置（store 持久化，覆盖全景预警中心全部 6 种预警） */
export interface ContractReminderSettings {
  /** 已支付金额占比预警阈值（%） */
  paidThreshold: number;
  /** 合同到期日提前提醒天数 */
  expireDays: number;
  /** 各考核类型独立提醒配置 */
  eval: {
    monthly: EvalReminderConfig;
    quarterly: EvalReminderConfig;
    yearly: EvalReminderConfig;
    project_single: EvalReminderConfig;
    contract_performance: EvalReminderConfig;
  };
  /** 供应商资质到期提前提醒天数（资质到期前 N 天 / 已过期 N 天内都触发） */
  supplierQualDays: number;
  /** 招采截止临近提醒天数（框架目录内比价标截止前 N 天内触发） */
  biddingEndDays: number;
  /** 合同归档逾期判断天数（合同终止/完成后 N 天仍未归档 → 逾期） */
  archiveOverdueDays: number;
  /** 🆕 需求新签合同超期提醒天数：needContract='yes' 需求立项审批通过后 N 天仍未签合同（无关联合同）→ 触发预警（老缓存缺字段用 ?? 30 兜底） */
  demandContractDays?: number;
}

/** 全局预警设置默认值 */
export const DEFAULT_CONTRACT_REMINDER_SETTINGS: ContractReminderSettings = {
  paidThreshold: 80,
  expireDays: 30,
  eval: {
    monthly:            { enabled: true,  days: 7 },
    quarterly:          { enabled: true,  days: 10 },
    yearly:             { enabled: true,  days: 30 },
    project_single:     { enabled: true,  days: 7 },
    contract_performance: { enabled: true,  days: 15 },
  },
  supplierQualDays: 30,
  biddingEndDays: 3,
  archiveOverdueDays: 30,
  demandContractDays: 30,
};

/** 考核类型 → 提醒配置 key 映射（过滤掉 warranty/single 兼容类型） */
export const EVAL_REMINDER_KINDS: EvaluationType[] = [
  'monthly',
  'quarterly',
  'yearly',
  'project_single',
  'contract_performance',
];

// ==================== 🆕 付款账户基本户管理（基础资料） ====================

/**
 * 我方出账银行账户档案：付款申请（合同付款/非合同付款/费用报销）付款账户三要素的统一来源。
 * 标记 isPrimary=true 的账户为「基本户」（全局唯一），新增付款申请默认带出（可手改）。
 * 口径沿用 2026-12-14 拍板：不加联行号。
 */
export interface IPaymentAccount {
  id: string;
  alias?: string;                 // 账户别名（如：基本户 / 一般户-建行）
  accountName: string;            // 付款户名（对公户名）
  bankName: string;               // 付款开户行（含支行）
  bankAccountNo: string;          // 付款银行账号
  isPrimary?: boolean;            // 是否基本户（默认账户，全局唯一标记）
  status?: 'active' | 'disabled'; // 状态：active=启用 / disabled=停用（停用账户不参与默认带出）
  remark?: string;                // 备注
  createTime?: string;            // 创建时间
}

// 采购订单状态
export type ProcurementOrderStatus = 'draft' | 'pending' | 'approved' | 'sent' | 'completed' | 'cancelled';

// 采购订单明细
export interface ProcurementOrderDetail {
  id: string;
  orderId: string;
  productId: string;
  productCode: string;
  productName: string;
  specification?: string;
  unit: string;
  quantity: number;
  deliveredQuantity?: number; // 仓库已入库数量（仓库模块确认入库时累加）
  unitPrice?: number;
  amount?: number;
  deliveryDate?: string;
  remark?: string;
  // 公开招聘字段
  winningSupplierId?: string; // 中标供应商ID
  winningSupplierName?: string; // 中标供应商名称
  taxRate?: number; // 税率（如 0.13 表示13%）
  unitPriceIncludingTax?: number; // 含税单价
  taxAmount?: number; // 税额
}

// 采购订单
export interface ProcurementOrder {
  id: string;
  orderNo: string;
  sourceType?: 'framework' | 'one_time' | 'public_recruit' | 'framework_bidding' | 'bidding' | 'direct'; // 订单来源
  demandId?: string; // 关联采购需求
  demandNo?: string;
  contractId?: string; // 关联合同
  contractNo?: string;
  supplierId?: string;
  supplierName?: string;
  status: ProcurementOrderStatus;
  createTime: string;
  creator: string;
  creatorDept?: string; // 创建人部门
  handler?: string; // 经办人
  handlingDepartment?: string; // 经办部门
  approveTime?: string;
  approver?: string;
  deliveryDate?: string; // 整体要求交货日期
  deliveryAddress?: string; // 交付地址
  contactPerson?: string; // 联系人
  contactPhone?: string; // 联系电话
  sender?: string; // 订单发送人
  senderContact?: string; // 订单发送人联系方式
  sentTime?: string; // 发送时间
  completionTime?: string; // 完成时间
  remark?: string;
  details: ProcurementOrderDetail[];
  attachments?: Attachment[];
  approvalHistory?: ApprovalRecord[];
}

// 采购订单变更记录
export interface ProcurementOrderChange {
  id: string;
  orderId: string;
  changeNo: string;
  changeReason: string;
  changeTime: string;
  changer: string;
  beforeDetails: ProcurementOrderDetail[];
  afterDetails: ProcurementOrderDetail[];
  status: 'pending' | 'approved' | 'rejected';
  approveTime?: string;
  approver?: string;
}

// 验收记录（按招采需求发起，物资类 / 服务类分两套明细 schema）
export type InspectionAcceptanceType = 'goods' | 'service';
export type InspectionPhase = 'preliminary' | 'final'; // 初验 / 终验（物资类不使用 phase）

// 物资类验收明细（只读展示仓库已入库数量 + 确认验收）
export type GoodsQualityConclusion = 'pass' | 'conditional_pass' | 'fail';

export interface InboundSourceRef {
  inboundOrderId: string;
  inboundOrderNo: string;
  inboundDetailId: string;
  positionName?: string;
  confirmTime?: string;
  confirmer?: string;
}

export interface GoodsInspectionRow {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  specification?: string;
  unit: string;
  demandQuantity: number;      // 需求数量
  orderedQuantity: number;     // 下单数量
  deliveredQuantity: number;   // 仓库已入库数量（from ProcurementOrderDetail.deliveredQuantity）
  verifiedQuantity: number;    // 本次验收确认数量（<= deliveredQuantity）
  unitPrice?: number;          // 单价（from ProcurementOrderDetail.unitPrice）
  amount?: number;             // 金额（from ProcurementOrderDetail.amount）
  qualityConclusion?: GoodsQualityConclusion; // 验收结论：通过 / 有条件通过 / 不通过
  inboundSources?: InboundSourceRef[]; // 本物品对应的入库来源（from InboundOrder.details 反查 productId）
  remark?: string;
}

// 服务/项目类验收明细（里程碑 + 完成情况 + 签证）
export interface ServiceInspectionRow {
  id: string;
  milestone: string;            // 里程碑名称
  contractRequirement: string;  // 合同要求
  completionStatus: 'not_started' | 'in_progress' | 'completed' | 'delayed'; // 完成状态
  completionRate?: number;      // 完成度 0-100
  completionDescription?: string; // 本次完成情况描述
  visaNo?: string;              // 签证单号
  photoUrl?: string;            // 验收照片/附件引用
  conclusion: 'pass' | 'conditional_pass' | 'fail'; // 验收结论
  remark?: string;
}

export interface ProcurementInspection {
  id: string;
  inspectionNo: string;
  // ========== 关联链路 ==========
  demandId?: string;           // 关联招采需求（主入口）
  demandNo?: string;
  orderId?: string;            // 关联采购订单
  orderNo?: string;
  contractId?: string;         // 关联合同（从需求 / 订单自动带出）
  contractNo?: string;
  contractName?: string;
  supplierId?: string;
  supplierName?: string;
  // ========== 类型 / 阶段 ==========
  acceptanceType: InspectionAcceptanceType; // goods=物资类 / service=服务类
  demandType?: ProcurementDemandType;       // 冗余存一份方便展示
  phase?: InspectionPhase;                  // 初验 / 终验（仅 service 用）
  // ========== 验收主体 ==========
  inspectionDate: string;
  inspector: string;
  inspectorDept?: string;
  status: 'draft' | 'pending' | 'approved' | 'rejected';
  remark?: string;
  goodsDetails?: GoodsInspectionRow[];    // 物资类专属
  serviceDetails?: ServiceInspectionRow[]; // 服务类专属
  attachments?: Attachment[];
  approveTime?: string;
  approver?: string;
  approvalHistory?: ApprovalRecord[];
  // ========== 服务/施工类通用验收表字段（贴合 Word 模板）==========
  templateId?: string;                      // 验收模板 ID（从 inspectionTemplates 注册中心选）
  acceptanceItems?: string;               // 验收项目（从需求自动带出，可编辑）
  acceptanceTime?: string;                // 验收时间（日期）
  acceptanceContent?: string;             // 验收内容（多行文本）
  isQualified?: boolean | null;            // 合格=true / 不合格=false
  // ===== 审批意见（仅服务类，本演示系统只展示说明，不接审批引擎）=====
  deptCountersignOpinion?: string;         // 部门会签意见
  adminDeptOpinion?: string;              // 综合管理部意见
  leaderOpinion?: string;                 // 公司领导意见
}

export interface FrozenExhibition {
  id: string;
  exhibitionName: string;
  operator: string;
  operateTime: string;
  remark?: string;
}

export interface FreezeLog {
  id: string;
  exhibitionNames: string[];
  operateType: 'freeze' | 'unfreeze';
  operator: string;
  operateTime: string;
  remark?: string;
}

// ==================== 会议纪要类型 ====================

export interface MeetingNoteItem {
  id: string;
  content: string;
}

export interface MeetingNote {
  id: string;
  meetingDate: string;
  title?: string;
  items: MeetingNoteItem[];
  images: string[]; // base64
  createdAt: string;
  updatedAt: string;
}

// ==================== 合同文本管理类型 ====================

export type ContractTextType = 'model' | 'non_model';
export type ContractTextStatus = 'draft' | 'active' | 'archived';

export interface ContractText {
  id: string;
  name: string;
  type: ContractTextType;
  category: ContractCategory;
  content: string;
  structure?: TemplateComponent[];
  version: number;
  status: ContractTextStatus;
  isModel?: boolean;
  baseTemplateId?: string;
  supplements: TextSupplement[];
  attachments: Attachment[];
  annotations: TextAnnotation[];
  creator: string;
  createTime: string;
  updater?: string;
  updateTime?: string;
  remark?: string;
}

export interface TextSupplement {
  id: string;
  title: string;
  content: string;
  sort: number;
}

export interface TextAnnotation {
  id: string;
  textId: string;
  version: number;
  position?: string;
  content: string;
  author: string;
  createTime: string;
  isResolved: boolean;
  resolvedBy?: string;
  resolvedTime?: string;
}

export interface ContractTextVersion {
  id: string;
  textId: string;
  version: number;
  content: string;
  structure?: TemplateComponent[];
  supplements: TextSupplement[];
  changeLog: string;
  createTime: string;
  creator: string;
}

// ==================== 考核评价类型 ====================

/** 考核/评价类型（按评价表模版文件夹结构组织） */
export type EvaluationType =
  | 'project_single'      // 单个项目考核（考核管理）
  | 'monthly'             // 月度考核（考核管理）
  | 'quarterly'           // 季度考核（考核管理）
  | 'yearly'              // 年度评价
  | 'contract_performance' // 合同履约评价
  | 'warranty'            // 质保履约（兼容旧数据）
  | 'single';             // 兼容旧数据（同 project_single）

export type EvaluationStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'completed';

export interface EvaluationIndicator {
  id: string;
  name: string;
  category: string;
  weight: number;
  maxScore: number;
  description?: string;
}

export interface EvaluationTemplate {
  id: string;
  name: string;
  type: EvaluationType;
  indicators: EvaluationIndicator[];
  totalWeight: number;
  description?: string;
  creator: string;
  createTime: string;
  updateTime?: string;
  isDefault?: boolean;
  /** 是否系统内置（不可删除、不可直接编辑指标） */
  isBuiltin?: boolean;
  /** 从哪个内置模板克隆而来（可追溯） */
  clonedFrom?: string;
}

export interface EvaluationScoreItem {
  indicatorId: string;
  indicatorName: string;
  score: number;
  weight: number;
  weightedScore: number;
  comment?: string;
}

export interface EvaluationRecord {
  id: string;
  templateId: string;
  templateName: string;
  supplierId: string;
  supplierName: string;
  contractId?: string;
  contractNo?: string;
  projectName?: string;
  type: EvaluationType;
  scores: EvaluationScoreItem[];
  totalScore: number;
  evaluator: string;
  evaluationDate: string;            // 兼容保留，取 start 或开始日期
  evaluationDateStart?: string;      // 评估时间区间 - 开始
  evaluationDateEnd?: string;        // 评估时间区间 - 结束
  applyDept?: string;                // 申请部门（取创建人当前部门）
  result?: 'pass' | 'fail';          // 合约履约评估简化后：pass=合格 fail=不合格
  status: EvaluationStatus;
  attachments?: Attachment[];
  approvalHistory?: Array<{
    approver: string;
    action: 'approved' | 'rejected' | 'pending';
    time: string;
    comment?: string;
  }>;
  remark?: string;
}

export const EVALUATION_TYPE_LABELS: Record<EvaluationType, string> = {
  project_single: '单个项目考核',
  single: '单个项目考核',        // 兼容旧数据
  monthly: '月度考核',
  quarterly: '季度考核',
  yearly: '年度评价',
  contract_performance: '合同履约评价',
  warranty: '质保履约考核',
};

/** 考核大类分组（用于模板管理 tab） */
export const EVALUATION_TYPE_GROUPS: Record<string, { label: string; types: EvaluationType[] }> = {
  assessment: {
    label: '考核管理',
    types: ['project_single', 'single', 'monthly', 'quarterly'],
  },
  yearly: {
    label: '年度评价',
    types: ['yearly'],
  },
  contract: {
    label: '合同履约评价',
    types: ['contract_performance'],
  },
  other: {
    label: '其他',
    types: ['warranty'],
  },
};

export const EVALUATION_STATUS_LABELS: Record<EvaluationStatus, string> = {
  draft: '草稿',
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
  completed: '已完成',
};
