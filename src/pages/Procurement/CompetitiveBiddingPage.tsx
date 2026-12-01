import { useEffect, useMemo, useRef, useState } from 'react';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import Modal from '@/components/common/Modal';
import SupplierPickerModal from '@/components/common/SupplierPickerModal';
import DemandPickerModal from '@/components/common/DemandPickerModal';
import SearchableSelect from '@/components/common/SearchableSelect';
import TimePickerModal from '@/components/common/TimePickerModal';
import { useStore } from '@/store/useStore';
import { genSerialNo, SERIAL_CONFIG } from '@/utils/serialNumber';
import { exportOfflineList, parseOfflineList } from '@/utils/excelImport';
// 🆕 PL-01: 招采执行多供应商报价展开 ↔ 需求明细 ↔ 合同聚合函数
import { computeDetailStatus, formatYuan } from '@/utils/detailContractAggregate';
import { MOCK_BIDDINGS, MOCK_SUPPLIER_QUOTES } from '@/mock/biddingMockData';
import type {
  Bidding, BiddingQuote, BiddingItem, BiddingQuoteDetail,
  ProcurementDemand, Attachment, BiddingProcurementMethod, ProcurementOrder,
  OfflineDetailItem, Supplier,
} from '@/types';
import { BIDDING_METHOD_LABEL } from '@/types';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';

/**
 * 采购方式下拉选项（10 种，对齐 916 文档 L18）
 *
 * 排序规则：招标类在前（法定/自愿招标无专属表盘），国企采购在后
 * - framework_catalog（框架协议采购-目录内比价）= 唯一"线上报价"模式（详见下方 isCatalogCompare）
 * - framework_random（框架协议采购-随机抽取）= 线下录入，单条记录（6 字段）
 * - legal_bidding / voluntary_bidding = 走线下录入，无专属表盘模板
 *
 * 需求背景：916 文档列 10 种，框架协议采购拆为目录内比价 / 随机抽取两种子模式
 */
const PROCUREMENT_OPTIONS: Array<{ value: BiddingProcurementMethod; label: string }> = [
  { value: 'inquiry_open', label: '询比采购-公开' },
  { value: 'inquiry_invited', label: '询比采购-邀请' },
  { value: 'competitive_bidding', label: '竞价采购' },
  { value: 'negotiation_open', label: '谈判采购-公开' },
  { value: 'negotiation_invited', label: '谈判采购-邀请' },
  { value: 'direct', label: '直接采购' },
  { value: 'framework_catalog', label: '框架协议采购-目录内比价' },
  { value: 'framework_random', label: '框架协议采购-随机抽取' },
  { value: 'e_mall', label: '电子商城采购' },
];

/** 是否目录内比价（线上报价模式） */
const isCatalogCompare = (m?: BiddingProcurementMethod) => m === 'framework_catalog';

/** 是否框架协议采购-随机抽取 */
const isFrameworkRandom = (m?: BiddingProcurementMethod) => m === 'framework_random';

/** 线下流程模式（需要招采执行字段：公告/开标/评标/中标结果等） */
const isOfflineExecution = (m?: BiddingProcurementMethod) =>
  m?.startsWith('inquiry') || m === 'competitive_bidding' || m === 'negotiation_open' || m === 'negotiation_invited';

/** 直接采购（简化明细：无税率/含税） */
const isDirectOrMall = (m?: BiddingProcurementMethod) => m === 'direct' || m === 'e_mall';

/** 物资类需求类型（可生成采购订单 + 走仓库入库核对） */
const GOODS_DEMAND_TYPES: string[] = ['material', 'material_non_engineering'];

/** 判断工单关联的需求是不是物资类 — 物资类工单完成后可生成采购订单 */
const isGoodsBidding = (b: Bidding, demands: ProcurementDemand[]): boolean => {
  const d = demands.find((x) => x.id === b.demandId);
  return !!d && GOODS_DEMAND_TYPES.includes(d.demandType as string);
};

/** 项目部门下拉选项（复用资产申领里已有的部门列表） */
const PROJECT_DEPARTMENTS = ['展览部', '市场部', '宣传部', '活动部', '行政部', '技术部', '工程部'];

export default function CompetitiveBiddingPage() {
  const biddings = useStore((s) => s.biddings || []) as Bidding[];
  const setBiddings = useStore((s) => s.setBiddings) as ((data: Bidding[]) => void) | undefined;
  const addBidding = useStore((s) => s.addBidding) as ((b: Bidding) => void) | undefined;
  const updateBidding = useStore((s) => s.updateBidding) as ((id: string, data: Partial<Bidding>) => void) | undefined;
  const deleteBidding = useStore((s) => s.deleteBidding) as ((id: string) => void) | undefined;
  const suppliers = useStore((s) => s.suppliers);
  const contracts = useStore((s) => s.contracts) as any[];
  const procurementDemands = useStore((s) => s.procurementDemands);
  const currentUser = useStore((s) => s.currentUser);

  // 🆕 供应商档案下拉选项：明细行/主表单供应商一律从供应商管理搜索选择（禁止手输）
  // role=联系人（下拉项展示 + 可按联系人关键字搜索）
  const supplierOptions = (suppliers as Supplier[])
    .filter((s) => s.status === 'enabled')
    .map((s) => ({ id: s.id, label: s.name, role: s.contact || s.phone || '' }));

  // 同步从 store 中读取报价单数据
  const supplierQuotes = useStore((s) => s.supplierQuotes || []) as any[];
  const setSupplierQuotes = useStore((s) => s.setSupplierQuotes) as ((data: any[]) => void) | undefined;
  const addProcurementOrder = useStore((s) => s.addProcurementOrder) as ((order: ProcurementOrder) => void) | undefined;

  // 初始化测试数据：加载工单和报价单
  useEffect(() => {
    if (biddings.length === 0) {
      setBiddings?.(MOCK_BIDDINGS);
    }
    if (supplierQuotes.length === 0) {
      setSupplierQuotes?.(MOCK_SUPPLIER_QUOTES as any);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [filterNo, setFilterNo] = useState('');
  const [filterName, setFilterName] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [applied, setApplied] = useState({ no: '', name: '', status: '' });

  const filteredData = useMemo(() => {
    return biddings.filter((b) => {
      if (applied.no && !b.biddingNo.includes(applied.no)) return false;
      if (applied.name && !b.biddingName.includes(applied.name)) return false;
      if (applied.status && b.status !== applied.status) return false;
      return true;
    });
  }, [biddings, applied]);

  const columns: ColumnDef<Bidding>[] = [
    { key: 'biddingNo', title: '工单编号' },
    {
      key: 'projectName',
      title: '项目名称',
      render: (row) => row.projectName || row.biddingName || '-',
    },
    {
      key: 'procurementMethod',
      title: '采购方式',
      render: (row) => {
        if (row.procurementMethod) {
          let label = BIDDING_METHOD_LABEL[row.procurementMethod];
          if (row.procurementMethod === 'framework_catalog') {
            label += '(目录内比价)';
          }
          return (
            <span className="px-1.5 py-0.5 text-xs rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
              {label}
            </span>
          );
        }
        // 兼容旧数据
        return row.biddingType === 'market' ? '市场采购' : '库内采购';
      },
    },
    { key: 'demandNo', title: '关联需求', render: (row) => row.demandNo || '-' },
    {
      key: 'itemsCount',
      title: '明细项数',
      render: (row) => {
        const catalog = row.items?.length || 0;
        const offline = row.offlineDetails?.length || 0;
        const random = 0;
        return (catalog + offline) + ' 项';
      },
    },
    {
      key: 'totalLimit',
      title: '金额合计',
      render: (row) => {
        const amt = row.totalAmountIncludingTax || row.totalPriceLimit;
        return amt ? `¥${amt.toLocaleString()}` : '-';
      },
    },
    {
      key: 'status',
      title: '审批状态',
      render: (row) => {
        const map: Record<string, { label: string; cls: string }> = {
          draft: { label: '草稿', cls: 'bg-slate-100 text-slate-600' },
          submitted: { label: '已提交', cls: 'bg-amber-100 text-amber-700' },
          approved: { label: '已通过', cls: 'bg-green-100 text-green-700' },
          rejected: { label: '已驳回', cls: 'bg-red-100 text-red-700' },
        };
        const s = row.approvalStatus || row.status;
        const cfg = map[s as string] || map.draft;
        return <span className={`px-1.5 py-0.5 text-xs rounded border ${cfg.cls}`}>{cfg.label}</span>;
      },
    },
    {
      key: 'bizStatus',
      title: '业务状态',
      render: (row) => {
        const map: Record<string, { label: string; cls: string }> = {
          published: { label: '已发布', cls: 'bg-blue-100 text-blue-700' },
          bidding: { label: '招标中', cls: 'bg-amber-100 text-amber-700' },
          evaluated: { label: '已评审', cls: 'bg-green-100 text-green-700' },
          completed: { label: '已完成', cls: 'bg-green-100 text-green-700' },
          cancelled: { label: '已取消', cls: 'bg-slate-200 text-slate-600' },
        };
        // 如果审批还没过，显示"-"
        if (row.approvalStatus && row.approvalStatus !== 'approved') {
          return <span className="text-slate-400 text-xs">-</span>;
        }
        const cfg = map[row.status] || map.published;
        return <span className={`px-1.5 py-0.5 text-xs rounded border ${cfg.cls}`}>{cfg.label}</span>;
      },
    },
    { key: 'creator', title: '创建人' },
    { key: 'createTime', title: '创建时间', render: (row) => row.createTime?.split(' ')[0] || '-' },
    {
      key: 'timeRange',
      title: '招标时间',
      render: (row) => {
        if (!row.startTime && !row.endTime) return <span className="text-[#c0c4cc]">未设置</span>;
        const now = new Date();
        const isPast = row.endTime && new Date(row.endTime) < now;
        const cls = isPast ? 'text-red-500' : 'text-[#606266]';
        return (
          <div className={`text-xs ${cls}`}>
            <div>{row.startTime?.slice(0, 16)?.replace(' ', ' ') || '-'} ~</div>
            <div>{row.endTime?.slice(0, 16)?.replace(' ', ' ') || '-'}</div>
          </div>
        );
      },
    },
    {
      key: 'attachments',
      title: '评定结果',
      render: (row) => {
        const count = row.attachments?.length || 0;
        const isCatalog = isCatalogCompare(row.procurementMethod);
        const canManage = isCatalog && ['evaluated', 'completed'].includes(row.status);
        if (!canManage) {
          // 非目录内比价 或 招标尚未结束 — 灰色提示
          return (
            <span className="text-[#909399] text-xs">
              {isCatalog ? '招标结束后可上传' : '-'}
            </span>
          );
        }
        if (count === 0) return <span className="text-[#909399] text-xs">无附件</span>;
        return (
          <div className="flex items-center gap-1">
            <span className="text-[#67c23a] text-xs">📎 {count} 个</span>
            <TextButton onClick={() => setViewItem(row)}>查看</TextButton>
          </div>
        );
      },
    },
    {
      key: 'op',
      title: '操作',
      render: (row) => {
        const isCatalog = isCatalogCompare(row.procurementMethod);
        const isApproved = row.approvalStatus === 'approved' || (!row.approvalStatus && row.status !== 'draft');
        return (
          <div className="flex items-center gap-3">
            <TextButton onClick={() => openEdit(row)}>编辑</TextButton>
            <TextButton onClick={() => viewDetail(row)}>查看详情</TextButton>
            {(() => {
              // 招标时间：仅目录内比价 + 审批通过后才允许设置
              if (!isCatalog) return null;
              if (!isApproved) return null;
              const canSetTime = ['published', 'bidding'].includes(row.status) ||
                (row.status === 'draft' && (row as any).procurementMethod);
              if (!canSetTime) return null;
              if (row.status === 'bidding' && row.endTime && new Date(row.endTime) < new Date()) return null;
              const hasTime = !!(row.startTime && row.endTime);
              return (
                <TextButton onClick={() => setTimePickerTarget(row)}>
                  {hasTime ? '修改招标时间' : '设置招标时间'}
                </TextButton>
              );
            })()}
            {/* 目录内比价状态流转按钮 */}
            {isCatalog && row.status === 'draft' && (
              <TextButton onClick={() => handlePublish(row)}>发布</TextButton>
            )}
            {isCatalog && row.status === 'published' && (
              <TextButton onClick={() => handleStartBidding(row)}>开始采购</TextButton>
            )}
            {isCatalog && row.status === 'bidding' && (
              <TextButton onClick={() => handleEvaluate(row)}>评审</TextButton>
            )}
            {isCatalog && row.status === 'evaluated' && (
              <TextButton onClick={() => handleComplete(row)}>完成</TextButton>
            )}
            {/* 物资类工单，已完成/已评标 → 可生成采购订单（任何采购方式） */}
            {isGoodsBidding(row, procurementDemands) && ['completed', 'evaluated'].includes(row.status) && (
              <TextButton
                onClick={() => handleGenerateOrder(row)}
                className="text-indigo-600"
              >
                生成采购订单
              </TextButton>
            )}
            {/* 评定结果附件管理：目录内比价 + 招标结束后（已评审/已完成） */}
            {isCatalog && ['evaluated', 'completed'].includes(row.status) && (
              <TextButton onClick={() => openAttachmentManager(row)}>
                {(row.attachments?.length || 0) > 0
                  ? `管理评定结果(${row.attachments!.length})`
                  : '上传评定结果'}
              </TextButton>
            )}
            {/* 线下录入类：提交审批按钮 */}
            {!isCatalog && row.approvalStatus === 'draft' && (
              <TextButton onClick={() => updateBidding?.(row.id, { approvalStatus: 'submitted', status: 'submitted' })}>
                提交审批
              </TextButton>
            )}
            {!isCatalog && row.approvalStatus === 'submitted' && (
              <span className="text-xs text-amber-600">审批中...</span>
            )}
            <TextButton
              type="danger"
              onClick={() => {
                if (confirm(`确认删除工单 ${row.biddingNo}？`)) deleteBidding?.(row.id);
              }}
            >删除</TextButton>
          </div>
        );
      },
    },
  ];

  const [editItem, setEditItem] = useState<Bidding | null>(null);
  // 🆕 当前编辑工单关联需求的框架清单类型：清单内（within_framework）= 中标供应商/税率从框架合同自动带出锁定，不手选
  const editLinkedDemand = editItem ? (procurementDemands as any[]).find((d) => d.id === editItem.demandId) : null;
  const editWithinFramework = editLinkedDemand?.procurementType === 'within_framework';
  const [isNew, setIsNew] = useState(false);
  const [viewItem, setViewItem] = useState<Bidding | null>(null);
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>([]);
  const [selectedDemand, setSelectedDemand] = useState<ProcurementDemand | null>(null);
  // 竞价公告附件
  const [editAnnouncement, setEditAnnouncement] = useState<Attachment[]>([]);
  // 竞价文件附件
  const [editBiddingDocs, setEditBiddingDocs] = useState<Attachment[]>([]);
  // 线下流程审批材料附件（9 种分类用 cat 字段区分）
  type OfflineMaterial = Attachment & { cat: string };
  const [offlineMaterials, setOfflineMaterials] = useState<OfflineMaterial[]>([]);
  const offlineFileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [previewAtt, setPreviewAtt] = useState<Attachment | null>(null);
  // offline 清单导入
  const offlineFileInputRef = useRef<HTMLInputElement>(null);
  // 三个选择弹框的 open 状态
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [demandPickerOpen, setDemandPickerOpen] = useState(false);
  const [timePickerTarget, setTimePickerTarget] = useState<Bidding | null>(null);
  // 评定结果附件管理（列表操作，仅已评审/已完成状态可用）
  const [attachmentTarget, setAttachmentTarget] = useState<Bidding | null>(null);
  const [attachmentLocalList, setAttachmentLocalList] = useState<Attachment[]>([]);
  const attachmentFileRef = useRef<HTMLInputElement>(null);
  // 清单明细编辑大弹窗（明细可能达数百项，主弹窗只放摘要卡，明细进大弹窗分页编辑）
  const [detailListOpen, setDetailListOpen] = useState(false);
  const [detailSearch, setDetailSearch] = useState('');
  const [detailPage, setDetailPage] = useState(1);
  // 🆕 PL-01: 目录内比价物资清单行展开多供应商报价的状态（按原索引）
  const [expandedCatalogRows, setExpandedCatalogRows] = useState<Set<number>>(new Set());
  const [editWinningPickerOpen, setEditWinningPickerOpen] = useState(false); // 🆕 线下流程中标供应商多选弹框
  const toggleCatalogRowExpand = (idx: number) => {
    setExpandedCatalogRows((prev) => {
      const s = new Set(prev);
      if (s.has(idx)) s.delete(idx);
      else s.add(idx);
      return s;
    });
  };

  // ===== 附件处理函数 =====
  const handleAnnouncementUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const newAttachments: Attachment[] = Array.from(e.target.files).map((file) => ({
      id: 'ANN' + Date.now().toString() + Math.random().toString(36).slice(2, 6),
      fileName: file.name,
      filePath: URL.createObjectURL(file),
      fileSize: file.size,
      fileType: file.type,
      uploadTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }));
    setEditAnnouncement([...editAnnouncement, ...newAttachments]);
    e.target.value = '';
  };

  const handleBiddingDocsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const newAttachments: Attachment[] = Array.from(e.target.files).map((file) => ({
      id: 'DOC' + Date.now().toString() + Math.random().toString(36).slice(2, 6),
      fileName: file.name,
      filePath: URL.createObjectURL(file),
      fileSize: file.size,
      fileType: file.type,
      uploadTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }));
    setEditBiddingDocs([...editBiddingDocs, ...newAttachments]);
    e.target.value = '';
  };

  // ===== 线下审批材料附件：统一 upload / delete =====
  const handleOfflineUpload = (cat: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const newOnes: OfflineMaterial[] = Array.from(e.target.files).map((file) => ({
      id: 'OF' + cat + Date.now().toString() + Math.random().toString(36).slice(2, 6),
      cat,
      fileName: file.name,
      filePath: URL.createObjectURL(file),
      fileSize: file.size,
      fileType: file.type,
      uploadTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }));
    setOfflineMaterials((prev) => [...prev, ...newOnes]);
    e.target.value = '';
  };

  const removeOfflineMaterial = (cat: string, id: string) => {
    setOfflineMaterials((prev) => prev.filter((a) => a.id !== id));
  };

  // 渲染一个附件 slot（标题 + 上传按钮 + 文件列表）
  const renderMaterialSlot = (cat: string, title: string, required?: boolean) => {
    const list = offlineMaterials.filter((a) => a.cat === cat);
    return (
      <div className="border border-slate-200 rounded p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-medium text-slate-700">
            {title} {required && <span className="text-red-500">（必须）</span>}
            <span className="text-slate-400 ml-1">· 已传 {list.length} 个</span>
          </div>
          <label className="cursor-pointer text-xs text-indigo-600 hover:text-indigo-800 hover:underline">
            <input
              ref={(el) => (offlineFileRefs.current[cat] = el)}
              type="file"
              multiple
              className="hidden"
              onChange={handleOfflineUpload(cat)}
            />
            + 上传
          </label>
        </div>
        {list.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-2 border border-dashed border-slate-200 rounded">暂无附件</div>
        ) : (
          <div className="space-y-1 max-h-32 overflow-auto">
            {list.map((att) => (
              <div key={att.id} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-100 rounded px-2 py-1">
                <span className="truncate text-slate-600 flex-1">📎 {att.fileName}</span>
                <button
                  className="text-rose-500 hover:underline flex-shrink-0 ml-2"
                  onClick={() => removeOfflineMaterial(cat, att.id)}
                >删除</button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const removeAnnouncement = (id: string) => {
    const att = editAnnouncement.find((a) => a.id === id);
    if (att && att.filePath.startsWith('blob:')) URL.revokeObjectURL(att.filePath);
    setEditAnnouncement(editAnnouncement.filter((a) => a.id !== id));
  };

  const removeBiddingDoc = (id: string) => {
    const att = editBiddingDocs.find((a) => a.id === id);
    if (att && att.filePath.startsWith('blob:')) URL.revokeObjectURL(att.filePath);
    setEditBiddingDocs(editBiddingDocs.filter((a) => a.id !== id));
  };

  const downloadAttachment = (attachment: Attachment) => {
    if (attachment.filePath.startsWith('blob:')) {
      const link = document.createElement('a');
      link.href = attachment.filePath;
      link.download = attachment.fileName;
      link.click();
    } else {
      alert('暂不支持下载远程文件');
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  };

  const openAdd = () => {
    const now = new Date();
    const newBidding: Bidding = {
      id: 'BID' + Date.now(),
      biddingNo: '',
      biddingName: '',
      projectName: '',
      biddingType: 'market',              // 兼容旧数据
      procurementMethod: 'framework_catalog',  // 默认框架协议采购-目录内比价
      approvalStatus: 'draft',
      status: 'draft',
      creator: currentUser.name,
      createTime: now.toISOString().replace('T', ' ').slice(0, 19),
      quotes: [],
      items: [],
      offlineDetails: [],
    };
    setSelectedSuppliers([]);
    setSelectedDemand(null);
    setEditAnnouncement([]);
    setEditBiddingDocs([]);
    setIsNew(true);
    setEditItem(newBidding);
  };

  const openEdit = (bidding: Bidding) => {
    setSelectedSuppliers(bidding.inviteSupplierIds || []);
    const demand = procurementDemands?.find((d) => d.id === bidding.demandId) || null;
    setSelectedDemand(demand);
    setEditAnnouncement([...(bidding.biddingAnnouncement || [])]);
    setEditBiddingDocs([...(bidding.biddingDocuments || [])]);
    // 回填线下审批材料
    const om: OfflineMaterial[] = [
      ...(bidding.procurementApprovalFile || []).map((a) => ({ ...a, cat: 'procurementApprovalFile' })),
      ...(bidding.meetingMinutes || []).map((a) => ({ ...a, cat: 'meetingMinutes' })),
      ...(bidding.onMeetingMaterials || []).map((a) => ({ ...a, cat: 'onMeetingMaterials' })),
      ...(bidding.demandMaterial || []).map((a) => ({ ...a, cat: 'demandMaterial' })),
      ...(bidding.preContractReview || []).map((a) => ({ ...a, cat: 'preContractReview' })),
      ...(bidding.agentDrawResult || []).map((a) => ({ ...a, cat: 'agentDrawResult' })),
      ...(bidding.awardNotice || []).map((a) => ({ ...a, cat: 'awardNotice' })),
      ...(bidding.processArchive || []).map((a) => ({ ...a, cat: 'processArchive' })),
      ...(bidding.jointMeetingMinutes || []).map((a) => ({ ...a, cat: 'jointMeetingMinutes' })),
      ...(bidding.jointOnMeetingMaterials || []).map((a) => ({ ...a, cat: 'jointOnMeetingMaterials' })),
    ];
    setOfflineMaterials(om);
    setIsNew(false);
    setEditItem(bidding);
  };

  const viewDetail = (bidding: Bidding) => {
    setViewItem(bidding);
  };

  const handlePublish = (bidding: Bidding) => {
    if (!bidding.items || bidding.items.length === 0) {
      alert('请先选择物资并设置单品上限后再发布！');
      return;
    }
    updateBidding?.(bidding.id, { status: 'published', approvalStatus: 'approved' });
  };

  const handleStartBidding = (bidding: Bidding) => {
    // 只有目录内比价才自动模拟供应商报价
    if (!isCatalogCompare(bidding.procurementMethod)) return;
    updateBidding?.(bidding.id, { status: 'bidding', approvalStatus: 'approved' });
    simulateSupplierQuotes(bidding.id);
  };

  const simulateSupplierQuotes = (biddingId: string) => {
    const bidding = biddings.find(b => b.id === biddingId);
    if (!bidding || !bidding.items || bidding.items.length === 0) return;

    const supplierList = [
      { id: 'SUP001', name: '华东钢材有限公司', contact: '张经理', phone: '13800001001' },
      { id: 'SUP002', name: '华北铝业集团', contact: '李总', phone: '13900002002' },
      { id: 'SUP003', name: '南方建材公司', contact: '王工', phone: '13700003003' },
      { id: 'SUP004', name: '西部材料科技', contact: '赵经理', phone: '13600004004' },
      { id: 'SUP005', name: '东方供应集团', contact: '孙总', phone: '13500005005' },
    ];
    const taxRates = [0.13, 0.09, 0.06, 0.13, 0.09];

    // 每个供应商对每个条目给出报价（单价），以 items 的单品上限为参考上下浮动
    const mockQuotes: BiddingQuote[] = supplierList.map((sup, idx) => {
      let overSingle = false;
      let total = 0;
      let totalTax = 0;
      const taxRate = taxRates[idx];

      const details: BiddingQuoteDetail[] = (bidding.items || []).map(item => {
        // 随机在单品上限的 80%-115% 之间给出报价
        const factor = 0.8 + Math.random() * 0.35;
        const unitPrice = Math.round(item.singlePriceLimit * factor * 100) / 100;
        const amount = Math.round(unitPrice * item.quantity * 100) / 100;
        const taxAmount = Math.round((amount / (1 + taxRate)) * taxRate * 100) / 100;
        const isOver = item.singlePriceLimit > 0 && unitPrice > item.singlePriceLimit;
        if (isOver) overSingle = true;
        total += amount;
        totalTax += taxAmount;
        return {
          productCode: item.productCode,
          productName: item.productName,
          specification: item.specification,
          unit: item.unit,
          quantity: item.quantity,
          unitPrice,
          taxRate,
          amount,
          taxAmount,
          isOverSingleLimit: isOver,
        };
      });

      const totalLimit = bidding.totalPriceLimit || 0;
      const isOverTotal = totalLimit > 0 && total > totalLimit;
      const isQualified = !overSingle && !isOverTotal;
      let remark = '';
      if (overSingle) remark = '超出单品上限';
      else if (isOverTotal) remark = '超出整单上限';

      return {
        id: 'Q' + Date.now() + '_' + idx,
        biddingId,
        supplierId: sup.id,
        supplierName: sup.name,
        contactPerson: sup.contact,
        contactPhone: sup.phone,
        taxRate,
        taxAmount: Math.round(totalTax * 100) / 100,
        details,
        totalAmount: Math.round(total * 100) / 100,
        isOverSingleLimit: overSingle,
        isOverTotalLimit: isOverTotal,
        submittedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
        isQualified,
        remark,
      };
    });

    updateBidding?.(biddingId, { quotes: mockQuotes });
  };

  const handleEvaluate = (bidding: Bidding) => {
    updateBidding?.(bidding.id, { status: 'evaluated' });
  };

  /**
   * 🆕 需求级多家中标（新模型）：单价唯一来源 = 清单明细行（每条明细一个执行价，所有中标供应商共用），供应商差异只在税率口径
   * - 框架清单内（within_framework）：供应商/税率从框架合同自动带出锁定，不手选（不需要再确定供应商与价格与税率）
   * - 清单外/新增供应商：供应商在中标结果区勾选，税率在中标供应商列表填写，单价在清单明细填写
   */
  const computeUnifiedWinning = (bidding: Bidding, supplierIds: string[]): Array<{
    supplierId: string; supplierName: string; taxRate?: number;
  }> => {
    const demand = procurementDemands.find((d) => d.id === bidding.demandId);
    const within = demand?.procurementType === 'within_framework';

    // 框架清单内：按需求明细的框架合同反查供应商 + 合同税率（自动带出，不手选）
    if (within) {
      const map = new Map<string, { supplierId: string; supplierName: string; taxRate?: number }>();
      (demand?.details || []).forEach((d: any) => {
        const line = [...(bidding.items || []), ...((bidding as any).offlineDetails || [])]
          .find((l: any) => l.demandDetailId === d.id);
        let sname: string | undefined = line?.winningSupplierName;
        if (!sname && d.contractNo) {
          const c = (contracts as any[]).find((cc) => cc.contractNo === d.contractNo);
          sname = c?.supplierName;
        }
        if (!sname) return;
        // 名称反查供应商档案修正 id
        const sup = (suppliers as Supplier[]).find((s) => s.name === sname);
        const sn = sup?.name || sname;
        if (!map.has(sn)) map.set(sn, { supplierId: sup?.id || sn, supplierName: sn, taxRate: d.taxRate ?? 0.13 });
      });
      return Array.from(map.values());
    }

    // 清单外/新增供应商：按勾选名单生成；🆕 税率默认带出该供应商的报价税率（整单采纳的报价优先，人工改过保留手改值）
    if (supplierIds.length === 0) return [];
    const supList = (suppliers as Supplier[]).filter((s) => supplierIds.includes(s.id));
    const existing = bidding.winningSuppliers || [];
    return supList.map((s) => {
      const prev = existing.find((w) => w.supplierId === s.id);
      if (prev?.taxRate != null) return { supplierId: s.id, supplierName: s.name, taxRate: prev.taxRate };
      const qs = supplierQuotes.filter((q: any) => q.biddingId === bidding.id && q.supplierId === s.id);
      const picked = qs.find((q: any) => q.status === 'accepted') || qs[0];
      // 🆕 只带供应商自填的整单税率：未填（缺省）→ undefined，定标区保持"未填税率 → 按不含税价签"
      const quoteRate: number | undefined = picked ? picked.taxRate : undefined;
      return { supplierId: s.id, supplierName: s.name, taxRate: quoteRate };
    });
  };

  /** 编辑弹窗里，本地更新 editItem：中标名单 → 顶层 + 所有明细行（单价不在供应商行维护，在清单明细填写，这里不写价格） */
  const applyUnifiedWinningToEditLocal = (
    suppliers2: Array<{ supplierId: string; supplierName: string; taxRate?: number }>,
  ) => {
    if (!editItem) return;
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const items = (editItem.items || []).map((it: any) => ({
      ...it,
      winningSuppliers: suppliers2.map((s) => ({ supplierId: s.supplierId, supplierName: s.supplierName, taxRate: s.taxRate })),
      winningSupplierId: suppliers2[0]?.supplierId || undefined,
      winningSupplierName: suppliers2[0]?.supplierName || undefined,
    }));
    const offlineDetails = (editItem.offlineDetails || []).map((o: any) => ({
      ...o,
      winningSuppliers: suppliers2.map((s) => ({ supplierId: s.supplierId, supplierName: s.supplierName, taxRate: s.taxRate })),
      winningSupplierId: suppliers2[0]?.supplierId || undefined,
      winningSupplierName: suppliers2[0]?.supplierName || undefined,
    }));
    // 中标金额 = Σ明细执行单价 × 数量（所有中标供应商共用明细单价，每家合同金额相同）
    const lines = offlineDetails.length > 0 ? offlineDetails : items;
    const totalAmount = suppliers2.length > 0
      ? lines.reduce((s: number, l: any) => {
          const price = l.unitPriceIncludingTax ?? l.execUnitPriceIncludingTax ?? l.unitPriceExcludingTax ?? l.execUnitPriceExcludingTax ?? 0;
          return s + price * (l.quantity || 0);
        }, 0)
      : undefined;
    setEditItem({
      ...editItem,
      winningSuppliers: suppliers2,
      winningSupplierId: suppliers2[0]?.supplierId || '',
      winningSupplierName: suppliers2[0]?.supplierName || '',
      winningSupplierLegalPerson: editItem.winningSupplierLegalPerson || (suppliers2[0]?.supplierName ? '' : editItem.winningSupplierLegalPerson),
      items: items as any,
      offlineDetails: offlineDetails as any,
      contractAmount: totalAmount != null ? r2(totalAmount) : editItem.contractAmount,
    });
  };

  /** 修改一家中标供应商的税率口径（保留其他家），同步全单；单价不在供应商行维护（在清单明细中填写） */
  const updateWinningSupplierRow = (
    supplierId: string,
    patch: { taxRate?: number | undefined },
  ) => {
    if (!editItem) return;
    const current = (editItem.winningSuppliers || []).map((w: any) => ({ ...w }));
    const idx = current.findIndex((w) => w.supplierId === supplierId);
    if (idx < 0) return;
    // 关键：关闭开关时 patch.taxRate = undefined 也必须生效，必须用 in 判断而不是 != null
    if ('taxRate' in patch) current[idx].taxRate = patch.taxRate ?? undefined;
    applyUnifiedWinningToEditLocal(current);
  };

  /** 切换一家中标供应商的「是否含税」开关：开 → 默认 13% 税率（可改，按含税价签）；关 → 清空税率（按不含税价签）。单价不变（在清单明细中填写） */
  const toggleWinningTaxSwitch = (supplierId: string, on: boolean) => {
    if (!editItem) return;
    const w = (editItem.winningSuppliers || []).find((x: any) => x.supplierId === supplierId);
    if (!w) return;
    updateWinningSupplierRow(supplierId, { taxRate: on ? 0.13 : undefined });
  };

  const handleComplete = (bidding: Bidding) => {
    const qualifiedQuotes = (bidding.quotes || []).filter(q => q.isQualified);
    const demand = procurementDemands.find((d) => d.id === bidding.demandId);
    const within = demand?.procurementType === 'within_framework';

    // === 目录内比价：必须有合格报价 ===
    if (isCatalogCompare(bidding.procurementMethod) && qualifiedQuotes.length === 0) {
      alert('没有符合条件的供应商报价');
      return;
    }

    // 框架清单内：供应商/税率从框架合同自动带出（不需要手选）；清单外/新增供应商用工单顶层勾选名单
    let unifiedSuppliers: Array<{ supplierId: string; supplierName: string; taxRate?: number }> = within
      ? computeUnifiedWinning(bidding, [])
      : ((bidding.winningSuppliers || []) as any);

    if (unifiedSuppliers.length === 0 && isCatalogCompare(bidding.procurementMethod)) {
      // 兜底：如果明细行里有勾选的，取所有明细行里勾选的供应商去重（向下兼容）
      const dedup = new Map<string, { supplierId: string; supplierName: string }>();
      (bidding.items || []).forEach((it: any) => {
        (it.winningSuppliers || []).forEach((w: any) => dedup.set(w.supplierId, { supplierId: w.supplierId, supplierName: w.supplierName }));
      });
      if (dedup.size > 0) {
        const ids = Array.from(dedup.keys());
        unifiedSuppliers = computeUnifiedWinning(bidding, ids);
      }
    }

    if (unifiedSuppliers.length === 0 && isCatalogCompare(bidding.procurementMethod)) {
      // 最后兜底：取最低合格报价的供应商作为唯一中标
      const firstItem = (bidding.items || [])[0] as any;
      if (firstItem) {
        const firstItemQuotes = qualifiedQuotes
          .map((q) => {
            const idx = (bidding.items || []).indexOf(firstItem);
            const d = q.details?.[idx];
            if (!d) return null;
            return { supplierId: q.supplierId, supplierName: q.supplierName, taxRate: q.taxRate, price: d.unitPrice, isOverLimit: !!d.isOverSingleLimit };
          })
          .filter((x): x is any => !!x && !x.isOverLimit);
        if (firstItemQuotes.length > 0) {
          const lowest = firstItemQuotes.reduce((m, q) => (q.price < m.price ? q : m));
          unifiedSuppliers = [{ supplierId: lowest.supplierId, supplierName: lowest.supplierName, taxRate: lowest.taxRate ?? 0.13 }];
        }
      }
    }

    // 线下流程兜底：一个中标供应商都没有时，不允许完成定标（清单外/新增供应商必须在执行阶段确认供应商与税率口径）
    if (unifiedSuppliers.length === 0 && !isCatalogCompare(bidding.procurementMethod)) {
      alert('请先在「中标结果」区选择中标供应商（清单外/新增供应商需在招采执行阶段确认供应商与税率口径）');
      return;
    }

    // 校验清单明细单价已填写（单价唯一来源 = 清单明细行）
    const lines = ((bidding as any).offlineDetails && (bidding as any).offlineDetails.length > 0)
      ? (bidding as any).offlineDetails
      : (bidding.items || []);
    const badLine = lines.find((l: any) => {
      const price = l.unitPriceIncludingTax ?? l.execUnitPriceIncludingTax ?? l.unitPriceExcludingTax ?? l.execUnitPriceExcludingTax ?? 0;
      return !(price > 0);
    });
    if (badLine) {
      alert(`清单明细「${badLine.itemName || badLine.productName || ''}」未填写单价，请在清单明细中补齐后再完成定标`);
      return;
    }

    // 中标名单同步到明细行回显（单价不在此写回 — 明细行执行价就是唯一价源）+ 中标金额 = Σ明细单价×数量
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const items = (bidding.items || []).map((it: any) => ({
      ...it,
      winningSuppliers: unifiedSuppliers,
      winningSupplierId: unifiedSuppliers[0]?.supplierId || undefined,
      winningSupplierName: unifiedSuppliers[0]?.supplierName || undefined,
    }));
    const offlineDetails = ((bidding as any).offlineDetails || []).map((o: any) => ({
      ...o,
      winningSuppliers: unifiedSuppliers,
      winningSupplierId: unifiedSuppliers[0]?.supplierId || undefined,
      winningSupplierName: unifiedSuppliers[0]?.supplierName || undefined,
    }));
    const totalAmount = r2(lines.reduce((s: number, l: any) => {
      const price = l.unitPriceIncludingTax ?? l.execUnitPriceIncludingTax ?? l.unitPriceExcludingTax ?? l.execUnitPriceExcludingTax ?? 0;
      return s + price * (l.quantity || 0);
    }, 0));

    updateBidding?.(bidding.id, {
      status: 'completed',
      winningSuppliers: unifiedSuppliers as any,
      winningSupplierId: unifiedSuppliers[0]?.supplierId || '',
      winningSupplierName: unifiedSuppliers[0]?.supplierName || '',
      contractAmount: totalAmount,
      items: items as any,
      offlineDetails: offlineDetails as any,
      awardTime: bidding.awardTime || new Date().toISOString().slice(0, 10),
    });
  };

  /** 物资类工单完成/评标后一键生成采购订单（任何采购方式均可） */
  const handleGenerateOrder = (bidding: Bidding) => {
    if (!['completed', 'evaluated'].includes(bidding.status)) {
      alert('只有已完成或已评标的工单才能生成采购订单');
      return;
    }
    if (!isGoodsBidding(bidding, procurementDemands)) {
      alert('仅物资类需求工单可生成采购订单');
      return;
    }
    if ((bidding as any).generatedOrderId) {
      if (!confirm('该工单已生成过订单，确认重新生成？（将新增一条）')) return;
    }
    if (!bidding.winningSupplierId) {
      alert('成交供应商缺失，无法生成订单');
      return;
    }
    const orderId = `PO_${Date.now()}`;

    // 兼容两种明细来源：目录内比价 bidding.items / 线下录入 bidding.offlineDetails
    const catalogItems = bidding.items || [];
    const offlineItems = bidding.offlineDetails || [];
    const items = (catalogItems.length > 0 ? catalogItems : offlineItems).map((it: any, idx: number) => {
      if (catalogItems.length > 0) {
        // 目录内比价明细
        const qty = it.quantity ?? 1;
        const unitPrice = it.unitPriceLimitIncludingTax ?? it.unitPriceLimitExcludingTax ?? 0;
        return {
          id: `ITEM_${orderId}_${idx}`,
          orderId,
          productId: it.productCode || it.code || '',
          productCode: it.productCode || it.code || '',
          productName: it.productName || it.materialName || it.name || '未命名物料',
          specification: it.specification || it.spec || '',
          unit: it.unit || '',
          quantity: qty,
          unitPrice,
          amount: +(unitPrice * qty).toFixed(2),
          taxRate: it.taxRate ?? 0.13,
        };
      }
      // 线下录入明细
      const qty = it.quantity ?? 1;
      const unitPrice = it.unitPriceIncludingTax ?? it.unitPriceExcludingTax ?? 0;
      return {
        id: `ITEM_${orderId}_${idx}`,
        orderId,
        productId: '',
        productCode: '',
        productName: it.itemName || it.name || '未命名物料',
        specification: it.description || '',
        unit: it.unit || '',
        quantity: qty,
        unitPrice,
        amount: +(unitPrice * qty).toFixed(2),
        taxRate: it.taxRate ?? 0.13,
      };
    });

    const orderNo = genSerialNo(
      SERIAL_CONFIG.CPO,
      (useStore.getState().procurementOrders as ProcurementOrder[]).map((o) => o.orderNo),
    );
    const now = new Date().toISOString();

    // sourceType 根据采购方式动态设置
    const sourceType: ProcurementOrder['sourceType'] = (() => {
      const m = bidding.procurementMethod || '';
      if (m.startsWith('framework')) return 'framework';
      if (['direct', 'e_mall'].includes(m)) return 'direct';
      return 'bidding';
    })();

    const pmLabel = BIDDING_METHOD_LABEL[bidding.procurementMethod as BiddingProcurementMethod] || bidding.procurementMethod || '招采';
    const order: ProcurementOrder = {
      id: orderId,
      orderNo,
      sourceType,
      demandNo: bidding.demandNo || '',
      contractId: '',
      contractNo: '',
      supplierId: bidding.winningSupplierId,
      supplierName: bidding.winningSupplierName || '',
      status: 'pending',
      createTime: now,
      creator: currentUser?.name || '当前用户',
      deliveryDate: now.slice(0, 10),
      remark: `由${pmLabel}工单 ${bidding.biddingNo} 自动生成，共 ${items.length} 项`,
      details: items,
    };
    addProcurementOrder?.(order);
    updateBidding?.(bidding.id, { ...bidding, ...({ generatedOrderId: order.id } as any) });
    const total = items.reduce((s, i) => s + (i.amount || 0), 0).toFixed(2);
    alert(`✅ 采购订单已生成：${orderNo}\n共 ${items.length} 项，总金额 ¥${total}`);
  };

  const handleSave = () => {
    if (!editItem) return;
    // 采购方式默认值
    const procurementMethod = editItem.procurementMethod || 'framework_catalog';
    const isCatalog = isCatalogCompare(procurementMethod);

    // 项目名称必填
    if (!editItem.projectName && !editItem.biddingName) {
      alert('请填写项目名称！');
      return;
    }

    if (isCatalog) {
      // === 目录内比价 ===
      if (!editItem.items || editItem.items.length === 0) {
        alert('请先选择采购需求，需求中的物资将自动带入！');
        return;
      }
      for (const item of editItem.items) {
        const limit = item.singlePriceLimit || item.unitPriceLimitIncludingTax;
        if (!limit || limit <= 0) {
          alert(`物资「${item.productName}」必须设置单品上限单价！`);
          return;
        }
      }
      if (!editItem.totalPriceLimit || editItem.totalPriceLimit <= 0) {
        alert('请输入整单含税上限总价！');
        return;
      }
      // ===== 目录内比价：比价结果不含税总金额手填校验 + 与清单合计比对 =====
      const cmpEx = editItem.frameworkCompareAmountExcludingTaxInput;
      if (cmpEx == null || cmpEx <= 0) {
        alert('请填写"比价结果汇总"不含税总金额！');
        return;
      }
      const catalogSumEx = editItem.items.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0);
      if (Math.abs(cmpEx - catalogSumEx) > 0.01) {
        alert(`比价结果不含税总金额与清单明细合计不一致！\n您填写：¥${cmpEx.toFixed(2)}\n清单合计：¥${catalogSumEx.toFixed(2)}\n请核对清单明细或修正输入值。`);
        return;
      }
      // 🆕 招采执行确认单价 ≤ 不含税预算审定单价 + 执行总金额 ≤ 预算审定总金额
      const overBudgetLines: string[] = [];
      for (const item of editItem.items) {
        const exec = (item as any).execUnitPriceExcludingTax;
        const budget = item.demandUnitPriceExcludingTax;
        if (exec != null && budget != null && exec > budget) {
          overBudgetLines.push(`${item.productName || item.description || '#'}：执行价 ¥${exec.toFixed(2)} > 审定 ¥${budget.toFixed(2)}`);
        }
      }
      if (overBudgetLines.length > 0) {
        alert(`⚠️ 有 ${overBudgetLines.length} 条招采执行单价超过不含税预算审定单价：\n\n${overBudgetLines.join('\n')}\n\n请先在"清单明细"中修正，再保存。`);
        return;
      }
    } else if (!isFrameworkRandom(procurementMethod)) {
      // === 线下录入类（排除随机抽取，它不用物资明细） ===
      if (!editItem.offlineDetails || editItem.offlineDetails.length === 0) {
        alert('请先选择采购需求自动带入清单，或手动新增条目！');
        return;
      }
      for (const r of editItem.offlineDetails) {
        if (!r.itemName) { alert('清单条目名称不能为空！'); return; }
      }
      // 🆕 线下录入类：招采执行单价 ≤ 不含税预算审定单价
      const overBudgetOffline: string[] = [];
      for (const r of editItem.offlineDetails) {
        const exec = r.unitPriceExcludingTax;
        const budget = r.demandUnitPriceExcludingTax;
        if (exec != null && budget != null && exec > budget) {
          overBudgetOffline.push(`${r.itemName || '#'}：执行价 ¥${exec.toFixed(2)} > 审定 ¥${budget.toFixed(2)}`);
        }
      }
      if (overBudgetOffline.length > 0) {
        alert(`⚠️ 有 ${overBudgetOffline.length} 条招采执行单价超过不含税预算审定单价：\n\n${overBudgetOffline.join('\n')}\n\n请先在"清单明细"中修正，再保存。`);
        return;
      }
      // ===== 清单合计金额手填校验：至少填一项 + 与明细合计必须一致 =====
      const exclInput = editItem.totalAmountExcludingTaxInput;
      const inclInput = editItem.totalAmountIncludingTaxInput;
      if (exclInput == null && inclInput == null) {
        alert('请填写"清单明细合计金额"（不含税总金额 / 含税总金额至少填一项）！');
        return;
      }
      const TOL = 0.01; // 容差 0.01 元
      if (exclInput != null && Math.abs(exclInput - offlineTotals.ex) > TOL) {
        alert(`不含税总金额与清单明细合计不一致！\n您填写：¥${exclInput.toFixed(2)}\n清单合计：¥${offlineTotals.ex.toFixed(2)}\n请核对清单明细或修正输入值。`);
        return;
      }
      if (inclInput != null && Math.abs(inclInput - offlineTotals.in) > TOL) {
        alert(`含税总金额与清单明细合计不一致！\n您填写：¥${inclInput.toFixed(2)}\n清单合计：¥${offlineTotals.in.toFixed(2)}\n请核对清单明细或修正输入值。`);
        return;
      }
      // ===== 线下流程专属必填（询比/竞价/谈判，不含直接采购/电子商城）=====
      if (isOfflineExecution(procurementMethod)) {
        if (!editItem.announcementPublishTime) { alert('请填写公告发布时间！'); return; }
        if (!editItem.bidOpeningTime) { alert('请填写开标时间！'); return; }
        if (!editItem.judgeMethod?.trim()) { alert('请填写评标办法！'); return; }
      }
      // 🆕 需求级多家中标校验：清单外/新增供应商需求 → 必须选中标供应商（税率在中标供应商列表填写，单价在清单明细填写）
      const linkedDemand = procurementDemands.find((d) => d.id === editItem.demandId);
      const needManualWinning = linkedDemand?.procurementType === 'outside_framework' || linkedDemand?.procurementType === 'new_supplier';
      const winners = (editItem.winningSuppliers || []) as Array<{ supplierId: string }>;
      if (needManualWinning && winners.length === 0) {
        alert('清单外/新增供应商需求：请在「中标结果」区选择中标供应商（税率在中标供应商列表填写，单价在清单明细填写）！');
        return;
      }
      // 校验清单明细单价已填写（单价唯一来源 = 清单明细行）
      const winLines = ((editItem as any).offlineDetails && (editItem as any).offlineDetails.length > 0)
        ? (editItem as any).offlineDetails
        : (editItem.items || []);
      const badWinLine = winLines.find((l: any) => {
        const price = l.unitPriceIncludingTax ?? l.execUnitPriceIncludingTax ?? l.unitPriceExcludingTax ?? l.execUnitPriceExcludingTax ?? 0;
        return !(price > 0);
      });
      if (winners.length > 0 && badWinLine) {
        alert(`清单明细「${badWinLine.itemName || badWinLine.productName || ''}」未填写单价，请在清单明细中补齐！`);
        return;
      }
    }

    // === 直接采购/电子商城：基础执行信息必填 ===
    if (procurementMethod === 'direct' || procurementMethod === 'e_mall') {
      if (!editItem.procurementApprovalMethod) { alert('请选择采购方式审批方式！'); return; }
      if (!editItem.procurementApprovalDate) { alert('请选择采购方式审批日期！'); return; }
      if (!editItem.implementationUnit?.trim()) { alert('请填写招采实施单位！'); return; }
      if (!editItem.projectImplementationUnit?.trim()) { alert('请选择项目实施单位！'); return; }
      if (!editItem.procurementHandler?.trim()) { alert('请填写招采经办人！'); return; }
      if (!editItem.supplierId) { alert('请从供应商管理中搜索选择供应商（不支持手工输入）！'); return; }
      // 含税/不含税总金额至少填一项
      const hasTax = editItem.taxTotalAmount != null && editItem.taxTotalAmount > 0;
      const hasExcl = editItem.taxExclusiveTotalAmount != null && editItem.taxExclusiveTotalAmount > 0;
      if (!hasTax && !hasExcl) { alert('请填写含税总金额或不含税总金额（至少一项）！'); return; }
      // 比对清单自动合计值
      if (offlineDetailRows && offlineDetailRows.length > 0) {
        const sumIn = offlineDetailRows.reduce((s, r) => s + (r.row?.amountIncludingTax || 0), 0);
        const sumEx = offlineDetailRows.reduce((s, r) => s + (r.row?.amountExcludingTax || 0), 0);
        if (hasTax && Math.abs((editItem.taxTotalAmount ?? 0) - sumIn) > 0.01) {
          alert(`含税总金额与清单明细合计不一致！\n您填写：¥${(editItem.taxTotalAmount ?? 0).toFixed(2)}\n清单合计：¥${sumIn.toFixed(2)}\n请核对清单明细或修正输入值。`);
          return;
        }
        if (hasExcl && Math.abs((editItem.taxExclusiveTotalAmount ?? 0) - sumEx) > 0.01) {
          alert(`不含税总金额与清单明细合计不一致！\n您填写：¥${(editItem.taxExclusiveTotalAmount ?? 0).toFixed(2)}\n清单合计：¥${sumEx.toFixed(2)}\n请核对清单明细或修正输入值。`);
          return;
        }
      }
      const approvalFiles = offlineMaterials.filter((a) => a.cat === 'procurementApprovalFile');
      if (approvalFiles.length === 0) { alert('请上传相关文件资料！'); return; }
    }

    // === 框架协议采购-随机抽取：6 字段必填 ===
    if (isFrameworkRandom(procurementMethod)) {
      if (!editItem.drawTime) { alert('请选择抽取时间！'); return; }
      if (!editItem.randomSupplierId) { alert('请从供应商管理中搜索选择供应商（不支持手工输入）！'); return; }
      if (!editItem.randomSupplierContact?.trim()) { alert('请填写供应商单位联系人！'); return; }
      if (!editItem.randomContractNo?.trim()) { alert('请填写关联合同编号！'); return; }
      // linkDemand 打开时 demandId 必填
      if (editItem.linkDemand !== false && !editItem.demandId) { alert('请选择关联采购需求（或关闭"是否关联采购需求"开关）！'); return; }
    }

    // 新增时才生成编号
    if (isNew && !editItem.biddingNo) {
      editItem.biddingNo = genSerialNo(SERIAL_CONFIG.BIDDING, biddings.map(b => b.biddingNo));
    }

    // 根据方式计算金额合计（线下录入类）
    let saveBidding = { ...editItem } as Bidding;
    if (!isCatalog && editItem.offlineDetails) {
      saveBidding.totalAmountExcludingTax = offlineTotals.ex;
      saveBidding.totalAmountIncludingTax = offlineTotals.in;
      saveBidding.totalTaxAmount = offlineTotals.tax;
    }

    // 采购方式 & 项目名称同步
    saveBidding.procurementMethod = procurementMethod;
    if (!saveBidding.projectName && saveBidding.biddingName) saveBidding.projectName = saveBidding.biddingName;
    if (!saveBidding.biddingName && saveBidding.projectName) saveBidding.biddingName = saveBidding.projectName;
    // 审批状态默认值
    if (!saveBidding.approvalStatus) saveBidding.approvalStatus = 'draft';
    // 邀约供应商 + 附件
    saveBidding.inviteSupplierIds = selectedSuppliers;
    saveBidding.biddingAnnouncement = [...editAnnouncement];
    saveBidding.biddingDocuments = [...editBiddingDocs];
    // 线下审批材料附件：按 cat 分发到 Bidding 对应字段
    const om = offlineMaterials;
    saveBidding.procurementApprovalFile = om.filter((a) => a.cat === 'procurementApprovalFile');
    saveBidding.meetingMinutes = om.filter((a) => a.cat === 'meetingMinutes');
    saveBidding.onMeetingMaterials = om.filter((a) => a.cat === 'onMeetingMaterials');
    saveBidding.demandMaterial = om.filter((a) => a.cat === 'demandMaterial');
    saveBidding.preContractReview = om.filter((a) => a.cat === 'preContractReview');
    saveBidding.agentDrawResult = om.filter((a) => a.cat === 'agentDrawResult');
    saveBidding.awardNotice = om.filter((a) => a.cat === 'awardNotice');
    saveBidding.processArchive = om.filter((a) => a.cat === 'processArchive');
    saveBidding.jointMeetingMinutes = om.filter((a) => a.cat === 'jointMeetingMinutes');
    saveBidding.jointOnMeetingMaterials = om.filter((a) => a.cat === 'jointOnMeetingMaterials');

    if (isNew) {
      addBidding?.(saveBidding);
    } else {
      updateBidding?.(saveBidding.id, saveBidding);
    }
    setEditItem(null);
    setSelectedSuppliers([]);
    setSelectedDemand(null);
    setEditAnnouncement([]);
    setEditBiddingDocs([]);
    setOfflineMaterials([]);
  };

  const toggleSupplier = (supplierId: string) => {
    if (selectedSuppliers.includes(supplierId)) {
      setSelectedSuppliers(selectedSuppliers.filter(id => id !== supplierId));
    } else {
      setSelectedSuppliers([...selectedSuppliers, supplierId]);
    }
  };

  // 选择采购需求时，根据当前采购方式自动带入对应的明细
  const handleSelectDemand = (demandId: string) => {
    const demand = procurementDemands.find(d => d.id === demandId);
    setSelectedDemand(demand || null);

    if (!demand || !editItem) return;

    const isCatalog = isCatalogCompare(editItem.procurementMethod);

    const basePatch: Partial<Bidding> = {
      demandId: demand.id,
      demandNo: demand.demandNo,
      projectName: demand.projectName,
      biddingName: demand.projectName,
    };

    if (isCatalog) {
      // 目录内比价 → items（CatalogCompareItem）
      // 🆕 按需求框架清单类型分流：清单内=合同单价/税率从框架合同带出锁定；清单外/新增供应商=单价手填、不显示税率（税率在中标供应商列表填）
      const within = demand.procurementType === 'within_framework';
      const items: any[] = (demand.details || []).map(d => ({
        productCode: d.productCode,
        productName: d.productName,
        unit: d.unit,
        quantity: d.quantity,
        specification: d.specification,
        demandDetailId: d.id,
        singlePriceLimit: d.unitPriceIncludingTax || d.unitPriceExcludingTax || 0,
        unitPriceLimitIncludingTax: d.unitPriceIncludingTax || d.unitPriceExcludingTax || 0,
        demandUnitPriceIncludingTax: d.unitPriceIncludingTax,
        demandUnitPriceExcludingTax: d.unitPriceExcludingTax,
        costAuditUnitPriceIncludingTax: d.costAuditUnitPriceIncludingTax,
        costAuditUnitPriceExcludingTax: d.costAuditUnitPriceExcludingTax,
        // 🆕 框架清单内：税率随需求明细从框架合同带出（锁定，明细即单价唯一来源）；清单外/新增供应商不带税率
        ...(within
          ? { taxRate: d.taxRate ?? 0.13, contractNo: d.contractNo, priceLocked: true }
          : { taxRate: undefined }),
      }));
      setEditItem({ ...editItem, ...basePatch, items, offlineDetails: [] });
    } else {
      // 线下录入类 → offlineDetails
      // 🆕 带预算审定单价 + 招采执行默认值（执行价默认=预算审定，用户可改）
      // 🆕 框架清单内：税率从需求明细（框架合同）带出锁定；清单外/新增供应商：不带税率，单价在本表手填（唯一价源）
      const within = demand.procurementType === 'within_framework';
      const offlineDetails: any[] = (demand.details || []).map((d, idx) => {
        const exPrice = d.unitPriceExcludingTax;
        const inPrice = d.unitPriceIncludingTax;
        return {
          rowNo: idx + 1,
          itemName: d.productName,
          description: d.specification,
          quantity: d.quantity,
          unit: d.unit,
          demandDetailId: d.id,
          // 🆕 税率按需求框架清单类型分流：清单内锁定合同税率；清单外/新增供应商无税率列
          ...(within
            ? { taxRate: d.taxRate ?? 0.13, contractNo: d.contractNo, priceLocked: true }
            : { taxRate: undefined }),
          // 预算审定（灰底只读，来源于需求）
          demandUnitPriceExcludingTax: exPrice,
          demandUnitPriceIncludingTax: inPrice,
          // 招采执行（可编辑，默认等于预算审定）
          unitPriceExcludingTax: exPrice,
          // 🆕 清单外/新增供应商：明细无税率列（税率在中标供应商列表填写），不带入含税口径
          unitPriceIncludingTax: within ? inPrice : undefined,
          // 自动算金额
          amountExcludingTax: exPrice != null && d.quantity ? Math.round(exPrice * d.quantity * 100) / 100 : undefined,
          amountIncludingTax: within && inPrice != null && d.quantity ? Math.round(inPrice * d.quantity * 100) / 100 : undefined,
        };
      });
      setEditItem({ ...editItem, ...basePatch, offlineDetails, items: [] });
    }
  };

  // ===== 三个弹框的 Confirm 回调 =====

  // 供应商多选弹框确认
  const handleConfirmSuppliers = (ids: string[]) => {
    setSelectedSuppliers(ids);
    setSupplierPickerOpen(false);
  };

  // 采购需求单选弹框确认
  const handleConfirmDemand = (demand: ProcurementDemand | null) => {
    if (!demand) {
      setDemandPickerOpen(false);
      return;
    }
    handleSelectDemand(demand.id);
    setDemandPickerOpen(false);
  };

  // 招标时间设置弹框确认
  const handleConfirmTime = (startTime: string, endTime: string) => {
    if (!timePickerTarget) return;
    updateBidding?.(timePickerTarget.id, { startTime, endTime });
    setTimePickerTarget(null);
  };

  // ===== 评定结果附件管理（列表操作，仅招标结束后可用） =====
  const MAX_RESULT_ATTACHMENTS = 3;

  const openAttachmentManager = (bidding: Bidding) => {
    setAttachmentTarget(bidding);
    setAttachmentLocalList([...(bidding.attachments || [])]);
  };

  const closeAttachmentManager = () => {
    // 清理本地 blob URL 避免内存泄漏
    attachmentLocalList.forEach((a) => {
      if (a.filePath.startsWith('blob:')) URL.revokeObjectURL(a.filePath);
    });
    setAttachmentTarget(null);
    setAttachmentLocalList([]);
  };

  const handleResultAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const remain = MAX_RESULT_ATTACHMENTS - attachmentLocalList.length;
    if (remain <= 0) {
      alert(`最多只能上传 ${MAX_RESULT_ATTACHMENTS} 个附件，请先删除已有附件`);
      e.target.value = '';
      return;
    }
    const fileArr = Array.from(e.target.files).slice(0, remain);
    const newOnes: Attachment[] = fileArr.map((file) => ({
      id: 'RES' + Date.now().toString() + Math.random().toString(36).slice(2, 6),
      fileName: file.name,
      filePath: URL.createObjectURL(file),
      fileSize: file.size,
      fileType: file.type,
      uploadTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }));
    setAttachmentLocalList([...attachmentLocalList, ...newOnes]);
    e.target.value = '';
    if (fileArr.length < e.target.files.length) {
      alert(`超出 ${MAX_RESULT_ATTACHMENTS} 个上限，只选取了前 ${remain} 个文件`);
    }
  };

  const handleResultAttachmentRemove = (id: string) => {
    const att = attachmentLocalList.find((a) => a.id === id);
    if (att && att.filePath.startsWith('blob:')) URL.revokeObjectURL(att.filePath);
    setAttachmentLocalList(attachmentLocalList.filter((a) => a.id !== id));
  };

  const handleConfirmAttachments = () => {
    if (!attachmentTarget) return;
    updateBidding?.(attachmentTarget.id, { attachments: [...attachmentLocalList] });
    closeAttachmentManager();
  };

  // 更新某条目录内比价条目
  const updateItem = (index: number, patch: Record<string, any>) => {
    if (!editItem || !editItem.items) return;
    const newItems = [...editItem.items];
    const updated = { ...newItems[index], ...patch };
    // 如果改了 singlePriceLimit，同步 unitPriceLimitIncludingTax
    if ('singlePriceLimit' in patch) {
      updated.unitPriceLimitIncludingTax = patch.singlePriceLimit;
    }
    // 框架协议：自动算供应商不含税金额（目录内比价表已改用 demandUnitPriceExcludingTax 作为不含税单价列）
    const qty = updated.quantity || 0;
    const supEx = updated.demandUnitPriceExcludingTax;
    if (supEx != null && qty) {
      updated.supplierAmountExTax = Math.round(Number(supEx) * qty * 100) / 100;
    }
    newItems[index] = updated;
    setEditItem({ ...editItem, items: newItems });
  };

  const removeItem = (index: number) => {
    if (!editItem || !editItem.items) return;
    const newItems = editItem.items.filter((_, i) => i !== index);
    setEditItem({ ...editItem, items: newItems });
  };

  // 🆕 复制明细行：在当前行下方插入一条完全相同的新明细（清空外键，避免重复关联）
  const cloneItem = (index: number) => {
    if (!editItem || !editItem.items) return;
    const newItems = [...editItem.items];
    const source = newItems[index];
    const cloned: any = {
      ...JSON.parse(JSON.stringify(source)),
      // 外键清空（复制的新行不属于原需求明细）
      demandDetailId: undefined,
      rowNo: (index + 2), // 顺序号自动 +1
    };
    newItems.splice(index + 1, 0, cloned);
    setEditItem({ ...editItem, items: newItems });
    // 展开行集合里加新行索引（shift 后面所有 +1）
    setExpandedCatalogRows(new Set([...expandedCatalogRows].filter(i => i <= index).concat([...expandedCatalogRows].filter(i => i > index).map(i => i + 1))));
  };

  // 更新某条线下录入明细 — 含税/不含税自动联动
  const updateOfflineItem = (index: number, patch: any) => {
    if (!editItem?.offlineDetails) return;
    const list = [...editItem.offlineDetails];
    let row = { ...list[index], ...patch };
    const m = editItem.procurementMethod;
    const isFw = m === 'framework_catalog';
    const isSimple = isDirectOrMall(m);
    // ===== 不含税金额：所有方式都算 =====
    if (row.quantity && row.unitPriceExcludingTax != null && row.unitPriceExcludingTax !== '') {
      row.amountExcludingTax = Math.round(row.unitPriceExcludingTax * row.quantity * 100) / 100;
    }
    // ===== 含税/税额：仅原有线下方式（询比/竞价/谈判）算 =====
    if (!isFw && !isSimple) {
      // 🆕 清单外/新增供应商需求：明细不显示税率（税率在中标供应商列表填写），明细只有不含税口径，不做含税互算
      if (editWithinFramework) {
        if (row.taxRate == null) row.taxRate = 0.13;
        const hasUnitEx = row.unitPriceExcludingTax != null && row.unitPriceExcludingTax !== '';
        const hasUnitIn = row.unitPriceIncludingTax != null && row.unitPriceIncludingTax !== '';
        if (hasUnitEx && !hasUnitIn) {
          row.unitPriceIncludingTax = Math.round(row.unitPriceExcludingTax * (1 + row.taxRate) * 100) / 100;
        } else if (!hasUnitEx && hasUnitIn) {
          row.unitPriceExcludingTax = Math.round(row.unitPriceIncludingTax / (1 + row.taxRate) * 100) / 100;
        }
        if (row.quantity && row.unitPriceExcludingTax != null) {
          row.amountIncludingTax = Math.round(row.amountExcludingTax! * (1 + row.taxRate) * 100) / 100;
          row.taxAmount = Math.round(row.amountIncludingTax - (row.amountExcludingTax || 0) * 100) / 100;
        }
      } else {
        // 清单外/新增供应商：税率由中标供应商确定，明细含税口径跟随签约时换算（此处置空，避免残留预算含税值）
        row.unitPriceIncludingTax = undefined;
        row.amountIncludingTax = undefined;
        row.taxAmount = undefined;
        row.taxRate = undefined;
      }
    }
    // ===== 框架协议：供应商不含税金额自动算 =====
    if (isFw && row.quantity && row.supplierUnitPriceExTax != null && row.supplierUnitPriceExTax !== '') {
      row.supplierAmountExTax = Math.round(row.supplierUnitPriceExTax * row.quantity * 100) / 100;
    }
    list[index] = row;
    setEditItem({ ...editItem, offlineDetails: list });
  };

  const addOfflineItem = () => {
    if (!editItem) return;
    const list = editItem.offlineDetails || [];
    const nextNo = list.length + 1;
    const m = editItem.procurementMethod;
    const isFw = m === 'framework_catalog';
    const isSimple = isDirectOrMall(m);
    const base: OfflineDetailItem = {
      rowNo: nextNo, itemName: '', quantity: 1, unit: '个',
      supplierName: isSimple ? '' : undefined,
    };
    if (isFw) {
      // 框架协议专属字段
      base.contractRatePerMonth = undefined;
      base.priceDescription = '';
      base.biddingFile = undefined;
      base.supplierUnitPriceExTax = undefined;
      base.supplierAmountExTax = undefined;
      base.winningSupplierName = '';
      base.contractNo = '';
    } else if (!isSimple) {
      // 原有线下方式（询比/竞价/谈判）
      base.taxRate = 0.13;
    }
    setEditItem({ ...editItem, offlineDetails: [...list, base] });
  };

  const removeOfflineItem = (index: number) => {
    if (!editItem?.offlineDetails) return;
    const list = editItem.offlineDetails.filter((_, i) => i !== index);
    setEditItem({ ...editItem, offlineDetails: list });
  };

  // 🆕 复制线下录入明细行
  const cloneOfflineItem = (index: number) => {
    if (!editItem?.offlineDetails) return;
    const list = [...editItem.offlineDetails];
    const source = list[index];
    const cloned: any = {
      ...JSON.parse(JSON.stringify(source)),
      rowNo: index + 2,
    };
    list.splice(index + 1, 0, cloned);
    setEditItem({ ...editItem, offlineDetails: list });
  };

  // ========== offline 清单导出 ==========
  const handleOfflineExport = () => {
    if (!editItem) return;
    if (!editItem.offlineDetails || editItem.offlineDetails.length === 0) {
      alert('当前清单为空，无数据可导出');
      return;
    }
    try {
      exportOfflineList(editItem.offlineDetails);
    } catch (err: any) {
      alert(err?.message || '导出失败');
    }
  };

  // ========== offline 清单导入 ==========
  const handleOfflineImportClick = () => {
    if (!editItem) return;
    offlineFileInputRef.current?.click();
  };

  const handleOfflineFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editItem) return;
    try {
      const rows = await parseOfflineList(file);
      // Excel 有原值则按原值显示；无值才用单价×数量×税率兜底计算
      const computed = rows.map((r) => {
        const taxRate = r.taxRate ?? 0.13;
        const unitPriceExcludingTax = r.unitPriceExcludingTax ?? 0;
        const unitPriceIncludingTax = r.unitPriceIncludingTax
          ?? +(unitPriceExcludingTax * (1 + taxRate)).toFixed(4);
        const amountExcludingTax = r.amountExcludingTax
          ?? +(unitPriceExcludingTax * r.quantity).toFixed(2);
        const taxAmount = r.taxAmount
          ?? +(amountExcludingTax * taxRate).toFixed(2);
        const amountIncludingTax = r.amountIncludingTax
          ?? +(amountExcludingTax + taxAmount).toFixed(2);
        return {
          rowNo: r.rowNo,
          itemName: r.itemName,
          quantity: r.quantity,
          unit: r.unit,
          taxRate,
          unitPriceExcludingTax,
          unitPriceIncludingTax,
          amountExcludingTax,
          taxAmount,
          amountIncludingTax,
        };
      });
      setEditItem({ ...editItem, offlineDetails: computed });
      alert(`✅ 导入成功，共 ${computed.length} 条（Excel 原值优先，无金额列则按单价计算）`);
    } catch (err: any) {
      alert(err?.message || '文件解析失败');
    } finally {
      if (offlineFileInputRef.current) offlineFileInputRef.current.value = '';
    }
  };

  // 目录内比价：上限合计
  const itemsTotalLimit = useMemo(() => {
    if (!editItem?.items) return 0;
    return editItem.items.reduce((sum, item) => {
      return sum + ((item.singlePriceLimit || item.unitPriceLimitIncludingTax || 0) * (item.quantity || 0));
    }, 0);
  }, [editItem?.items]);

  // 线下录入：含税/不含税/税额合计
  const offlineTotals = useMemo(() => {
    if (!editItem?.offlineDetails) return { ex: 0, in: 0, tax: 0 };
    const ex = editItem.offlineDetails.reduce((s, r) => s + (r.amountExcludingTax || 0), 0);
    const inTax = editItem.offlineDetails.reduce((s, r) => s + (r.amountIncludingTax || 0), 0);
    const tax = editItem.offlineDetails.reduce((s, r) => s + (r.taxAmount || 0), 0);
    return { ex: Math.round(ex * 100) / 100, in: Math.round(inTax * 100) / 100, tax: Math.round(tax * 100) / 100 };
  }, [editItem?.offlineDetails]);

  // ===== 清单明细大弹窗：关键字过滤（保留原数组索引，保证编辑/移除操作正确定位）+ 分页 =====
  const DETAIL_PAGE_SIZE = 20;
  const detailKeyword = detailSearch.trim().toLowerCase();
  const offlineDetailRows = useMemo(() => {
    const list = editItem?.offlineDetails || [];
    return list
      .map((row, i) => ({ row, i }))
      .filter(({ row }) =>
        !detailKeyword
        || (row.itemName || '').toLowerCase().includes(detailKeyword)
        || (row.supplierName || '').toLowerCase().includes(detailKeyword)
        || ((row as any).description || '').toLowerCase().includes(detailKeyword)
      );
  }, [editItem?.offlineDetails, detailKeyword]);
  const catalogDetailRows = useMemo(() => {
    const list = editItem?.items || [];
    return list
      .map((row, i) => ({ row, i }))
      .filter(({ row }) =>
        !detailKeyword
        || (row.projectName || '').toLowerCase().includes(detailKeyword)
        || (row.productName || '').toLowerCase().includes(detailKeyword)
        || (row.description || '').toLowerCase().includes(detailKeyword)
        || (row.winningSupplierName || '').toLowerCase().includes(detailKeyword)
      );
  }, [editItem?.items, detailKeyword]);
  // 当前方式对应的过滤结果与分页切片
  const isCatalogMode = isCatalogCompare(editItem?.procurementMethod);
  const activeDetailRows = isCatalogMode ? catalogDetailRows : offlineDetailRows;
  const detailTotalCount = isCatalogMode ? (editItem?.items?.length || 0) : (editItem?.offlineDetails?.length || 0);
  const detailPageCount = Math.max(1, Math.ceil(activeDetailRows.length / DETAIL_PAGE_SIZE));
  const detailCurPage = Math.min(detailPage, detailPageCount);
  const detailPageRows = activeDetailRows.slice((detailCurPage - 1) * DETAIL_PAGE_SIZE, detailCurPage * DETAIL_PAGE_SIZE);
  // 分页页码按钮（最多 7 个）
  const detailPageNums = useMemo(() => {
    const total = detailPageCount;
    if (total <= 7) return Array.from({ length: total }, (_, k) => k + 1);
    const cur = detailCurPage;
    const nums = new Set<number>([1, total, cur, cur - 1, cur + 1]);
    if (cur <= 3) [2, 3, 4].forEach((n) => nums.add(n));
    if (cur >= total - 2) [total - 3, total - 2, total - 1].forEach((n) => nums.add(n));
    return Array.from(nums).filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  }, [detailPageCount, detailCurPage]);
  // 摘要卡：已填不含税单价的条目数（线下）
  const offlineFilledCount = useMemo(() => {
    return (editItem?.offlineDetails || []).filter((r) => r.unitPriceExcludingTax != null && r.unitPriceExcludingTax !== 0).length;
  }, [editItem?.offlineDetails]);

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#303133]">招采执行</h2>
        <div className="flex gap-2">
          <FeatureHelpButton content={PROCUREMENT_HELP.bidding} />
          <PrimaryButton onClick={openAdd}>+ 新增招采执行</PrimaryButton>
        </div>
      </div>

      <SearchBar
        onSearch={() => setApplied({ no: filterNo, name: filterName, status: filterStatus })}
        onReset={() => {
          setFilterNo('');
          setFilterName('');
          setFilterStatus('');
          setApplied({ no: '', name: '', status: '' });
        }}
      >
        <SearchField label="工单编号" placeholder="请输入" value={filterNo} onChange={setFilterNo} />
        <SearchField label="工单名称" placeholder="请输入" value={filterName} onChange={setFilterName} />
        <SearchField
          label="状态"
          type="select"
          value={filterStatus}
          onChange={setFilterStatus}
          options={[
            { value: '', label: '全部' },
            { value: 'draft', label: '草稿' },
            { value: 'published', label: '已发布' },
            { value: 'bidding', label: '招标中' },
            { value: 'evaluated', label: '已评审' },
            { value: 'completed', label: '已完成' },
          ]}
        />
      </SearchBar>

      <DataTable data={filteredData} columns={columns} />

      {/* ===== 清单明细编辑大弹窗：明细量大时分页编辑，主弹窗只保留摘要卡 ===== */}
      <Modal
        open={detailListOpen && !!editItem}
        title={`清单明细 · ${(BIDDING_METHOD_LABEL as any)[editItem?.procurementMethod || ''] || '线下录入'}（共 ${detailTotalCount} 项）`}
        onClose={() => setDetailListOpen(false)}
        width="1200px"
        zIndex="z-[60]"
      >
        {editItem && (
          <div>
            {/* 工具栏：搜索 + 线下模式导入/导出/新增 */}
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <input
                value={detailSearch}
                onChange={(e) => { setDetailSearch(e.target.value); setDetailPage(1); }}
                placeholder="搜索项目 / 物料名称 / 供应商…"
                className="flex-1 min-w-[220px] max-w-[360px] h-8 px-3 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-400"
              />
              {!isCatalogMode && (
                <>
                  <button type="button" onClick={handleOfflineImportClick}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition-all duration-200">
                    📥 导入清单
                  </button>
                  <button type="button" onClick={handleOfflineExport}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition-all duration-200">
                    📤 导出清单
                  </button>
                </>
              )}
              <span className="text-xs text-slate-400 ml-auto">
                {detailKeyword ? `筛选出 ${activeDetailRows.length} / ${detailTotalCount} 项` : `共 ${detailTotalCount} 项`}
              </span>
            </div>

            {/* 🆕 已定标提示条（只读提示：中标供应商与口径价在主弹窗「中标结果」区维护） */}
            {(editItem.winningSuppliers || []).length > 0 && (
              <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 flex items-center gap-2 flex-wrap">
                <span className="text-[12.5px] font-semibold text-emerald-700">🏆 已定标：</span>
                {(editItem.winningSuppliers || []).map((w: any) => (
                  <span key={w.supplierId}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-emerald-300 text-emerald-700 text-[12px] font-medium">
                    ✅ {w.supplierName}
                    <span className="text-[10.5px] text-slate-500 font-normal">
                      {w.taxRate != null ? `按含税价签（${(w.taxRate * 100).toFixed(0)}%）` : '按不含税价签'}
                    </span>
                  </span>
                ))}
                <span className="text-[11px] text-slate-400 ml-auto">单价在清单明细中填写；税率口径请回主弹窗「中标结果」区维护，此处只读回显</span>
              </div>
            )}

            {/* 明细表格：按采购方式渲染，分页切片（每页20条，保留原索引定位编辑） */}
            <div className="border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {(() => {
                if (isCatalogMode) {
                  /* ===== 目录内比价（framework）：物资明细+单品上限 ===== */
                  const common = 'w-full h-7 px-2 border border-slate-200 rounded text-[12px] bg-white focus:outline-none focus:ring-1 focus:ring-indigo-400';
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-gradient-to-r from-amber-50 to-orange-50/30">
                            <th className="px-2 py-2 text-left w-10 text-[12px] text-slate-600 font-semibold">#</th>
                            <th className="px-2 py-2 text-left w-24 text-[12px] text-slate-600 font-semibold">项目概况/物料名称</th>
                            <th className="px-2 py-2 text-left w-20 text-[12px] text-slate-600 font-semibold">合同费率(元/月)</th>
                            {editWithinFramework && <th className="px-2 py-2 text-left w-14 text-[12px] text-slate-600 font-semibold">税率（合同）</th>}
                            <th className="px-2 py-2 text-left w-20 text-[12px] text-slate-600 font-semibold">不含税预算审定单价</th>
                            <th className="px-2 py-2 text-left w-20 text-[12px] text-indigo-600 font-semibold">不含税招采执行单价 *</th>
                            <th className="px-2 py-2 text-left w-20 text-[12px] text-slate-600 font-semibold">单价说明</th>
                            <th className="px-2 py-2 text-left w-14 text-[12px] text-slate-600 font-semibold">数量 *</th>
                            <th className="px-2 py-2 text-left w-12 text-[12px] text-slate-600 font-semibold">单位 *</th>
                            <th className="px-2 py-2 text-center w-12 text-[12px] text-slate-600 font-semibold">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailPageRows.flatMap(({ row: item, i: idx }) => {
                            // 🆕 PL-01: 聚合该物资的所有供应商报价（同下标对应 bidding.quotes[].details[idx]）
                            const biddingQuotes = editItem?.quotes || [];
                            const rowQuotes = biddingQuotes
                              .map((q) => {
                                const d = q.details?.[idx];
                                if (!d) return null;
                                return {
                                  supplierId: q.supplierId,
                                  supplierName: q.supplierName,
                                  unitPrice: d.unitPrice,
                                  unitPriceExTax: d.unitPriceExcludingTax,
                                  amount: d.amount,
                                  amountExTax: d.amountExcludingTax,
                                  taxRate: d.taxRate,
                                  isQualified: q.isQualified,
                                  isOverLimit: d.isOverSingleLimit,
                                };
                              })
                              .filter(Boolean) as Array<{
                                supplierId: string; supplierName: string;
                                unitPrice: number; unitPriceExTax?: number; amount: number; amountExTax?: number;
                                taxRate?: number; isQualified?: boolean; isOverLimit?: boolean;
                              }>;

                            // 🆕 PL-01: 聚合关联的需求明细 → 合同状态（如果 item 有 demandDetailId）
                            const detailContractStatus = (() => {
                              if (!item.demandDetailId) return null;
                              const allDemands = procurementDemands || [];
                              const allContracts = contracts || [];
                              let targetDetail: any = null;
                              for (const d of allDemands) {
                                const found = (d.details || []).find((x: any) => x.id === item.demandDetailId);
                                if (found) { targetDetail = found; break; }
                              }
                              if (!targetDetail) return null;
                              return computeDetailStatus(targetDetail, allContracts);
                            })();

                            const isExpanded = expandedCatalogRows.has(idx);
                            const hasQuotes = rowQuotes.length > 0;
                            const lowPrice = hasQuotes ? Math.min(...rowQuotes.map((q) => q.unitPrice)) : 0;
                            const qualifiedQuotes = rowQuotes.filter((q) => q.isQualified && !q.isOverLimit);
                            const winningSupplierNames = (item as any).winningSuppliers?.map((s: any) => s.supplierName) || ((item as any).winningSupplierName ? [(item as any).winningSupplierName] : []);

                            return [
                              // ===== 主行 =====
                              <tr key={`row-${idx}`} className="border-t border-slate-100 hover:bg-amber-50/15 transition-colors">
                                <td className="px-2 py-2 text-slate-400 text-[12px]">{idx + 1}</td>
                                <td className="px-2 py-2">
                                  <input className={common}
                                    value={item.description || item.specification || ''}
                                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                                    placeholder="项目概况/物料名称" />
                                </td>
                                <td className="px-2 py-2">
                                  <input type="number" step="0.01" className={common}
                                    value={item.contractRatePerMonth ?? ''}
                                    onChange={(e) => updateItem(idx, { contractRatePerMonth: Number(e.target.value) })} />
                                </td>
                                {/* 🆕 框架清单内：税率随需求明细从框架合同带出（锁定只读）；清单外/新增供应商不显示税率列 */}
                                {editWithinFramework && (
                                  <td className="px-2 py-2">
                                    <div className="h-7 px-2 py-1 border border-slate-200 rounded text-[12px] bg-slate-50 text-slate-500 leading-6 text-left">
                                      {`${(((item as any).taxRate ?? 0.13) * 100).toFixed(0)}%`}
                                    </div>
                                  </td>
                                )}
                                {/* 🆕 预算审定单价（只读灰底，来源于需求侧自动带） */}
                                <td className="px-2 py-2">
                                  <div className="h-7 px-2 py-1 border border-slate-200 rounded text-[12px] bg-slate-50 text-slate-500 leading-6 text-right">
                                    {item.demandUnitPriceExcludingTax != null
                                      ? `¥${item.demandUnitPriceExcludingTax.toFixed(2)}`
                                      : <span className="text-slate-300">—</span>}
                                  </div>
                                </td>
                                {/* 🆕 招采执行确认单价（可编辑，须 ≤ 预算审定） */}
                                <td className="px-2 py-2">
                                  <input type="number" step="0.01" min={0}
                                    className={common + (
                                      item.execUnitPriceExcludingTax != null &&
                                      item.demandUnitPriceExcludingTax != null &&
                                      item.execUnitPriceExcludingTax > item.demandUnitPriceExcludingTax
                                        ? ' !border-red-500 !bg-red-50 !ring-red-400'
                                        : ''
                                    )}
                                    placeholder="≤ 审定"
                                    value={item.execUnitPriceExcludingTax ?? ''}
                                    onChange={(e) => updateItem(idx, {
                                      execUnitPriceExcludingTax: e.target.value === '' ? undefined : Number(e.target.value)
                                    })}
                                    title="招采执行确认的不含税单价，须 ≤ 不含税预算审定单价" />
                                  {item.execUnitPriceExcludingTax != null &&
                                   item.demandUnitPriceExcludingTax != null &&
                                   item.execUnitPriceExcludingTax > item.demandUnitPriceExcludingTax && (
                                    <div className="text-[10px] text-red-500 mt-0.5 leading-tight">⚠ 超预算</div>
                                  )}
                                </td>
                                <td className="px-2 py-2">
                                  <select className={common + ' cursor-pointer'}
                                    value={item.priceDescription || ''}
                                    onChange={(e) => updateItem(idx, { priceDescription: e.target.value })}>
                                    <option value="">--</option>
                                    <option value="固定单价">固定单价</option>
                                    <option value="上限单价">上限单价</option>
                                  </select>
                                </td>
                                <td className="px-2 py-2">
                                  <input type="number" min={0} className={common}
                                    value={item.quantity}
                                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })} />
                                </td>
                                <td className="px-2 py-2">
                                  <input className={common}
                                    value={item.unit}
                                    onChange={(e) => updateItem(idx, { unit: e.target.value })} />
                                </td>
                                {/* 🆕 操作列：复制 + PL-01 展开按钮 + 状态指示 */}
                                <td className="px-2 py-2 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    {/* 🆕 复制按钮 */}
                                    <button
                                      onClick={() => cloneItem(idx)}
                                      className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 transition"
                                      title="复制这条明细（在下方插入一条相同记录）"
                                    >
                                      📋 复制
                                    </button>
                                    {hasQuotes ? (
                                      <button
                                        onClick={() => toggleCatalogRowExpand(idx)}
                                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 transition"
                                        title="展开/收起供应商报价"
                                      >
                                        {isExpanded ? '▼' : '▶'} {rowQuotes.length} 报价
                                      </button>
                                    ) : (
                                      <span className="text-[10px] text-slate-300">—</span>
                                    )}
                                    {qualifiedQuotes.length > 0 && (
                                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                        最低 ¥{lowPrice.toFixed(2)}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>,

                              // 🆕 PL-01: 展开详情行 — 条件渲染，flatMap 里 filter 掉 false
                              (isExpanded && hasQuotes) ? (
                                <tr key={`detail-${idx}`} className="bg-indigo-50/30 border-t border-indigo-100">
                                  <td colSpan={9} className="px-3 py-3">
                                    <div className="rounded-lg border border-indigo-100 bg-white p-3">
                                      {/* 顶部概要：需求明细 + 合同聚合状态 */}
                                      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-indigo-50 pb-2">
                                        <span className="text-[11px] font-semibold text-slate-500">
                                          📌 原始需求预算：¥{(item as any).demandUnitPriceIncludingTax ? ((item as any).demandUnitPriceIncludingTax * item.quantity).toLocaleString() : '-'}
                                        </span>

                                        {winningSupplierNames.length > 0 && (
                                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                            ✅ 中标：{winningSupplierNames.join(' / ')}
                                          </span>
                                        )}

                                        {detailContractStatus && (
                                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                            detailContractStatus.status === 'danger' ? 'bg-red-100 text-red-700' :
                                            detailContractStatus.status === 'warning' ? 'bg-amber-100 text-amber-700' :
                                            'bg-emerald-100 text-emerald-700'
                                          }`}>
                                            {detailContractStatus.status === 'danger' ? '🔴' : detailContractStatus.status === 'warning' ? '🟡' : '🟢'}
                                            合同 MAX {formatYuan(detailContractStatus.maxContractAmountYuan)} vs 预算 {formatYuan(detailContractStatus.budget)}
                                            （{detailContractStatus.statusLabel}）
                                          </span>
                                        )}
                                      </div>

                                      {/* 供应商报价表格（🆕 中标勾选已上移至弹窗顶部「中标供应商（整单统一）」区，此处只读展示） */}
                                      <table className="w-full text-[12px]">
                                        <thead>
                                          <tr className="bg-indigo-50 text-indigo-700">
                                            <th className="px-2 py-1 text-left">供应商</th>
                                            <th className="px-2 py-1 text-right">含税单价</th>
                                            <th className="px-2 py-1 text-right">不含税单价</th>
                                            <th className="px-2 py-1 text-right">税率</th>
                                            <th className="px-2 py-1 text-right">含税总额</th>
                                            <th className="px-2 py-1 text-center">状态</th>
                                            <th className="px-2 py-1 text-center w-16">中标</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {rowQuotes
                                            .sort((a, b) => (a.isQualified ? 0 : 1) - (b.isQualified ? 0 : 1) || a.unitPrice - b.unitPrice)
                                            .map((q, qi) => {
                                              const priceLabel = q.unitPrice === lowPrice && qualifiedQuotes.some((qq) => qq.supplierId === q.supplierId) ? 'font-bold text-emerald-600' : '';
                                              return (
                                                <tr key={qi} className="border-t border-indigo-50">
                                                  <td className="px-2 py-1">
                                                    <div className="font-medium text-slate-800">{q.supplierName}</div>
                                                  </td>
                                                  <td className={`px-2 py-1 text-right text-slate-700 ${priceLabel}`}>¥{q.unitPrice.toFixed(2)}</td>
                                                  <td className="px-2 py-1 text-right text-slate-500">¥{(q.unitPriceExTax ?? 0).toFixed(2)}</td>
                                                  <td className="px-2 py-1 text-right text-slate-500">{q.taxRate != null ? `${(q.taxRate * 100).toFixed(0)}%` : '-'}</td>
                                                  <td className="px-2 py-1 text-right text-slate-700">¥{q.amount.toLocaleString()}</td>
                                                  <td className="px-2 py-1 text-center">
                                                    {q.isOverLimit ? (
                                                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">超上限</span>
                                                    ) : q.isQualified === false ? (
                                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">不合格</span>
                                                    ) : (
                                                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">✓ 合格</span>
                                                    )}
                                                  </td>
                                                  {/* 🆕 中标只读徽章（勾选入口在弹窗顶部整单统一区） */}
                                                  <td className="px-2 py-1 text-center">
                                                    {(() => {
                                                      const topWs = (editItem.winningSuppliers || []);
                                                      const isWinner = topWs.some((s: any) => s.supplierId === q.supplierId);
                                                      return isWinner ? (
                                                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-700">✅ 中标</span>
                                                      ) : (
                                                        <span className="text-slate-300 text-[10px]">—</span>
                                                      );
                                                    })()}
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              ) : null,
                            ];
                          }).filter(Boolean)}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gradient-to-r from-amber-50 to-orange-50/30 border-t border-slate-200">
                            <td colSpan={editWithinFramework ? 7 : 6} className="px-2 py-2 text-right text-slate-600 font-semibold text-[12px]">不含税金额合计：</td>
                            <td className="px-2 py-2 text-indigo-600 font-bold text-[12px]">
                              ¥{(editItem.items?.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0) || 0).toLocaleString()}
                            </td>
                            <td colSpan={1}></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  );
                }

                const commonInput = 'w-full h-8 px-2.5 border border-slate-200 rounded-md text-[13px] bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-400 transition-all';

                // 🆕 定标锁定规则（新模型）：框架清单内需求 → 明细单价/税率锁定合同值（供应商/税率从框架合同自动带出，不手选）；
                // 清单外/新增供应商 → 单价始终在本表手填（唯一价源），税率/含税列隐藏（税率在中标供应商列表填写）
                const withinLock = editWithinFramework;

                // ===== 直接采购 / 电子商城采购 简化表格（双价格列；🆕 供应商列已删除 — 中标供应商整单统一选） =====
                if (isDirectOrMall(editItem.procurementMethod)) {
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-gradient-to-r from-emerald-50 to-teal-50/30">
                            <th className="px-3 py-2.5 text-left w-10 text-[13px] text-slate-600 font-semibold">#</th>
                            <th className="px-3 py-2.5 text-left w-28 text-[13px] text-slate-600 font-semibold">项目名称</th>
                            <th className="px-3 py-2.5 text-left text-[13px] text-slate-600 font-semibold">项目概况/物料名称</th>
                            <th className="px-3 py-2.5 text-left w-16 text-[13px] text-slate-600 font-semibold">数量 *</th>
                            <th className="px-3 py-2.5 text-left w-14 text-[13px] text-slate-600 font-semibold">单位 *</th>
                            <th className="px-3 py-2.5 text-left w-24 text-[13px] text-slate-600 font-semibold">不含税预算审定单价</th>
                            <th className="px-3 py-2.5 text-left w-28 text-[13px] text-indigo-600 font-semibold">不含税招采执行单价 *</th>
                            <th className="px-3 py-2.5 text-left w-24 text-[13px] text-indigo-600 font-semibold">不含税金额（自动）</th>
                            <th className="px-3 py-2.5 text-left w-28 text-[13px] text-slate-600 font-semibold">单价备注</th>
                            <th className="px-3 py-2.5 text-center w-16 text-[13px] text-slate-600 font-semibold">操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {detailPageRows.map(({ row, i: idx }) => {
                            // 🆕 超预算判断
                            const budgetPrice = row.demandUnitPriceExcludingTax;
                            const execPrice = row.unitPriceExcludingTax;
                            const isOverBudget = budgetPrice != null && execPrice != null && execPrice > budgetPrice;
                            return (
                              <tr key={idx} className={`border-t border-slate-100 transition-colors hover:bg-emerald-50/20 ${isOverBudget ? 'bg-rose-50/50' : ''}`}>
                                <td className="px-3 py-2 text-slate-400 text-[13px]">{idx + 1}</td>
                                <td className="px-3 py-2">
                                  <input className={commonInput} value={row.itemName}
                                    onChange={(e) => updateOfflineItem(idx, { itemName: e.target.value })} />
                                </td>
                                <td className="px-3 py-2">
                                  <input className={commonInput} value={row.description || ''}
                                    placeholder="项目概况/物料名称"
                                    onChange={(e) => updateOfflineItem(idx, { description: e.target.value })} />
                                </td>
                                <td className="px-3 py-2">
                                  <input type="number" min={0} className={commonInput} value={row.quantity}
                                    onChange={(e) => updateOfflineItem(idx, { quantity: Number(e.target.value) })} />
                                </td>
                                <td className="px-3 py-2">
                                  <input className={commonInput} value={row.unit}
                                    onChange={(e) => updateOfflineItem(idx, { unit: e.target.value })} />
                                </td>
                                {/* 预算审定单价（灰底只读） */}
                                <td className="px-3 py-2">
                                  <div className={`h-8 px-2.5 py-1.5 rounded-md text-[13px] leading-5 text-right border ${isOverBudget ? 'border-rose-300 bg-rose-50 text-rose-600' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                                    {budgetPrice != null
                                      ? `¥${budgetPrice.toFixed(2)}`
                                      : <span className="text-slate-300">—</span>}
                                  </div>
                                </td>
                                {/* 招采执行单价（可编辑） */}
                                <td className="px-3 py-2">
                                  <input type="number" step="0.01" min={0}
                                    className={`${commonInput} ${isOverBudget ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold ring-2 ring-rose-200' : ''}`}
                                    placeholder={budgetPrice != null ? `≤ ¥${budgetPrice.toFixed(2)}` : undefined}
                                    value={execPrice ?? ''}
                                    onChange={(e) => updateOfflineItem(idx, { unitPriceExcludingTax: Number(e.target.value) })} />
                                </td>
                                <td className={`px-3 py-2 font-semibold text-[13px] ${isOverBudget ? 'text-rose-600' : 'text-indigo-600'}`}>
                                  ¥{(row.amountExcludingTax ?? 0).toLocaleString()}
                                  {isOverBudget && <span className="ml-1 text-[11px] text-rose-500 font-normal">⚠超预算</span>}
                                </td>
                                <td className="px-3 py-2">
                                  <input className={commonInput} value={row.priceRemark || ''}
                                    placeholder="单价备注（可选）"
                                    onChange={(e) => updateOfflineItem(idx, { priceRemark: e.target.value })} />
                                </td>
                                {/* 操作列：复制 + 删除 */}
                                <td className="px-3 py-2 text-center whitespace-nowrap">
                                  <button type="button" title="复制"
                                    onClick={() => cloneOfflineItem(idx)}
                                    className="inline-flex items-center justify-center w-7 h-7 rounded-md text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 transition-colors">📋</button>
                                  <button type="button" title="删除"
                                    onClick={() => { if (confirm('确定删除此条明细？')) removeOfflineItem(idx); }}
                                    className="inline-flex items-center justify-center w-7 h-7 rounded-md text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors">🗑️</button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gradient-to-r from-emerald-50/40 to-teal-50/30 border-t border-slate-200">
                            <td colSpan={8} className="px-3 py-2 text-right text-slate-600 font-semibold text-[13px]">不含税金额合计（元）：</td>
                            <td className="px-3 py-2 text-indigo-600 font-bold text-[13px]">¥{offlineTotals.ex.toLocaleString()}</td>
                            <td colSpan={1}></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  );
                }

                // ===== 询比 / 竞价 / 谈判 / 招标 完整表格（双价格列：预算审定 + 招采执行；🆕 供应商列已删除 — 中标供应商整单统一选） =====
                // 🆕 税率/含税列仅在框架清单内需求显示（合同自动带出锁定）；清单外/新增供应商 → 税率在中标供应商列表填写，明细只有不含税口径
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="bg-gradient-to-r from-slate-50 to-indigo-50/30">
                          <th className="px-3 py-2.5 text-left w-10 text-[13px] text-slate-600 font-semibold">#</th>
                          <th className="px-3 py-2.5 text-left text-[13px] text-slate-600 font-semibold">项目/物料名称 <span className="text-rose-500">*</span></th>
                          <th className="px-3 py-2.5 text-left w-20 text-[13px] text-slate-600 font-semibold">数量</th>
                          <th className="px-3 py-2.5 text-left w-16 text-[13px] text-slate-600 font-semibold">单位</th>
                          {withinLock && <th className="px-3 py-2.5 text-left w-20 text-[13px] text-slate-600 font-semibold">税率（合同）</th>}
                          <th className="px-3 py-2.5 text-left w-24 text-[13px] text-slate-600 font-semibold">不含税预算审定单价</th>
                          <th className="px-3 py-2.5 text-left w-28 text-[13px] text-indigo-600 font-semibold">不含税招采执行单价 *</th>
                          {withinLock && <th className="px-3 py-2.5 text-left w-24 text-[13px] text-indigo-600 font-semibold">含税单价(自动)</th>}
                          <th className="px-3 py-2.5 text-left w-24 text-[13px] text-slate-600 font-semibold">不含税金额</th>
                          {withinLock && <th className="px-3 py-2.5 text-left w-24 text-[13px] text-purple-600 font-semibold">含税金额</th>}
                          <th className="px-3 py-2.5 text-left w-28 text-[13px] text-slate-600 font-semibold">单价备注</th>
                          <th className="px-3 py-2.5 text-center w-16 text-[13px] text-slate-600 font-semibold">操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailPageRows.map(({ row, i: idx }) => {
                          // 🆕 超预算判断
                          const budgetPrice = row.demandUnitPriceExcludingTax;
                          const execPrice = row.unitPriceExcludingTax;
                          const isOverBudget = budgetPrice != null && execPrice != null && execPrice > budgetPrice;
                          return (
                            <tr key={idx} className={`border-t border-slate-100 transition-colors hover:bg-indigo-50/20 ${isOverBudget ? 'bg-rose-50/50' : ''}`}>
                              <td className="px-3 py-2.5 text-slate-400 text-[13px]">{idx + 1}</td>
                              <td className="px-3 py-2.5">
                                <input className={commonInput} value={row.itemName}
                                  onChange={(e) => updateOfflineItem(idx, { itemName: e.target.value })} />
                              </td>
                              <td className="px-3 py-2.5">
                                <input type="number" min={0} className={commonInput} value={row.quantity}
                                  onChange={(e) => updateOfflineItem(idx, { quantity: Number(e.target.value) })} />
                              </td>
                              <td className="px-3 py-2.5">
                                <input className={commonInput} value={row.unit}
                                  onChange={(e) => updateOfflineItem(idx, { unit: e.target.value })} />
                              </td>
                              {withinLock && (
                                <td className="px-3 py-2.5">
                                  {/* 🆕 框架清单内：税率随需求明细从框架合同带出（锁定只读） */}
                                  <div className={`h-8 px-2.5 py-1.5 rounded-md text-[13px] leading-5 text-left border ${isOverBudget ? 'border-rose-300 bg-rose-50 text-rose-600' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                                    {`${(((row as any).taxRate ?? 0.13) * 100).toFixed(0)}%`}
                                  </div>
                                </td>
                              )}
                              {/* 预算审定单价（灰底只读） */}
                              <td className="px-3 py-2.5">
                                <div className={`h-8 px-2.5 py-1.5 rounded-md text-[13px] leading-5 text-right border ${isOverBudget ? 'border-rose-300 bg-rose-50 text-rose-600' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>
                                  {budgetPrice != null
                                    ? `¥${budgetPrice.toFixed(2)}`
                                    : <span className="text-slate-300">—</span>}
                                </div>
                              </td>
                              {/* 招采执行单价（🆕 框架清单内锁定合同单价只读；清单外/新增供应商始终可手填 — 单价唯一来源=清单明细） */}
                              <td className="px-3 py-2.5">
                                {withinLock ? (
                                  <div className={`h-8 px-2.5 py-1.5 rounded-md text-[13px] leading-5 text-right border font-semibold ${isOverBudget ? 'border-rose-300 bg-rose-50 text-rose-600' : 'border-indigo-200 bg-indigo-50/60 text-indigo-700'}`}>
                                    {execPrice != null ? `¥${execPrice.toFixed(2)}` : '—'}
                                  </div>
                                ) : (
                                  <input type="number" step="0.01" min={0}
                                    className={`${commonInput} ${isOverBudget ? 'border-rose-400 bg-rose-50 text-rose-700 font-semibold ring-2 ring-rose-200' : ''}`}
                                    placeholder={budgetPrice != null ? `≤ ¥${budgetPrice.toFixed(2)}` : undefined}
                                    value={execPrice ?? ''}
                                    onChange={(e) => updateOfflineItem(idx, { unitPriceExcludingTax: Number(e.target.value) })} />
                                )}
                              </td>
                              {withinLock && (
                                <td className={`px-3 py-2.5 font-semibold text-[13px] ${isOverBudget ? 'text-rose-600' : 'text-indigo-600'}`}>
                                  ¥{(row.unitPriceIncludingTax ?? 0).toLocaleString()}
                                  {isOverBudget && <span className="ml-1 text-[11px] text-rose-500 font-normal">⚠超预算</span>}
                                </td>
                              )}
                              <td className={`px-3 py-2.5 text-[13px] ${isOverBudget ? 'text-rose-500' : 'text-slate-700'}`}>
                                ¥{(row.amountExcludingTax ?? 0).toLocaleString()}
                              </td>
                              {withinLock && (
                                <td className={`px-3 py-2.5 font-semibold text-[13px] ${isOverBudget ? 'text-rose-600' : 'text-purple-600'}`}>
                                  ¥{(row.amountIncludingTax ?? 0).toLocaleString()}
                                </td>
                              )}
                              <td className="px-3 py-2.5">
                                <input className={commonInput}
                                  value={row.priceRemark || ''}
                                  placeholder="单价备注（可选）"
                                  onChange={(e) => updateOfflineItem(idx, { priceRemark: e.target.value })} />
                              </td>
                              {/* 操作列：复制 + 删除 */}
                              <td className="px-3 py-2.5 text-center whitespace-nowrap">
                                <button type="button" title="复制"
                                  onClick={() => cloneOfflineItem(idx)}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-md text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 transition-colors">📋</button>
                                <button type="button" title="删除"
                                  onClick={() => { if (confirm('确定删除此条明细？')) removeOfflineItem(idx); }}
                                  className="inline-flex items-center justify-center w-7 h-7 rounded-md text-rose-400 hover:bg-rose-50 hover:text-rose-600 transition-colors">🗑️</button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-gradient-to-r from-slate-100 to-indigo-50/40 border-t border-slate-200">
                          <td colSpan={withinLock ? 9 : 8} className="px-3 py-2.5 text-right text-slate-600 font-semibold text-[13px]">合计：</td>
                          <td className="px-3 py-2.5 text-slate-700 font-semibold text-[13px]">¥{offlineTotals.ex.toLocaleString()}</td>
                          {withinLock && <td className="px-3 py-2.5 text-purple-700 font-bold text-[13px]">¥{offlineTotals.in.toLocaleString()}</td>}
                          <td colSpan={withinLock ? 2 : 0}></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                );
              })()}
            </div>

            {/* 底部：合计 + 分页（每页20条） */}
            <div className="flex items-center justify-between mt-3 flex-wrap gap-2">
              <span className="text-xs text-slate-500">
                {isCatalogMode
                  ? `条目上限合计：¥${itemsTotalLimit.toLocaleString()} · 不含税金额合计：¥${(editItem.items?.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0) || 0).toLocaleString()}`
                  : editWithinFramework
                    ? `不含税合计：¥${offlineTotals.ex.toLocaleString()} · 含税合计：¥${offlineTotals.in.toLocaleString()} · 税额：¥${offlineTotals.tax.toLocaleString()}（税率从框架合同带出锁定）`
                    : `不含税合计：¥${offlineTotals.ex.toLocaleString()}（清单外/新增供应商：明细无税率，税率在中标供应商列表填写，含税口径在合同签约时换算）`}
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-xs text-slate-400 mr-1">每页 {DETAIL_PAGE_SIZE} 条 · 第 {detailCurPage} / {detailPageCount} 页</span>
                <button type="button" disabled={detailCurPage <= 1} onClick={() => setDetailPage(detailCurPage - 1)}
                  className="px-2.5 py-1 text-xs rounded-md border border-slate-300 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200">上一页</button>
                {detailPageNums.map((n, k) => (
                  <span key={n} className="inline-flex items-center">
                    {k > 0 && n - detailPageNums[k - 1] > 1 && <span className="px-1 text-xs text-slate-400">…</span>}
                    <button type="button" onClick={() => setDetailPage(n)}
                      className={`min-w-[26px] h-[26px] px-1.5 text-xs rounded-md border transition-all duration-200 ${n === detailCurPage ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white border-transparent font-semibold shadow-sm' : 'bg-white border-slate-300 text-slate-600 hover:border-indigo-400 hover:text-indigo-600'}`}>
                      {n}
                    </button>
                  </span>
                ))}
                <button type="button" disabled={detailCurPage >= detailPageCount} onClick={() => setDetailPage(detailCurPage + 1)}
                  className="px-2.5 py-1 text-xs rounded-md border border-slate-300 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200">下一页</button>
                <button type="button" onClick={() => setDetailListOpen(false)}
                  className="ml-2 px-3 py-1 text-xs font-medium rounded-md bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md hover:shadow-lg hover:from-indigo-600 hover:to-purple-700 active:scale-[0.97] transition-all duration-200">✓ 完成编辑</button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* 编辑弹窗 */}
      <Modal
        open={!!editItem}
        title={isNew ? '新增招采执行' : '编辑招采执行'}
        onClose={() => { setEditItem(null); setDetailListOpen(false); setSelectedSuppliers([]); setSelectedDemand(null); setEditAnnouncement([]); setEditBiddingDocs([]); setOfflineMaterials([]); }}
        footer={
          <>
            <DefaultButton onClick={() => { setEditItem(null); setDetailListOpen(false); setSelectedSuppliers([]); setSelectedDemand(null); setEditAnnouncement([]); setEditBiddingDocs([]); setOfflineMaterials([]); }}>取消</DefaultButton>
            <PrimaryButton onClick={handleSave}>保存</PrimaryButton>
          </>
        }
        width="960px"
      >
        {editItem && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="mb-1 text-xs text-[#606266]">工单编号</div>
                <input
                  className="w-full h-8 px-2 border border-[#dcdfe6] rounded bg-[#f5f7fa] text-sm"
                  value={editItem.biddingNo || ''}
                  placeholder={isNew ? '保存后自动生成' : undefined}
                  disabled
                />
              </div>
              <div>
                <div className="mb-1 text-xs text-[#606266]">
                  采购方式 <span className="text-[#f56c6c]">*</span>
                </div>
                <select
                  className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                  value={editItem.procurementMethod || 'framework_catalog'}
                  onChange={(e) => {
                    const v = e.target.value as BiddingProcurementMethod;
                    const patch: Partial<Bidding> = { procurementMethod: v };
                    // 切换采购方式时清空旧明细，避免类型不匹配
                    if (v !== 'framework_catalog') {
                      patch.items = [];
                      patch.offlineDetails = [];
                    }
                    setEditItem({ ...editItem, ...patch });
                  }}
                >
                  {PROCUREMENT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 text-xs text-[#606266]">
                  项目名称 <span className="text-[#f56c6c]">*</span>
                  <span className="text-slate-400 ml-1">（从需求自动带出，可编辑）</span>
                </div>
                <input
                  className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                  value={editItem.projectName || editItem.biddingName || ''}
                  onChange={(e) => setEditItem({ ...editItem, projectName: e.target.value, biddingName: e.target.value })}
                  placeholder="请输入项目名称"
                />
              </div>
            </div>

            {/* 当前采购方式提示条 */}
            {editItem.procurementMethod && (
              <div className={`text-xs px-3 py-2 rounded border ${
                isCatalogCompare(editItem.procurementMethod)
                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                  : isFrameworkRandom(editItem.procurementMethod)
                    ? 'bg-purple-50 border-purple-200 text-purple-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}>
                {isCatalogCompare(editItem.procurementMethod) ? (
                  '📋 模式：目录内比价（线上报价）— 供应商在小程序报价，你只需设置单品上限和整单上限。'
                ) : isFrameworkRandom(editItem.procurementMethod) ? (
                  '🎲 模式：随机抽取（线下录入）— 系统仅记录抽取结果，抽取动作不在本系统进行。可选择是否关联采购需求。'
                ) : isDirectOrMall(editItem.procurementMethod) ? (
                  '📝 模式：线下录入（简化无税率）— 你自己填写清单、不含税单价，走审批流程。无税率/含税列。'
                ) : (
                  '📝 模式：线下录入 — 你自己填写清单、单价、税率，走审批流程。'
                )}
              </div>
            )}

            {/* 关联采购需求 — 弹框选择（随机抽取时可通过 linkDemand 开关隐藏） */}
            {(!isFrameworkRandom(editItem.procurementMethod) || editItem.linkDemand !== false) && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-[#606266]">
                  关联采购需求 {!isFrameworkRandom(editItem.procurementMethod) ? <span className="text-[#f56c6c]">*</span> : null}
                  <span className="text-slate-400 ml-1">（选择后将带入需求中的物资）</span>
                </span>
                <button
                  type="button"
                  onClick={() => setDemandPickerOpen(true)}
                  className="text-xs text-indigo-500 hover:text-indigo-700 hover:underline"
                >
                  {editItem.demandId ? '更换' : '选择'}
                </button>
              </div>
              {editItem.demandId ? (
                <div className="border border-indigo-200 bg-indigo-50 rounded px-3 py-2 text-xs">
                  <span className="font-mono text-indigo-600 mr-2">{selectedDemand?.demandNo || editItem.demandNo}</span>
                  <span className="text-slate-700">{selectedDemand?.projectName || editItem.projectName}</span>
                </div>
              ) : (
                <div className="border border-dashed border-[#dcdfe6] rounded px-3 py-2 text-xs text-slate-400 text-center">
                  请点击上方"选择"按钮，从已审核通过的采购需求中选择
                </div>
              )}
            </div>
            )}

            {/* ============ 框架协议采购-随机抽取 专属表单 ============ */}
            {isFrameworkRandom(editItem.procurementMethod) && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-purple-700 flex items-center gap-2">
                <span>🎲</span> 随机抽取结果录入
                <span className="text-xs text-slate-400 font-normal">（截图 L1-6 字段 + linkDemand 开关）</span>
              </div>
              {/* linkDemand 开关 */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#606266]">是否关联采购需求</span>
                <label className="inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" defaultChecked={editItem.linkDemand !== false}
                    onChange={(e) => setEditItem({ ...editItem, linkDemand: e.target.checked })} />
                  <div className="relative w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
                </label>
                <span className="text-xs text-slate-500">关闭后下方"关联采购需求"将隐藏（展会现场相关需求通常不关联）</span>
              </div>
              {/* 抽取时间 + 供应商 + 联系人 */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="mb-1 text-xs text-[#606266]">抽取时间 <span className="text-[#f56c6c]">*</span></div>
                  <input type="date" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={(editItem.drawTime || '').slice(0, 10)}
                    onChange={(e) => setEditItem({ ...editItem, drawTime: e.target.value })} />
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">供应商 <span className="text-[#f56c6c]">*</span></div>
                  {/* 🆕 供应商从供应商管理搜索选择，禁止手输；供应商变化时清空已选合同 */}
                  <SearchableSelect
                    value={editItem.randomSupplierId || ''}
                    options={supplierOptions}
                    onChange={(id) => {
                      const sup = (suppliers as Supplier[]).find((s) => s.id === id);
                      setEditItem((prev: any) => ({
                        ...prev,
                        randomSupplierId: id || undefined,
                        ...(sup ? { randomSupplierName: sup.name, randomSupplierContact: sup.contact || prev.randomSupplierContact } : {}),
                        // 供应商变化时清空合同
                        randomContractId: undefined,
                        randomContractNo: undefined,
                      }));
                    }}
                    placeholder="搜索选择供应商"
                    width="w-full"
                    emptyText="无匹配供应商"
                  />
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">供应商单位联系人 <span className="text-[#f56c6c]">*</span></div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.randomSupplierContact || ''}
                    onChange={(e) => setEditItem({ ...editItem, randomSupplierContact: e.target.value })}
                    placeholder="联系人姓名" />
                </div>
              </div>
              {/* 关联合同编号（选了供应商后从该供应商的框架合同里拉，支持模糊匹配） */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 text-xs text-[#606266]">关联合同编号 <span className="text-[#f56c6c]">*</span></div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    list="_fwcontract"
                    value={editItem.randomContractNo || ''}
                    onChange={(e) => {
                      const no = e.target.value;
                      // 从 contracts 里找匹配（优先当前选的供应商）
                      const candidates = editItem.randomSupplierId
                        ? contracts.filter((c) => c.supplierId === editItem.randomSupplierId)
                        : contracts;
                      const matched = candidates.find((c) => c.contractNo === no);
                      setEditItem({ ...editItem, randomContractNo: no, randomContractId: matched?.id });
                    }}
                    placeholder="输入关键字，从供应商框架合同中匹配" />
                  <datalist id="_fwcontract">
                    {(editItem.randomSupplierId
                      ? contracts.filter((c) => c.supplierId === editItem.randomSupplierId)
                      : contracts
                    ).map((c) => <option key={c.id} value={c.contractNo}>{c.contractNo} · {c.contractName}</option>)}
                  </datalist>
                  {!editItem.randomSupplierId && (
                    <div className="text-[11px] text-slate-400 mt-0.5">提示：先选择供应商，下拉将自动筛选该供应商的合同</div>
                  )}
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">备注</div>
                  <textarea className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm resize-none" rows={1}
                    value={editItem.remark || ''}
                    onChange={(e) => setEditItem({ ...editItem, remark: e.target.value })}
                    placeholder="（选填）" />
                </div>
              </div>
            </div>
            )}

            {/* ============ 明细区域 - 摘要卡入口（点开进大弹窗分页编辑） ============ */}
            {isCatalogCompare(editItem.procurementMethod) ? (
              /* ===== 模式1: 目录内比价（线上报价）— 物资明细+单品上限 ===== */
              <>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs text-[#606266]">
                      物资明细（{editItem.items?.length || 0}项）- 对每条物资设置「单品上限单价(含税)」
                    </span>
                    {editItem.items && editItem.items.length > 0 && (
                      <span className="text-xs text-[#909399]">
                        条目上限合计（仅供参考）：
                        <span className="text-[#303133] font-semibold"> ¥{itemsTotalLimit.toLocaleString()}</span>
                      </span>
                    )}
                  </div>
                  {!editItem.items || editItem.items.length === 0 ? (
                    <div className="border border-dashed border-[#dcdfe6] rounded p-6 text-center text-sm text-[#909399]">
                      请先在上方选择一条已通过的采购需求，需求中的物资将自动带入。
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl p-4 bg-white">
                      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                        <span className="text-sm font-semibold text-slate-700">
                          物资明细 <span className="text-indigo-600">{editItem.items.length} 项</span>
                        </span>
                        <span className="text-xs text-slate-400">对每条物资设置「单品上限单价(含税)」</span>
                      </div>
                      <div className="flex gap-2 flex-wrap mb-3">
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">条目上限合计</div>
                          <div className="text-sm font-semibold text-slate-800">¥{itemsTotalLimit.toLocaleString()}</div>
                        </div>
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">不含税金额合计</div>
                          <div className="text-sm font-semibold text-indigo-600">¥{(editItem.items.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0) || 0).toLocaleString()}</div>
                        </div>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <button type="button" onClick={() => { setDetailSearch(''); setDetailPage(1); setDetailListOpen(true); }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md hover:shadow-lg hover:from-indigo-600 hover:to-purple-700 active:scale-[0.97] transition-all duration-200">
                          📋 查看 / 编辑清单（{editItem.items.length}）
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 整单上限总价 */}
                <div>
                  <div className="mb-1 text-xs text-[#606266]">
                    整单上限总价(含税) <span className="text-[#f56c6c]">*</span>
                    <span className="text-[#909399] ml-2">
                      （参考：所有条目的上限×数量之和 ≈ ¥{itemsTotalLimit.toLocaleString()}）
                    </span>
                  </div>
                  <input type="number" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.totalPriceLimit || ''}
                    onChange={(e) => editItem && setEditItem({ ...editItem, totalPriceLimit: Number(e.target.value) })}
                    placeholder="请输入整单含税上限" />
                </div>
              </>

            ) : (
              /* ===== 模式3: 线下录入类（询比/竞价/谈判/直接/电子商城）— 摘要卡入口 ===== */
              <>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-700">
                      清单明细
                      <span className="ml-1.5 text-xs text-slate-400 font-normal">
                        （{editItem.offlineDetails?.length || 0} 项）· {isDirectOrMall(editItem.procurementMethod)
                          ? '填写不含税单价，自动计算不含税金额（无税率/含税列）'
                          : editWithinFramework
                            ? '填写不含税单价和税率，含税自动计算（税率从框架合同带出锁定）'
                            : '填写不含税单价（唯一价源），税率在中标供应商列表填写，明细无税率/含税列'}
                      </span>
                    </span>
                  </div>
                  {!editItem.offlineDetails || editItem.offlineDetails.length === 0 ? (
                    <div className="border border-dashed border-slate-300 bg-slate-50/50 rounded-xl p-8 text-center">
                      <div className="text-slate-400 text-sm mb-3">
                        请先在上方选择采购需求自动带入，或点击下方按钮导入 / 录入清单
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <button type="button" onClick={handleOfflineImportClick}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition-all duration-200">
                          📥 导入清单
                        </button>
                        <button type="button" onClick={() => { setDetailSearch(''); setDetailPage(1); setDetailListOpen(true); }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md hover:shadow-lg hover:from-indigo-600 hover:to-purple-700 active:scale-[0.97] transition-all duration-200">
                          + 录入清单条目
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                    <div className="border border-slate-200 rounded-xl p-4 bg-white">
                      <div className="flex gap-2 flex-wrap mb-3">
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">不含税合计</div>
                          <div className="text-sm font-semibold text-slate-800">¥{offlineTotals.ex.toLocaleString()}</div>
                        </div>
                        {!isDirectOrMall(editItem.procurementMethod) && (
                        <>
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">含税合计</div>
                          <div className="text-sm font-semibold text-purple-700">¥{offlineTotals.in.toLocaleString()}</div>
                        </div>
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">税额</div>
                          <div className="text-sm font-semibold text-slate-800">¥{offlineTotals.tax.toLocaleString()}</div>
                        </div>
                        </>
                        )}
                        <div className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                          <div className="text-[11px] text-slate-400">已填不含税单价</div>
                          <div className="text-sm font-semibold text-slate-800">{offlineFilledCount} / {editItem.offlineDetails.length}</div>
                        </div>
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <button type="button" onClick={handleOfflineImportClick}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition-all duration-200">
                          📥 导入清单
                        </button>
                        <button type="button" onClick={handleOfflineExport}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-slate-300 text-slate-700 hover:border-indigo-400 hover:text-indigo-600 transition-all duration-200">
                          📤 导出清单
                        </button>
                        <button type="button" onClick={() => { setDetailSearch(''); setDetailPage(1); setDetailListOpen(true); }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md hover:shadow-lg hover:from-indigo-600 hover:to-purple-700 active:scale-[0.97] transition-all duration-200">
                          📋 查看 / 编辑清单（{editItem.offlineDetails.length}）
                        </button>
                      </div>
                    </div>

                    {/* 线下录入类：页面手填合计值（至少填一项，保存时与明细合计比对） */}
                    {!isCatalogCompare(editItem.procurementMethod) && editItem.offlineDetails && editItem.offlineDetails.length > 0 && !isFrameworkRandom(editItem.procurementMethod) && (
                    <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
                      <div className="text-xs text-[#606266] mb-2 flex items-center gap-1.5">
                        <span className="inline-block w-1 h-1 rounded-full bg-indigo-500"></span>
                        清单明细合计金额（至少填一项，保存时将与明细合计比对，必须一致）
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400 mb-1">不含税总金额（元）</div>
                          <input type="number" step="0.01" min="0"
                            className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                            value={editItem.totalAmountExcludingTaxInput ?? ''}
                            onChange={(e) => setEditItem({
                              ...editItem,
                              totalAmountExcludingTaxInput: e.target.value === '' ? undefined : Number(e.target.value),
                            })}
                            placeholder={`系统计算：¥${offlineTotals.ex.toLocaleString()}`} />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400 mb-1">含税总金额（元）</div>
                          <input type="number" step="0.01" min="0"
                            className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                            value={editItem.totalAmountIncludingTaxInput ?? ''}
                            onChange={(e) => setEditItem({
                              ...editItem,
                              totalAmountIncludingTaxInput: e.target.value === '' ? undefined : Number(e.target.value),
                            })}
                            placeholder={`系统计算：¥${offlineTotals.in.toLocaleString()}`} />
                        </div>
                      </div>
                    </div>
                    )}

                    {/* 目录内比价专属：比价结果汇总（不含税总金额手填 + 与清单明细比对） */}
                    {isCatalogCompare(editItem.procurementMethod) && editItem.items && editItem.items.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-dashed border-slate-200">
                      <div className="text-xs text-[#606266] mb-2 flex items-center gap-1.5">
                        <span className="inline-block w-1 h-1 rounded-full bg-amber-500"></span>
                        比价结果汇总（请填写不含税总金额，保存时将与清单明细合计比对，必须一致）
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="text-[11px] text-slate-400 mb-1">不含税总金额（元）<span className="text-red-500">*</span></div>
                          <input type="number" step="0.01" min="0"
                            className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                            value={editItem.frameworkCompareAmountExcludingTaxInput ?? ''}
                            onChange={(e) => setEditItem({
                              ...editItem,
                              frameworkCompareAmountExcludingTaxInput: e.target.value === '' ? undefined : Number(e.target.value),
                            })}
                            placeholder={`系统计算：¥${(editItem.items?.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0) || 0).toLocaleString()}`} />
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-400 mb-1">清单明细不含税合计（自动）</div>
                          <div className="w-full h-8 px-2 border border-slate-200 rounded text-sm bg-slate-50 flex items-center text-indigo-600 font-bold">
                            ¥{(editItem.items?.reduce((s, i) => s + (i.supplierAmountExTax || 0), 0) || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                    )}
                    </>
                  )}
                </div>
              </>
            )}


            {/* ============ 线下流程专属：基础执行信息 ============ */}
            {(isOfflineExecution(editItem.procurementMethod) || editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                <span>📋</span> 基础执行信息
                <span className="text-xs text-slate-400 font-normal">（916 L12-20）</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <div className="mb-1 text-xs text-[#606266]">采购方式审批方式 <span className="text-[#f56c6c]">*</span></div>
                  <select className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.procurementApprovalMethod || ''}
                    onChange={(e) => setEditItem({ ...editItem, procurementApprovalMethod: e.target.value })}>
                    <option value="">请选择</option>
                    <option value="meeting">会议审批</option>
                    <option value="sign_report">签报审批</option>
                    <option value="application_form">采购项目申请表</option>
                  </select>
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">采购方式审批日期 <span className="text-[#f56c6c]">*</span></div>
                  <input type="date" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={(editItem.procurementApprovalDate || '').slice(0, 10)}
                    onChange={(e) => setEditItem({ ...editItem, procurementApprovalDate: e.target.value })} />
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">招采实施单位 <span className="text-[#f56c6c]">*</span></div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.implementationUnit || ''}
                    onChange={(e) => setEditItem({ ...editItem, implementationUnit: e.target.value })}
                    placeholder="如：国金招标采购中心" />
                </div>
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">项目实施单位 <span className={(editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') ? 'text-[#f56c6c]' : ''}>{(editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') ? '*' : ''}</span></div>
                  <select className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm bg-white"
                    value={editItem.projectImplementationUnit || ''}
                    onChange={(e) => setEditItem({ ...editItem, projectImplementationUnit: e.target.value })}>
                    <option value="">请选择部门</option>
                    {PROJECT_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                )}
                <div>
                  <div className="mb-1 text-xs text-[#606266]">招采经办人 <span className="text-[#f56c6c]">*</span></div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.procurementHandler || ''}
                    onChange={(e) => setEditItem({ ...editItem, procurementHandler: e.target.value })}
                    placeholder="经办人姓名" />
                </div>
                {/* 直接采购 + 电子商城专属：供应商字段 */}
                {(editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">供应商 <span className="text-[#f56c6c]">*</span></div>
                  {/* 🆕 供应商从供应商管理搜索选择，禁止手输 */}
                  <SearchableSelect
                    value={editItem.supplierId || ''}
                    options={supplierOptions}
                    onChange={(id) => {
                      const sup = (suppliers as Supplier[]).find((s) => s.id === id);
                      setEditItem({
                        ...editItem,
                        supplierId: id || undefined,
                        ...(sup ? { supplier: sup.name } : {}),
                      });
                    }}
                    placeholder="搜索选择供应商"
                    width="w-full"
                    emptyText="无匹配供应商"
                  />
                </div>
                )}
                {/* 直接采购 + 电子商城专属：含税/不含税总金额（至少必填一项，保存时比对清单合计） */}
                {(editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">含税总金额 <span className="text-[#909399] text-[11px]">(与清单自动合计比对)</span></div>
                  <input type="number" step="0.01" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.taxTotalAmount ?? ''}
                    onChange={(e) => setEditItem({ ...editItem, taxTotalAmount: e.target.value === '' ? undefined : Number(e.target.value) })}
                    placeholder="请输入含税总金额（可留空）" />
                </div>
                )}
                {(editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">不含税总金额 <span className="text-[#909399] text-[11px]">(与清单自动合计比对)</span></div>
                  <input type="number" step="0.01" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.taxExclusiveTotalAmount ?? ''}
                    onChange={(e) => setEditItem({ ...editItem, taxExclusiveTotalAmount: e.target.value === '' ? undefined : Number(e.target.value) })}
                    placeholder="请输入不含税总金额（可留空）" />
                </div>
                )}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod?.startsWith('negotiation')) && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">招标人</div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.tenderer || ''}
                    onChange={(e) => setEditItem({ ...editItem, tenderer: e.target.value })}
                    placeholder="如：长沙国际会展中心" />
                </div>
                )}
              </div>
              {/* 相关文件资料（直接采购/电子商城必填，其他方式可选；直接/电子商城文案改为"相关文件资料"） */}
              {(isOfflineExecution(editItem.procurementMethod) || editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') &&
                renderMaterialSlot(
                  'procurementApprovalFile',
                  (editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall') ? '相关文件资料' : '采购方式审批文件资料',
                  editItem.procurementMethod === 'direct' || editItem.procurementMethod === 'e_mall'
                )}
            </div>
            )}

            {/* 受邀供应商（仅框架协议采购） */}
            {editItem?.procurementMethod === 'framework_catalog' && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-[#606266]">受邀供应商</span>
                <button
                  type="button"
                  onClick={() => setSupplierPickerOpen(true)}
                  className="text-xs text-indigo-500 hover:text-indigo-700 hover:underline"
                >
                  {selectedSuppliers.length > 0 ? '重新选择' : '选择'}（已选 {selectedSuppliers.length} 家）
                </button>
              </div>
              {selectedSuppliers.length > 0 ? (
                <div className="border border-[#dcdfe6] rounded p-2 flex flex-wrap gap-1.5 min-h-[40px]">
                  {selectedSuppliers.map((sid) => {
                    const sup = suppliers.find((s) => s.id === sid);
                    return (
                      <span
                        key={sid}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 text-xs rounded border border-indigo-200"
                      >
                        {sup?.name || sid}
                        <button
                          type="button"
                          onClick={() => toggleSupplier(sid)}
                          className="hover:text-red-500 ml-0.5"
                        >×</button>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className="border border-dashed border-[#dcdfe6] rounded px-3 py-2 text-xs text-slate-400 text-center min-h-[40px]">
                  请点击上方"选择"按钮，从启用的供应商中选择受邀对象
                </div>
              )}
            </div>
            )}

            {/* 公告附件（框架协议目录内比价 / 竞价采购） */}
            {(editItem?.procurementMethod === 'framework_catalog' || editItem?.procurementMethod === 'competitive_bidding') && (
            <div className="border border-[#409eff] rounded p-3 bg-[#ecf5ff]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-sm font-semibold text-[#303133]">
                    {editItem.procurementMethod === 'competitive_bidding' ? '竞价公告附件' : '比价公告附件'}
                  </div>
                  <div className="text-xs text-[#909399]">
                    {editItem.procurementMethod === 'competitive_bidding'
                      ? '上传竞价公告相关文件（PDF/Word/图片等）'
                      : '上传比价公告相关文件（PDF/Word/图片等）'}
                  </div>
                </div>
                <label className="inline-block">
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleAnnouncementUpload}
                  />
                  <PrimaryButton size="small">+ 上传附件</PrimaryButton>
                </label>
              </div>
              {editAnnouncement.length === 0 ? (
                <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#b3d8ff] rounded bg-white">暂无附件，点击上方「上传附件」选择文件</div>
              ) : (
                <div className="space-y-1 max-h-48 overflow-auto">
                  {editAnnouncement.map((att, idx) => (
                    <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#e4e7ed] rounded px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[#409eff] text-sm">📎</span>
                        <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                          {idx + 1}. {att.fileName}
                        </span>
                        <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                        <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => setPreviewAtt(att)}
                        >预览</button>
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => downloadAttachment(att)}
                        >下载</button>
                        <button
                          className="text-[#f56c6c] hover:underline"
                          onClick={() => removeAnnouncement(att.id)}
                        >删除</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* ============ 线下流程专属：招标/邀请公告与时间 ============ */}
            {isOfflineExecution(editItem.procurementMethod) && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                <span>📢</span>
                {editItem.procurementMethod === 'inquiry_invited' ? '邀请公告与时间' : '招标公告与时间'}
                <span className="text-xs text-slate-400 font-normal">（916 L21-30）</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod?.startsWith('negotiation')) && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">是否有招标代理机构</div>
                  <div className="flex gap-3 pt-1">
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasAgent" checked={!!editItem.hasAgent}
                        onChange={() => setEditItem({ ...editItem, hasAgent: true })} /> 是
                    </label>
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasAgent" checked={!editItem.hasAgent}
                        onChange={() => setEditItem({ ...editItem, hasAgent: false, agentName: '' })} /> 否
                    </label>
                  </div>
                </div>
                )}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod?.startsWith('negotiation')) && editItem.hasAgent && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">招标代理机构名称</div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.agentName || ''}
                    onChange={(e) => setEditItem({ ...editItem, agentName: e.target.value })}
                    placeholder="如：湖南招标代理公司" />
                </div>
                )}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">招采公告发布时间</div>
                  <input type="datetime-local" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={(editItem.announcementPublishTime || '').replace(' ', 'T').slice(0, 16)}
                    onChange={(e) => setEditItem({ ...editItem, announcementPublishTime: e.target.value.replace('T', ' ') })} />
                </div>
                )}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">开标时间</div>
                  <input type="datetime-local" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={(editItem.bidOpeningTime || '').replace(' ', 'T').slice(0, 16)}
                    onChange={(e) => setEditItem({ ...editItem, bidOpeningTime: e.target.value.replace('T', ' ') })} />
                </div>
                )}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">评标办法</div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.judgeMethod || ''}
                    onChange={(e) => setEditItem({ ...editItem, judgeMethod: e.target.value })}
                    placeholder="如：综合评估法 / 最低价法" />
                </div>
                )}
              </div>

              {/* 是否委派业主评委 + 业主代表（询比/竞价） */}
              {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 text-xs text-[#606266]">是否委派业主评委</div>
                  <div className="flex gap-3 pt-1">
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasOwnerJudge" checked={!!editItem.hasOwnerJudge}
                        onChange={() => setEditItem({ ...editItem, hasOwnerJudge: true })} /> 是
                    </label>
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasOwnerJudge" checked={!editItem.hasOwnerJudge}
                        onChange={() => setEditItem({ ...editItem, hasOwnerJudge: false })} /> 否
                    </label>
                  </div>
                </div>
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && editItem.hasOwnerJudge && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">业主代表</div>
                  <div className="space-y-1.5">
                    {(editItem.ownerRepresentatives && editItem.ownerRepresentatives.length > 0
                      ? editItem.ownerRepresentatives
                      : [editItem.ownerRepresentative || '']
                    ).map((name, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input className="flex-1 h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                          value={name}
                          onChange={(e) => {
                            const arr = [...(editItem.ownerRepresentatives && editItem.ownerRepresentatives.length > 0
                              ? editItem.ownerRepresentatives
                              : [editItem.ownerRepresentative || ''])];
                            arr[idx] = e.target.value;
                            setEditItem({ ...editItem, ownerRepresentatives: arr });
                          }}
                          placeholder={`业主代表 ${idx + 1}`} />
                        {idx === 0 && editItem.ownerRepresentatives !== undefined && editItem.ownerRepresentatives.length > 1 && (
                          <button type="button" className="px-1 text-xs text-red-500 hover:text-red-600 shrink-0"
                            onClick={() => {
                              const arr = (editItem.ownerRepresentatives || ['']).filter((_, i) => i !== idx);
                              setEditItem({ ...editItem, ownerRepresentatives: arr });
                            }}>删除</button>
                        )}
                        {idx > 0 && (
                          <button type="button" className="px-1 text-xs text-red-500 hover:text-red-600 shrink-0"
                            onClick={() => {
                              const arr = (editItem.ownerRepresentatives || ['']).filter((_, i) => i !== idx);
                              setEditItem({ ...editItem, ownerRepresentatives: arr });
                            }}>删除</button>
                        )}
                      </div>
                    ))}
                    <button type="button" className="text-xs text-indigo-600 hover:text-indigo-700 pt-0.5"
                      onClick={() => {
                        const base = (editItem.ownerRepresentatives && editItem.ownerRepresentatives.length > 0
                          ? editItem.ownerRepresentatives
                          : [editItem.ownerRepresentative || '']);
                        setEditItem({ ...editItem, ownerRepresentatives: [...base, ''] });
                      }}>
                      + 添加业主代表
                    </button>
                  </div>
                </div>
                )}
              </div>
              )}
            </div>
            )}

            {/* ============ 线下采购通用：报名单位 ============ */}
            {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                <span>👥</span> 报名单位
                <span className="text-xs text-slate-400 font-normal">（可自行增减行项）</span>
              </div>
              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-2 py-2 text-left w-10">#</th>
                      <th className="px-2 py-2 text-left">单位名称</th>
                      <th className="px-2 py-2 text-left w-28">联系人</th>
                      <th className="px-2 py-2 text-left w-28">联系电话</th>
                      <th className="px-2 py-2 text-left">备注</th>
                      <th className="px-2 py-2 text-center w-16">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(editItem.bidderList && editItem.bidderList.length > 0
                      ? editItem.bidderList
                      : [{ name: '', contactPerson: '', phone: '', remark: '' }]
                    ).map((b, idx) => (
                      <tr key={idx} className="border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-2 py-1.5 text-slate-500">{idx + 1}</td>
                        <td className="px-2 py-1.5">
                          <input className="w-full h-7 px-1.5 border border-slate-200 rounded text-xs"
                            value={b.name}
                            placeholder="单位名称（必填）"
                            onChange={(e) => {
                              const arr = [...((editItem.bidderList && editItem.bidderList.length > 0)
                                ? editItem.bidderList
                                : [{ name: '', contactPerson: '', phone: '', remark: '' }])];
                              arr[idx] = { ...arr[idx], name: e.target.value };
                              setEditItem({ ...editItem, bidderList: arr });
                            }} />
                        </td>
                        <td className="px-2 py-1.5">
                          <input className="w-full h-7 px-1.5 border border-slate-200 rounded text-xs"
                            value={b.contactPerson || ''}
                            placeholder="联系人"
                            onChange={(e) => {
                              const arr = [...((editItem.bidderList && editItem.bidderList.length > 0)
                                ? editItem.bidderList
                                : [{ name: '', contactPerson: '', phone: '', remark: '' }])];
                              arr[idx] = { ...arr[idx], contactPerson: e.target.value };
                              setEditItem({ ...editItem, bidderList: arr });
                            }} />
                        </td>
                        <td className="px-2 py-1.5">
                          <input className="w-full h-7 px-1.5 border border-slate-200 rounded text-xs"
                            value={b.phone || ''}
                            placeholder="联系电话"
                            onChange={(e) => {
                              const arr = [...((editItem.bidderList && editItem.bidderList.length > 0)
                                ? editItem.bidderList
                                : [{ name: '', contactPerson: '', phone: '', remark: '' }])];
                              arr[idx] = { ...arr[idx], phone: e.target.value };
                              setEditItem({ ...editItem, bidderList: arr });
                            }} />
                        </td>
                        <td className="px-2 py-1.5">
                          <input className="w-full h-7 px-1.5 border border-slate-200 rounded text-xs"
                            value={b.remark || ''}
                            placeholder="备注"
                            onChange={(e) => {
                              const arr = [...((editItem.bidderList && editItem.bidderList.length > 0)
                                ? editItem.bidderList
                                : [{ name: '', contactPerson: '', phone: '', remark: '' }])];
                              arr[idx] = { ...arr[idx], remark: e.target.value };
                              setEditItem({ ...editItem, bidderList: arr });
                            }} />
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button type="button" className="text-rose-500 hover:text-rose-600 text-xs"
                            onClick={() => {
                              const arr = (editItem.bidderList && editItem.bidderList.length > 0
                                ? editItem.bidderList
                                : [{ name: '' }]).filter((_, i) => i !== idx);
                              setEditItem({ ...editItem, bidderList: arr });
                            }}>删除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <button type="button"
                  className="w-full py-1.5 text-indigo-600 hover:text-indigo-700 text-xs bg-slate-50 border-t border-slate-200"
                  onClick={() => {
                    const base = (editItem.bidderList && editItem.bidderList.length > 0
                      ? editItem.bidderList
                      : [{ name: '', contactPerson: '', phone: '', remark: '' }]);
                    setEditItem({ ...editItem, bidderList: [...base, { name: '', contactPerson: '', phone: '', remark: '' }] });
                  }}>
                  + 添加一行报名单位
                </button>
              </div>
            </div>
            )}

            {/* ============ 中标结果（需求级多家中标 · 单价统一在清单明细填写，供应商差异只在税率口径） ============ */}
            {(isOfflineExecution(editItem.procurementMethod) || isCatalogCompare(editItem.procurementMethod)) && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                <span>🏆</span> 中标结果（需求级多家中标 · 单价在清单明细填写，供应商差异只在税率口径）
                <span className="text-xs text-slate-400 font-normal">填了税率 = 按含税价签合同；没填税率 = 按不含税价签合同（合同签约时自动取口径）</span>
              </div>

              {/* 目录内比价专属：参与报价供应商统一勾选（单价在清单明细填写，税率在中标供应商列表确认） */}
              {isCatalogCompare(editItem.procurementMethod) && !editWithinFramework && (editItem.quotes || []).length > 0 && (
                <div className="border border-indigo-100 rounded-lg bg-gradient-to-r from-indigo-50/70 to-purple-50/40 px-3 py-2.5">
                  <div className="text-xs text-indigo-700 font-medium mb-1.5">参与报价供应商（勾选 = 中标；单价在清单明细中填写执行价，税率在下方中标供应商列表确认）</div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                    {(editItem.quotes || []).map((q) => {
                      const checked = (editItem.winningSuppliers || []).some((s: any) => s.supplierId === q.supplierId);
                      const disabled = q.isQualified === false;
                      const minPrice = Math.min(...(q.details || []).map((d) => d.unitPrice).filter((p) => p > 0));
                      return (
                        <label key={q.supplierId}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[12px] transition-colors ${
                            checked ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : disabled ? 'bg-slate-50 border-slate-200 text-slate-400 opacity-60' : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
                          }`}>
                          <input type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              const prevIds = (editItem.winningSuppliers || []).map((s: any) => s.supplierId);
                              const nextIds = checked
                                ? prevIds.filter((id: string) => id !== q.supplierId)
                                : [...prevIds, q.supplierId];
                              applyUnifiedWinningToEditLocal(computeUnifiedWinning(editItem as Bidding, nextIds));
                            }}
                            className="accent-emerald-500 w-3.5 h-3.5 disabled:opacity-30"
                            title={disabled ? '不合格报价不可中标' : checked ? '取消中标' : '标记为中标方（整单统一 + 价格自动锁定）'} />
                          <span className="font-medium">{q.supplierName}</span>
                          {minPrice > 0 && <span className="text-[11px] text-slate-400">最低 ¥{minPrice.toFixed(2)}</span>}
                          {q.isQualified === false && <span className="text-[10px] text-slate-400">不合格</span>}
                          {checked && <span className="text-[10px] text-emerald-600">中标</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 框架清单内：供应商/税率从框架合同自动带出锁定（有合同，不需要再确定供应商与价格与税率） */}
              {editWithinFramework ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-3 py-3 space-y-2">
                  <div className="text-[12.5px] font-semibold text-emerald-700">
                    🔒 框架清单内需求：中标供应商与税率从框架合同自动带出（已有合同，无需再确定供应商、价格与税率）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(editItem.winningSuppliers || []).map((w: any) => (
                      <span key={w.supplierId}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-emerald-300 text-emerald-700 text-[12px] font-medium">
                        ✅ {w.supplierName}
                        <span className="text-[10.5px] text-slate-500 font-normal">
                          {w.taxRate != null ? `按含税价签（${(w.taxRate * 100).toFixed(0)}%）` : '按不含税价签'}
                        </span>
                      </span>
                    ))}
                    {(editItem.winningSuppliers || []).length === 0 && (
                      <span className="text-[12px] text-slate-400">中标供应商将在「完成定标」时从框架合同自动带出，无需手动选择</span>
                    )}
                  </div>
                  <div className="text-[11px] text-emerald-600/80">单价/税率已在清单明细中锁定合同值；合同金额 = Σ 明细合同单价 × 数量</div>
                </div>
              ) : (editItem.winningSuppliers || []).length > 0 ? (
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <table className="w-full text-[12.5px] border-collapse">
                    <thead className="bg-indigo-50 text-indigo-700">
                      <tr>
                        <th className="px-2.5 py-2 text-left">中标供应商</th>
                        <th className="px-2.5 py-2 text-center w-20">是否含税</th>
                        <th className="px-2.5 py-2 text-left w-36">税率</th>
                        <th className="px-2.5 py-2 text-center w-14">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(editItem.winningSuppliers || []).map((w: any) => {
                        const incl = w.taxRate != null;
                        return (
                          <tr key={w.supplierId} className="border-t border-slate-100 hover:bg-indigo-50/20">
                            <td className="px-2.5 py-2 font-medium text-slate-800">{w.supplierName}</td>
                            <td className="px-2.5 py-2 text-center">
                              <button type="button"
                                onClick={() => toggleWinningTaxSwitch(w.supplierId, !incl)}
                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${incl ? 'bg-indigo-500' : 'bg-slate-300'}`}
                                title={incl ? '按含税价签合同（点击切换为不含税）' : '按不含税价签合同（开启后才能填税率）'}>
                                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${incl ? 'translate-x-[19px]' : 'translate-x-[3px]'}`} />
                              </button>
                            </td>
                            <td className="px-2.5 py-2">
                              {incl ? (
                                <select
                                  className="w-full h-8 px-1.5 border border-slate-200 rounded text-[12.5px] bg-white"
                                  value={String(w.taxRate)}
                                  onChange={(e) => updateWinningSupplierRow(w.supplierId, { taxRate: Number(e.target.value) })}>
                                  <option value="0.13">13%</option>
                                  <option value="0.09">9%</option>
                                  <option value="0.06">6%</option>
                                  <option value="0.03">3%</option>
                                  <option value="0">0%（免税）</option>
                                </select>
                              ) : (
                                <span className="text-[11px] text-slate-400">未填税率 → 按不含税价签</span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 text-center">
                              <button type="button"
                                onClick={() => applyUnifiedWinningToEditLocal((editItem.winningSuppliers || []).filter((x: any) => x.supplierId !== w.supplierId))}
                                className="text-rose-400 hover:text-rose-600 text-[12px]" title="移除该中标供应商">🗑️</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="bg-indigo-50/50 border-t border-indigo-100 px-2.5 py-1.5 text-[11px] text-indigo-700">
                    💰 单价在清单明细中填写（所有中标供应商共用明细单价）；合同金额 = Σ 明细单价 × 数量（每家相同）；填了税率 = 按含税价签，没填 = 按不含税价签
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg px-3 py-2.5">
                  {isCatalogCompare(editItem.procurementMethod) ? '尚未勾选中标供应商，请在上方参与报价供应商中勾选' : '尚未选中标供应商，点击下方「选择中标供应商」从供应商档案多选'}
                </div>
              )}

              {/* 线下流程：选择/清空中标供应商（目录内比价用上方报价勾选；框架清单内自动带出，不手选） */}
              {isOfflineExecution(editItem.procurementMethod) && !editWithinFramework && (
                <div className="flex gap-2">
                  <DefaultButton onClick={() => setEditWinningPickerOpen(true)}>
                    🔍 选择中标供应商（从档案搜选，可多选）
                  </DefaultButton>
                  {(editItem.winningSuppliers || []).length > 0 && (
                    <DefaultButton onClick={() => {
                      applyUnifiedWinningToEditLocal([]);
                    }}>
                      🔄 清空中标供应商
                    </DefaultButton>
                  )}
                </div>
              )}

              {/* 原有字段保留：法人、得分、合同金额、中标时间、质疑 */}
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <div className="mb-1 text-xs text-[#606266]">中标单位法人</div>
                  <input className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.winningSupplierLegalPerson || ''}
                    onChange={(e) => setEditItem({ ...editItem, winningSupplierLegalPerson: e.target.value })}
                    placeholder="法人姓名" />
                </div>
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding') && (
                <div>
                  <div className="mb-1 text-xs text-[#606266]">中标单位得分</div>
                  <input type="number" step="0.01" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.winningSupplierScore ?? ''}
                    onChange={(e) => setEditItem({ ...editItem, winningSupplierScore: e.target.value ? Number(e.target.value) : undefined })}
                    placeholder="如：92.50" />
                </div>
                )}
                <div>
                  <div className="mb-1 text-xs text-[#606266]">中标/合同金额（元）</div>
                  <input type="number" step="0.01" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={editItem.contractAmount ?? ''}
                    onChange={(e) => setEditItem({ ...editItem, contractAmount: e.target.value ? Number(e.target.value) : undefined })}
                    placeholder="（中标单价 × 清单合计数量 自动算）" />
                </div>
                <div>
                  <div className="mb-1 text-xs text-[#606266]">中标时间</div>
                  <input type="date" className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-sm"
                    value={(editItem.awardTime || '').slice(0, 10)}
                    onChange={(e) => setEditItem({ ...editItem, awardTime: e.target.value })} />
                </div>
                <div className="col-span-2">
                  <div className="mb-1 text-xs text-[#606266]">是否存在答疑/质疑/投诉</div>
                  <div className="flex gap-3 pt-1">
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasDispute" value="是" checked={editItem.hasDispute === '是'}
                        onChange={(e) => setEditItem({ ...editItem, hasDispute: e.target.value as '是' | '否' })} /> 是
                    </label>
                    <label className="flex items-center gap-1 text-xs cursor-pointer">
                      <input type="radio" name="hasDispute" value="否" checked={editItem.hasDispute === '否'}
                        onChange={(e) => setEditItem({ ...editItem, hasDispute: e.target.value as '是' | '否', disputeReason: '' })} /> 否
                    </label>
                  </div>
                  {editItem.hasDispute === '是' && (
                    <textarea
                      value={editItem.disputeReason || ''}
                      onChange={(e) => setEditItem({ ...editItem, disputeReason: e.target.value })}
                      rows={2}
                      placeholder="请简要说明答疑/质疑/投诉情况"
                      className="mt-1.5 w-full text-xs px-2 py-1.5 border border-[#dcdfe6] rounded resize-none min-h-[56px]"
                    />
                  )}
                </div>
              </div>

              {/* 未中标单位1 / 未中标单位2（询比/竞价） */}
              {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding') && (
              <>
                <div className="text-xs text-slate-500 mt-2">未中标单位</div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-slate-200 rounded p-2.5 space-y-2">
                    <div className="text-xs font-medium text-slate-600">未中标单位 1</div>
                    <div className="grid grid-cols-3 gap-2">
                      <input className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier1Name || ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier1Name: e.target.value })}
                        placeholder="单位名称" />
                      <input className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier1LegalPerson || ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier1LegalPerson: e.target.value })}
                        placeholder="法人" />
                      <input type="number" step="0.01" className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier1Score ?? ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier1Score: e.target.value ? Number(e.target.value) : undefined })}
                        placeholder="得分" />
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded p-2.5 space-y-2">
                    <div className="text-xs font-medium text-slate-600">未中标单位 2</div>
                    <div className="grid grid-cols-3 gap-2">
                      <input className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier2Name || ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier2Name: e.target.value })}
                        placeholder="单位名称" />
                      <input className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier2LegalPerson || ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier2LegalPerson: e.target.value })}
                        placeholder="法人" />
                      <input type="number" step="0.01" className="h-7 px-1.5 border border-slate-200 rounded text-xs"
                        value={editItem.losingSupplier2Score ?? ''}
                        onChange={(e) => setEditItem({ ...editItem, losingSupplier2Score: e.target.value ? Number(e.target.value) : undefined })}
                        placeholder="得分" />
                    </div>
                  </div>
                </div>
              </>
              )}
            </div>
            )}

            {/* ============ 线下流程专属：审批材料附件 ============ */}
            {isOfflineExecution(editItem.procurementMethod) && (
            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="text-sm font-semibold text-indigo-700 flex items-center gap-2">
                <span>📎</span> 审批材料附件
                <span className="text-xs text-slate-400 font-normal">（916 L46-55）</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {/* 会议纪要 + 上会材料：询比/竞价/谈判-公开/谈判-邀请 全部必填 */}
                {editItem.procurementMethod?.startsWith('inquiry') && renderMaterialSlot('meetingMinutes', '会议纪要', true)}
                {editItem.procurementMethod?.startsWith('inquiry') && renderMaterialSlot('onMeetingMaterials', '上会材料', true)}
                {(editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && renderMaterialSlot('meetingMinutes', '会议纪要', true)}
                {(editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && renderMaterialSlot('onMeetingMaterials', '上会材料', true)}
                {/* 招标代理抽取结果表：询比/竞价/谈判 */}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod?.startsWith('negotiation')) && renderMaterialSlot('agentDrawResult', '招标代理抽取结果表')}
                {/* 成交通知书 + 过程备案：询比/竞价/谈判-公开/谈判-邀请 全部必填 */}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && renderMaterialSlot('awardNotice', '成交通知书', true)}
                {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod === 'negotiation_open' || editItem.procurementMethod === 'negotiation_invited') && renderMaterialSlot('processArchive', '招采过程备案', true)}
                {/* 合资公司相关（可选，4 种都显示） */}
                {renderMaterialSlot('jointMeetingMinutes', '合资公司会议纪要')}
                {renderMaterialSlot('jointOnMeetingMaterials', '合资公司上会材料')}
              </div>

              {/* 流标（询比/竞价/谈判-公开/谈判-邀请，放在最下方一行） */}
              {(editItem.procurementMethod?.startsWith('inquiry') || editItem.procurementMethod === 'competitive_bidding' || editItem.procurementMethod?.startsWith('negotiation')) && (
              <div className="pt-3 border-t border-slate-200">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#606266] font-semibold">流标：</span>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="isFailed" checked={!!editItem.isFailed}
                      onChange={() => setEditItem({ ...editItem, isFailed: true })} />
                    <span className="text-xs text-[#606266]">是</span>
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input type="radio" name="isFailed" checked={!editItem.isFailed}
                      onChange={() => setEditItem({ ...editItem, isFailed: false, failedReason: '' })} />
                    <span className="text-xs text-[#606266]">否</span>
                  </label>
                </div>
                {!!editItem.isFailed && (
                  <div className="mt-2">
                    <label className="text-xs text-[#606266] font-semibold block mb-1">流标原因</label>
                    <textarea
                      value={editItem.failedReason || ''}
                      onChange={(e) => setEditItem({ ...editItem, failedReason: e.target.value })}
                      rows={4}
                      placeholder="请填写流标原因（如：投标供应商不足3家、报价均超出预算、有效标不足等）"
                      className="w-full text-sm px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-y min-h-[96px]"
                    />
                  </div>
                )}
              </div>
              )}
            </div>
            )}

            {/* 文件附件（框架协议目录内比价 / 竞价采购） */}
            {(editItem?.procurementMethod === 'framework_catalog' || editItem?.procurementMethod === 'competitive_bidding') && (
            <div className="border border-[#e6a23c] rounded p-3 bg-[#fdf6ec]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-sm font-semibold text-[#303133]">
                    {editItem.procurementMethod === 'competitive_bidding' ? '竞价文件附件' : '比价文件附件'}
                  </div>
                  <div className="text-xs text-[#909399]">
                    {editItem.procurementMethod === 'competitive_bidding'
                      ? '上传竞价文件相关资料（PDF/Word/Excel等）'
                      : '上传比价文件相关资料（PDF/Word/Excel等）'}
                  </div>
                </div>
                <label className="inline-block">
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleBiddingDocsUpload}
                  />
                  <PrimaryButton size="small">+ 上传附件</PrimaryButton>
                </label>
              </div>
              {editBiddingDocs.length === 0 ? (
                <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#f5dab1] rounded bg-white">暂无附件，点击上方「上传附件」选择文件</div>
              ) : (
                <div className="space-y-1 max-h-48 overflow-auto">
                  {editBiddingDocs.map((att, idx) => (
                    <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#e4e7ed] rounded px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[#e6a23c] text-sm">📎</span>
                        <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                          {idx + 1}. {att.fileName}
                        </span>
                        <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                        <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => setPreviewAtt(att)}
                        >预览</button>
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => downloadAttachment(att)}
                        >下载</button>
                        <button
                          className="text-[#f56c6c] hover:underline"
                          onClick={() => removeBiddingDoc(att.id)}
                        >删除</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </Modal>

      {/* 详情弹窗 */}
      <Modal
        open={!!viewItem}
        title="招采执行详情"
        onClose={() => setViewItem(null)}
        footer={<DefaultButton onClick={() => setViewItem(null)}>关闭</DefaultButton>}
        width="1100px"
      >
        {viewItem && (() => {
          // 找出已确认（采纳）的供应商报价
          const confirmedQuote = (viewItem.quotes || []).find(q => q.confirmedSupplierId);
          const confirmedSupplierName = confirmedQuote?.confirmedSupplierName
            || viewItem.winningSupplierName
            || (viewItem.quotes || []).find(q => q.isQualified)?.supplierName
            || null;
          const confirmedSupplierQuote = confirmedQuote
            || (viewItem.quotes || []).find(q => q.supplierName === confirmedSupplierName);

          return (
          <div className="space-y-3">
            {/* 基础信息 */}
            <div className="grid grid-cols-4 gap-3">
              <div><span className="text-[#909399] text-xs">工单编号：</span>{viewItem.biddingNo}</div>
              <div><span className="text-[#909399] text-xs">项目名称：</span>{viewItem.projectName || viewItem.biddingName}</div>
              <div><span className="text-[#909399] text-xs">采购方式：</span>
                {viewItem.procurementMethod
                  ? (BIDDING_METHOD_LABEL as any)[viewItem.procurementMethod] +
                    (viewItem.procurementMethod === 'framework_catalog' ? '(目录内比价)' : '') +
                    (viewItem.procurementMethod === 'framework_random' ? '(随机抽取)' : '')
                  : (viewItem.biddingType === 'market' ? '市场采购' : '库内采购')
                }
              </div>
              <div><span className="text-[#909399] text-xs">审批状态：</span>
                {viewItem.approvalStatus || viewItem.status}
              </div>
              <div><span className="text-[#909399] text-xs">业务状态：</span>{viewItem.status}</div>
              <div><span className="text-[#909399] text-xs">关联需求：</span>{viewItem.demandNo || '-'}</div>
              <div><span className="text-[#909399] text-xs">上限/合计：</span>
                {viewItem.totalPriceLimit ? `¥${viewItem.totalPriceLimit.toLocaleString()}` :
                 viewItem.totalAmountIncludingTax ? `¥${viewItem.totalAmountIncludingTax.toLocaleString()}` : '-'}
              </div>
              <div><span className="text-[#909399] text-xs">创建人：</span>{viewItem.creator}</div>
              <div><span className="text-[#909399] text-xs">创建时间：</span>{viewItem.createTime}</div>
              {viewItem.startTime && <div><span className="text-[#909399] text-xs">招标开始：</span>{viewItem.startTime}</div>}
              {viewItem.endTime && <div><span className="text-[#909399] text-xs">招标截止：</span>{viewItem.endTime}</div>}
            </div>

            {/* ====== 确认成交供应商（核心信息）====== */}
            {confirmedSupplierQuote && (
              <div className="border-2 border-[#67c23a] rounded-lg p-4 bg-[#f0f9eb]">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-sm font-bold text-[#67c23a]">✅ 确认成交供应商</span>
                </div>
                <div className="grid grid-cols-5 gap-3 text-xs">
                  <div className="bg-white rounded p-2 border border-[#c2e7b0]">
                    <div className="text-[#909399] mb-1">供应商</div>
                    <div className="font-bold text-[#303133] text-sm">{confirmedSupplierQuote.supplierName}</div>
                  </div>
                  <div className="bg-white rounded p-2 border border-[#c2e7b0]">
                    <div className="text-[#909399] mb-1">联系人</div>
                    <div className="text-[#303133]">{confirmedSupplierQuote.contactPerson || '-'}</div>
                  </div>
                  <div className="bg-white rounded p-2 border border-[#c2e7b0]">
                    <div className="text-[#909399] mb-1">联系电话</div>
                    <div className="text-[#303133]">{confirmedSupplierQuote.contactPhone || '-'}</div>
                  </div>
                  <div className="bg-white rounded p-2 border border-[#c2e7b0]">
                    <div className="text-[#909399] mb-1">税率</div>
                    <div className="text-[#303133]">
                      {confirmedSupplierQuote.taxRate != null ? (confirmedSupplierQuote.taxRate * 100).toFixed(0) + '%' : '含税'}
                    </div>
                  </div>
                  <div className="bg-white rounded p-2 border border-[#c2e7b0]">
                    <div className="text-[#909399] mb-1">含税报价总额</div>
                    <div className="font-bold text-[#f56c6c] text-lg">
                      ¥{confirmedSupplierQuote.totalAmount.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* 已确认供应商的物资报价明细 */}
                {confirmedSupplierQuote.details && confirmedSupplierQuote.details.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-[#606266] mb-2">确认成交物资明细</div>
                    <div className="border border-[#c2e7b0] rounded bg-white overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-[#f0f9eb]">
                          <tr>
                            <th className="px-3 py-2 text-xs text-left text-[#606266]">序号</th>
                            <th className="px-3 py-2 text-xs text-left text-[#606266]">物资编码</th>
                            <th className="px-3 py-2 text-xs text-left text-[#606266]">物资名称</th>
                            <th className="px-3 py-2 text-xs text-left text-[#606266]">规格</th>
                            <th className="px-3 py-2 text-xs text-center text-[#606266]">单位</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">数量</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">含税单价</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">税率</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">含税金额</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">税额</th>
                            <th className="px-3 py-2 text-xs text-right text-[#606266]">单品上限</th>
                            <th className="px-3 py-2 text-xs text-center text-[#606266]">是否超限</th>
                          </tr>
                        </thead>
                        <tbody>
                          {confirmedSupplierQuote.details.map((detail, idx) => {
                            const biddingItem = viewItem.items?.find(it => it.productCode === detail.productCode);
                            return (
                              <tr key={idx} className="border-t border-[#ebeef5]">
                                <td className="px-3 py-2 text-xs text-[#909399]">{idx + 1}</td>
                                <td className="px-3 py-2 text-xs">{detail.productCode}</td>
                                <td className="px-3 py-2 text-xs font-medium">{detail.productName}</td>
                                <td className="px-3 py-2 text-xs text-[#606266]">{detail.specification || '-'}</td>
                                <td className="px-3 py-2 text-xs text-center">{detail.unit}</td>
                                <td className="px-3 py-2 text-xs text-right">{detail.quantity}</td>
                                <td className="px-3 py-2 text-xs text-right font-semibold text-[#f56c6c]">
                                  ¥{detail.unitPrice.toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-xs text-center">
                                  {detail.taxRate != null ? (detail.taxRate * 100).toFixed(0) + '%' : '-'}
                                </td>
                                <td className="px-3 py-2 text-xs text-right">¥{detail.amount.toLocaleString()}</td>
                                <td className="px-3 py-2 text-xs text-right text-[#67c23a]">
                                  {detail.taxAmount != null ? '¥' + detail.taxAmount.toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2 text-xs text-right text-[#e6a23c]">
                                  {biddingItem ? '¥' + biddingItem.singlePriceLimit.toLocaleString() : '-'}
                                </td>
                                <td className="px-3 py-2 text-xs text-center">
                                  <span className={detail.isOverSingleLimit ? 'text-[#f56c6c]' : 'text-[#67c23a]'}>
                                    {detail.isOverSingleLimit ? '⚠️ 超限' : '✅ 通过'}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-[#c2e7b0] bg-[#f0f9eb]">
                            <td colSpan={9} className="px-3 py-2 text-xs text-right font-bold text-[#606266]">含税合计</td>
                            <td className="px-3 py-2 text-xs text-right font-bold text-[#f56c6c]">
                              ¥{confirmedSupplierQuote.totalAmount.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-xs text-right font-bold text-[#67c23a]">
                              {confirmedSupplierQuote.taxAmount != null
                                ? '¥' + confirmedSupplierQuote.taxAmount.toLocaleString()
                                : '-'}
                            </td>
                            <td colSpan={2}></td>
                          </tr>
                          {confirmedSupplierQuote.taxRate != null && confirmedSupplierQuote.taxAmount != null && (
                            <tr className="border-t border-[#ebeef5] bg-white">
                              <td colSpan={9} className="px-3 py-2 text-xs text-right text-[#909399]">不含税金额（差额）</td>
                              <td colSpan={1}></td>
                              <td className="px-3 py-2 text-xs text-right text-[#909399]">
                                ¥{(confirmedSupplierQuote.totalAmount - confirmedSupplierQuote.taxAmount).toLocaleString()}
                              </td>
                              <td colSpan={2}></td>
                            </tr>
                          )}
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}

                {confirmedSupplierQuote.confirmedAt && (
                  <div className="mt-2 text-xs text-[#909399] text-right">
                    确认时间：{confirmedSupplierQuote.confirmedAt}
                  </div>
                )}
              </div>
            )}

            {/* 随机抽取结果信息（仅 framework_random） */}
            {isFrameworkRandom(viewItem.procurementMethod) && (
              <div className="border border-purple-200 rounded p-3 bg-purple-50">
                <div className="text-xs font-bold text-purple-700 mb-2 flex items-center gap-2">
                  <span>🎲</span> 随机抽取结果
                  {viewItem.linkDemand === false ? <span className="text-[10px] font-normal text-slate-500">（不关联采购需求）</span> : null}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><span className="text-slate-500">抽取时间：</span>{viewItem.drawTime || '-'}</div>
                  <div><span className="text-slate-500">供应商：</span>{viewItem.randomSupplierName || '-'}</div>
                  <div><span className="text-slate-500">联系人：</span>{viewItem.randomSupplierContact || '-'}</div>
                  <div><span className="text-slate-500">关联合同编号：</span>{viewItem.randomContractNo || '-'}</div>
                  <div><span className="text-slate-500">备注：</span>{viewItem.remark || '-'}</div>
                </div>
              </div>
            )}

            {/* 物资明细与单品上限 */}
            {viewItem.items && viewItem.items.length > 0 && (
              <div>
                <div className="text-[#606266] text-xs font-bold mb-2">物资明细及单品上限</div>
                <div className="border border-[#dcdfe6] rounded">
                  <table className="w-full">
                    <thead className="bg-[#f5f7fa]">
                      <tr>
                        <th className="px-3 py-2 text-xs text-left">序号</th>
                        <th className="px-3 py-2 text-xs text-left">物资名称</th>
                        <th className="px-3 py-2 text-xs text-left">规格</th>
                        <th className="px-3 py-2 text-xs text-left">单位</th>
                        <th className="px-3 py-2 text-xs text-left">数量</th>
                        <th className="px-3 py-2 text-xs text-left text-[#409eff]">采购申请单价(含税)</th>
                        <th className="px-3 py-2 text-xs text-left text-[#67c23a]">成本审核单价(含税)</th>
                        <th className="px-3 py-2 text-xs text-left">单品上限单价</th>
                        <th className="px-3 py-2 text-xs text-left">上限小计</th>
                      </tr>
                    </thead>
                    <tbody>
                      {viewItem.items.map((item, idx) => (
                        <tr key={idx} className="border-t border-[#ebeef5]">
                          <td className="px-3 py-2 text-xs text-[#909399]">{idx + 1}</td>
                          <td className="px-3 py-2 text-xs">{item.productName}</td>
                          <td className="px-3 py-2 text-xs text-[#606266]">{item.specification || '-'}</td>
                          <td className="px-3 py-2 text-xs">{item.unit}</td>
                          <td className="px-3 py-2 text-xs">{item.quantity}</td>
                          <td className="px-3 py-2 text-xs text-[#409eff]">
                            {item.demandUnitPriceIncludingTax ? `¥${item.demandUnitPriceIncludingTax.toLocaleString()}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-[#67c23a]">
                            {item.costAuditUnitPriceIncludingTax ? `¥${item.costAuditUnitPriceIncludingTax.toLocaleString()}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-[#e6a23c]">¥{item.singlePriceLimit.toLocaleString()}</td>
                          <td className="px-3 py-2 text-xs font-semibold">¥{(item.singlePriceLimit * item.quantity).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 线下录入类清单明细（只读）：询比/竞价/谈判/直接/电子商城 */}
            {!isCatalogCompare(viewItem.procurementMethod) && !isFrameworkRandom(viewItem.procurementMethod) && (
              <div>
                <div className="text-[#606266] text-xs font-bold mb-2">物料明细清单（只读）</div>
                <div className="border border-slate-200 rounded-lg bg-slate-50/50 p-2">
                  {viewItem.offlineDetails && viewItem.offlineDetails.length > 0 ? (
                    <div className="border border-slate-200 rounded bg-white overflow-x-auto">
                      {isDirectOrMall(viewItem.procurementMethod) ? (
                      /* B 表：直接采购/电子商城 — 只读无税率 */
                      <table className="w-full">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">序号</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">项目名称</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">规格描述</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">供应商名称</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">不含税单价</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">数量</th>
                            <th className="px-3 py-2 text-xs text-center text-slate-600 border-b border-slate-200">单位</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">不含税金额</th>
                          </tr>
                        </thead>
                        <tbody>
                          {viewItem.offlineDetails.map((row: any, idx: number) => (
                            <tr key={idx} className="border-t border-slate-200">
                              <td className="px-3 py-2 text-xs text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2 text-xs font-medium text-slate-800">{row.itemName || '-'}</td>
                              <td className="px-3 py-2 text-xs text-slate-500">{row.description || '-'}</td>
                              <td className="px-3 py-2 text-xs text-slate-700">{row.supplierName || '-'}</td>
                              <td className="px-3 py-2 text-xs text-right text-slate-700">
                                {row.unitPriceExcludingTax != null ? `¥${row.unitPriceExcludingTax.toLocaleString()}` : '-'}
                              </td>
                              <td className="px-3 py-2 text-xs text-right text-slate-700">{row.quantity ?? '-'}</td>
                              <td className="px-3 py-2 text-xs text-center text-slate-700">{row.unit || '-'}</td>
                              <td className="px-3 py-2 text-xs text-right font-semibold text-indigo-600">
                                {row.amountExcludingTax != null ? `¥${row.amountExcludingTax.toLocaleString()}` : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      ) : (
                      /* C 表：询比/竞价/谈判 — 完整税率互算 */
                      <table className="w-full">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">序号</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">项目名称</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">规格描述</th>
                            <th className="px-3 py-2 text-xs text-left text-slate-600 border-b border-slate-200">供应商名称</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">不含税单价</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">数量</th>
                            <th className="px-3 py-2 text-xs text-center text-slate-600 border-b border-slate-200">单位</th>
                            <th className="px-3 py-2 text-xs text-center text-slate-600 border-b border-slate-200">税率</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">不含税金额</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">税额</th>
                            <th className="px-3 py-2 text-xs text-right text-slate-600 border-b border-slate-200">价税合计</th>
                          </tr>
                        </thead>
                        <tbody>
                          {viewItem.offlineDetails.map((row: any, idx: number) => (
                            <tr key={idx} className="border-t border-slate-200">
                              <td className="px-3 py-2 text-xs text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2 text-xs font-medium text-slate-800">{row.itemName || '-'}</td>
                              <td className="px-3 py-2 text-xs text-slate-500">{row.description || '-'}</td>
                              <td className="px-3 py-2 text-xs text-slate-700">{row.supplierName || '-'}</td>
                              <td className="px-3 py-2 text-xs text-right text-slate-700">
                                {row.unitPriceExcludingTax != null ? `¥${row.unitPriceExcludingTax.toLocaleString()}` : '-'}
                              </td>
                              <td className="px-3 py-2 text-xs text-right text-slate-700">{row.quantity ?? '-'}</td>
                              <td className="px-3 py-2 text-xs text-center text-slate-700">{row.unit || '-'}</td>
                              <td className="px-3 py-2 text-xs text-center text-slate-700">
                                {row.taxRate != null ? (row.taxRate * 100).toFixed(0) + '%' : '-'}
                              </td>
                              <td className="px-3 py-2 text-xs text-right text-slate-700">
                                {row.amountExcludingTax != null ? `¥${row.amountExcludingTax.toLocaleString()}` : '-'}
                              </td>
                              <td className="px-3 py-2 text-xs text-right text-slate-600">
                                {row.taxAmount != null ? '¥' + row.taxAmount.toLocaleString() : '-'}
                              </td>
                              <td className="px-3 py-2 text-xs text-right font-semibold text-purple-700">
                                {row.amountIncludingTax != null ? `¥${row.amountIncludingTax.toLocaleString()}` : '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      )}
                    </div>
                  ) : (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded bg-white">
                      暂无明细数据
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 报价情况 */}
            <div>
              <div className="text-[#606266] text-xs font-bold mb-2">供应商报价（{viewItem.quotes?.length || 0}家）</div>
              <div className="border border-[#dcdfe6] rounded overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-[#f5f7fa]">
                    <tr>
                      <th className="px-3 py-2 text-xs text-left">供应商</th>
                      <th className="px-3 py-2 text-xs text-left">联系人</th>
                      <th className="px-3 py-2 text-xs text-left">电话</th>
                      <th className="px-3 py-2 text-xs text-right">含税总额</th>
                      <th className="px-3 py-2 text-xs text-center">税率</th>
                      <th className="px-3 py-2 text-xs text-right">税额</th>
                      <th className="px-3 py-2 text-xs text-center">是否符合</th>
                      <th className="px-3 py-2 text-xs text-center">单品检查</th>
                      <th className="px-3 py-2 text-xs text-center">整单检查</th>
                      <th className="px-3 py-2 text-xs text-left">备注</th>
                      <th className="px-3 py-2 text-xs text-left">报价时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(viewItem.quotes || []).map(quote => {
                      const isConfirmed = !!quote.confirmedSupplierId || quote.supplierName === confirmedSupplierName;
                      return (
                        <tr key={quote.id} className={'border-t border-[#ebeef5] ' + (isConfirmed ? 'bg-[#f0f9eb]' : '')}>
                          <td className="px-3 py-2 text-xs">
                            {quote.supplierName}
                            {isConfirmed && <span className="ml-1 text-[#67c23a]">👑</span>}
                          </td>
                          <td className="px-3 py-2 text-xs">{quote.contactPerson || '-'}</td>
                          <td className="px-3 py-2 text-xs">{quote.contactPhone || '-'}</td>
                          <td className="px-3 py-2 text-xs text-right font-bold text-[#f56c6c]">¥{quote.totalAmount.toLocaleString()}</td>
                          <td className="px-3 py-2 text-xs text-center">
                            {quote.taxRate != null ? (quote.taxRate * 100).toFixed(0) + '%' : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-right text-[#67c23a]">
                            {quote.taxAmount != null ? '¥' + quote.taxAmount.toLocaleString() : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-center">
                            <span className={quote.isQualified ? 'text-[#67c23a]' : 'text-[#f56c6c]'}>
                              {quote.isQualified ? '符合' : '不符合'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-center">
                            <span className={quote.isOverSingleLimit ? 'text-[#f56c6c]' : 'text-[#67c23a]'}>
                              {quote.isOverSingleLimit ? '超出' : '通过'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-center">
                            <span className={quote.isOverTotalLimit ? 'text-[#f56c6c]' : 'text-[#67c23a]'}>
                              {quote.isOverTotalLimit ? '超出' : '通过'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs text-[#909399]">{quote.remark || '-'}</td>
                          <td className="px-3 py-2 text-xs">{quote.submittedAt}</td>
                        </tr>
                      );
                    })}
                    {(!viewItem.quotes || viewItem.quotes.length === 0) && (
                      <tr>
                        <td colSpan={11} className="px-3 py-4 text-center text-[#909399]">暂无报价</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 竞价公告附件（仅框架协议采购） */}
            {viewItem.procurementMethod === 'framework_catalog' && (
              <div className="border border-[#409eff] rounded p-3 bg-[#ecf5ff]">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-bold text-[#303133]">📎 比价公告附件</div>
                  <div className="text-xs text-[#909399]">共 {viewItem.biddingAnnouncement?.length || 0} 个文件</div>
                </div>
                {!viewItem.biddingAnnouncement || viewItem.biddingAnnouncement.length === 0 ? (
                  <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#b3d8ff] rounded bg-white">暂无附件</div>
                ) : (
                  <div className="space-y-1">
                    {viewItem.biddingAnnouncement.map((att, idx) => (
                      <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#dcdfe6] rounded px-3 py-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-[#409eff] text-sm">📎</span>
                          <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                            {idx + 1}. {att.fileName}
                          </span>
                          <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                          <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <button
                            className="text-[#409eff] hover:underline"
                            onClick={() => setPreviewAtt(att)}
                          >预览</button>
                          <button
                            className="text-[#409eff] hover:underline"
                            onClick={() => downloadAttachment(att)}
                          >下载</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 竞价文件附件（仅框架协议采购） */}
            {viewItem.procurementMethod === 'framework_catalog' && (
              <div className="border border-[#e6a23c] rounded p-3 bg-[#fdf6ec]">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs font-bold text-[#303133]">📎 竞价文件附件</div>
                  <div className="text-xs text-[#909399]">共 {viewItem.biddingDocuments?.length || 0} 个文件</div>
                </div>
                {!viewItem.biddingDocuments || viewItem.biddingDocuments.length === 0 ? (
                  <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#f5dab1] rounded bg-white">暂无附件</div>
                ) : (
                  <div className="space-y-1">
                    {viewItem.biddingDocuments.map((att, idx) => (
                      <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#dcdfe6] rounded px-3 py-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-[#e6a23c] text-sm">📎</span>
                          <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                            {idx + 1}. {att.fileName}
                          </span>
                          <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                          <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <button
                            className="text-[#409eff] hover:underline"
                            onClick={() => setPreviewAtt(att)}
                          >预览</button>
                          <button
                            className="text-[#409eff] hover:underline"
                            onClick={() => downloadAttachment(att)}
                          >下载</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 竞价小组评定结果附件（仅框架协议采购） */}
            {viewItem.procurementMethod === 'framework_catalog' && (
            <div className="border border-[#67c23a] rounded p-3 bg-[#f0f9eb]">
              <div className="flex items-center justify-between mb-2">
                <div className="text-xs font-bold text-[#303133]">📎 竞价小组评定结果附件</div>
                <div className="text-xs text-[#909399]">共 {viewItem.attachments?.length || 0} 个文件</div>
              </div>
              {!viewItem.attachments || viewItem.attachments.length === 0 ? (
                <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#b3d8ff] rounded bg-white">暂无附件</div>
              ) : (
                <div className="space-y-1">
                  {viewItem.attachments.map((att, idx) => (
                    <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#dcdfe6] rounded px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[#409eff] text-sm">📎</span>
                        <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                          {idx + 1}. {att.fileName}
                        </span>
                        <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                        <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => setPreviewAtt(att)}
                        >预览</button>
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => downloadAttachment(att)}
                        >下载</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            )}

            {/* 成交结果（库内采购） */}
            {viewItem.status === 'completed' && !confirmedQuote && (
              <div className="border border-[#dcdfe6] rounded p-3 bg-[#f5f7fa]">
                <div className="text-[#606266] text-xs font-bold mb-2">成交结果</div>
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-[#909399] text-xs">成交供应商：</span>{viewItem.winningSupplierName}</div>
                </div>
              </div>
            )}
          </div>
          );
        })()}
      </Modal>

      {/* 附件预览弹窗 */}
      <Modal
        open={!!previewAtt}
        title={previewAtt ? '附件预览 · ' + previewAtt.fileName : ''}
        onClose={() => setPreviewAtt(null)}
        footer={<DefaultButton onClick={() => setPreviewAtt(null)}>关闭</DefaultButton>}
        width="900px"
        height="600px"
      >
        {previewAtt && (
          <div className="space-y-2">
            <div className="text-xs text-[#909399] flex justify-between">
              <span>文件名：{previewAtt.fileName}</span>
              <span>大小：{formatFileSize(previewAtt.fileSize)} · 上传时间：{previewAtt.uploadTime}</span>
            </div>
            {previewAtt.fileType?.startsWith('image/') ? (
              <div className="flex justify-center items-center p-3 bg-[#f5f7fa] border border-[#dcdfe6] rounded overflow-auto" style={{ maxHeight: '480px' }}>
                <img src={previewAtt.filePath} alt={previewAtt.fileName} className="max-w-full max-h-full object-contain" />
              </div>
            ) : (
              <div className="flex flex-col justify-center items-center p-12 bg-[#f5f7fa] border border-[#dcdfe6] rounded text-center">
                <div className="text-6xl text-[#409eff] mb-4">📄</div>
                <div className="text-sm font-medium text-[#303133] mb-2">{previewAtt.fileName}</div>
                <div className="text-xs text-[#909399] mb-4">该文件类型暂不支持在线预览，请下载后查看</div>
                <PrimaryButton onClick={() => downloadAttachment(previewAtt)}>下载附件</PrimaryButton>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 供应商多选弹框 — 受邀供应商 */}
      <SupplierPickerModal
        open={supplierPickerOpen}
        onClose={() => setSupplierPickerOpen(false)}
        suppliers={suppliers}
        selectedIds={selectedSuppliers}
        onConfirm={handleConfirmSuppliers}
      />

      {/* 🆕 供应商多选弹框 — 线下流程中标供应商 */}
      <SupplierPickerModal
        open={editWinningPickerOpen}
        onClose={() => setEditWinningPickerOpen(false)}
        suppliers={suppliers}
        selectedIds={(editItem?.winningSuppliers || []).map((w: any) => w.supplierId)}
        title="选择线下中标供应商（需求级多选）"
        onConfirm={(ids) => {
          if (!editItem) { setEditWinningPickerOpen(false); return; }
          applyUnifiedWinningToEditLocal(computeUnifiedWinning(editItem as Bidding, ids));
          setEditWinningPickerOpen(false);
        }}
      />

      {/* 采购需求单选弹框 */}
      <DemandPickerModal
        open={demandPickerOpen}
        onClose={() => setDemandPickerOpen(false)}
        demands={procurementDemands}
        selectedId={editItem?.demandId}
        onConfirm={handleConfirmDemand}
      />

      {/* 招标时间设置弹框 */}
      <TimePickerModal
        open={!!timePickerTarget}
        onClose={() => setTimePickerTarget(null)}
        biddingLabel={timePickerTarget ? `${timePickerTarget.biddingNo} ${timePickerTarget.biddingName}` : ''}
        initialStart={timePickerTarget?.startTime}
        initialEnd={timePickerTarget?.endTime}
        onConfirm={handleConfirmTime}
      />

      {/* 评定结果附件管理弹窗（仅目录内比价 + 招标结束后可用） */}
      <Modal
        open={!!attachmentTarget}
        title="评定结果附件管理"
        onClose={closeAttachmentManager}
        footer={
          <>
            <DefaultButton onClick={closeAttachmentManager}>取消</DefaultButton>
            <PrimaryButton
              onClick={handleConfirmAttachments}
              disabled={attachmentLocalList.length > MAX_RESULT_ATTACHMENTS}
            >保存</PrimaryButton>
          </>
        }
        width="560px"
      >
        {attachmentTarget && (
          <div className="space-y-3">
            {/* 工单信息卡 */}
            <div className="bg-[#f5f7fa] border border-[#e4e7ed] rounded px-3 py-2 text-xs text-[#606266]">
              <div className="font-semibold text-[#303133] mb-1">
                {attachmentTarget.biddingNo} · {attachmentTarget.biddingName}
              </div>
              <div>
                当前状态：
                <span className={
                  attachmentTarget.status === 'completed'
                    ? 'text-green-600 font-semibold'
                    : 'text-amber-600 font-semibold'
                }>
                  {attachmentTarget.status === 'completed' ? '已完成' : '已评审'}
                </span>
              </div>
            </div>

            {/* 上传区 */}
            <div className="border border-[#67c23a] rounded p-3 bg-[#f0f9eb]">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-sm font-semibold text-[#303133]">竞价小组评定结果附件</div>
                  <div className="text-xs text-[#909399]">可上传评审报告、比价记录等附件（最多 {MAX_RESULT_ATTACHMENTS} 个）</div>
                </div>
                <label className="inline-block">
                  <input
                    ref={attachmentFileRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleResultAttachmentUpload}
                  />
                  <PrimaryButton
                    size="small"
                    disabled={attachmentLocalList.length >= MAX_RESULT_ATTACHMENTS}
                    onClick={() => attachmentFileRef.current?.click()}
                  >
                    + 上传附件
                  </PrimaryButton>
                </label>
              </div>

              {attachmentLocalList.length === 0 ? (
                <div className="text-xs text-[#909399] text-center py-3 border border-dashed border-[#c2e7b0] rounded bg-white">
                  暂无附件，点击上方「上传附件」选择文件
                </div>
              ) : (
                <div className="space-y-1 max-h-60 overflow-auto">
                  {attachmentLocalList.map((att, idx) => (
                    <div key={att.id} className="flex items-center justify-between text-xs bg-white border border-[#e4e7ed] rounded px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="text-[#67c23a] text-sm">📎</span>
                        <span className="truncate font-medium text-[#303133]" title={att.fileName}>
                          {idx + 1}. {att.fileName}
                        </span>
                        <span className="text-[#909399] flex-shrink-0">({formatFileSize(att.fileSize)})</span>
                        <span className="text-[#909399] flex-shrink-0">上传：{att.uploadTime}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => setPreviewAtt(att)}
                        >预览</button>
                        <button
                          className="text-[#409eff] hover:underline"
                          onClick={() => downloadAttachment(att)}
                        >下载</button>
                        <button
                          className="text-[#f56c6c] hover:underline"
                          onClick={() => handleResultAttachmentRemove(att.id)}
                        >删除</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 数量提示条 */}
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className={attachmentLocalList.length >= MAX_RESULT_ATTACHMENTS ? 'text-[#f56c6c]' : 'text-[#909399]'}>
                  已上传 {attachmentLocalList.length} / {MAX_RESULT_ATTACHMENTS} 个
                </span>
                {attachmentLocalList.length >= MAX_RESULT_ATTACHMENTS && (
                  <span className="text-[#f56c6c]">已达上限，请先删除后再上传</span>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* offline 清单导入隐藏 file input */}
      <input
        ref={offlineFileInputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleOfflineFileChange}
      />
    </div>
  );
}
