import { useMemo, useState, useRef } from 'react';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import Modal from '@/components/common/Modal';
import { useStore } from '@/store/useStore';
import { genSerialNo, SERIAL_CONFIG } from '@/utils/serialNumber';
import type { ProcurementPlan, ProcurementPlanDetail, ProjectNature, ProcurementMethod, BidEvaluationMethod, ApprovalRecord, ApprovalFlowConfig, Attachment } from '@/types';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';

// ==================== 需求 #23：月度计划客户模板 30 列 ====================
// 🟩 绿色列=需求部门填报；⬜ 白色列=综合管理部填报（列顺序按客户模板）
const MONTHLY_TEMPLATE_HEADERS = [
  '序号', '立项项目名称', '项目实施单位', '采购实施（牵头）单位', '合同主体', '计划名称',
  '项目类别', '投资预算（元）', '资金来源', '是否建有资源库', '计划启动时间', '计划完成时间',
  '项目负责人', '是否框架协议采购', '框架协议阶段', '招采方式', '供应商征集方式',
  '评标办法', '专家组成', '是否委托业主评委', '业主评委', '业主评委类别',
  '直接委托单位', '邀请供应商单位', '供应商抽取库', '是否委托招标代理',
  '直接采购情形', '是否为承接经营项目后向下游的再次采购', '项目名称', '备注',
];

// 月度招采方式完整枚举（客户模板口径）
const MONTHLY_PROCUREMENT_METHODS = [
  '国企采购：法定招标',
  '国企采购：询比采购-公开（单项合同估算价≥30万元）',
  '国企采购：询比采购-邀请',
  '国企采购：竞价采购',
  '国企采购：直接采购（单项合同估算价≥30万元）',
  '国企采购：直接采购（单项合同估算价＜30万元）',
  '国企采购：电子商城采购',
  '国企采购：框架协议采购-第二阶段-供应商目录内比价',
];

// 月度明细 → 模板 30 列 CSV 行
const monthlyRowOf = (d: ProcurementPlanDetail, i: number) => [
  i + 1, d.initProjectName || '', d.projectImplementDept || '', d.procurementLeadDept || '',
  d.contractSubject || '', d.planName || '', d.projectNature || '', d.budgetAmount,
  d.fundingSource || '', d.hasResourcePool || '', d.plannedStartDate || '', d.plannedCompletionDate || '',
  d.projectManager || '', d.isFrameworkAgreement || '', d.frameworkStage || '',
  d.monthlyProcurementMethod || '', d.supplierCollectionMethod || '',
  d.bidEvaluationMethod || '', d.expertComposition || '',
  d.isOwnerMainJudge === undefined ? '' : (d.isOwnerMainJudge ? '是' : '否'),
  d.ownerJudge || '', d.ownerCategory || '',
  d.directEntrustUnit || '', d.invitedSupplierUnits || '', d.supplierExtractPool || '',
  d.isEntrustAgent === undefined ? '' : (d.isEntrustAgent ? '是' : '否'),
  d.directPurchaseScenario || '', d.isDownstreamPurchase || '', d.projectName, d.remark || '',
];

// 年度计划 CSV 列（保持四阶段 14 列结构，采购方式非必填）
const ANNUAL_TEMPLATE_HEADERS = [
  '序号', '需求部门', '项目名称', '项目类别', '项目概况', '项目估（预）算（元）',
  '用户需求书编制计划完成时间', '预算编制审批计划完成时间', '合同前置审核计划完成时间',
  '需求审批全套佐证资料', '采购方式',
  '计划采购启动时间', '计划采购完成时间', '备注',
];

export default function ProcurementPlanPage() {
  const procurementPlans = useStore((s) => s.procurementPlans);
  const addProcurementPlan = useStore((s) => s.addProcurementPlan);
  const updateProcurementPlan = useStore((s) => s.updateProcurementPlan);
  const deleteProcurementPlan = useStore((s) => s.deleteProcurementPlan);
  const currentUser = useStore((s) => s.currentUser);
  const approvalFlowConfigs = useStore((s) => s.approvalFlowConfigs);

  const [filterNo, setFilterNo] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [applied, setApplied] = useState({ no: '', department: '', status: '' });

  const filteredData = useMemo(() => {
    return procurementPlans.filter((p) => {
      if (applied.no && !p.planNo.includes(applied.no)) return false;
      if (applied.department && !p.department.includes(applied.department)) return false;
      if (applied.status && p.status !== applied.status) return false;
      return true;
    });
  }, [procurementPlans, applied]);

  const columns: ColumnDef<ProcurementPlan>[] = [
  { key: 'planNo', title: '计划编号' },
  {
    key: 'planMode',
    title: '计划方式',
    render: (row) => row.planMode === 'filing' ? (
      <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-xs rounded">报备制</span>
    ) : (
      <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-600 text-xs rounded">审批制</span>
    ),
  },
  {
    key: 'planType',
    title: '计划类型',
    render: (row) => row.planMode === 'filing' ? '—' : (row.planType === 'monthly' ? '月度计划' : '年度计划'),
  },
    { key: 'year', title: '年份' },
    { key: 'month', title: '月份', render: (row) => row.planType === 'annual' ? '-' : (row.month || '-') },
    { key: 'department', title: '需求部门' },
    {
      key: 'status',
      title: '状态',
      render: (row) => {
        // 需求 #23 双部门流转：dept_pending=需求部门已提交、待综合管理部确认
        const statusMap: Record<string, { label: string; color: string }> = {
          draft: { label: '草稿', color: 'text-[#909399]' },
          dept_pending: { label: '待综合部确认', color: 'text-[#409eff]' },
          pending: { label: '待审批', color: 'text-[#e6a23c]' },
          approved: { label: '已审批', color: 'text-[#67c23a]' },
          returned: { label: '已退回', color: 'text-[#f56c6c]' },
          rejected_by_modify: { label: '已驳回', color: 'text-[#f56c6c]' },
        };
        const status = statusMap[row.status] || statusMap.draft;
        if ((row.status === 'pending' || row.status === 'dept_pending') && row.currentNodeName) {
          return (
            <div>
              <span className={status.color}>{status.label}</span>
              <div className="text-xs text-[#909399]">当前节点：{row.currentNodeName}</div>
            </div>
          );
        }
        return <span className={status.color}>{status.label}</span>;
      },
    },
    { key: 'creator', title: '编制人' },
    { key: 'createTime', title: '编制时间', render: (row) => row.createTime?.split(' ')[0] || '-' },
    {
      key: 'totalBudget',
      title: '预算总额(元)',
      render: (row) => row.details.reduce((sum, d) => sum + d.budgetAmount, 0).toFixed(2),
    },
    { key: 'remark', title: '备注', render: (row) => row.remark || '-' },
    {
      key: 'op',
      title: '操作',
      render: (row) => (
        <div className="flex items-center gap-3 flex-wrap">
          {/* 需求 #23：dept_pending 阶段需求部门只读（白列/准备采购阶段由综合管理部在确认页补填） */}
          {row.status === 'dept_pending' ? (
            <TextButton
              onClick={() => {
                setEditItem(row);
                setDetails(row.details || []);
                setIsNew(false);
              }}
            >查看</TextButton>
          ) : (
            <TextButton
              onClick={() => {
                setEditItem(row);
                setDetails(row.details || []);
                setIsNew(false);
              }}
            >{row.status === 'pending' ? '查看' : (row.status === 'returned' || row.status === 'rejected_by_modify' || row.isModifiedDuringApproval) ? '修改' : '编辑'}</TextButton>
          )}
          <TextButton onClick={() => handleExport(row)}>导出Excel</TextButton>
          {row.status === 'draft' && (
            <TextButton onClick={() => handleSubmit(row)}>提交确认</TextButton>
          )}
          {row.status === 'dept_pending' && (
            <TextButton onClick={() => openFlowHistory(row)}>确认进度</TextButton>
          )}
          {row.status === 'pending' && (
            <>
              <TextButton onClick={() => handleApproveNode(row)}>通过</TextButton>
              {/* <TextButton onClick={() => openComment(row)}>意见批注</TextButton> */}
              <TextButton onClick={() => openReturn(row)}>退回</TextButton>
              <TextButton type="danger" onClick={() => handleReject(row)}>驳回</TextButton>
            </>
          )}
          {row.status === 'returned' && (
            <TextButton onClick={() => handleResubmit(row)}>
              {row.confirmUser ? '重新提交确认' : '重新提交'}
            </TextButton>
          )}
          <TextButton onClick={() => openFlowHistory(row)}>审批历史</TextButton>
          <TextButton
            type="danger"
            onClick={() => {
              if (confirm(`确认删除计划 ${row.planNo}？`)) deleteProcurementPlan(row.id);
            }}
          >删除</TextButton>
        </div>
      ),
    },
  ];

  const [editItem, setEditItem] = useState<ProcurementPlan | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [details, setDetails] = useState<ProcurementPlanDetail[]>([]);
  const [newPlanType, setNewPlanType] = useState<'annual' | 'monthly'>('monthly');
  const [newPlanMode, setNewPlanMode] = useState<'approval' | 'filing'>('approval');
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 佐证资料附件管理（每行明细独立）
  const [attachmentRowIndex, setAttachmentRowIndex] = useState(-1);
  const [attachmentModalOpen, setAttachmentModalOpen] = useState(false);
  const rowAttachmentRef = useRef<HTMLInputElement>(null);

  // 上传某行的佐证资料附件
  const handleUploadRowAttachment = (rowIndex: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const newAttachments: Attachment[] = files.map((f) => ({
      id: 'ATT' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      fileName: f.name,
      filePath: URL.createObjectURL(f),
      fileSize: f.size,
      fileType: f.type,
      uploadTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
    }));
    const newDetails = [...details];
    const current = newDetails[rowIndex].approvalSupportDocs || [];
    newDetails[rowIndex].approvalSupportDocs = [...current, ...newAttachments];
    setDetails(newDetails);
    if (rowAttachmentRef.current) rowAttachmentRef.current.value = '';
  };

  // 删除某行的某个附件
  const handleRemoveRowAttachment = (rowIndex: number, attId: string) => {
    const newDetails = [...details];
    const current = newDetails[rowIndex].approvalSupportDocs || [];
    newDetails[rowIndex].approvalSupportDocs = current.filter((a) => a.id !== attId);
    setDetails(newDetails);
  };

  const openAdd = () => {
    setNewPlanMode('approval');
    setNewPlanType('monthly');
    const now = new Date();
    const newPlan: ProcurementPlan = {
      id: 'PP' + Date.now(),
      planNo: '',   // 保存时才生成编号
      planType: 'monthly',
      planMode: 'approval',
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1).padStart(2, '0'),
      department: currentUser.department || '',
      status: 'draft',
      createTime: now.toISOString().replace('T', ' ').slice(0, 19),
      creator: currentUser.name,
      details: [],
    };
    setDetails([]);
    setIsNew(true);
    setEditItem(newPlan);
  };

  const handleSubmit = (plan: ProcurementPlan) => {
    // 需求 #23：提交后先送综合管理部确认（dept_pending），综合部补填白色列/准备采购阶段后再送审批；
    // 采购方式调整为非必填，不再校验
    if ((plan.details || []).length === 0) {
      alert('请先添加计划明细');
      return;
    }
    updateProcurementPlan(plan.id, { status: 'dept_pending', currentNodeName: '综合管理部确认' });
  };

  const handleApprove = (plan: ProcurementPlan) => {
    updateProcurementPlan(plan.id, { status: 'approved', approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19), approver: currentUser.name });
  };

  // 获取适用流程配置
  const getFlowConfig = (plan: ProcurementPlan | null): ApprovalFlowConfig | undefined => {
    if (!plan) return undefined;
    if (plan.flowConfigId) {
      return approvalFlowConfigs.find((c) => c.id === plan.flowConfigId && c.isActive);
    }
    return approvalFlowConfigs.find(
      (c) => c.businessType === 'procurement_plan' && c.businessSubType === plan.planType && c.isActive
    );
  };

  // 节点审批通过：流转到下一节点，最后一节点通过则置为已批准
  const handleApproveNode = (plan: ProcurementPlan) => {
    const flow = getFlowConfig(plan);
    if (!flow) {
      // 无流程配置时退回原逻辑
      handleApprove(plan);
      return;
    }
    const currentIdx = flow.nodes.findIndex((n) => n.id === plan.currentNodeId);
    const nextNode = currentIdx >= 0 ? flow.nodes[currentIdx + 1] : null;
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
      result: 'approved',
      nodeName: plan.currentNodeName,
    };
    const history = [...(plan.approvalHistory || []), record];
    if (!nextNode) {
      // 已是最后节点，审批完成
      updateProcurementPlan(plan.id, {
        status: 'approved',
        approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
        approver: currentUser.name,
        approvalHistory: history,
        currentNodeId: undefined,
        currentNodeName: undefined,
      });
    } else {
      updateProcurementPlan(plan.id, {
        currentNodeId: nextNode.id,
        currentNodeName: nextNode.nodeName,
        approvalHistory: history,
      });
    }
  };

  // 意见批注（不流转节点）
  const [commentItem, setCommentItem] = useState<ProcurementPlan | null>(null);
  const [commentText, setCommentText] = useState('');
  const openComment = (plan: ProcurementPlan) => {
    setCommentItem(plan);
    setCommentText('');
  };
  const saveComment = () => {
    if (!commentItem || !commentText.trim()) {
      alert('请输入批注内容');
      return;
    }
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
      result: 'commented',
      comment: commentText,
      nodeName: commentItem.currentNodeName,
    };
    const history = [...(commentItem.approvalHistory || []), record];
    updateProcurementPlan(commentItem.id, { approvalHistory: history });
    setCommentItem(null);
    setCommentText('');
  };

  // 退回：退回至任一历史节点或起草人
  const [returnItem, setReturnItem] = useState<ProcurementPlan | null>(null);
  const [returnToNodeId, setReturnToNodeId] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const openReturn = (plan: ProcurementPlan) => {
    setReturnItem(plan);
    setReturnToNodeId('');
    setReturnReason('');
  };
  const saveReturn = () => {
    if (!returnItem || !returnToNodeId) {
      alert('请选择退回节点');
      return;
    }
    const flow = getFlowConfig(returnItem);
    const targetNode = flow?.nodes.find((n) => n.id === returnToNodeId);
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
      result: 'returned',
      comment: returnReason || `退回至节点：${targetNode?.nodeName || '起草人'}`,
      nodeName: returnItem.currentNodeName,
      returnedToNode: targetNode?.nodeName || '起草人',
    };
    const history = [...(returnItem.approvalHistory || []), record];
    if (targetNode) {
      // 退回到指定节点
      updateProcurementPlan(returnItem.id, {
        status: 'returned',
        currentNodeId: targetNode.id,
        currentNodeName: targetNode.nodeName,
        approvalHistory: history,
        isModifiedDuringApproval: true,
      });
    } else {
      // 退回到起草人
      updateProcurementPlan(returnItem.id, {
        status: 'draft',
        currentNodeId: undefined,
        currentNodeName: undefined,
        approvalHistory: history,
        isModifiedDuringApproval: true,
        remark: `退回修改：${returnReason || '请根据审批意见修改'}`,
      });
    }
    setReturnItem(null);
  };

  // 重新提交
  const handleResubmit = (plan: ProcurementPlan) => {
    // 需求 #23：综合管理部驳回过的计划（confirmUser 有值）重新提交后回到综合部确认环节；
    // 审批流中退回的重新提交继续走审批流
    if (plan.confirmUser) {
      updateProcurementPlan(plan.id, {
        status: 'dept_pending',
        currentNodeName: '综合管理部确认',
        confirmRemark: undefined,
        isModifiedDuringApproval: false,
      });
      return;
    }
    const flow = getFlowConfig(plan);
    const firstNode = flow?.nodes[0];
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
      result: 'commented',
      comment: '重新提交审批',
    };
    const history = [...(plan.approvalHistory || []), record];
    updateProcurementPlan(plan.id, {
      status: 'pending',
      currentNodeId: firstNode?.id,
      currentNodeName: firstNode?.nodeName,
      approvalHistory: history,
      isModifiedDuringApproval: false,
    });
  };

  // 审批历史
  const [historyItem, setHistoryItem] = useState<ProcurementPlan | null>(null);
  const openFlowHistory = (plan: ProcurementPlan) => {
    setHistoryItem(plan);
  };

  const handleReject = (plan: ProcurementPlan) => {
    const reason = prompt('请输入驳回原因：');
    if (reason) {
      const record: ApprovalRecord = {
        approver: currentUser.name,
        approveTime: new Date().toISOString().replace('T', ' ').slice(0, 19),
        result: 'rejected',
        comment: reason,
        nodeName: plan.currentNodeName,
      };
      const history = [...(plan.approvalHistory || []), record];
      updateProcurementPlan(plan.id, {
        status: 'draft',
        approver: currentUser.name,
        remark: `驳回原因：${reason}`,
        approvalHistory: history,
        currentNodeId: undefined,
        currentNodeName: undefined,
      });
    }
  };

  const handleSave = () => {
    if (!editItem) return;
    // 需求 #23：采购方式调整为非必填，去掉原必填校验；必填字段仅保留项目名称（表头红星）
    for (let i = 0; i < details.length; i++) {
      const d = details[i];
      if (!d.projectName) {
        alert(`第 ${i + 1} 行项目名称必填`);
        return;
      }
    }
    // 新增时才生成编号，编辑保留原编号
    if (isNew && !editItem.planNo) {
      editItem.planNo = genSerialNo(SERIAL_CONFIG.PLAN, procurementPlans.map(p => p.planNo));
    }
    const isApprovalMod = editItem.status === 'pending' || editItem.status === 'returned';
    const savePlan = {
      ...editItem,
      details,
      // 需求部门根据当前经办人（currentUser）自动带出
      department: currentUser.department || editItem.department,
      // 审批过程中修改，自动记录
      isModifiedDuringApproval: isApprovalMod ? true : editItem.isModifiedDuringApproval,
    };
    if (isNew) {
      addProcurementPlan(savePlan);
    } else {
      updateProcurementPlan(savePlan.id, savePlan);
    }
    setEditItem(null);
    setDetails([]);
  };

  // 新增计划明细（纯手填）
  const addDetail = () => {
    const newDetail: ProcurementPlanDetail = {
      id: 'PPD' + Date.now(),
      planId: editItem?.id || '',
      seq: details.length + 1,
      projectName: '',
      projectNature: '',
      projectOverview: '',
      budgetAmount: 0,
      userRequirementDocDate: '',
      budgetApprovalDate: '',
      contractReviewDate: '',
      planProcurementStartDate: '',
      planProcurementEndDate: '',
      remark: '',
    };
    setDetails([...details, newDetail]);
  };

  const updateDetail = (index: number, field: keyof ProcurementPlanDetail, value: any) => {
    const newDetails = [...details];
    newDetails[index] = { ...newDetails[index], [field]: value };
    setDetails(newDetails);
  };

  const removeDetail = (index: number) => {
    setDetails(details.filter((_, i) => i !== index).map((d, i) => ({ ...d, seq: i + 1 })));
  };

  // Excel导出功能 - 需求 #23：月度按客户模板 30 列；年度保持四阶段 14 列
  const handleExport = (plan: ProcurementPlan) => {
    const isAnnual = plan.planType === 'annual';
    const headers = isAnnual ? ANNUAL_TEMPLATE_HEADERS : MONTHLY_TEMPLATE_HEADERS;
    const rows = isAnnual
      ? plan.details.map((d, i) => [
          i + 1, plan.department, d.projectName, d.projectNature, d.projectOverview, d.budgetAmount,
          d.userRequirementDocDate || '', d.budgetApprovalDate || '', d.contractReviewDate || '',
          d.approvalSupportDocs?.length ? `(附件${d.approvalSupportDocs.length}个)` : '', d.procurementMethod || '',
          d.planProcurementStartDate || '', d.planProcurementEndDate || '', d.remark || '',
        ])
      : plan.details.map((d, i) => monthlyRowOf(d, i));

    const csvContent = [
      [`${isAnnual ? plan.year + '年度计划' : plan.year + '年' + plan.month + '月月度计划'}`],
      headers,
      ...rows
    ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');

    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${plan.planNo}_${isAnnual ? '年度' : '月度'}采购计划.csv`;
    link.click();
  };

  // 下载空白导入模板 - 需求 #23：月度 30 列 / 年度 14 列
  const handleDownloadTemplate = () => {
    const isAnnual = editItem?.planType === 'annual';
    const headers = isAnnual ? ANNUAL_TEMPLATE_HEADERS : MONTHLY_TEMPLATE_HEADERS;
    const sampleRow = isAnnual
      ? [
          1, 'XX部', '展会地毯铺设服务', '非工程类/服务', 'XX展会通道地毯', 15,
          '2026-03-01', '2026-03-15', '2026-03-20',
          '需求说明书/预算表齐全', '',
          '', '', '样例',
        ]
      : [
          1, '2026年秋季车展筹备项目', '会展运营部', '会展运营部', '会展中心（自营主体）', '车展围挡制作计划',
          '工程类/货物（含材料和设备）', 18.5, '企业自筹', '否', '2026-10-20', '2026-10-28',
          '张三', '否', '',
          '国企采购：询比采购-邀请', '邀请',
          '', '', '', '', '',
          '', '速达广告', '',
          '',
          '', '否', '11月车展临时围挡及导视制作', '样例',
        ];
    const csvContent = [
      [`${isAnnual ? editItem?.year + '年度计划' : editItem?.year + '年' + editItem?.month + '月月度计划'}`],
      headers,
      sampleRow
    ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${isAnnual ? '年度' : '月度'}采购计划导入模板.csv`;
    link.click();
  };

  // Excel导入功能（年度/月度计划统一解析）
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editItem) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const lines = content.split('\n').filter(line => line.trim());
      if (lines.length < 2) return;

      const isAnnual = editItem.planType === 'annual';
      // 需求 #23：月度模板识别"立项项目名称"表头（30 列）；年度识别"项目估"表头（14 列）
      const headerIdx = lines.findIndex(l => isAnnual
        ? (l.includes('项目名称') && l.includes('项目估'))
        : (l.includes('立项项目名称') && l.includes('投资预算')));
      if (headerIdx < 0) {
        alert('未识别到表头，请使用标准模板');
        return;
      }

      const headers = lines[headerIdx].split(',').map(h => h.replace(/"/g, '').trim());
      const importedDetails: ProcurementPlanDetail[] = [];
      let seq = 1;

      for (let i = headerIdx + 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.replace(/"/g, '').trim());
        if (values.length < 6) continue;
        // 跳过模板示例行（年度示例第3列=展会地毯铺设服务；月度示例第30列=11月车展临时围挡及导视制作）
        if (values[0] === '1' && (values[2] === '展会地毯铺设服务' || values[29] === '11月车展临时围挡及导视制作')) continue;

        const detail: ProcurementPlanDetail = isAnnual
          ? {
              id: 'PPD' + Date.now() + '_' + i,
              planId: editItem.id,
              seq: seq++,
              projectName: values[2] || '',
              projectNature: (values[3] || '') as ProjectNature,
              projectOverview: values[4] || '',
              budgetAmount: parseFloat(values[5]) || 0,
              userRequirementDocDate: values[6] || '',
              budgetApprovalDate: values[7] || '',
              contractReviewDate: values[8] || '',
              approvalSupportDocs: [], // 附件无法从 Excel 导入，留空
              procurementMethod: (values[10] || '') as ProcurementMethod | '',
              planProcurementStartDate: values[11] || '',
              planProcurementEndDate: values[12] || '',
              remark: values[13] || '',
            }
          : {
              // 月度 30 列（需求 #23 客户模板口径，列序与 MONTHLY_TEMPLATE_HEADERS 一致）
              id: 'PPD' + Date.now() + '_' + i,
              planId: editItem.id,
              seq: seq++,
              projectOverview: '', // 月度模板无项目概况列，占位空值
              initProjectName: values[1] || '',
              projectImplementDept: values[2] || '',
              procurementLeadDept: values[3] || '',
              contractSubject: values[4] || '',
              planName: values[5] || '',
              projectNature: (values[6] || '') as ProjectNature,
              budgetAmount: parseFloat(values[7]) || 0,
              fundingSource: values[8] || '',
              hasResourcePool: values[9] === '是' ? '是' : values[9] === '否' ? '否' : undefined,
              plannedStartDate: values[10] || '',
              plannedCompletionDate: values[11] || '',
              projectManager: values[12] || '',
              isFrameworkAgreement: values[13] === '是' ? '是' : values[13] === '否' ? '否' : undefined,
              frameworkStage: values[14] || '',
              monthlyProcurementMethod: values[15] || '',
              supplierCollectionMethod: values[16] || '',
              bidEvaluationMethod: (values[17] || '') as BidEvaluationMethod | '',
              expertComposition: values[18] || '',
              isOwnerMainJudge: values[19] === '是' ? true : values[19] === '否' ? false : undefined,
              ownerJudge: values[20] || '',
              ownerCategory: values[21] || '',
              directEntrustUnit: values[22] || '',
              invitedSupplierUnits: values[23] || '',
              supplierExtractPool: values[24] || '',
              isEntrustAgent: values[25] === '是' ? true : values[25] === '否' ? false : undefined,
              directPurchaseScenario: values[26] || '',
              isDownstreamPurchase: values[27] === '是' ? '是' : values[27] === '否' ? '否' : undefined,
              projectName: values[28] || '',
              remark: values[29] || '',
            };
        importedDetails.push(detail);
      }

      if (importedDetails.length > 0) {
        setDetails(importedDetails);
        alert(`成功导入 ${importedDetails.length} 条计划明细`);
      } else {
        alert('未识别到有效数据行，请检查模板');
      }
    };
    reader.readAsText(file);

    // 清空input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const totalBudget = details.reduce((sum, d) => sum + d.budgetAmount, 0);
  // 需求 #23：月度计划按客户模板 30 列双部门填报（绿列需求部门/白列综合管理部）
  const isMonthlyPlan = editItem?.planType === 'monthly';
  // 申请页可编辑状态：新建/草稿/退回/驳回/审批中；dept_pending 与已审批只读（白列由综合管理部在确认页补填）
  const canEditDept = isNew || !editItem || ['draft', 'returned', 'rejected_by_modify', 'pending'].includes(editItem.status);

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#303133]">招采计划申请管理</h2>
        <div className="flex gap-2">
          <FeatureHelpButton content={PROCUREMENT_HELP.plan} />
          <PrimaryButton onClick={openAdd}>+ 新增计划</PrimaryButton>
        </div>
      </div>

      <SearchBar
        onSearch={() => setApplied({ no: filterNo, department: filterDepartment, status: filterStatus })}
        onReset={() => {
          setFilterNo('');
          setFilterDepartment('');
          setFilterStatus('');
          setApplied({ no: '', department: '', status: '' });
        }}
      >
        <SearchField label="计划编号" placeholder="请输入" value={filterNo} onChange={setFilterNo} />
        <SearchField label="需求部门" placeholder="请输入" value={filterDepartment} onChange={setFilterDepartment} />
        <SearchField
          label="状态"
          type="select"
          value={filterStatus}
          onChange={setFilterStatus}
          options={[
            { value: '', label: '全部' },
            { value: 'draft', label: '草稿' },
            { value: 'dept_pending', label: '待综合部确认' },
            { value: 'pending', label: '待审批' },
            { value: 'approved', label: '已审批' },
            { value: 'returned', label: '已退回' },
          ]}
        />
      </SearchBar>

      <DataTable data={filteredData} columns={columns} />

      <Modal
        open={!!editItem}
        title={isNew ? '新增采购计划' : '编辑采购计划'}
        onClose={() => { setEditItem(null); setDetails([]); }}
        footer={
          <>
            <DefaultButton onClick={() => { setEditItem(null); setDetails([]); }}>取消</DefaultButton>
            {/* 需求 #23：dept_pending/已审批查看模式下不显示保存（白列由综合管理部在确认页补填） */}
            {canEditDept && <PrimaryButton onClick={handleSave}>保存</PrimaryButton>}
          </>
        }
        width="95vw"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-5 gap-3">
            <div>
              <div className="mb-1 text-[#606266]">计划编号</div>
              {isNew ? (
                <input
                  disabled
                  placeholder="保存后自动生成"
                  className="w-full h-8 px-2 border border-[#dcdfe6] rounded bg-[#f5f7fa] text-[#c0c4cc]"
                  value={editItem?.planNo || ''}
                />
              ) : (
                <input
                  disabled
                  className="w-full h-8 px-2 border border-[#dcdfe6] rounded bg-[#f5f7fa]"
                  value={editItem?.planNo || ''}
                />
              )}
            </div>
            <div>
              <div className="mb-1 text-[#606266]">需求部门</div>
              <input
                className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-[#606266] bg-[#f5f7fa]"
                value={currentUser?.department || editItem?.department || ''}
                readOnly
              />
            </div>
            <div>
                <div className="mb-1 text-[#606266]">计划方式</div>
                {isNew ? (
                  <select
                    className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
                    value={newPlanMode}
                    onChange={(e) => {
                      const mode = e.target.value as 'approval' | 'filing';
                      setNewPlanMode(mode);
                      if (mode === 'filing') {
                        // 报备制计划类型显示 "—"
                        setNewPlanType('monthly');
                        if (editItem) setEditItem({ ...editItem, planMode: mode, planType: 'monthly' });
                      } else {
                        if (editItem) setEditItem({ ...editItem, planMode: mode });
                      }
                    }}
                  >
                    <option value="approval">审批制</option>
                    <option value="filing">报备制</option>
                  </select>
                ) : (
                  <input
                    className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-[#606266] bg-[#f5f7fa]"
                    value={editItem?.planMode === 'filing' ? '报备制' : '审批制'}
                    readOnly
                  />
                )}
              </div>
            <div>
                <div className="mb-1 text-[#606266]">计划类型</div>
                {isNew ? (
                  newPlanMode === 'filing' ? (
                    <input
                      className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-[#c0c4cc] bg-[#f5f7fa]"
                      value="月度计划"
                      readOnly
                    />
                  ) : (
                    <select
                      className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
                      value={newPlanType}
                      onChange={(e) => {
                        const val = e.target.value as 'annual' | 'monthly';
                        setNewPlanType(val);
                        if (editItem) {
                          setEditItem({ ...editItem, planType: val });
                        }
                      }}
                    >
                      <option value="annual">年度计划</option>
                      <option value="monthly">月度计划</option>
                    </select>
                  )
                ) : (
                  <input
                    className="w-full h-8 px-2 border border-[#dcdfe6] rounded text-[#c0c4cc] bg-[#f5f7fa]"
                    value={editItem?.planMode === 'filing' ? '—' : (editItem?.planType === 'annual' ? '年度计划' : '月度计划')}
                    readOnly
                  />
                )}
              </div>
            <div>
              <div className="mb-1 text-[#606266]">年份</div>
              <input
                className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
                value={editItem?.year || ''}
                onChange={(e) => editItem && setEditItem({ ...editItem, year: e.target.value })}
              />
            </div>
            {(isNew && newPlanType === 'monthly') || (!isNew && editItem?.planType === 'monthly') ? (
            <div>
              <div className="mb-1 text-[#606266]">月份</div>
              <input
                className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
                value={editItem?.month || ''}
                onChange={(e) => editItem && setEditItem({ ...editItem, month: e.target.value })}
              />
            </div>
          ) : null}
          </div>
          <div>
            <div className="mb-1 text-[#606266]">备注</div>
            <input
              className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
              value={editItem?.remark || ''}
              onChange={(e) => editItem && setEditItem({ ...editItem, remark: e.target.value })}
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[#606266]">计划明细</div>
              <div className="flex gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  accept=".csv,.xlsx"
                  onChange={handleFileChange}
                />
                <DefaultButton size="small" onClick={handleDownloadTemplate}>下载模板</DefaultButton>
                <DefaultButton size="small" onClick={handleImportClick}>导入Excel</DefaultButton>
                <PrimaryButton size="small" onClick={addDetail}>+ 添加明细</PrimaryButton>
              </div>
            </div>
            {isMonthlyPlan ? (
              <div className="mb-2 p-2 bg-[#dcfce7]/40 border border-[#dcfce7] rounded text-xs text-[#166534]">
                <div className="mb-1"><span className="text-[#ef4444]">*</span> 标红字段为必填项；<span className="font-bold text-[#15803d]">绿色列</span>由需求部门填报，<span className="font-bold text-slate-600">白色列</span>由综合管理部填报</div>
                <div>• 需求部门填报：立项/项目名称、项目类别、预算、资金来源、招采方式、供应商征集方式、委托单位、直接采购情形等绿色列</div>
                <div>• 综合管理部填报：评标办法、专家组成、业主评委、供应商抽取库、是否委托招标代理（白色列提交后待综合管理部确认补填）</div>
              </div>
            ) : (
              <div className="mb-2 p-2 bg-[#fef3c7]/30 border border-[#fef3c7] rounded text-xs text-[#92400e]">
                <div className="mb-1"><span className="text-[#ef4444]">*</span> 标红字段为必填项；采购方式调整为非必填</div>
                <div>• "项目基本信息 + 招标采购前置阶段"由需求部门填写</div>
                <div>• "招标采购准备阶段 + 招标采购阶段"由综合管理部填写（提交后待综合管理部确认补填）</div>
              </div>
            )}
            <div className="border border-[#dcdfe6] rounded max-h-96 overflow-auto">
              <table className="w-full" style={{ minWidth: isMonthlyPlan ? '3800px' : '2000px' }}>
                <thead className="sticky top-0 bg-[#f5f7fa]">
                  {isMonthlyPlan ? (
                    <>
                      <tr>
                        <th colSpan={17} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dcfce7] text-[#166534]">项目基本信息（🟩 需求部门填报）</th>
                        <th colSpan={5} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#f1f5f9] text-slate-600">评标与专家（⬜ 综合管理部填报）</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dcfce7] text-[#166534]">委托单位（🟩 需求部门填报）</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#f1f5f9] text-slate-600">供应商抽取与代理（⬜ 综合管理部填报）</th>
                        <th colSpan={4} className="px-2 py-1 text-xs text-center bg-[#dcfce7] text-[#166534]">采购情形及其他（🟩 需求部门填报）</th>
                        <th rowSpan={2} className="px-2 py-2 text-xs text-left w-20 whitespace-nowrap">操作</th>
                      </tr>
                      <tr>
                        <th className="px-2 py-2 text-xs text-left w-12 whitespace-nowrap bg-[#dcfce7]">序号</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">立项项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">项目实施单位</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">采购实施（牵头）单位</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">合同主体</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">计划名称</th>
                        <th className="px-2 py-2 text-xs text-left w-44 whitespace-nowrap bg-[#dcfce7]"><span className="text-[#ef4444]">*</span>项目类别</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]"><span className="text-[#ef4444]">*</span>投资预算（元）</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">资金来源</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]">是否建有资源库</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">计划启动时间</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">项目负责人</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#dcfce7]">是否框架协议采购</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">框架协议阶段</th>
                        <th className="px-2 py-2 text-xs text-left w-64 whitespace-nowrap bg-[#dcfce7]">招采方式</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]">供应商征集方式</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-500">评标办法</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-500">专家组成</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#f1f5f9] text-slate-500">是否委托业主评委</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#f1f5f9] text-slate-500">业主评委</th>
                        <th className="px-2 py-2 text-xs text-left w-26 whitespace-nowrap bg-[#f1f5f9] text-slate-500">业主评委类别</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">直接委托单位</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">邀请供应商单位</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-500">供应商抽取库</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#f1f5f9] text-slate-500">是否委托招标代理</th>
                        <th className="px-2 py-2 text-xs text-left w-44 whitespace-nowrap bg-[#dcfce7]">直接采购情形</th>
                        <th className="px-2 py-2 text-xs text-left w-52 whitespace-nowrap bg-[#dcfce7]">是否为承接经营项目后向下游的再次采购</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]"><span className="text-[#ef4444]">*</span>项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">备注</th>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr>
                        <th colSpan={5} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6]">项目基本信息</th>
                        <th colSpan={3} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#fef3c7]">招标采购前置阶段</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dbeafe]">招标采购准备阶段</th>
                        <th colSpan={3} className="px-2 py-1 text-xs text-center bg-[#dbeafe]">招标采购阶段</th>
                        <th rowSpan={2} className="px-2 py-2 text-xs text-left w-20 whitespace-nowrap">操作</th>
                      </tr>
                      <tr>
                        <th className="px-2 py-2 text-xs text-left w-12 whitespace-nowrap">序号</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap"><span className="text-[#ef4444]">*</span>项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap"><span className="text-[#ef4444]">*</span>项目类别</th>
                        <th className="px-2 py-2 text-xs text-left w-40 whitespace-nowrap"><span className="text-[#ef4444]">*</span>项目概况</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap"><span className="text-[#ef4444]">*</span>项目估（预）算（元）</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]"><span className="text-[#ef4444]">*</span>用户需求书编制计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]"><span className="text-[#ef4444]">*</span>预算编制审批计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]"><span className="text-[#ef4444]">*</span>合同前置审核计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dbeafe]">需求审批全套佐证资料</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dbeafe]">采购方式（非必填）</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dbeafe]">计划采购启动时间</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dbeafe]">计划采购完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dbeafe]">备注</th>
                      </tr>
                    </>
                  )}
                </thead>
                <tbody>
                  {isMonthlyPlan
                    ? details.map((detail, index) => (
                        // ===== 需求 #23：月度计划客户模板 30 列行（绿列可编辑 / 白列综合管理部填报）=====
                        <tr key={detail.id} className="border-t border-[#ebeef5]">
                          <td className="px-2 py-1 text-xs whitespace-nowrap bg-[#dcfce7]/20">{detail.seq}</td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.initProjectName || ''} onChange={(e) => updateDetail(index, 'initProjectName', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.projectImplementDept || ''} onChange={(e) => updateDetail(index, 'projectImplementDept', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.procurementLeadDept || ''} onChange={(e) => updateDetail(index, 'procurementLeadDept', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.contractSubject || ''} onChange={(e) => updateDetail(index, 'contractSubject', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.planName || ''} onChange={(e) => updateDetail(index, 'planName', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.projectNature} onChange={(e) => updateDetail(index, 'projectNature', e.target.value as ProjectNature)}>
                              <option value="">请选择</option>
                              <option value="工程类/施工">工程类/施工</option>
                              <option value="工程类/服务">工程类/服务</option>
                              <option value="工程类/货物（含材料和设备）">工程类/货物（含材料和设备）</option>
                              <option value="非工程类/服务">非工程类/服务</option>
                              <option value="非工程类/货物（含材料和设备）">非工程类/货物（含材料和设备）</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input type="number" disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.budgetAmount} onChange={(e) => updateDetail(index, 'budgetAmount', Number(e.target.value))} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.fundingSource || ''} onChange={(e) => updateDetail(index, 'fundingSource', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="企业自筹">企业自筹</option>
                              <option value="政府投资">政府投资</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.hasResourcePool || ''} onChange={(e) => updateDetail(index, 'hasResourcePool', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="是">是</option>
                              <option value="否">否</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input type="date" disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.plannedStartDate || ''} onChange={(e) => updateDetail(index, 'plannedStartDate', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input type="date" disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.plannedCompletionDate || ''} onChange={(e) => updateDetail(index, 'plannedCompletionDate', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.projectManager || ''} onChange={(e) => updateDetail(index, 'projectManager', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.isFrameworkAgreement || ''} onChange={(e) => updateDetail(index, 'isFrameworkAgreement', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="是">是</option>
                              <option value="否">否</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept || detail.isFrameworkAgreement !== '是'} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.frameworkStage || ''} onChange={(e) => updateDetail(index, 'frameworkStage', e.target.value)}>
                              <option value="">{detail.isFrameworkAgreement === '是' ? '请选择' : '—'}</option>
                              <option value="一阶段">一阶段</option>
                              <option value="二阶段">二阶段</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.monthlyProcurementMethod || ''} onChange={(e) => updateDetail(index, 'monthlyProcurementMethod', e.target.value)}>
                              <option value="">请选择</option>
                              {MONTHLY_PROCUREMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.supplierCollectionMethod || ''} onChange={(e) => updateDetail(index, 'supplierCollectionMethod', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="公开">公开</option>
                              <option value="邀请">邀请</option>
                            </select>
                          </td>
                          {/* ===== 以下白色列由综合管理部填报，申请页只读 ===== */}
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.bidEvaluationMethod || ''} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.expertComposition || ''} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.isOwnerMainJudge === undefined ? '' : (detail.isOwnerMainJudge ? '是' : '否')} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.ownerJudge || ''} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.ownerCategory || ''} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.directEntrustUnit || ''} onChange={(e) => updateDetail(index, 'directEntrustUnit', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.invitedSupplierUnits || ''} onChange={(e) => updateDetail(index, 'invitedSupplierUnits', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.supplierExtractPool || ''} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400" value={detail.isEntrustAgent === undefined ? '' : (detail.isEntrustAgent ? '是' : '否')} placeholder="待综合管理部填写" />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.directPurchaseScenario || ''} onChange={(e) => updateDetail(index, 'directPurchaseScenario', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="集团内部单位间直接采购">集团内部单位间直接采购</option>
                              <option value="董事办公会审批">董事办公会审批</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <select disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.isDownstreamPurchase || ''} onChange={(e) => updateDetail(index, 'isDownstreamPurchase', e.target.value)}>
                              <option value="">请选择</option>
                              <option value="是">是</option>
                              <option value="否">否</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.projectName} onChange={(e) => updateDetail(index, 'projectName', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20">
                            <input disabled={!canEditDept} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.remark || ''} onChange={(e) => updateDetail(index, 'remark', e.target.value)} placeholder="备注" />
                          </td>
                          <td className="px-2 py-1">
                            {canEditDept && <TextButton type="danger" size="small" onClick={() => removeDetail(index)}>删除</TextButton>}
                          </td>
                        </tr>
                      ))
                    : details.map((detail, index) => (
                        // ===== 年度计划行：需求部门填基本信息+前置阶段；准备/采购阶段由综合管理部填报（只读）=====
                        <tr key={detail.id} className="border-t border-[#ebeef5]">
                          <td className="px-2 py-1 text-xs whitespace-nowrap">{detail.seq}</td>
                          <td className="px-2 py-1">
                            <input
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.projectName}
                              onChange={(e) => updateDetail(index, 'projectName', e.target.value)}
                            />
                          </td>
                          <td className="px-2 py-1">
                            <select
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.projectNature}
                              onChange={(e) => updateDetail(index, 'projectNature', e.target.value as ProjectNature)}
                            >
                              <option value="">请选择</option>
                              <option value="工程类/施工">工程类/施工</option>
                              <option value="工程类/服务">工程类/服务</option>
                              <option value="工程类/货物（含材料和设备）">工程类/货物（含材料和设备）</option>
                              <option value="非工程类/服务">非工程类/服务</option>
                              <option value="非工程类/货物（含材料和设备）">非工程类/货物（含材料和设备）</option>
                            </select>
                          </td>
                          <td className="px-2 py-1">
                            <input
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.projectOverview}
                              onChange={(e) => updateDetail(index, 'projectOverview', e.target.value)}
                            />
                          </td>
                          <td className="px-2 py-1">
                            <input
                              type="number"
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.budgetAmount}
                              onChange={(e) => updateDetail(index, 'budgetAmount', Number(e.target.value))}
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30">
                            <input
                              type="date"
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.userRequirementDocDate || ''}
                              onChange={(e) => updateDetail(index, 'userRequirementDocDate', e.target.value)}
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30">
                            <input
                              type="date"
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.budgetApprovalDate || ''}
                              onChange={(e) => updateDetail(index, 'budgetApprovalDate', e.target.value)}
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30">
                            <input
                              type="date"
                              disabled={!canEditDept}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.contractReviewDate || ''}
                              onChange={(e) => updateDetail(index, 'contractReviewDate', e.target.value)}
                            />
                          </td>
                          {/* 需求 #23：准备阶段及之后由综合管理部填报——申请页只读 */}
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            {canEditDept ? (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-xs text-slate-500">
                                  📎 {(detail.approvalSupportDocs?.length || 0)}个
                                </span>
                                <span className="text-xs text-slate-400">待综合管理部填写</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-xs text-slate-500">
                                  📎 {(detail.approvalSupportDocs?.length || 0)}个
                                </span>
                                <input
                                  ref={rowAttachmentRef}
                                  type="file"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => handleUploadRowAttachment(index, e)}
                                />
                                <button
                                  type="button"
                                  className="text-xs text-indigo-600 hover:text-indigo-700 px-1"
                                  onClick={() => rowAttachmentRef.current?.click()}
                                >
                                  上传
                                </button>
                                {(detail.approvalSupportDocs?.length || 0) > 0 && (
                                  <button
                                    type="button"
                                    className="text-xs text-slate-500 hover:text-slate-700 px-1"
                                    onClick={() => { setAttachmentRowIndex(index); setAttachmentModalOpen(true); }}
                                  >
                                    管理
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input
                              disabled
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400"
                              value={detail.procurementMethod || ''}
                              placeholder="待综合管理部填写"
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input
                              type="date"
                              disabled
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400"
                              value={detail.planProcurementStartDate || ''}
                              placeholder="待综合管理部填写"
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input
                              type="date"
                              disabled
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400"
                              value={detail.planProcurementEndDate || ''}
                              placeholder="待综合管理部填写"
                            />
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input
                              disabled
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-400"
                              value={detail.remark || ''}
                              placeholder="待综合管理部填写"
                            />
                          </td>
                          <td className="px-2 py-1">
                            {canEditDept && <TextButton type="danger" size="small" onClick={() => removeDetail(index)}>删除</TextButton>}
                          </td>
                        </tr>
                      ))}
                  {details.length === 0 && (
                    <tr>
                      <td colSpan={isMonthlyPlan ? 31 : 15} className="px-3 py-4 text-center text-[#909399] text-sm">暂无明细，请点击"导入Excel"或"添加明细"</td>
                    </tr>
                  )}
                </tbody>
                {details.length > 0 && (
                  <tfoot className="bg-[#f5f7fa]">
                    <tr>
                      <td colSpan={isMonthlyPlan ? 7 : 4} className="px-2 py-2 text-xs text-right font-bold">合计：</td>
                      <td className="px-2 py-2 text-xs font-bold">{totalBudget.toFixed(2)} 元</td>
                      <td colSpan={isMonthlyPlan ? 23 : 10}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      </Modal>

      {/* 意见批注弹窗 */}
      <Modal
        open={!!commentItem}
        title="审批意见批注"
        onClose={() => setCommentItem(null)}
        footer={
          <>
            <DefaultButton onClick={() => setCommentItem(null)}>取消</DefaultButton>
            <PrimaryButton onClick={saveComment}>保存批注</PrimaryButton>
          </>
        }
        width="500px"
      >
        <div className="space-y-3">
          <div className="text-sm text-[#606266]">
            计划编号：{commentItem?.planNo}，当前节点：{commentItem?.currentNodeName}
          </div>
          <div>
            <div className="mb-1 text-[#606266]">批注内容 <span className="text-red-500">*</span></div>
            <textarea
              className="w-full h-24 px-2 py-1 border border-[#dcdfe6] rounded text-sm"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="请输入审批意见，批注不会流转节点"
            />
          </div>
        </div>
      </Modal>

      {/* 退回弹窗 */}
      <Modal
        open={!!returnItem}
        title="退回采购计划"
        onClose={() => setReturnItem(null)}
        footer={
          <>
            <DefaultButton onClick={() => setReturnItem(null)}>取消</DefaultButton>
            <PrimaryButton onClick={saveReturn}>确认退回</PrimaryButton>
          </>
        }
        width="500px"
      >
        <div className="space-y-3">
          <div className="text-sm text-[#606266]">
            计划编号：{returnItem?.planNo}，当前节点：{returnItem?.currentNodeName}
          </div>
          <div>
            <div className="mb-1 text-[#606266]">退回至 <span className="text-red-500">*</span></div>
            <select
              className="w-full h-8 px-2 border border-[#dcdfe6] rounded"
              value={returnToNodeId}
              onChange={(e) => setReturnToNodeId(e.target.value)}
            >
              <option value="">请选择退回节点</option>
              <option value="__draft__">退回到起草人（待修改后重新提交）</option>
              {getFlowConfig(returnItem!)?.nodes
                .filter((n) => n.id !== returnItem?.currentNodeId)
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    退回到：{n.nodeOrder}. {n.nodeName}（{n.approverName || n.approverRole}）
                  </option>
                ))}
            </select>
          </div>
          <div>
            <div className="mb-1 text-[#606266]">退回原因</div>
            <textarea
              className="w-full h-24 px-2 py-1 border border-[#dcdfe6] rounded text-sm"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="请说明退回原因（可选）"
            />
          </div>
        </div>
      </Modal>

      {/* 审批历史弹窗 */}
      <Modal
        open={!!historyItem}
        title="审批历史与流程"
        onClose={() => setHistoryItem(null)}
        footer={<DefaultButton onClick={() => setHistoryItem(null)}>关闭</DefaultButton>}
        width="700px"
      >
        {historyItem && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm p-3 bg-gray-50 rounded">
              <div><span className="text-[#909399]">计划编号：</span>{historyItem.planNo}</div>
              <div><span className="text-[#909399]">编制人：</span>{historyItem.creator}</div>
              <div><span className="text-[#909399]">计划类型：</span>{historyItem.planType === 'monthly' ? '月度计划' : '年度计划'}</div>
              <div><span className="text-[#909399]">需求部门：</span>{historyItem.department}</div>
              <div><span className="text-[#909399]">当前状态：</span>{
                ({ draft: '草稿', dept_pending: '待综合部确认', pending: '待审批', approved: '已审批', returned: '已退回', rejected_by_modify: '已驳回' } as any)[historyItem.status]
              }</div>
              {historyItem.currentNodeName && (
                <div><span className="text-[#909399]">当前节点：</span>{historyItem.currentNodeName}</div>
              )}
            </div>

            {/* 流程图 */}
            {getFlowConfig(historyItem) ? (
              <div>
                <div className="font-bold text-[#606266] mb-2">审批流程：</div>
                <div className="flex items-center gap-2 flex-wrap p-3 bg-blue-50 rounded">
                  {getFlowConfig(historyItem)!.nodes.map((n, i) => {
                    const isCurrent = n.id === historyItem.currentNodeId;
                    const isPassed = historyItem.approvalHistory?.some(
                      (r) => r.nodeName === n.nodeName && r.result === 'approved'
                    );
                    return (
                      <div key={n.id} className="flex items-center">
                        <div className={`px-3 py-2 border-2 rounded text-xs ${
                          isCurrent ? 'border-[#e6a23c] bg-orange-50' :
                          isPassed ? 'border-[#67c23a] bg-green-50' :
                          'border-[#dcdfe6] bg-white'
                        }`}>
                          <div className="font-bold">{n.nodeOrder}. {n.nodeName}</div>
                          <div className="text-[#909399]">{n.approverName || n.approverRole}</div>
                        </div>
                        {i < getFlowConfig(historyItem)!.nodes.length - 1 && (
                          <div className="mx-2 text-[#1E40AF] text-xl">→</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-sm text-[#909399] p-3 bg-gray-50 rounded">该计划未配置审批流程或流程已被停用</div>
            )}

            {/* 审批历史 */}
            <div>
              <div className="font-bold text-[#606266] mb-2">审批历史：</div>
              {(!historyItem.approvalHistory || historyItem.approvalHistory.length === 0) ? (
                <div className="text-sm text-[#909399] p-3 bg-gray-50 rounded text-center">暂无审批记录</div>
              ) : (
                <div className="border border-[#dcdfe6] rounded max-h-64 overflow-auto">
                  {historyItem.approvalHistory.map((r, i) => {
                    const resultMap: Record<string, { label: string; color: string; bg: string }> = {
                      approved: { label: '通过', color: 'text-[#67c23a]', bg: 'bg-green-50' },
                      rejected: { label: '驳回', color: 'text-[#f56c6c]', bg: 'bg-red-50' },
                      returned: { label: '退回', color: 'text-[#e6a23c]', bg: 'bg-orange-50' },
                      commented: { label: '批注', color: 'text-[#3b82f6]', bg: 'bg-blue-50' },
                    };
                    const info = resultMap[r.result];
                    return (
                      <div key={i} className={`p-3 border-b border-[#ebeef5] last:border-b-0 ${info.bg}`}>
                        <div className="flex items-center justify-between mb-1">
                          <div>
                            <span className={`font-bold ${info.color}`}>{info.label}</span>
                            {r.nodeName && <span className="ml-2 text-sm text-[#606266]">@ {r.nodeName}</span>}
                            {r.returnedToNode && <span className="ml-2 text-sm text-[#e6a23c]">→ {r.returnedToNode}</span>}
                          </div>
                          <div className="text-xs text-[#909399]">{r.approveTime}</div>
                        </div>
                        <div className="text-sm text-[#606266]">操作人：{r.approver}</div>
                        {r.comment && <div className="text-sm text-[#606266] mt-1">意见：{r.comment}</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {historyItem.isModifiedDuringApproval && (
              <div className="text-sm text-[#e6a23c] p-2 bg-orange-50 rounded">
                ⚠ 该计划在审批过程中已被修改
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* 佐证资料附件管理弹窗（每行明细独立） */}
      <Modal
        open={attachmentModalOpen}
        onClose={() => setAttachmentModalOpen(false)}
        title={`佐证资料附件管理${attachmentRowIndex >= 0 && details[attachmentRowIndex]?.projectName ? ` — ${details[attachmentRowIndex].projectName}` : ''}`}
        width="600"
      >
        {attachmentRowIndex >= 0 && details[attachmentRowIndex]?.approvalSupportDocs?.length ? (
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left">文件名</th>
                  <th className="px-3 py-2 text-left w-20">大小</th>
                  <th className="px-3 py-2 text-left w-40">上传时间</th>
                  <th className="px-3 py-2 text-center w-16">操作</th>
                </tr>
              </thead>
              <tbody>
                {details[attachmentRowIndex].approvalSupportDocs!.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-3 py-2 text-indigo-600">{a.fileName}</td>
                    <td className="px-3 py-2 text-slate-500 text-xs">
                      {a.fileSize < 1024 ? `${a.fileSize}B` : a.fileSize < 1024 * 1024 ? `${(a.fileSize / 1024).toFixed(1)}KB` : `${(a.fileSize / 1024 / 1024).toFixed(1)}MB`}
                    </td>
                    <td className="px-3 py-2 text-slate-500 text-xs">{a.uploadTime}</td>
                    <td className="px-3 py-2 text-center">
                      <button
                        className="text-red-500 hover:text-red-600 text-xs"
                        onClick={() => handleRemoveRowAttachment(attachmentRowIndex, a.id)}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-slate-400">暂无附件</div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <DefaultButton onClick={() => setAttachmentModalOpen(false)}>关闭</DefaultButton>
        </div>
        <div className="mt-2 text-xs text-slate-400">💡 如需继续上传，请关闭弹窗后点击该行的「上传」按钮</div>
      </Modal>
    </div>
  );
}