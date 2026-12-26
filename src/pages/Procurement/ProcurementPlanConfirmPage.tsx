import { useMemo, useState, useRef } from 'react';
import { PrimaryButton, DefaultButton, TextButton } from '@/components/common/Button';
import { DataTable, ColumnDef } from '@/components/common/DataTable';
import Modal from '@/components/common/Modal';
import { useStore } from '@/store/useStore';
import type {
  ProcurementPlan,
  ProcurementPlanDetail,
  ProjectNature,
  ProcurementMethod,
  BidEvaluationMethod,
  ApprovalRecord,
  ApprovalFlowConfig,
  Attachment,
} from '@/types';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { PROCUREMENT_HELP } from '@/constants/procurementHelp';

// ==================== 需求 #23：招采计划确认管理（综合管理部） ====================
// 月度计划：白色列（评标办法/专家组成/业主评委/供应商抽取库/是否委托招标代理）在本页补填
// 年度计划：准备阶段（佐证资料/采购方式）+ 采购阶段（计划采购时间/备注）在本页补填
// 流转：dept_pending →（审批制）pending 送审批 /（报备制）approved 备案确认 / 驳回 returned 回需求部门

// 月度招采方式完整枚举（申请页绿列已填，本页只读展示）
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

// 年度采购方式枚举（本页可编辑，非必填）
const ANNUAL_PROCUREMENT_METHODS: ProcurementMethod[] = [
  '法定招标',
  '自愿招标',
  '询比采购-公开',
  '询比采购-邀请',
  '竞价采购',
  '谈判采购-公开',
  '谈判采购-邀请',
  '直接采购',
  '框架协议采购-目录内比价',
  '框架协议采购-随机抽取',
  '电子商城采购',
];

// 评标办法枚举（月度白色列，本页可编辑）
const BID_EVALUATION_METHODS: BidEvaluationMethod[] = ['综合评分法', '最低价法', '性价比法'];

export default function ProcurementPlanConfirmPage() {
  const procurementPlans = useStore((s) => s.procurementPlans);
  const updateProcurementPlan = useStore((s) => s.updateProcurementPlan);
  const currentUser = useStore((s) => s.currentUser);
  const approvalFlowConfigs = useStore((s) => s.approvalFlowConfigs);

  const [activeTab, setActiveTab] = useState('dept_pending');
  const [editItem, setEditItem] = useState<ProcurementPlan | null>(null);
  const [details, setDetails] = useState<ProcurementPlanDetail[]>([]);
  const [confirmRemark, setConfirmRemark] = useState('');
  // 年度佐证资料附件（确认页可上传）
  const rowAttachmentRef = useRef<HTMLInputElement>(null);
  const [attachmentRowIndex, setAttachmentRowIndex] = useState(-1);
  const [attachmentModalOpen, setAttachmentModalOpen] = useState(false);

  const TABS: { key: string; label: string }[] = [
    { key: 'dept_pending', label: '待综合部确认' },
    { key: 'pending', label: '已送审批' },
    { key: 'approved', label: '已审批' },
    { key: 'returned', label: '已驳回' },
  ];
  const countOf = (key: string) => procurementPlans.filter((p) => p.status === key).length;

  const filteredData = useMemo(() => {
    return procurementPlans.filter((p) => p.status === activeTab);
  }, [procurementPlans, activeTab]);

  const isOpenEditable = !!editItem && editItem.status === 'dept_pending';
  const isMonthlyPlan = editItem?.planType === 'monthly';

  const updateDetail = (index: number, field: keyof ProcurementPlanDetail, value: any) => {
    const newDetails = [...details];
    newDetails[index] = { ...newDetails[index], [field]: value };
    setDetails(newDetails);
  };

  // 上传某行的佐证资料附件（年度准备阶段列）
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

  const handleRemoveRowAttachment = (rowIndex: number, attId: string) => {
    const newDetails = [...details];
    const current = newDetails[rowIndex].approvalSupportDocs || [];
    newDetails[rowIndex].approvalSupportDocs = current.filter((a) => a.id !== attId);
    setDetails(newDetails);
  };

  // 打开确认弹窗
  const openConfirm = (plan: ProcurementPlan) => {
    setEditItem(plan);
    setDetails(plan.details || []);
    setConfirmRemark(plan.confirmRemark || '');
  };

  const closeConfirm = () => {
    setEditItem(null);
    setDetails([]);
    setConfirmRemark('');
  };

  const nowStr = () => new Date().toISOString().replace('T', ' ').slice(0, 19);

  // 获取适用审批流程配置
  const getFlowConfig = (plan: ProcurementPlan): ApprovalFlowConfig | undefined => {
    if (plan.flowConfigId) {
      return approvalFlowConfigs.find((c) => c.id === plan.flowConfigId && c.isActive);
    }
    return approvalFlowConfigs.find(
      (c) => c.businessType === 'procurement_plan' && c.businessSubType === plan.planType && c.isActive
    );
  };

  // 确认并送审批（审批制）：dept_pending → pending，进入审批流第一节点
  const handleConfirmToApproval = () => {
    if (!editItem) return;
    const flow = getFlowConfig(editItem);
    const firstNode = flow?.nodes[0];
    const now = nowStr();
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: now,
      result: 'approved',
      comment: confirmRemark || '综合管理部已确认补填，送审批',
      nodeName: '综合管理部确认',
    };
    updateProcurementPlan(editItem.id, {
      details,
      status: 'pending',
      currentNodeId: firstNode?.id,
      currentNodeName: firstNode?.nodeName || '审批中',
      confirmUser: currentUser.name,
      confirmTime: now,
      confirmRemark: confirmRemark || undefined,
      approvalHistory: [...(editItem.approvalHistory || []), record],
    });
    closeConfirm();
  };

  // 备案确认（报备制）：dept_pending → approved
  const handleConfirmFiling = () => {
    if (!editItem) return;
    const now = nowStr();
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: now,
      result: 'approved',
      comment: confirmRemark || '报备制计划，综合管理部备案确认',
      nodeName: '综合管理部确认',
    };
    updateProcurementPlan(editItem.id, {
      details,
      status: 'approved',
      approveTime: now,
      approver: '系统（报备备案）',
      confirmUser: currentUser.name,
      confirmTime: now,
      confirmRemark: confirmRemark || undefined,
      approvalHistory: [...(editItem.approvalHistory || []), record],
    });
    closeConfirm();
  };

  // 驳回：dept_pending → returned（退回需求部门修改，可重新提交确认）
  const handleConfirmReject = () => {
    if (!editItem) return;
    if (!confirmRemark.trim()) {
      alert('请填写驳回意见，便于需求部门修改');
      return;
    }
    const now = nowStr();
    const record: ApprovalRecord = {
      approver: currentUser.name,
      approveTime: now,
      result: 'returned',
      comment: confirmRemark,
      nodeName: '综合管理部确认',
    };
    updateProcurementPlan(editItem.id, {
      status: 'returned',
      currentNodeName: undefined,
      confirmUser: currentUser.name,
      confirmTime: now,
      confirmRemark,
      approvalHistory: [...(editItem.approvalHistory || []), record],
    });
    closeConfirm();
  };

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
    { key: 'creator', title: '编制人' },
    { key: 'createTime', title: '编制时间', render: (row) => row.createTime?.split(' ')[0] || '-' },
    {
      key: 'totalBudget',
      title: '预算总额(元)',
      render: (row) => row.details.reduce((sum, d) => sum + d.budgetAmount, 0).toFixed(2),
    },
    {
      key: 'confirmInfo',
      title: '确认信息',
      render: (row) => row.confirmUser ? (
        <div className="text-xs">
          <div className="text-slate-600">{row.confirmUser}</div>
          <div className="text-slate-400">{row.confirmTime?.split(' ')[0]}</div>
        </div>
      ) : <span className="text-slate-300 text-xs">—</span>,
    },
    { key: 'remark', title: '备注', render: (row) => row.remark || '-' },
    {
      key: 'op',
      title: '操作',
      render: (row) => (
        <div className="flex items-center gap-3 flex-wrap">
          <TextButton onClick={() => openConfirm(row)}>
            {row.status === 'dept_pending' ? '确认填报' : '查看'}
          </TextButton>
        </div>
      ),
    },
  ];

  const totalBudget = details.reduce((sum, d) => sum + d.budgetAmount, 0);

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#303133]">招采计划确认管理</h2>
        <FeatureHelpButton content={PROCUREMENT_HELP.planConfirm} />
      </div>

      {/* 状态 Tab */}
      <div className="flex gap-2 mb-3 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-1.5 rounded-full text-sm transition-all duration-200 ${
              activeTab === t.key
                ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-md'
                : 'bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-600'
            }`}
          >
            {t.label}（{countOf(t.key)}）
          </button>
        ))}
      </div>

      <DataTable data={filteredData} columns={columns} />

      {/* 确认填报弹窗 */}
      <Modal
        open={!!editItem}
        title={isOpenEditable ? '招采计划确认填报' : '招采计划查看'}
        onClose={closeConfirm}
        footer={
          isOpenEditable ? (
            <>
              <DefaultButton onClick={closeConfirm}>取消</DefaultButton>
              <TextButton type="danger" onClick={handleConfirmReject}>驳回（退回需求部门）</TextButton>
              {editItem?.planMode === 'filing' ? (
                <PrimaryButton onClick={handleConfirmFiling}>备案确认</PrimaryButton>
              ) : (
                <PrimaryButton onClick={handleConfirmToApproval}>确认并送审批</PrimaryButton>
              )}
            </>
          ) : (
            <DefaultButton onClick={closeConfirm}>关闭</DefaultButton>
          )
        }
        width="95vw"
      >
        {editItem && (
          <div className="space-y-3">
            {/* 计划基本信息 */}
            <div className="grid grid-cols-6 gap-3 text-sm p-3 bg-slate-50 rounded">
              <div><span className="text-[#909399]">计划编号：</span>{editItem.planNo}</div>
              <div><span className="text-[#909399]">计划方式：</span>{editItem.planMode === 'filing' ? '报备制' : '审批制'}</div>
              <div><span className="text-[#909399]">计划类型：</span>{editItem.planMode === 'filing' ? '—' : (editItem.planType === 'monthly' ? '月度计划' : '年度计划')}</div>
              <div><span className="text-[#909399]">需求部门：</span>{editItem.department}</div>
              <div><span className="text-[#909399]">编制人：</span>{editItem.creator}</div>
              <div><span className="text-[#909399]">预算总额：</span>{(editItem.details || []).reduce((s, d) => s + d.budgetAmount, 0).toFixed(2)} 元</div>
            </div>

            {/* 确认意见 */}
            {isOpenEditable && (
              <div>
                <div className="mb-1 text-[#606266]">确认/驳回意见{editItem.planMode !== 'filing' && <span className="ml-1 text-xs text-slate-400">（驳回时必填）</span>}</div>
                <textarea
                  className="w-full h-16 px-2 py-1 border border-[#dcdfe6] rounded text-sm"
                  value={confirmRemark}
                  onChange={(e) => setConfirmRemark(e.target.value)}
                  placeholder="可填写确认意见；选择驳回时必填，将退回需求部门修改"
                />
              </div>
            )}

            {/* 已确认信息回显 */}
            {!isOpenEditable && editItem.confirmUser && (
              <div className="text-xs p-2 bg-blue-50 border border-blue-100 rounded text-blue-700">
                综合管理部确认人：{editItem.confirmUser}　确认时间：{editItem.confirmTime}
                {editItem.confirmRemark && <>　意见：{editItem.confirmRemark}</>}
              </div>
            )}

            {/* 分工说明 */}
            {isOpenEditable && (
              <div className="p-2 bg-[#dcfce7]/40 border border-[#dcfce7] rounded text-xs text-[#166534]">
                {isMonthlyPlan ? (
                  <>
                    <div className="mb-1">本页由综合管理部补填<span className="font-bold text-slate-600">白色列</span>（评标办法、专家组成、业主评委、供应商抽取库、是否委托招标代理）；绿色列由需求部门已填报，只读。</div>
                    <div>补填完成后：审批制计划点击「确认并送审批」；驳回请填写意见并点击「驳回」。</div>
                  </>
                ) : (
                  <>
                    <div className="mb-1">本页由综合管理部补填<span className="font-bold text-blue-700">准备阶段 + 采购阶段</span>（佐证资料、采购方式、计划采购时间、备注）；项目基本信息与前置阶段由需求部门已填报，只读。</div>
                    <div>补填完成后：审批制计划点击「确认并送审批」；驳回请填写意见并点击「驳回」。</div>
                  </>
                )}
              </div>
            )}

            {/* 明细表格 */}
            <div className="border border-[#dcdfe6] rounded max-h-96 overflow-auto">
              <table className="w-full" style={{ minWidth: isMonthlyPlan ? '3800px' : '2000px' }}>
                <thead className="sticky top-0 bg-[#f5f7fa]">
                  {isMonthlyPlan ? (
                    <>
                      <tr>
                        <th colSpan={17} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dcfce7] text-[#166534]">项目基本信息（🟩 需求部门已填报）</th>
                        <th colSpan={5} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#f1f5f9] text-slate-600">评标与专家（⬜ 综合管理部补填）</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dcfce7] text-[#166534]">委托单位（🟩 需求部门已填报）</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#f1f5f9] text-slate-600">供应商抽取与代理（⬜ 综合管理部补填）</th>
                        <th colSpan={4} className="px-2 py-1 text-xs text-center bg-[#dcfce7] text-[#166534]">采购情形及其他（🟩 需求部门已填报）</th>
                      </tr>
                      <tr>
                        <th className="px-2 py-2 text-xs text-left w-12 whitespace-nowrap bg-[#dcfce7]">序号</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">立项项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">项目实施单位</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">采购实施（牵头）单位</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">合同主体</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">计划名称</th>
                        <th className="px-2 py-2 text-xs text-left w-44 whitespace-nowrap bg-[#dcfce7]">项目类别</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]">投资预算（元）</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">资金来源</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]">是否建有资源库</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">计划启动时间</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">项目负责人</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#dcfce7]">是否框架协议采购</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#dcfce7]">框架协议阶段</th>
                        <th className="px-2 py-2 text-xs text-left w-64 whitespace-nowrap bg-[#dcfce7]">招采方式</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#dcfce7]">供应商征集方式</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-600">评标办法</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-600">专家组成</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#f1f5f9] text-slate-600">是否委托业主评委</th>
                        <th className="px-2 py-2 text-xs text-left w-24 whitespace-nowrap bg-[#f1f5f9] text-slate-600">业主评委</th>
                        <th className="px-2 py-2 text-xs text-left w-26 whitespace-nowrap bg-[#f1f5f9] text-slate-600">业主评委类别</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">直接委托单位</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">邀请供应商单位</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap bg-[#f1f5f9] text-slate-600">供应商抽取库</th>
                        <th className="px-2 py-2 text-xs text-left w-30 whitespace-nowrap bg-[#f1f5f9] text-slate-600">是否委托招标代理</th>
                        <th className="px-2 py-2 text-xs text-left w-44 whitespace-nowrap bg-[#dcfce7]">直接采购情形</th>
                        <th className="px-2 py-2 text-xs text-left w-52 whitespace-nowrap bg-[#dcfce7]">是否为承接经营项目后向下游的再次采购</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#dcfce7]">项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-32 whitespace-nowrap bg-[#dcfce7]">备注</th>
                      </tr>
                    </>
                  ) : (
                    <>
                      <tr>
                        <th colSpan={5} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6]">项目基本信息</th>
                        <th colSpan={3} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#fef3c7]">招标采购前置阶段</th>
                        <th colSpan={2} className="px-2 py-1 text-xs text-center border-r border-[#dcdfe6] bg-[#dbeafe]">招标采购准备阶段（综合管理部补填）</th>
                        <th colSpan={3} className="px-2 py-1 text-xs text-center bg-[#dbeafe]">招标采购阶段（综合管理部补填）</th>
                      </tr>
                      <tr>
                        <th className="px-2 py-2 text-xs text-left w-12 whitespace-nowrap">序号</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap">项目名称</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap">项目类别</th>
                        <th className="px-2 py-2 text-xs text-left w-40 whitespace-nowrap">项目概况</th>
                        <th className="px-2 py-2 text-xs text-left w-28 whitespace-nowrap">项目估（预）算（元）</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]">用户需求书编制计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]">预算编制审批计划完成时间</th>
                        <th className="px-2 py-2 text-xs text-left w-36 whitespace-nowrap bg-[#fef3c7]">合同前置审核计划完成时间</th>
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
                        // ===== 月度：绿列只读 / 白列（综合管理部）可编辑 =====
                        <tr key={detail.id} className="border-t border-[#ebeef5]">
                          <td className="px-2 py-1 text-xs whitespace-nowrap bg-[#dcfce7]/20">{detail.seq}</td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.initProjectName || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectImplementDept || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.procurementLeadDept || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.contractSubject || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.planName || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectNature || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.budgetAmount} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.fundingSource || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.hasResourcePool || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.plannedStartDate || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.plannedCompletionDate || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectManager || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.isFrameworkAgreement || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.frameworkStage || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.monthlyProcurementMethod || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.supplierCollectionMethod || ''} /></td>
                          {/* ===== 白色列：综合管理部补填 ===== */}
                          <td className="px-2 py-1 bg-slate-50">
                            <select
                              disabled={!isOpenEditable}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.bidEvaluationMethod || ''}
                              onChange={(e) => updateDetail(index, 'bidEvaluationMethod', e.target.value as BidEvaluationMethod | '')}
                            >
                              <option value="">请选择</option>
                              {BID_EVALUATION_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.expertComposition || ''} onChange={(e) => updateDetail(index, 'expertComposition', e.target.value)} placeholder="如 5 人（技术3/商务2）" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <select
                              disabled={!isOpenEditable}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.isOwnerMainJudge === undefined ? '' : (detail.isOwnerMainJudge ? '是' : '否')}
                              onChange={(e) => updateDetail(index, 'isOwnerMainJudge', e.target.value === '' ? undefined : e.target.value === '是')}
                            >
                              <option value="">请选择</option>
                              <option value="是">是</option>
                              <option value="否">否</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.ownerJudge || ''} onChange={(e) => updateDetail(index, 'ownerJudge', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.ownerCategory || ''} onChange={(e) => updateDetail(index, 'ownerCategory', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.directEntrustUnit || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.invitedSupplierUnits || ''} /></td>
                          <td className="px-2 py-1 bg-slate-50">
                            <input disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.supplierExtractPool || ''} onChange={(e) => updateDetail(index, 'supplierExtractPool', e.target.value)} placeholder="供应商抽取库名称" />
                          </td>
                          <td className="px-2 py-1 bg-slate-50">
                            <select
                              disabled={!isOpenEditable}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.isEntrustAgent === undefined ? '' : (detail.isEntrustAgent ? '是' : '否')}
                              onChange={(e) => updateDetail(index, 'isEntrustAgent', e.target.value === '' ? undefined : e.target.value === '是')}
                            >
                              <option value="">请选择</option>
                              <option value="是">是</option>
                              <option value="否">否</option>
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.directPurchaseScenario || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.isDownstreamPurchase || ''} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectName} /></td>
                          <td className="px-2 py-1 bg-[#dcfce7]/20"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.remark || ''} /></td>
                        </tr>
                      ))
                    : details.map((detail, index) => (
                        // ===== 年度：基本信息+前置阶段只读 / 准备+采购阶段（综合管理部）可编辑 =====
                        <tr key={detail.id} className="border-t border-[#ebeef5]">
                          <td className="px-2 py-1 text-xs whitespace-nowrap">{detail.seq}</td>
                          <td className="px-2 py-1"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectName} /></td>
                          <td className="px-2 py-1"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectNature || ''} /></td>
                          <td className="px-2 py-1"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.projectOverview} /></td>
                          <td className="px-2 py-1"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.budgetAmount} /></td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.userRequirementDocDate || ''} /></td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.budgetApprovalDate || ''} /></td>
                          <td className="px-2 py-1 bg-[#fef3c7]/30"><input disabled className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs bg-slate-100 text-slate-500" value={detail.contractReviewDate || ''} /></td>
                          {/* ===== 准备阶段：综合管理部补填 ===== */}
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            {isOpenEditable ? (
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="text-xs text-slate-500">📎 {(detail.approvalSupportDocs?.length || 0)}个</span>
                                <input
                                  ref={rowAttachmentRef}
                                  type="file"
                                  multiple
                                  className="hidden"
                                  onChange={(e) => handleUploadRowAttachment(index, e)}
                                />
                                <button type="button" className="text-xs text-indigo-600 hover:text-indigo-700 px-1" onClick={() => rowAttachmentRef.current?.click()}>上传</button>
                                {(detail.approvalSupportDocs?.length || 0) > 0 && (
                                  <button type="button" className="text-xs text-slate-500 hover:text-slate-700 px-1" onClick={() => { setAttachmentRowIndex(index); setAttachmentModalOpen(true); }}>管理</button>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">📎 {(detail.approvalSupportDocs?.length || 0)}个</span>
                            )}
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <select
                              disabled={!isOpenEditable}
                              className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400"
                              value={detail.procurementMethod || ''}
                              onChange={(e) => updateDetail(index, 'procurementMethod', e.target.value as ProcurementMethod | '')}
                            >
                              <option value="">请选择（非必填）</option>
                              {ANNUAL_PROCUREMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input type="date" disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.planProcurementStartDate || ''} onChange={(e) => updateDetail(index, 'planProcurementStartDate', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input type="date" disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.planProcurementEndDate || ''} onChange={(e) => updateDetail(index, 'planProcurementEndDate', e.target.value)} />
                          </td>
                          <td className="px-2 py-1 bg-[#dbeafe]/30">
                            <input disabled={!isOpenEditable} className="w-full h-6 px-1 border border-[#dcdfe6] rounded text-xs disabled:bg-slate-100 disabled:text-slate-400" value={detail.remark || ''} onChange={(e) => updateDetail(index, 'remark', e.target.value)} placeholder="备注" />
                          </td>
                        </tr>
                      ))}
                  {details.length === 0 && (
                    <tr>
                      <td colSpan={isMonthlyPlan ? 30 : 14} className="px-3 py-4 text-center text-[#909399] text-sm">暂无明细</td>
                    </tr>
                  )}
                </tbody>
                {details.length > 0 && (
                  <tfoot className="bg-[#f5f7fa]">
                    <tr>
                      <td colSpan={isMonthlyPlan ? 7 : 4} className="px-2 py-2 text-xs text-right font-bold">合计：</td>
                      <td className="px-2 py-2 text-xs font-bold">{totalBudget.toFixed(2)} 元</td>
                      <td colSpan={isMonthlyPlan ? 22 : 9}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* 佐证资料附件管理弹窗（年度准备阶段） */}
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
                      <button className="text-red-500 hover:text-red-600 text-xs" onClick={() => handleRemoveRowAttachment(attachmentRowIndex, a.id)}>删除</button>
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
