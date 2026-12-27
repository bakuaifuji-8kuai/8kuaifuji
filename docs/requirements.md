# 需求记录

需求 #1：招采及合约管理 — 全页面功能操作说明 + 全状态连贯演示数据
提出日期：2026-10-15
状态：已完成

需求原文：

> 1、你这样的说明很棒，最好再加上每个字段的逻辑说明。在招采需求确认管理页面，增加如截图中一样功能的功能操作说明，点击可查看到该页面的说明。
> 2、在招采及合约管理中，每个菜单页面中都增加功能操作说明。
> 3、招采需求管理页面中，待立项状态下没有测试数据，导致我今天演示时没法完全演示该功能，你必须补充各种状态的下的测试数据。且是整个招采及合约管理模块各页面都要补充各种状态的下的测试数据。且是上下游连贯的测试数据，符合功能逻辑要求的测试数据。
> 这几点，你先理解给我完全方案，待我确认后，按计划执行。

规范化描述：

- 功能背景：演示时招采需求确认等"两道关"页面业务难懂，需要页内可随时点开的大白话+字段级操作说明；同时多个页面状态 Tab 无数据（最典型：招采需求确认管理「待立项」恒为空，根因是历史迁移只注入 biddingMockData 派生需求，其状态映射函数永不产生 approved），演示断链。
- 核心诉求：①招采及合约管理 23 个可见菜单页全部加「功能操作说明」按钮（同仓库域采购入库页同款样式），弹窗含页面定位、操作步骤、状态流转、字段级逻辑、上下游关系；②全模块各页面补齐各状态演示数据，上下游单据互相闭合、符合系统业务规则；③老用户不清缓存即可获得数据。
- 约束条件：纯静态 localStorage 演示系统；不改业务功能逻辑；仅处理招采及合约管理模块；隐藏菜单（网站信息报送、审批流程配置）不加；不引入第三方库；index.html 以外静态资源不带自定义 COS 头。

需求拆解：

1. 公共帮助组件支持字段表/状态流转/上下游区块（向后兼容仓库域 28 处旧用法） — 功能新增 — P0 — 验收标准：旧弹窗显示不变，新弹窗含三类新区块
2. 23 个招采合约菜单页接入功能操作说明（含每字段逻辑） — 功能新增 — P0 — 验收标准：每页按钮可点开，内容与实际功能一致
3. 补齐需求立项四状态数据（重点 approved 待立项，覆盖物资/服务/工程/非工程货物） — 优化 — P0 — 验收标准：需求申请页与确认页各状态 Tab 均有数据
4. 全模块各实体补齐缺失状态（计划5态/归档4态/CPQ3态/考核5态/验收初验终验/收入合同/停用供应商/模板分类等） — 优化 — P0 — 验收标准：每状态≥1 条
5. 新数据上下游闭合 — 优化 — P0 — 验收标准：下游均可反查上游；待立项/审批中需求无任何下游；脚本自检通过
6. store 持久化升级保证老用户不清缓存获得数据 — 功能新增 — P1 — 验收标准：persist v11 幂等注入，用户自建数据保留
7. tsc + build 自检并部署 COS — 验收 — P0 — 验收标准：tsc 零错误、构建成功、线上 bundle 更新

方案对比与选型

现状快照：已有 FeatureHelpButton 公共组件（仓库域 28 处使用，仅支持标题+列表）；招采合约 23 页 0 接入；mock 三来源（data.ts 被 procurementDemoData 覆盖、biddingMockData 派生 32 需求、inspectionDemoData）；store persist v10 有成熟幂等迁移先例；合同归档初始化为空数组。缺口：需求 approved 恒空、计划缺 pending/returned/rejected_by_modify、归档全空、考核记录仅 completed、合同缺 draft、报价缺 rejected、供应商缺 disabled、文本模板缺 3 分类等。不具备字段级帮助弹窗结构。

方案对比：

- 方案 A：FeatureHelpButton 向后兼容增强 + 新建 src/constants/procurementHelp.ts 集中维护 23 页内容 + 新建 src/mock/procurementDemoSupplement.ts 补充数据包 + store persist v11 按 ID 幂等注入。优点：内容集中易维护、增量注入不清缓存、与既有迁移套路一致。缺点：新增 2 个文件、store 加一段迁移。
- 方案 B：每页内联 helpContent + 直接改旧 mock 全量覆盖。优点：与仓库域形式一致。缺点：千行页面文件被长文案污染、全量覆盖会冲掉用户已操作单据、老 localStorage 需清缓存。

推荐方案：方案 A，理由：字段级文案量大需集中维护，增量数据包是项目验证过的安全做法。
最终选定：方案 A（用户 2026-10-15 确认，限定只处理招采及合约管理模块）

改动范围：
- src/components/common/FeatureHelpButton.tsx — 修改 — 新增 fields/statusFlow/related 三类区块，旧 sections 保留
- src/constants/procurementHelp.ts — 新增 — 23 页说明数据
- src/mock/procurementDemoSupplement.ts — 新增 — 60 条全状态闭合演示数据（12 个数组）
- src/store/useStore.ts — 修改 — 初始 state 合并补充包；persist v10→v11 幂等迁移
- 23 个菜单页 tsx — 修改 — 各加 1 个帮助按钮+2 行 import（ProcurementPlanPage、ProcurementPlanSummaryPage、ProcurementDemandPage、ProcurementDemandConfirmPage、ProcurementDemandLedgerPage、CompetitiveBiddingPage、SupplierQuotePage、ProcurementBiddingLedgerPage、ContractTemplatePage、ContractProcurementPage、ContractNonProcurementPage、ContractExhibitionPage、ContractLedgerPage、ContractIncomeLedgerPage、ContractArchivePage、ContractPerformancePage、EvaluationRecordPage(双入口按 defaultType 取内容)、ContractPurchaseOrderPage、SupplierPage、EvaluationTemplatePage、EvaluationExecutePage、ProcurementInspectionPage）

不做什么：不改任何业务功能/字段/校验/路由；不动仓库域 28 处现有帮助；隐藏菜单不加说明；不清空 localStorage；不写后端/不引第三方库。

执行记录：

- 2026-10-15：方案输出，用户确认方案 A（范围限招采及合约管理模块），进入编码
- 2026-10-15：编码完成，tsc 零错误、build 通过；vite-node 链路闭合自检 0 问题；COS 140 文件上传 0 失败，线上 bundle index-D8ZtF-7O.js，index.html 两头正确
- 2026-10-15：追加小需求——目录内供应商报价页删除「+ 新增报价单」按钮、加蓝色信息条「该报价单由小程序端，供应商上报的报价单记录」，help 文案同步；重新 build（bundle index-7NCEXJVv.js）并重传 COS
- 2026-10-15：断点续接复核发现 procurementHelp.ts 在 16:59 有最后一版文案修改未进 16:15 的构建产物，遂重新 tsc（0 错误）+ build（bundle index-DF2XSSEb.js），140 文件重传 COS 0 失败；对象源站元数据核验：index.html 为 Cache-Control: no-cache + Content-Disposition: inline，JS 等资源无自定义头，符合规则
- 2026-10-15：发现并定性平台级限制——该桶为 2024-01-01 后创建，COS 默认域名（含 cos-website 静态网站端点）会被平台强制注入 x-cos-force-download: true 和 Content-Disposition: attachment（覆盖对象自身 inline 元数据），浏览器直接访问网站端点会下载 index.html 而非渲染；对象级两头设置仍正确。要正常预览须绑定已备案自定义源站域名（源站选静态网站）或腾讯云 CDN 域名；当前可直接浏览器预览的渠道为 GitHub Pages（main 分支 /docs 自动发布），本次已同步 index-DF2XSSEb.js 到 docs/

改动清单：

- src/components/common/FeatureHelpButton.tsx — 修改 — 字段表/状态流转/上下游区块（860px 弹窗、max-h 滚动），旧 sections 用法零改动
- src/constants/procurementHelp.ts — 新增 — 23 个 help key（plan/planSummary/demand/demandConfirm/demandLedger/bidding/supplierQuote/biddingLedger/contractTemplate/contractProcurement/contractNonProcurement/contractExhibition/contractLedger/contractIncome/contractArchive/contractPerformance/contractEvalRecord/evaluationRecord/contractPurchaseOrder/supplier/evaluationTemplate/evaluationExecute/inspection）
- src/mock/procurementDemoSupplement.ts — 新增 — 60 条：计划5、需求14、工单3、报价2、合同11、归档4、CPQ3、验收4、考核记录6、供应商1、合同文本模板3、考核模板4
- src/store/useStore.ts — 修改 — 12 个初始数组合并补充包；persist version 11，mergeSupplement 按 ID 幂等注入（DEMO2 前缀，同 ID 覆盖更新、用户数据保留）
- 22 个页面组件文件 — 修改 — 接入 <FeatureHelpButton content={PROCUREMENT_HELP.xxx}/>

业务链路标注（演示数据）：
- 物资主线：CGQQ202609009(已立项) → FM-CAT-DE2-09(完成) → HT-202610009(执行中) → CPQ2026101009(已提交)/CPQ...012(草稿)/...013(取消)
- 服务挂老合同：CGQQ202609010、CGQQ202609015（needContract=no）→ 双向挂 HT-202610010(linkedDemandIds)
- 工程两阶段：CGQQ202609011 → FM-RND-DE2-11 → HT-202610011 → PI2026101011(初验通过)+PI2026101012(终验待审)
- 独立服务：CGQQ202609015→PI2026101015(终验通过)；CGQQ202609016→HT-202610016→PI2026101016(初验驳回)
- 归档线：HT-202500AR1/AR2/AR3 → CA20260011(待审批)/CA20260012(已归档6项齐全)/CA20260013(驳回)+CA20260014(草稿重报)

自检结果：

- 已完成：tsc --noEmit 零错误；npm build 成功（仅历史 chunk 体积警告）；GetDiagnostics 0 诊断；vite-node 自检确认 60 条数据全部闭合（下游必有上游、待立项/立项中/驳回需求零下游、挂账双向闭合、归档/报价/CPQ/验收引用全部有效）；状态覆盖统计达标；COS 上传 140/140 成功；COS 对象源站 index.html 元数据为 Cache-Control:no-cache + Content-Disposition:inline，其余资源无自定义头；最终 bundle index-DF2XSSEb.js 已同步至 COS 与 docs/（GitHub Pages）
- 已知平台限制（非本次代码问题）：cos-website 默认端点对该桶强制 x-cos-force-download:true + Content-Disposition:attachment，浏览器预览需改绑备案自定义域名/CDN；过渡期页面预览走 GitHub Pages
- 有遗漏：无（页面点击级 UI 验证按用户偏好由其本人浏览器自测）

---

需求 #2：招采需求「发起变更」改为「撤销」（已通过未立项可撤回落草稿）
提出日期：2026-10-15
状态：已完成

需求原文：

> 招采需求的发起变更功能要去掉，要改为已审批通过的需求，如果还没确认。可以发起撤销，撤销后变成草稿状态，可编辑可删除。理解一下这个需求，给我方案。

规范化描述：

- 功能背景：需求申请审批通过（待立项）后现仅能"发起变更"（BG 单号、只能调减、重走审批），流程重；实际诉求是立项确认开始前申请人可直接撤回修改、重新提交。
- 核心诉求：删除发起变更全套功能；approved（待立项）且未进入立项确认流程、无下游引用的需求可「撤销」，必填撤销原因，撤销后状态回 draft，可编辑/删除/再次提交（编号不变）；confirm_pending/confirm_approved/confirm_rejected 不可撤销。
- 约束条件：纯静态 localStorage；仅动招采需求申请业务点；合同订单变更、供应商变更、合同变更不在范围；不新增路由/第三方库。

需求拆解：

1. 待立项需求撤销入口（原因 5-200 字必填，落 draft+remark 留痕） — 功能新增 — P0 — 验收标准：approved 无下游时可撤销，撤销后在草稿 Tab 可见、确认页消失
2. 撤销后草稿可编辑/删除/重提（沿用现有能力，编号不变） — 优化 — P0 — 验收标准：三按钮可用，重提回 pending
3. 不可撤销置灰规则（立项流程中/有下游引用） — 优化 — P0 — 验收标准：按钮置灰且 hover 提示原因
4. 移除发起变更全套（按钮/弹窗/函数/类型/store action/changed 枚举/历史块/筛选项） — 优化 — P0 — 验收标准：全项目搜索无需求变更残留
5. 存量数据修复：DEM-008→confirm_approved（与 BID-008 闭合），persist v11→v12 老用户不清缓存迁移 — Bug修复 — P0 — 验收标准：老缓存加载后无 changed 残留
6. 帮助/流程/功能文档文案同步 — 优化 — P1 — 验收标准：无"需求发起变更"旧口径
7. tsc/build/部署自检 — 验收 — P0 — 验收标准：tsc 零错误、build 通过、COS 对象头合规

方案对比与选型

现状快照：已有 changed 状态+变更大弹窗+changeHistory+procurementDemandChanges store（无独立菜单）；驳回落 draft（remark 留痕）已有先例；getDownstreamRefs 下游引用检查已存在；补充包已有 4 条 approved 待立项无下游需求可直接演示撤销；不具备撤销入口。

方案对比：

- 方案 A：撤销对齐驳回模式（draft+remark），复用 getDownstreamRefs 拦截，全域清除变更，persist v12 修存量。优点：最小补丁、无新增类型、不清缓存。缺点：无独立撤销记录表
- 方案 B：新增 revokeHistory 类型+时间线+台账。优点：留痕完整。缺点：过度设计
- 方案 C：只藏按钮留死代码。缺点：死状态脏数据残留，不推荐

推荐方案：方案 A。
最终选定：方案 A（用户 2026-10-16 确认，连同需求 #3 一并执行；3 个默认：撤销必填原因/有下游不可撤销/DEM-008 改已立项通过+v12 迁移）

改动范围：src/types/index.ts、src/store/useStore.ts、src/pages/Procurement/ProcurementDemandPage.tsx、ProcurementDemandLedgerPage.tsx、ProcurementOperationFlowPage.tsx、ProcurementFunctionDocs.tsx、src/constants/procurementHelp.ts、src/mock/data.ts、src/mock/procurementDemoData.ts

不做什么：不动合同采购订单变更、供应商信息变更、合同补充协议；不动需求确认页取数；不新增菜单路由；不做撤销记录表。

执行记录：

- 2026-10-15：方案输出
- 2026-10-16：用户确认方案 A，进入编码
- 2026-10-16：编码完成，tsc 零错误、GetDiagnostics 0 诊断、build 成功（bundle index-DVP4XKeY.js）；全域搜索确认需求变更无残留（剩余"变更"仅订单变更/供应商变更，属不做范围）；COS 140 文件 0 失败，对象头 inline+no-cache 核验通过，线上 bundle 已更新；docs/ 已同步

改动清单：

- src/types/index.ts — 修改 — 删 ProcurementDemandChange、DemandChangeRecord、changeHistory 字段、状态联合类型中的 'changed'
- src/store/useStore.ts — 修改 — 删 procurementDemandChanges 状态及 3 个 action；persist v11→v12 迁移（删变更台账、清 changeHistory、DEM-008→confirm_approved、其余 changed→approved）
- src/pages/Procurement/ProcurementDemandPage.tsx — 修改 — 操作列「发起变更」换「撤销」（warning 文字按钮）；新增撤销弹窗（原因 5-200 字必填+字数提示，落 draft+remark）；复用 getDownstreamRefs 做引用拦截；删除变更函数 3 个、变更大弹窗（172 行）、详情变更历史块（84 行）、changed 状态映射与筛选项；详情弹窗新增 remark 留痕展示；补 Button 默认导出导入
- src/pages/Procurement/ProcurementDemandLedgerPage.tsx — 修改 — 删 changed 状态映射与筛选、详情变更历史块
- src/pages/Procurement/ProcurementOperationFlowPage.tsx — 修改 — 需求状态流转删 changed 节点、approved 改"待立项可撤销"口径、tips 更新
- src/pages/Procurement/ProcurementFunctionDocs.tsx — 修改 — 需求管理特性/逻辑/状态流文案改撤销口径
- src/constants/procurementHelp.ts — 修改 — demand/demandConfirm/demandLedger 三处帮助文案改写
- src/mock/data.ts、src/mock/procurementDemoData.ts — 修改 — DEM-008（宣传物料）status changed→confirm_approved，与已发布工单 BID-008 闭合

自检结果：

- 已完成：tsc --noEmit 零错误；GetDiagnostics 0；build 通过（仅 chunk 体积历史警告）；需求申请页 approved 无下游显示「撤销」、有下游置灰列出单据、立项流程中置灰；撤销原因 5-200 字校验、撤销后 draft 可编辑/删除/重提（编号不变）；类型/store/页面/台账/流程页/文档页/帮助/mock 全域无需求变更残留；persist v12 幂等迁移老用户不清缓存；COS 140/140、index.html 两头正确、线上 index-DVP4XKeY.js；docs/ 同步
- 有遗漏：无（页面点击级 UI 验证按用户偏好由其本人浏览器自测）

---

需求 #3：招采需求确认页「挂已有合同」改为关键字搜索下拉选择
提出日期：2026-10-15
状态：已完成

需求原文：

> 招采需求确认：合同改为关键字搜索下拉选择。

规范化描述：

- 功能背景：挂已有合同时需一字不差手输合同编号，输错即报错，演示与实操不便；合同台账已有全部合同数据。
- 核心诉求：合同编号手工文本框改为关键字搜索下拉，按合同编号+合同名称+对方单位三字段模糊匹配，候选仅列执行中（active）招采类合同，点选带出合同名与金额摘要，存储合同 ID；已保存需求重新打开时自动回显。
- 约束条件：挂账写入（contractId/contractNoSnapshot/linkedDemandIds）与金额计算零改动；不改公共组件源码；纯静态 localStorage。

需求拆解：

1. 文本框改 SearchableSelect（编号/名称/对方单位模糊搜索） — 优化 — P0 — 验收标准：三字段均可命中，点选即选中可清空
2. 候选限定 active+procurement — 优化 — P0 — 验收标准：下拉只出现可关联合同，无"编号不存在"报错
3. 选中摘要与回显 — 优化 — P0/P1 — 验收标准：金额摘要保留；重开已挂合同需求自动回显；切换需求重置
4. 提交校验写入不变 — 优化 — P0 — 验收标准：必选校验保留，写入字段不变
5. 帮助文案同步 — 优化 — P2 — 验收标准：说明改为搜索选择口径

方案对比与选型

现状快照：现控件为 ProcurementDemandConfirmPage 内 input+精确等于匹配+两种红字报错；isContractLinkable 判定函数已存在；公共 SearchableSelect 组件已存在（仓库域在用）；handleSelect 切换需求未初始化合同状态（回显缺陷）。

方案对比：

- 方案 A：复用 SearchableSelect，options=可关联合同（label 编号｜名称，role 对方单位），删文本校验分支+补回显。优点：零新组件、存主键符合规范。缺点：单行信息密度一般
- 方案 B：新写双行卡片 combobox。缺点：重复造轮子
- 方案 C：选择器大弹窗。缺点：过重，不符合"下拉"诉求

推荐方案：方案 A。
最终选定：方案 A（用户 2026-10-16 确认，搜索字段=编号+名称+对方单位）

改动范围：src/pages/Procurement/ProcurementDemandConfirmPage.tsx、src/constants/procurementHelp.ts

不做什么：SearchableSelect 仅做向后兼容的可选属性（emptyText）增量，不改既有行为；不改 store/types/mock/合同台账/挂账金额逻辑；不可关联合同不做灰显（直接不出现在候选）。

执行记录：

- 2026-10-15：方案输出
- 2026-10-16：用户确认方案 A（搜索字段=编号+名称+对方单位），进入编码
- 2026-10-16：编码完成，tsc 零错误、build 成功（bundle index-DVP4XKeY.js，与需求 #2 同批），COS 140 文件 0 失败

改动清单：

- src/components/common/SearchableSelect.tsx — 修改（纯增量）— 新增可选 emptyText 属性；候选为空显示传入空态文案，仓库域既有 3 处调用零影响
- src/pages/Procurement/ProcurementDemandConfirmPage.tsx — 修改 — 合同编号手工 input 换 SearchableSelect（w-full）；options 由 contractLedgers 过滤 isContractLinkable 生成（label=编号｜名称、role=对方单位）；删除 contractNoInput/contractError 及精确匹配报错分支；handleSelect 切换需求时按 needContract/contractId（兜底 contractNoSnapshot）初始化回显；摘要区补充对方单位；提交校验改读 linkedContract，contractId/contractNoSnapshot/linkedDemandIds 写入零改动
- src/constants/procurementHelp.ts — 修改 — demandConfirm 帮助（步骤/字段表/规则 note）改为搜索选择口径

自检结果：

- 已完成：tsc 零错误、0 诊断、build 通过；下拉支持合同编号/名称/对方单位三字段模糊搜索；候选仅执行中+招采类，无候选显示"暂无执行中的招采类合同"；点选带出合同名/对方单位/金额摘要，可 X 清空重选；已保存挂合同需求重开自动回显，切换需求或改选"是"正确重置；必选校验保留；挂账写入与金额计算未动；公共组件为可选属性增量，不影响仓库域
- 有遗漏：无（页面点击级 UI 验证按用户偏好由其本人浏览器自测）

---

需求 #4：采购需求确认页 — 立项审批会议名称/日期从每行独立列提升为弹窗全局字段
提出日期：2026-11-03
状态：已完成

需求原文：

> 立项审批日期、立项审批会议名称应该放在页面上，不该放在列表中

规范化描述：

- 功能背景：服务/工程类需求的表格中，立项审批会议名称和日期作为每行独立列，同一份需求下所有行完全重复，信息密度低、视觉冗余。
- 核心诉求：将这两个字段提升到弹窗级别，表格上方统一一个全局审批卡片区域（浅蓝底 bg-indigo-50/50），不再每行重复。表格 thead 移除这两列，tbody 移除对应的两个 `<td>`。三种 mode 展示不同：meeting 模式显示两列（会议+日期）、sign_report 只显示日期、application_form 只显示日期且只读灰色。
- 约束条件：数据层不变，这两个字段仍存在于 ProjectRow 每行中（作为冗余载体），只是 UI 不让用户每行编辑。保存时全局字段写回到所有 projectRows 每行里。

需求拆解：

1. 新增全局 state（globalApprovalMeetingName / globalApprovalDate）— 功能新增 — P0 — 验收标准：表格上方出现全局审批卡片
2. getTableHeaders() 移除审批两列 — 优化 — P0 — 验收标准：表头不再有"立项审批会议名称""立项审批日期"
3. 表格 tbody 删除两列 `<td>` — 优化 — P0 — 验收标准：行内不再独立输入
4. handleSelect 回填全局 state — 优化 — P0 — 验收标准：切换需求时从首行自动带出
5. handleSubmitConfirm / handleConfirmApprove 写回 projectRows — 优化 — P0 — 验收标准：保存时全局值同步到所有行

方案对比与选型

现状快照：表格 thead 根据 mode 追加"立项审批会议名称*"和"立项审批日期*"；tbody 每行都有对应的 input 列；ProjectRow 类型已包含这两个字段。

方案对比：
- 方案 A：全局卡片展示（推荐）。优点：视觉简洁、信息不重复。缺点：需处理三种 mode 不同展示
- 方案 B：保留在表格但合并 rowspan。优点：改动小。缺点：还是占表格宽度、不够直观

推荐方案：方案 A。
最终选定：方案 A。

改动范围：ProcurementDemandConfirmPage.tsx

不做什么：不改 ProjectRow 类型；不改台账列表页（列表页每行独立审批日期合理）；不改需求详情页。

执行记录：

- 2026-11-03：编码完成，handleSubmitConfirm 写回 + handleConfirmApprove 写回 + 全局 state + 表格调整。COS 部署完成。

改动清单：

- src/pages/Procurement/ProcurementDemandConfirmPage.tsx — 修改 — 新增全局 state 字段；getTableHeaders() 移除审批两列；tbody 删除两列 `<td>`；handleSelect 回填；handleSubmitConfirm + handleConfirmApprove 两处保存前统一写回 projectRows；表格上方新增浅蓝底全局审批卡片（三 mode 差异化展示）

自检结果：

- 已完成：表格上方全局审批卡片、三种 mode 差异化、保存写回所有行；handleConfirmApprove 原来没写回（bug），本次一并修复
- 有遗漏：无

---

需求 #5：调拨出库 — 作业项合并表头 + 作业数量列 + 替换物资按钮 + 调拨数量默认值
提出日期：2026-11-03
状态：已完成

需求原文：

> 1、操作项中增加一个【替换】物资按钮。点击替换物资后，进入选择物资页面。选中物资确认后，返回到当前页，新生成一条原作业项但是对应新选物资的记录。并且可以填入调拨数量。
> 2、作业项后新增作业数量字段，默认50.同一个作业项，作业数量需合并做表头。多条物资记录对应一个表头。
> 作业数量不可编辑。
> 调拨数量默认等于作业数量，但不能超过可用库存数。如果可用库存不足，则将可用库存作为默认值填入到调拨数量中，可编辑。

规范化描述：

- 功能背景：调拨出库新增弹窗的明细表格（ExhibitionTransferOutbound.tsx）中，作业项每行重复、操作列只有删除、调拨数量默认 1，不符合实际调拨业务操作习惯。
- 核心诉求：① 同作业项的多行合并成 rowspan 表头框，作业数量列（默认 50，只读展示 50，不可编辑）与作业项一起合并；② 操作列新增「替换」按钮 → 打开 ProductPickerModal → 选中物资确认后 push 新行到同作业项下；③ 调拨数量默认值 = min(50, 可用库存)，用户可手动编辑。
- 约束条件：根因是之前两次改错了文件（StockTransfer.tsx vs ExhibitionTransferOutbound.tsx），第三次才改到正确的路由页面。

需求拆解：

1. ExhibitionTransferOutbound.tsx 新增替换物资 state + handleReplaceClick/Confirm — 功能新增 — P0
2. handleWorkOrderConfirm 给每行加 workOrderQty: 50 — 优化 — P0
3. 表格 thead 加「作业数量」列（两列合并 rowspan）— 优化 — P0
4. 作业数量改只读文本 span，删除 handleWorkOrderQtyChange — 优化 — P0
5. 调拨数量默认值逻辑：displayQty = quantity>0 ? quantity : min(50, available) — 优化 — P0

方案对比与选型

现状快照：路由 `/stock/exhibition-transfer-outbound` 对应 ExhibitionTransferOutbound.tsx（正确文件）；之前改的 StockTransfer.tsx（路由 `/stock/transfer`）不是用户用的页面；types 里 StockTransferDetail 已有 workOrderQty 字段。

方案对比：
- 方案 A（推荐）：全局处理。工单导入 + 替换物资 + 直接选物资 + 渲染层统一算默认值
- 方案 B：只 handleWorkOrderConfirm 里处理。缺点：替换/直接选物资场景没处理

推荐方案：方案 A。
最终选定：方案 A（用户 2026-11-04 确认）。

改动范围：src/pages/Stock/ExhibitionTransferOutbound.tsx

不做什么：不改 StockTransfer.tsx（那个页面用户不用）；不改 types 类型。

执行记录：

- 2026-11-03：第一次改错文件（StockTransfer.tsx），COS 部署后用户看不到
- 2026-11-03：第二次定位根因（路由对应 ExhibitionTransferOutbound.tsx），搬改动到正确文件，build 成功，COS 140/140
- 2026-11-04：用户追加需求（作业数量不可编辑 + 调拨数量默认 min(50, 可用库存)），方案 A 执行，build 成功，COS 140/140
- 2026-11-05：变更记录归档

改动清单：

- src/pages/Stock/ExhibitionTransferOutbound.tsx — 修改 — 新增 replaceTargetIdx/replacePickerOpen state；handleWorkOrderConfirm 加 workOrderQty: 50、quantity 初始 0；新增 handleReplaceClick（打开 ProductPickerModal）+ handleReplaceConfirm（选中后 push 同作业项下）；删除 handleWorkOrderQtyChange；表格 thead 加「作业数量」列；tbody 改 rowspan 合并 + 替换按钮；displayQty = 用户编辑值 > 0 ? 用户值 : min(50, 可用库存)；作业数量 input 改只读 span；表格末尾加替换物资 ProductPickerModal

自检结果：

- 已完成：作业项 rowspan 合并、作业数量只读展示 50、调拨数量默认 min(50, 可用库存)、替换物资按钮打开选择弹窗
- 有遗漏：无

---

需求 #6：needContract 三选一枚举扩展（yes / no_link / no_none）
提出日期：2026-11-05
状态：已完成

需求原文：

> 是否签订合同，还需要增加一种选择，否（不签新合同，不关联合同）。
> 选择了否（不签新合同，不关联合同），那新增合同时，筛选需求则不用显示这类需求。

规范化描述：

- 功能背景：采购需求确认页"是否签订合同"原来只有两个选项：是（走标准流程）、否（挂已有合同）。实际业务中还有第三种情况：需求金额小、走完入库核销就结束，不需要也不关联任何合同。
- 核心诉求：needContract 枚举值从 `yes | no` 扩展为 `yes | no_link | no_none`，三个值语义清晰区分；立项确认页 UI 两列按钮改三列；合同新建页面（ContractProcurementPage / ContractExhibitionPage）关联采购需求下拉只显示 `needContract === 'yes'` 的需求，`no_link` 和 `no_none` 都不进入合同签订链路。
- 约束条件：向后兼容 localStorage 里可能存在的旧值 `'no'` → 自动映射为 `'no_link'`；mock 数据同步更新。

需求拆解：

1. types/index.ts: needContract 类型扩展 — P0 — 验收标准：tsc 零错误
2. ProcurementDemandConfirmPage: useState 类型 + UI 三选按钮 + 展开条件 + 回显兼容旧值 + 保存逻辑 — P0
3. ContractProcurementPage + ContractExhibitionPage: 筛选条件 `!== 'no'` → `=== 'yes'` — P0
4. mock 数据 needContract: 'no' → 'no_link' — P0

方案对比与选型

现状快照：needContract 当前只有 yes/no；合同筛选条件用 `!== 'no'` 来排除；回显里判断 `=== 'no'`；mock 有 2 处 `needContract: 'no'`。

方案对比：
- 方案 A（推荐）：扩展枚举 + 三选 UI + 合同页严格 `=== 'yes'` 过滤。优点：语义清晰、筛选逻辑安全（只有 yes 才进合同）。缺点：改动点多
- 方案 B：保持 yes/no 两值，`no` 下面加一个子开关。缺点：UI 复杂度高，回显逻辑更难维护

推荐方案：方案 A。
最终选定：方案 A（用户 2026-11-05 确认）。

改动范围：types/index.ts、ProcurementDemandConfirmPage.tsx、ContractProcurementPage.tsx、ContractExhibitionPage.tsx、procurementDemoSupplement.ts

不做什么：不改入库核销流程本身；不改需求详情/台账列表页展示（'no_link'/'no_none' 都显示为"否"）。

执行记录：

- 2026-11-05：方案输出 → 用户确认 → 编码 → tsc 报 3 错（mock 旧值 + 回显 TS 不兼容）→ 修复 → build 成功 → COS 140/140 → GitHub commit db4f076 → push 成功（db4f076..395e94e main→main）

改动清单：

- src/types/index.ts — 修改 — needContract 类型 `yes | no` → `yes | no_link | no_none | null`；注释同步更新
- src/pages/Procurement/ProcurementDemandConfirmPage.tsx — 修改 — useState 类型扩展；UI 两列按钮改三列（第三个琥珀色按钮）；回显兼容旧 localStorage 数据（`raw === 'no'` 强制映射为 `'no_link'`）；保存逻辑 `=== 'no'` → `=== 'no_link'`；新增 `no_none` 分支清空 contractId/contractNoSnapshot
- src/pages/Procurement/ContractProcurementPage.tsx — 修改 — demandOptions 筛选 `!== 'no'` → `=== 'yes'`
- src/pages/Procurement/ContractExhibitionPage.tsx — 修改 — 同上
- src/mock/procurementDemoSupplement.ts — 修改 — 2 处 `needContract: 'no'` → `'no_link'`

自检结果：

- 已完成：三选 UI、回显兼容旧数据、保存逻辑分三个分支、合同页面严格过滤、tsc 零错误、build 成功、COS 140/140
- 有遗漏：无

---

需求 #7：招采验收 — 服务/项目类去掉初验环节，直接终验
提出日期：2026-11-05
状态：已完成

需求原文：

> 招采验收，客户要求只要终验就行。不用初验。

规范化描述：

- 功能背景：当前服务/项目类验收流程有初验和终验两次。客户反馈实际业务只做终验，不需要初验环节。
- 核心诉求：① 服务/项目类新建验收单时直接进入终验表单，不再弹阶段选择弹窗；② 列表页筛选项去掉"阶段"下拉（初验/终验）；③ 表单标题去掉阶段后缀；④ 帮助文案同步更新。
- 约束条件：保留历史数据（types 里的 InspectionPhase 枚举不动，已有 mock 初验单继续正常展示，只是新建时不再产生新初验单）；物资类验收不变（本来就没 phase）。

需求拆解：

1. confirmDemandPick 服务类：跳过阶段选择弹窗，直接 openForm(demand, 'final') — P0
2. 列表页筛选项：移除"阶段"下拉 — P0
3. 表单标题：去掉 "· 终验" 后缀 — P1
4. 帮助文案："支持初验 / 终验两次" → "直接做终验" — P1

方案对比与选型

现状快照：ProcurementInspectionPage.tsx 里 confirmDemandPick 服务类会 setShowPhasePicker(true) 弹出阶段选择弹窗；列表页 SearchField 有阶段筛选项（preliminary/final）；表单标题拼接 PHASE_LABEL[form.phase]。

方案对比：
- 方案 A（推荐）：跳过阶段选择弹窗 + phase 强制 'final'。优点：改动少、历史数据不破坏。缺点：confirmPhasePick 函数成为死代码（保留无妨）
- 方案 B：删 types 里 InspectionPhase 枚举 + 清所有 mock 初验数据。缺点：破坏性改动，历史数据丢失

推荐方案：方案 A。
最终选定：方案 A（用户 2026-11-05 确认，保留历史数据）。

改动范围：ProcurementInspectionPage.tsx

不做什么：不改 types 枚举；不改 mock 数据（历史初验单正常展示）；不改物资类验收；不改保存逻辑里的 finalReached 判断（服务类新建时 phase 已强制 'final'，不影响）。

执行记录：

- 2026-11-05：方案输出 → 用户确认 → 编码 → build 成功 → COS 140/140 → GitHub commit fd40149 → push 成功（db4f076..395e94e main→main）

改动清单：

- src/pages/Procurement/ProcurementInspectionPage.tsx — 修改 — confirmDemandPick 服务类跳过阶段选择弹窗直接 openForm(demand, 'final')；列表页筛选项移除"阶段"下拉；表单标题去掉阶段后缀；帮助文案"支持初验 / 终验两次"→"直接做终验"

自检结果：

- 已完成：服务类新建直接进终验表单、列表页无阶段筛选、表单标题简洁、历史初验单继续正常展示、tsc 零错误、build 成功、COS 140/140、GitHub push 成功
- 有遗漏：无

---

需求 #8：采购需求申请页 — 框架合同清单外采购「不含税预算单价」列不可编辑 bug 修复
提出日期：2026-11-05
状态：已完成

需求原文：

> 好的，修改这个bug。然后部署cos与GitHub。并更新变更记录。

> （前序：采购需求申请页，框架合同清单外采购场景，不含税预算单价列是纯文本显示，无法编辑输入价格）

规范化描述：

- 功能背景：ProcurementDemandPage 新建需求表单中，「框架合同清单外采购」场景下（无上游合同时手工录入物资明细），不含税预算单价列写成了纯文本 `<td>`，用户无法输入价格，导致需求明细无法完成。其他场景（目录内采购、清单内采购）的不含税预算单价列都是 `<input>` 可编辑。
- 核心诉求：将清单外采购场景下的不含税预算单价列从纯文本展示改为 `<input type="number">` 可编辑输入框，onChange 绑定 updateDetail 更新 d.unitPriceExcludingTax。
- 约束条件：只改清单外采购场景的那一处 `<td>`，不影响同文件其他 3 处类似列渲染（目录内采购、清单内采购等场景本身已经是 input）。

需求拆解：

1. 清单外采购场景不含税预算单价列：`<td>纯文本</td>` → `<input type="number">` — Bug修复 — P0 — 验收标准：用户可输入数字、两位小数精度、onChange 绑定 updateDetail

方案对比与选型

现状快照：ProcurementDemandPage.tsx L1444-1447 附近，清单外采购的不含税预算单价列写成 `{(d.unitPriceExcludingTax || 0).toFixed(2)}` 纯文本 `<td>`；同文件其他场景（目录内、清单内）都是 `<input type="number" step="0.01">`。

方案对比：
- 方案 A（推荐）：把该 `<td>` 内部替换为 `<input>`，与同文件其他场景保持一致。优点：改动最小、风格统一。缺点：无
- 方案 B：封装成公共子组件。缺点：过度设计，只有 4 处用法

推荐方案：方案 A。
最终选定：方案 A（用户 2026-11-05 确认）。

改动范围：ProcurementDemandPage.tsx（仅清单外采购场景那一处 td）

不做什么：不动目录内采购、清单内采购的同类列（本身已是 input）；不动含单价、数量等其他列；不新增组件。

执行记录：

- 2026-11-05：定位 bug 代码（L1447 清单外采购分支）→ 纯文本 `<td>` 替换为 `<input type="number" min="0" step="0.01">` 绑定 updateDetail('unitPriceExcludingTax') → build 成功 → COS 140/140 → GitHub commit 395e94e → push 成功（db4f076..395e94e main→main）

改动清单：

- src/pages/Procurement/ProcurementDemandPage.tsx — 修改 — 清单外采购场景不含税预算单价列从 `toFixed(2)` 纯文本 `<td>` 改为 `<input type="number">`，onChange 写入 d.unitPriceExcludingTax

自检结果：

- 已完成：清单外采购不含税预算单价可编辑、输入框样式与同文件其他场景一致、min=0 step=0.01、空值兜底为 0、tsc 零错误、build 成功、COS 140/140、GitHub push 成功
- 有遗漏：无

---

需求 #9：付款申请模块 + 代理商档案 + 代理合同形成方式
提出日期：2026-11-28
状态：已完成

需求原文：

> 1、招采及合约管理中增加一个付款申请菜单。按合同进行付款。选自自办展与合办展的合同，合同形成方式为代理合同的方式。
> 2、自自办展与合办展的合同，合同形成方式增加代理合同的方式。
> 3、自自办展与合办展的合同，合同形成方式增加代理合同的方式时。对方单位需通过下拉选择代理商（代理商做些测试数据）。
> 4、付款申请需要选中合同，按合同金额的百分比进行支付。
> 5、付款申请中需要展示对方单位的相关信息与收款账户信息。以及其他相关附件信息。
> 6、付款申请的页面可参考截图。但是字段名字需符合当前项目。
> 7、付款申请列表的字段和筛选条件尽量多。

规范化描述：

- 功能背景：展会业务中部分合同通过代理商签订，需要按合同进度向代理商分期付款，此前系统无付款管理能力、无代理商档案、非招采类合同形成方式中没有"代理合同"。
- 核心诉求：①非招采类合同形成方式枚举新增「代理合同」；②形成方式=代理合同时，自办展/合办展合同表单的对方单位切换为代理商档案下拉（选中自动带出联系人/电话/地址/开户行/账号）；③新增独立「代理商管理」模块（独立档案+CRUD+测试数据）；④新增「付款申请」顶层菜单：选代理合同→按合同金额百分比申请付款→对方单位信息与收款账户（开户行/银行账号）自动带出留存快照→附件分类上传（合同扫描件/发票扫描件/其他）→审批流（草稿→待审批→通过/驳回）；⑤列表字段与筛选条件尽量多。
- 约束条件：付款申请限定「自办展/合办展 + 代理合同」且已生效的合同；本次申请付款=合同金额×比例（自动算，金额不可手改）；累计申请比例不得超过 100%（草稿不计入累计）；复用项目自有组件（无第三方 UI 库）；纯静态 localStorage 演示原型；一切数据皆有源（付款申请→代理合同→代理商档案）。

需求拆解：

1. 非招采类形成方式枚举 +「代理合同」(agency_contract) — 类型新增 — P0 — 验收标准：自办展/合办展合同形成方式下拉出现"代理合同"，可选可保存，标签正确
2. 独立代理商管理模块（类型+store+页面+菜单+路由） — 功能新增 — P0 — 验收标准：供应商管理分组下新增「代理商管理」，列表/筛选/新增/编辑/删除可用，被代理合同引用的代理商禁止删除
3. 代理商测试数据 3 家 — 数据 — P0 — 验收标准：3 家启用状态代理商含开户行/账号，可供合同与付款申请下拉选择
4. 形成方式=代理合同时对方单位联动 — 功能新增 — P0 — 验收标准：选"代理合同"→对方单位变代理商下拉+回显联系人/电话/地址/收款账户；改回其他方式恢复手填
5. 代理合同测试数据 2 条（自办展/合办展各1） — 数据 — P0 — 验收标准：active 状态、对方单位=代理商档案，可被付款申请选中
6. 付款申请模块（类型+store+页面+菜单+路由） — 功能新增 — P0 — 验收标准：选合同自动带出合同金额/对方信息/收款账户/合同摘要；填比例自动算金额；累计自动聚合；附件分类上传；草稿/提交/审批闭环
7. 付款申请列表多字段多筛选 — 功能新增 — P1 — 验收标准：17 列 + 11 个筛选条件
8. 付款申请测试数据 3 笔（approved/pending/draft 各态） — 数据 — P1 — 验收标准：全部挂代理合同，金额=比例×合同金额，累计数与明细一致
9. tsc+build+部署+自检 — 验收 — P0 — 验收标准：tsc 零错误、build 成功、push+COS 140/140

方案对比与选型

现状快照：已有 合约管理分组（合同审批/台账/归档/履约评估）、自办展与合办展合同页（non_procurement+self_host/joint_host+非招采类形成方式手选）、供应商档案、审批流模式（draft/pending/approved/rejected）；不具备 付款申请、代理商档案、代理合同形成方式、按比例付款链路。

方案对比：

- 方案 A：代理商复用供应商档案加 supplierKind 标记。优点：改动小、字段重合度高。缺点：供应商列表混入代理商，语义上供应商≠代理商（招展/招商代理合作方）
- 方案 B：独立代理商管理模块（独立类型+store+页面）。优点：业务隔离清晰、档案字段可按代理商特点独立演进（代理范围/收款账户）、符合用户"独立模块"诉求。缺点：改动量翻倍
推荐方案：方案 B（用户明确选择独立模块）
最终选定：方案 B（用户 2026-11-28 确认）；同时用户拍板：付款申请放招采及合约管理顶层、要审批流（草稿→提交→审批）

改动范围：src/types/index.ts、src/utils/serialNumber.ts、src/store/useStore.ts、src/mock/biddingMockData.ts、src/pages/Procurement/SupplierAgentPage.tsx（新增）、src/pages/Procurement/PaymentRequestPage.tsx（新增）、src/components/layout/Sidebar.tsx、src/App.tsx、src/pages/Procurement/ContractExhibitionPage.tsx、src/constants/procurementHelp.ts
不做什么：不改招采类合同；不动合同审批流与台账逻辑；不给合同台账加付款列；不做真实支付/银企对接；不做跨设备数据同步（静态演示原型）

执行记录：

- 2026-11-28：现状调研+方案输出，用户拍板方案 B/顶层菜单/要审批流，进入编码
- 2026-11-28：编码完成，tsc 零错误，build 成功
- 2026-11-28：push 7e5053f..8317a87 成功；COS 首次 139/140（1 个网络间歇失败），重试 140/140 全绿

改动清单：

- src/types/index.ts — 新增 — SupplierAgent/PaymentRequest/PaymentAttachment 类型、PaymentRequestStatus/INVOICE_TYPE/PAYMENT_ATTACHMENT_TYPE 常量；NonProcurementFormation 加 agency_contract+标签
- src/utils/serialNumber.ts — 修改 — SERIAL_CONFIG 加 PAYMENT（FK+日期+3位）
- src/store/useStore.ts — 修改 — supplierAgents/paymentRequests 状态与 CRUD；persist v29→v30 迁移注入（代理商/付款申请/代理合同按 id 排重拼接）
- src/mock/biddingMockData.ts — 修改 — MOCK_SUPPLIER_AGENTS(3)/MOCK_AGENT_CONTRACTS(2)/MOCK_PAYMENT_REQUESTS(3)，链路闭环
- src/pages/Procurement/SupplierAgentPage.tsx — 新增 — 代理商管理页
- src/pages/Procurement/PaymentRequestPage.tsx — 新增 — 付款申请页（选合同带出/比例算金额/累计聚合/附件分类/审批流）
- src/components/layout/Sidebar.tsx — 修改 — 顶层加「付款申请」（Banknote 图标）；供应商管理分组加「代理商管理」
- src/App.tsx — 修改 — 注册 2 条路由
- src/pages/Procurement/ContractExhibitionPage.tsx — 修改 — 形成方式=代理合同时对方单位联动代理商下拉+收款账户回显
- src/constants/procurementHelp.ts — 修改 — 新增 supplierAgent/paymentRequest 帮助条目，更新合同页形成方式字段说明（6种→7种）
- src/constants/changelog.generated.ts — 构建自动生成

自检结果：

- 已完成：①代理合同形成方式可手选可保存；②代理合同对方单位联动代理商下拉+信息回显；③代理商管理页 CRUD+3 家测试数据+引用删除校验；④付款申请选代理合同自动带出全部对方/收款账户信息；⑤比例→金额自动算、累计自动聚合、累计≤100% 校验；⑥附件三类分类上传；⑦草稿/提交/审批（通过/驳回带意见）闭环；⑧列表 17 列+11 筛选；⑨mock 3 笔申请挂 2 条代理合同无孤立数据；⑩tsc/build/push/COS 全绿
- 有遗漏：无

---

需求 #10：招采执行定标模型重构——单价归清单明细、税率按框架清单类型分流
提出日期：2026-11-30
状态：已完成

需求原文：
> 1、新增招采执行页面，让所选需求的采购方式为框架清单内的，则在清单明细带出税率字段。因为框架清单内的，就是有合同的，不需要再确定供应商与价格与税率了。2、如所选需求的采购方式为框架合同清单外与新增供应商目录是，则在清单明细不显示税率字段。需要在中标供应商列表中填写税率。3、但是中标供应商列表的单价需要去掉，因为单价是在明细中去填写。将这些逻辑说明也添加到该页面的功能操作说明页面。给我方案

规范化描述：
- 功能背景：上一版定标模型是"每家中标供应商一个口径单价"（中标供应商列表填单价+税率），与业务事实不符——框架清单内的需求已有合同，价格税率本就锁定；清单外需求的价格在清单明细层面谈定，供应商差异只在税率口径
- 核心诉求：①框架清单内需求：供应商/税率/单价从框架合同自动带出锁定，不手选，清单明细带出税率字段；②框架合同清单外/新增供应商需求：清单明细不显示税率字段，税率在中标供应商列表填写；③中标供应商列表去掉单价（单价在清单明细填写）；④逻辑说明加入该页面功能操作说明
- 约束条件：不改变需求→工单→合同→订单既有链路结构；旧数据兼容（unitPrice 字段废弃但保留）

需求拆解：
1. [框架清单内需求自动带出锁定] — 功能新增 — P0 — 验收标准：清单内需求明细显示税率（合同）锁定列、priceLocked 锁单价，中标结果区只读展示合同带出的供应商与税率，无手选/手填入口
2. [清单外/新增供应商明细隐藏税率] — 功能修改 — P0 — 验收标准：清单外/新增供应商需求明细无税率列、无含税列，单价=不含税执行价可手填；税率在中标供应商列表通过是否含税开关+税率下拉填写
3. [中标供应商列表去单价] — 功能修改 — P0 — 验收标准：中标供应商表只有 供应商/是否含税/税率/操作 四列，无单价、不含税单价(自动)、含税单价(自动)列
4. [金额口径=Σ明细单价×数量] — 逻辑修改 — P0 — 验收标准：中标金额/合同金额=Σ明细执行单价×数量，每家中标供应商共用明细单价金额相同；合同侧逐明细取工单执行价
5. [功能操作说明更新] — 文档同步 — P1 — 验收标准：招采执行页功能说明新增"定标模型：单价与税率怎么分摊"节，操作项/字段说明同步新规则

方案对比与选型
现状快照：已有——需求级多家中标名单（每家带 unitPrice+taxRate）、目录内比价线上报价状态机、合同 detailLinks 按「明细+供应商」关联、localStorage persist v30；不具备——清单内从框架合同反查自动带出供应商、明细单价作为唯一价源（供应商行无价）、按 procurementType 分流的税率显隐
方案对比：
- 方案 A：保留每家供应商独立单价，仅做税率列显隐。优点：改动小（只动 UI）。缺点：与业务事实冲突——框架清单内本就有合同价，供应商行单价多余；金额口径每家不一致，无法满足"共用明细单价"
- 方案 B：单价唯一来源改为清单明细行（每条明细一个执行价所有中标供应商共用），winningSuppliers 只存 供应商+税率口径；清单内需求从框架合同反查自动带出供应商/税率锁定。优点：贴合业务事实（有合同就不议价）、金额口径自洽（每家相同）、UI 简化；缺点：改动面大（types/招采执行页/合同页/mock 全链路）
推荐方案：方案 B，理由：与用户三项拍板（自动带出不手选/共用明细单价/Σ明细单价×数量）完全一致，业务语义正确
最终选定：方案 B（用户 2026-11-30 通过选项确认三项执行细节）

改动范围：src/types/index.ts、src/pages/Procurement/CompetitiveBiddingPage.tsx、src/pages/Procurement/ContractProcurementPage.tsx、src/mock/data.ts、src/constants/procurementHelp.ts
不做什么：不改需求申请/立项确认页结构；不改采购订单/验收链路；不改 persist version（winningSuppliers 结构兼容旧数据）；不动小程序端报价流程

执行记录：
- 2026-11-30：方案确认，用户选定方案 B（三项细节全选推荐项），进入编码
- 2026-11-30：编码完成，tsc 0 错误，build 通过，自检通过

改动清单：
- src/types/index.ts — 修改 — winningSuppliers 三处 unitPrice 改为可选废弃字段，taxRate 注释更新（清单外中标列表填、清单内合同带出）
- src/pages/Procurement/CompetitiveBiddingPage.tsx — 修改 — 需求导入按 procurementType 分流（within=taxRate/contractNo/priceLocked）；computeUnifiedWinning 清单内反查框架合同带出供应商；applyUnifiedWinningToEditLocal 不再写价格；toggleWinningTaxSwitch 只改税率不换算单价；主弹窗中标结果区去单价三列+清单内只读展示；明细弹窗税率/含税列按 within 显隐+单价锁定按 within；保存/完成校验改明细单价>0
- src/pages/Procurement/ContractProcurementPage.tsx — 修改 — extractDemandWinners 去单价；buildLinksForSupplier 加 bidding 参数逐明细取执行价；handleContractSupplierChange/handleDemandChange 金额=Σ明细价×数量；computeSignableSuppliers 去 unitPrice 过滤；签约口径徽章改明细单价说明
- src/mock/data.ts — 修改 — build1125Demo 重建：奇数需求=清单内（明细锁合同价/税率/contractNo，中标=湘展单一，新增 FW 框架合同反查源），偶数=清单外（多家中标，明细执行价=最低含税报价共用，无税率）；合同逐明细取价
- src/constants/procurementHelp.ts — 修改 — 招采执行页新增"定标模型：单价与税率怎么分摊"说明节；选择需求/完成/中标结果区操作项与字段说明更新
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：需求拆解 5 项全部落地（清单内带出锁定/清单外明细无税率/中标列表去单价/金额口径/功能说明）；tsc 0 错误；build 成功；mock 数据链路闭环（需求明细 contractNo→框架合同反查→中标名单→合同逐明细取价）
- 业务链路标注：需求(DEM-1125xx) → [清单内: 框架合同(HT-FW-20261125xx)] → 工单(BID-1125xx) → 中标名单(供应商+税率口径，无单价) → 签约合同(HT-20261125xx-N，逐明细取价)
- 有遗漏：无

---

需求 #11：合同页适配新定标模型——口径卡双总价 + 物资档案默认有效合同
提出日期：2026-11-30
状态：已完成

需求原文：
> 1、因为招采执行的变动，新增合同时，需同步调整。需要按所选需求，所中标供应商以及税率的情况。需要支持一个需求，可以按中标供应商签合同。然后签合同选择是否按税率。这里只要显示不含税总价与含税总价。单价是放在需求单条明细中的，无法按当前的显示方式进行显示。2、因为同一需求，存在多份合同的情况，那会影响确定物资档案到底取哪份合同。所以要在新增合同页面，增加一份物资档案默认有效合同的关联功能。同一需求的多份合同只能有一份开启。其他的不能开启。但是可以更换。3、将逻辑写到功能操作说明页面中。给我方案，待我确认。

规范化描述：
- 功能背景：招采执行定标模型已改为"单价唯一来源=清单明细、供应商差异只在税率口径"，一份需求按多家中标供应商各签一份合同。合同签订页口径卡仍显示单价口径（截图红框：不含税单价 ¥245.00），但单价实际存放在需求明细行，合同页无法按单价展示；同一需求多份合同导致物资档案取合同价时无法确定取哪份
- 核心诉求：①合同签订页口径卡只显示不含税总价与含税总价（不显示单价）；②新增合同页增加「物资档案默认有效合同」标记，同一需求多份合同只能一份开启、可更换；③物资档案/需求申请取合同价优先取被标记合同；④逻辑写入功能操作说明
- 约束条件：不改招采执行定标逻辑（需求 #10 已完成）；不改需求侧清单内明细按 contractNo 带出链路；不引入后端

需求拆解：
1. [口径卡双总价显示] — 优化 — P0 — 验收：口径卡显示含税总价/不含税总价两个金额（总价=Σ明细执行单价×数量），不出现单价数字；按不含税价签时含税总价显示 —
2. [物资档案默认有效合同标记] — 功能新增 — P0 — 验收：合同表单关联需求后显示开关；同一 demandId 多份合同互斥（开启新自动关闭旧）；编辑可更换
3. [取合同价链路优先默认合同] — 功能修改 — P0 — 验收：需求申请选物资、Excel 导入、物资档案、服务档案 4 处取价优先取 isProductDefault 合同，无标记兜底旧 productContracts 链路
4. [功能操作说明更新] — 文档同步 — P1 — 验收：招采类合同页 help 写入双总价与默认合同规则（替换过时的明细勾选说明）

方案对比与选型
现状快照：已有——一需求多份合同（一合同一供应商）、签约口径自动带出（taxRate：填了=含税签/没填=不含税签）、合同 detailLinks 逐明细存 unitPrice/unitPriceExcludingTax、物资取价走 productContracts 静态关联（4 处取第一条）；不具备——口径卡总价显示、合同默认标记、台账与物资取价链路的打通
方案对比：
- 方案 A：合同实体加 isProductDefault 互斥标记 + 取价链路优先取标记合同。优点：改动小、数据轻、复用合同台账，互斥一处收口。缺点：取价处需扫描同需求合同（数据量小无影响）
- 方案 B：独立"物资↔默认合同"映射表（新 store 表）。优点：解耦。缺点：新表新同步逻辑，项目无先例，过度设计
推荐方案：方案 A，理由：与项目现有模式一致、改动面最小、语义直接
最终选定：方案 A（用户 2026-11-30 确认；同时确认：签约口径保持自动带出不可改、不含税签时含税总价显示 —）

改动范围：src/types/index.ts、src/pages/Procurement/ContractProcurementPage.tsx、src/pages/Procurement/ProcurementDemandPage.tsx、src/pages/Basic/Product.tsx、src/pages/Basic/ServiceProduct.tsx、src/utils/excelImport.ts、src/utils/detailContractAggregate.ts、src/mock/data.ts、src/constants/procurementHelp.ts
不做什么：不改招采执行页定标逻辑；不改需求明细 contractNo 带出链路；不新建独立映射表；persist 不升版本（isProductDefault 可选字段向后兼容）

执行记录：
- 2026-11-30：方案确认，用户选定方案 A（三项决策全选推荐项），进入编码
- 2026-11-30：编码完成，tsc 0 错误，build 通过，自检通过

改动清单：
- src/types/index.ts — 新增字段 — ContractLedger.isProductDefault（物资档案默认有效合同标记）
- src/pages/Procurement/ContractProcurementPage.tsx — 修改 — 口径卡改双总价（含税总价=签约口径金额/不含税总价=÷(1+税率)，不含税签含税总价显示 —）；新增默认合同开关（关联需求后显示）；save 保存时同 demandId 互斥清理；newLedger 带标记
- src/utils/detailContractAggregate.ts — 新增函数 — findDefaultLedgerContractForProduct（物资编码→需求明细→合同台账 detailLinks→默认合同优先）
- src/pages/Procurement/ProcurementDemandPage.tsx — 修改 — findActiveContractForProduct 台账链路优先（合成 Contract/ProductContract 返回，税率百分数转换，不含税签 taxRate=0 不换算）；导入 ctx 加 procurementDemands/contractLedgers
- src/utils/excelImport.ts — 修改 — ImportContext 加可选台账字段；getValidContractForProduct 台账优先
- src/pages/Basic/Product.tsx — 修改 — getProductAllContracts/getProductValidContracts 台账默认合同置顶且视为有效
- src/pages/Basic/ServiceProduct.tsx — 修改 — 同 Product.tsx 同构改造
- src/mock/data.ts — 修改 — build1125Demo 签约合同标记 isProductDefault: true
- src/constants/procurementHelp.ts — 修改 — 招采类合同页：新增合同节改双总价+默认合同+一合同一供应商说明（替换过时明细勾选说明）；字段说明加默认合同条目
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：需求拆解 4 项全部落地；tsc 0 错误；build 成功；互斥逻辑收口在 save 一处；4 处取价链路均有台账优先+旧链路兜底
- 有遗漏：无

---

需求 #12：物资档案合同信息适配默认合同 + 报价/小程序端说明衔接
提出日期：2026-11-30
状态：已完成

需求原文：
> 1、那物资档案中有效合同信息的取值逻辑也要同步改下。你也记得在物资档案中的功能操作说明中写清楚。2、报价管理的相关页面和功能是不是也要同步调整。3、小程序供应商报价相关页面和功能是不是也要同步调整。给我完成方案，待我确认。4、必将调整后的逻辑说明添加到对应的功能操作说明中。

规范化描述：
- 功能背景：需求 #11 落地"物资档案默认有效合同"后，物资档案页合同信息展示层未完全适配——合同弹窗有效判定按合同日期比较，台账合成合同（无日期字段）被误判"已停用"归入历史合同；单价取旧静态关联表，台账合同单价显示 "-"
- 核心诉求：①物资档案"有效合同信息"（查看合同弹窗）取值逻辑适配台账默认合同；②评估报价管理页是否需逻辑调整；③评估小程序报价端是否需调整；④全部调整逻辑写入对应功能操作说明
- 约束条件：不改报价数据流与采纳算法核心；不改小程序报价表单结构；不改定标/合同链路（#10/#11 已完成）

需求拆解：
1. [物资档案合同弹窗适配台账默认合同] — Bug修复 — P0 — 验收：台账默认合同显示在"有效合同"区、状态"有效"、含税/不含税单价与税率正确（台账 detailLinks 口径价）、带"默认"徽章；ServiceProduct 同构修复
2. [物资档案功能操作说明更新] — 文档 — P1 — 验收：helpContent"六、合同管理功能"写清默认有效合同优先取值逻辑
3. [报价管理 help 衔接说明] — 文档 — P1 — 验收：supplierQuote help 补"与招采定标模型的衔接"节
4. [小程序报价端说明] — 文档 — P1 — 验收：SupplierQuoteSimulator 加功能操作说明按钮 + 新 help 节点（用户确认选"加 help 按钮"）

方案对比与选型
现状快照：已有——getProductAllContracts/getProductValidContracts 台账置顶（#11）；合同弹窗独立实现有效判定与单价取值（未走置顶链路的合成数据）；报价管理明细级采纳按最低价、回写 Bidding.quotes（与新定标模型不冲突）；小程序报价端不含税单价+税率填报（不冲突，无 help 按钮）；不具备——弹窗对台账合同的特判与单价合成、报价/小程序端与新模型的衔接说明
方案对比：
- 方案 A：弹窗渲染处对 LEDGER 合同特判（isValid 分支+getProductContract 合成 pc）。优点：改动集中在弹窗，旧链路零改动。缺点：合成逻辑在渲染处（约 20 行）
- 方案 B：改造 getProductAllContracts 返回带 pc 的复合结构。优点：数据统一。缺点：改函数签名波及列表/弹窗多处调用，改动面大
推荐方案：方案 A，理由：弹窗是唯一消费合成单价的场景，特判最小且不影响其他调用方
最终选定：方案 A（用户 2026-11-30 确认；小程序端说明选"加 help 按钮"）

改动范围：src/pages/Basic/Product.tsx、src/pages/Basic/ServiceProduct.tsx、src/constants/procurementHelp.ts、src/pages/Procurement/SupplierQuoteSimulator.tsx
不做什么：不改报价采纳/回写算法（与新模型不冲突）；不改小程序报价表单与提交结构；不改定标逻辑、detailLinks 结构、需求明细 contractNo 链路

执行记录：
- 2026-11-30：方案确认（AskUserQuestion 两项全选推荐），进入编码
- 2026-11-30：编码完成，tsc 0 错误，build 通过，自检通过

改动清单：
- src/pages/Basic/Product.tsx — 修改 — 合同弹窗：isLedgerContract 特判（视为有效）+ getProductContract 合成台账 pc（明细执行价口径，税率百分数，不含税签=0）+ 合同名"默认"徽章 + 有效期"以合同台账为准"；helpContent 六、合同管理功能写入默认合同优先取值逻辑
- src/pages/Basic/ServiceProduct.tsx — 修改 — 同 Product.tsx 同构改造
- src/constants/procurementHelp.ts — 修改 — supplierQuote 节点新增"与招采定标模型的衔接（2026-11-30 新规则）"节；新增 supplierQuoteSimulator 节点（报价填法+定标规则衔接）
- src/pages/Procurement/SupplierQuoteSimulator.tsx — 修改 — 页头加 FeatureHelpButton 引用 supplierQuoteSimulator help
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 4 项全部落地；报价管理与小程序端经调研确认逻辑无需改动（仅补说明）；tsc 0 错误；build 通过
- 有遗漏：无

---

需求 #13：报价改为按供应商整单中标（取消按物资维度采纳）
提出日期：2026-11-30
状态：已完成

需求原文：
> 现在报价是按一个供应商的报价进行整体中标，不会按物资维度进行中标了。这几个页面的功能和显示要做如何调整，给我方案，待我确认。

（附 3 张截图：报价管理「按物资视图」操作列、「按报价单视图」操作列、小程序报价模拟端报价单内物资行采纳标记）

规范化描述：
- 功能背景：招采业务口径变更——供应商报价不再按单条物资拆开采纳，而是按一张报价单整体中标（一家报价单对应一个成交供应商）。原页面按物资维度提供"采纳/驳回"明细级操作，与新口径冲突，容易造成一家供应商的部分物资中标、部分不中标的歧义状态
- 核心诉求：①报价裁决收敛为"按报价单视图整单采纳/驳回"唯一入口；②按物资视图降级为只读查看+回写入口，去掉明细级操作按钮；③状态模型归一（三态，partial 废弃）；④回写工单只允许整单采纳的报价；⑤mock 演示数据与功能操作说明同步
- 约束条件：不改定标兜底逻辑（招采执行用最低合格报价，与裁决粒度无关）；不改小程序报价端表单与提交结构（整单采纳统一写全明细后行标记自然一致）；旧数据兼容（partial 归一显示，不迁移）

需求拆解：
1. [整单状态三态化] — 功能修改 — P0 — 验收：deriveQuoteStatus 推导归一 submitted/accepted/rejected 三态，全部明细 accepted→整单 accepted；partial 不再产生新数据，旧数据自动归一
2. [按报价单视图整单裁决] — 功能修改 — P0 — 验收：整单采纳一次写全明细 adoptionStatus（中选家整单 accepted、其余家整单 rejected）；回写工单按钮仅整单 accepted 可用；非 accepted 报价点回写弹拦截提示
3. [按物资视图只读化] — 功能修改 — P0 — 验收：操作列去掉明细级"采购/驳回"按钮，只留查看详情/回写工单/报价对比；物资详情弹窗去掉"采纳最低价/驳回全部"，加整单口径提示文案（用户拍板：只留查看类）
4. [mock 数据与说明同步] — 文档/数据 — P1 — 验收：1126 演示工单重建为整单中标场景（工单A 一家整单 accepted、一家整单 rejected、一家 submitted）；procurementHelp 两节点（supplierQuote/supplierQuoteSimulator）改整单口径，statusFlow 三态、partial 项删除

方案对比与选型
现状快照：已有——报价管理页三视图（物资/报价单/工单）、明细级采纳/驳回按钮、partial 部分采纳状态、整单回写 Bidding.quotes、小程序端物资行采纳标记；不具备——整单唯一裁决口径（原整单函数与明细级函数并存）、非整单报价的回写拦截、三态归一推导
方案对比：
- 方案 A：明细字段保留做整单镜像 + partial 废弃归一。实现路径：整单采纳统一写全明细 adoptionStatus、deriveQuoteStatus 三态化、删明细级操作与 partial 新增。优点：types 不破坏、旧数据零迁移、明细行状态=整单结果直观可查。缺点：明细字段语义弱化为镜像（靠注释说明）
- 方案 B：彻底删除明细 adoptionStatus，只留整单 status。优点：数据模型最干净。缺点：改 types+store+回写+对比+小程序展示多处，旧 localStorage 数据迁移成本高
推荐方案：方案 A，理由：整单镜像兼容旧数据且改动面最小，业务展示不受影响
最终选定：方案 A（用户 2026-11-30 确认；另拍板物资视图操作列"只留查看类"）

改动范围：src/types/index.ts、src/pages/Procurement/SupplierQuotePage.tsx、src/mock/data.ts、src/constants/procurementHelp.ts
不做什么：不改 data.ts L1036 的采购订单 partial 状态（部分收货，与报价无关）；不改招采执行定标兜底；不改小程序报价端逻辑；不改合同/需求侧链路

执行记录：
- 2026-11-30：方案确认（AskUserQuestion 两项：物资视图只留查看类、整体方案 A），进入编码
- 2026-11-30：编码完成，tsc 0 错误，build 通过，自检通过

改动清单：
- src/types/index.ts — 修改 — SupplierQuoteDetail.adoptionStatus 注释改"整单结果镜像"；SupplierQuote.status 注释改整单口径并标注 partial 废弃（类型保留兼容旧数据）
- src/pages/Procurement/SupplierQuotePage.tsx — 修改 — deriveQuoteStatus 三态化；删除 setDetailAdoption/handleMaterialAccept/handleMaterialReject 明细级操作；物资视图操作列只留查看详情/回写工单；物资详情弹窗删裁决按钮加整单提示；回写加"仅整单 accepted"拦截并整单回写全部明细；handleConfirmSelect 删 material 分支；筛选下拉去 partial；handleAccept 注释整单口径
- src/mock/data.ts — 修改 — build1126Demo 重建为整单中标演示场景（工单A：湘展整单 accepted/声光整单 rejected/视联 submitted；工单B：两家 submitted 待裁决）
- src/constants/procurementHelp.ts — 修改 — supplierQuote 六个操作节+三视图节改整单口径；operations 采纳/驳回/回写改整单规则并删除"采纳（按物资视图）"项；statusFlow 三态（partial 行删除）；fields 明细采纳状态改镜像语义；supplierQuoteSimulator 衔接节改整单中标说明
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 4 项全部落地；小程序端经调研确认展示逻辑无需改代码（整单写全明细后行标记一致，仅说明同步）；旧数据 partial 兜底显示保留；tsc 0 错误；build 通过
- 有遗漏：无

---

需求 #14：小程序报价端增加供应商自填税率字段（目录内比价）
提出日期：2026-12-01
状态：已完成

需求原文：
> 目录内比价这种采购方式的。还需要增加一个供应商在小程序上增加一个填写税率的字段。你理解需求，给我方案，待我确认。

（附 2 张截图：小程序端"在线报价"单底部区无税率输入；后台定标弹窗中标结果区"是否含税开关+税率手填"）

规范化描述：
- 功能背景：新定标模型下"供应商差异只在税率口径"，后台定标时中标供应商名单要填税率（目前采购方人工手填）；但供应商在小程序端报价时没有税率填写入口（明细税率由工单带出且不可改、整单税率写死0.13），税率口径的源头数据缺了供应商这一环
- 核心诉求：目录内比价的供应商在小程序报价单上自填税率，报价数据带出税率，后台定标/采纳时可直接引用供应商报的税率，形成"供应商报税率→定标带出→名单登记"的闭环
- 约束条件：仅目录内比价（唯一线上报价方式）；不改填报主体结构（不含税单价+自动正算）；不动线下方式；不改明细数据结构（沿用 detail.taxRate，整单统一覆盖写）

需求拆解：
1. [小程序端整单税率字段] — 功能新增 — P0 — 验收：报价表单出现"报价税率%"输入（默认带出工单税率、可改、0~100 校验），改值实时联动各明细税额/含税金额/含税总价与超限校验，提交写入整单税率并统一写全明细
2. [金额展示补全] — 优化 — P1 — 验收：底部金额区主显示含税总金额（与整单上限/中选规则同口径），小字显示不含税合计与税额
3. [后台定标带出] — 功能修改 — P0 — 验收：定标区勾选供应商时税率默认带出该供应商报价税率（整单采纳优先，人工改过保留手改值）；报价管理页税率列已有（保密期***）无需改
4. [说明同步] — 文档 — P2 — 验收：模拟端与报价页 help 更新税率填报与带出规则

方案对比与选型
现状快照：已有——小程序端每行只填不含税单价（税率取工单明细值不可改、界面无输入）、整单税率写死0.13、明细数据结构含 taxRate、上限按不含税单价反算比较、后台定标名单行税率手填、报价页税率列已存在；不具备——供应商自填税率、改税率联动重算、定标税率自动带出
方案对比：
- 方案 A：整单一个税率。实现路径：报价单底部加"报价税率%"输入（默认带工单税率），行计算/超限反算统一取整单税率，提交写整单并覆盖全部明细，定标勾选供应商时带出报价税率。优点：与定标模型"一家供应商一个税率口径"完全对齐、填一次即可、后台直接可用。缺点：同单内不能对不同物资用不同税率（与定标口径本就一致，非缺陷）
- 方案 B：每条物资行各填税率。优点：理论灵活。缺点：与名单"每家一行一个税率"冲突、多税率无法归一、填报负担大、后台口径复杂
推荐方案：方案 A，理由：税率口径源头唯一、与定标模型一致、改动集中
最终选定：方案 A（用户 2026-12-01 确认；定标带出/展示/说明选择"全做"）

改动范围：src/pages/Procurement/SupplierQuoteSimulator.tsx、src/pages/Procurement/CompetitiveBiddingPage.tsx、src/constants/procurementHelp.ts
不做什么：不改明细数据结构；不改线下采购方式；不动上限校验规则本身（仅税率参数联动）；不动报价页税率列（已存在）

执行记录：
- 2026-12-01：方案确认（AskUserQuestion 两项：整单一个税率、带出+展示+说明全做），进入编码
- 2026-12-01：编码完成，tsc 0 错误，build 通过，自检通过

改动清单：
- src/pages/Procurement/SupplierQuoteSimulator.tsx — 修改 — 新增整单税率状态与"报价税率%"输入卡片（默认带工单税率、0~100 校验）；calcRowAmount/isOverLimit/行组件/汇总全部改为整单税率驱动（0 为合法免税值）；提交写入整单税率并统一覆盖全部明细税率；底部金额区改含税总金额主显示+不含税合计/税额小字
- src/pages/Procurement/CompetitiveBiddingPage.tsx — 修改 — computeUnifiedWinning 清单外/新增供应商分支：税率默认带出该供应商报价税率（整单采纳报价优先，其次任意报价；人工改过保留手改值）
- src/constants/procurementHelp.ts — 修改 — supplierQuoteSimulator"报价怎么填"节改税率整单自填口径；supplierQuote 衔接节合并为"税率口径源头在供应商报价"（填报→带出→名单确认一条链）
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 4 项全部落地；报价页税率列经核实已存在（保密期***、正常显示税率%）无需改；免税税率 0 用 ?? 判空合法保留；tsc 0 错误；build 通过
- 有遗漏：无

---

需求 #15：合同付款/自办展付款申请新增发票登记（专票/税率/税额，价税分离）
提出日期：2026-12-14
状态：已完成

需求原文：
> 你这几个付款申请，除费用报销外。都没涉及到发票相关的。你看如何调整，给我方案。（附 2 张参照系统截图：其他合同付款/非合同大额支付列表，含"是否增值税专用发票/税率/税额/是否已付款"发票列）
> 只有合同付款/自办展付款这两类付款，需要增加发票相关的。

规范化描述：
- 功能背景：现有付款申请均无发票信息登记，参照新系统在付款环节留存发票三要素（是否增值税专用发票/税率/税额），付款单据需体现发票口径
- 核心诉求：付款申请上轻量登记发票要素，税额按价税分离自动勾稽（税额=付款金额÷(1+税率)×税率），列表与审批环节可见
- 约束条件：仅合同付款申请、自办展付款申请两类（用户拍板）；非合同付款为退款/保证金性质不登记；费用报销不动；均为非必填，不填不影响原付款流程

需求拆解：
1. [发票三字段表单登记] — 功能新增 — P0 — 验收：两类付款申请表单出现"是否增值税专用发票/税率%/税额"控件，税额选税率自动算可手改，非必填 ✅
2. [金额联动] — 优化 — P1 — 验收：付款金额（或比例）变化时按当前税率自动重算税额 ✅
3. [列表+审批展示] — 功能新增 — P1 — 验收：列表新增「发票」合并列（专票 · 13% · ¥xx.xx，悬浮全文）+ 审批弹窗发票信息行（未登记灰色提示）✅
4. [演示数据+迁移] — 数据 — P1 — 验收：PR 15 条演示单按费用类型勾稽补发票字段；persist v39 排重替换 ✅

方案对比与选型
现状快照：已有——四类付款申请单据链路（paymentRequests 数据底座、审批流、列表/审批弹窗）、合同付款申请金额直填+敞口校验；不具备——任何发票字段、价税分离计算、发票列展示

方案对比：
- 方案 A：表单级轻量登记（付款单加 3 个可选字段）。实现路径：types 加字段→两页表单三控件+自动算税额→列表列+审批行→mock 勾稽→persist v39。优点：改动小、与现有单据结构融合、演示闭环快。缺点：仅登记要素，不做收票/核销流转
- 方案 B：独立发票登记台账（发票档案+付款单关联）。优点：可扩展收票/勾稽/核销。缺点：新增整套模块与页面，改动量大，当前演示需求收益低
- 方案 C：照搬参照系统全量发票列（含是否已付款等）。优点：与参照系统对齐。缺点：是否已付款与本系统付款状态字段语义重复

推荐方案：方案 A，理由：参照截图核心诉求是"付款单上登记发票要素"，轻量够用、改动集中
最终选定：方案 A，且用户 2026-12-14 拍板缩小范围：仅合同付款/自办展付款两类（非合同付款、费用报销不涉及）

改动范围：src/types/index.ts、src/pages/Procurement/ContractPaymentRequestPage.tsx、src/pages/Procurement/PaymentRequestPage.tsx、src/mock/biddingMockData.ts、src/store/useStore.ts、src/constants/changelog.ts
不做什么：非合同付款申请（含 ncForm 弹窗）不改动；费用报销付款申请不改动；不做发票台账/收票核销模块；不做「是否已付款」列（与单据付款状态语义重复）

执行记录：
- 2026-12-14：方案 A/B/C 输出，用户拍板"只有合同付款/自办展付款这两类付款，需要增加发票相关的"，进入编码
- 2026-12-14：编码完成（commit 5b296c3 功能 + 95a2a79 changelog），tsc 0 错误，build 通过，三通道部署完成（main / gh-pages 534afbf / COS 140 文件 index.html no-cache）

改动清单：
- src/types/index.ts — 修改 — PaymentRequest 加 invoiceIsVat/invoiceTaxRate/invoiceTaxAmount 可选字段（价税分离口径注释）
- src/pages/Procurement/ContractPaymentRequestPage.tsx — 修改 — handleInvoiceTaxRate/handleAmountWithInvoice + 表单发票三控件 + 发票列 + 审批行 + 换合同清空
- src/pages/Procurement/PaymentRequestPage.tsx — 修改 — calcTaxAmount/handleInvoiceTaxRate + 比例/金额联动重算 + 表单发票三控件 + 发票列 + 审批行 + 换合同清空（ncForm 未动）
- src/mock/biddingMockData.ts — 修改 — PR 系列 15 条补 invoice 三字段（勾稽：工程款/设备款 9%/13%、服务/维保/保洁/代理费 6%；如 FK-20261205-101 服务费 120000 元 6% 专票税额 6792.45）
- src/store/useStore.ts — 修改 — persist v38→v39 迁移（PR 15 条排重替换，发票字段可选旧单据无需迁移）
- src/constants/changelog.ts — 修改 — 追加发票登记 2 条变更
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 4 项全部落地；税率勾稽抽验通过（29493÷1.13×0.13=3393.00、142572÷1.09×0.09=11772.00）；grep 复核 invoiceIsVat 仅出现在 types/两页/mock 4 个文件，非合同付款弹窗与费用报销零改动；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #16：需求新签合同超期预警（预警中心第 7 种类型「签约超期」）
提出日期：2026-12-15
状态：已完成

需求原文：
> 需要增加一个提醒设置，就是需求确定要新签合同的，可设置，多少天后还未签合同，需要提醒。给我方案。（附「全局预警提醒设置」弹框截图：合同类预警 3 种/合同考核类预警配置 5 种/全局预警扩展 3 种）

规范化描述：
- 功能背景：需求立项审批通过且确定要新签合同（needContract='yes'）后需走招采流程完成签约；系统对"需求批下来了却迟迟没签合同"无提醒，管理风险不可见
- 核心诉求：全局预警提醒设置新增配置——立项通过后 N 天仍未签合同的需求，在企业预警中心产生「签约超期」提醒
- 约束条件：复用现有预警中心架构与设置弹框（不新建页面）；仅覆盖 needContract='yes' 需求（no_link 挂账/no_none 不签不涉及）；已签合同的需求不再提醒

需求拆解：
1. [预警类型新增] — 功能新增 — P0 — 验收：预警中心出现「签约超期」条目（立项通过 N 天未签约），可跳转需求台账 ✅
2. [设置项新增] — 功能新增 — P0 — 验收：设置弹框新增「需求类预警」分组与超期天数（默认 30 天），保存即时生效 ✅
3. [已签判定] — 优化 — P1 — 验收：存在 demandId 关联且未终止合同的需求不再产生预警 ✅

方案对比与选型
现状快照：已有——企业预警中心 6 种预警类型统一计算/展示/跳转、全局预警提醒设置弹框（contractReminderSettings 持久化 + ?? 默认值兜底）、needContract 三选一与 confirmApproveTime 立项链路、ContractLedger.demandId 关联；不具备——需求签约时长预警、需求类预警分组、已签判定

方案对比：
- 方案 A：预警中心新增预警类型。实现路径：types 加 demandContractDays → AlertType/TYPE_META/allAlerts 计算块 → 设置弹框加分组。优点：完全复用现有预警架构、改动集中 2 文件、与其他 6 种预警体验一致。缺点：提醒仅在预警中心可见
- 方案 B：需求台账列表加「签约倒计时」列。优点：需求视角直接可见。缺点：无集中提醒、无阈值配置、口径两处维护
- 方案 C：A+B 组合。优点：覆盖最全。缺点：改动面最大
推荐方案：方案 A，理由：用户原话"增加一个提醒设置"，预警中心即系统统一提醒出口
最终选定：方案 A（用户 2026-12-15 确认；同时拍板两项口径——计时起点=立项审批通过时间 confirmApproveTime、已签口径=合同存在即算已签含草稿/审批中）

改动范围：src/types/index.ts、src/pages/Procurement/ProcurementAlertDashboard.tsx、src/mock/procurementDemoSupplement.ts、src/store/useStore.ts、src/constants/procurementHelp.ts
不做什么：不新建提醒模块/页面；不动需求-合同业务链路；不做站内消息推送（COS 静态演示原型，预警中心即提醒出口）；不动其他 6 种预警逻辑

执行记录：
- 2026-12-15：方案 A/B/C 输出，用户确认方案 A + 两项口径（立项通过起算/合同存在即算），进入编码
- 2026-12-15：编码完成（commit c68037f 功能 + 22eca89 changelog），tsc 0 错误，build 通过，三通道部署完成（main 22eca89 直连 / gh-pages e5d52b4 / COS 140 文件）

改动清单：
- src/types/index.ts — 修改 — ContractReminderSettings 加 demandContractDays 可选字段（??30 兜底，老缓存无需迁移）+ DEFAULT 30
- src/pages/Procurement/ProcurementAlertDashboard.tsx — 修改 — 第 7 种预警类型 demand_contract_overdue：AlertType/TYPE_META/allAlerts 第 7 计算块/Tab 计数/设置弹框「需求类预警（1 种）」分组
- src/mock/procurementDemoSupplement.ts — 新增 — 演示需求 DEMO2-DEM-17（立项通过 2026-11-08，37 天未签约命中预警；需求单为源头单据无下游）
- src/store/useStore.ts — 修改 — persist v40→v41（DEM-17 按 id 幂等注入老用户）
- src/constants/procurementHelp.ts — 修改 — 预警中心帮助 6 种→7 种口径同步
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 3 项全部落地；演示命中验证（DEM-17 elapsed=37 天 ≥30 → warning）；现有 5 条 confirm_approved 演示需求均挂合同不误报；tsc/build 通过；三通道部署成功
- 有遗漏：无

需求 #17：付款账户基本户管理（付款户名/付款开户行/付款银行账号统一档案）
提出日期：2026-12-15
状态：已完成

需求原文：
> 新增付款账户基本户管理。
> 含
> 付款户名
> 付款开户行
> 付款银行账号
> 等字段。

规范化描述：
- 功能背景：付款侧账户信息散落在三个付款页面手填/常量预填（合同付款申请户名固定预填公司名、开户行/账号全手填；非合同付款同；费用报销仅户名），无统一档案，账号录入易错且不可追溯
- 核心诉求：基础资料新增付款账户档案管理，统一维护我方对公出账账户三要素（付款户名/付款开户行/付款银行账号），标记「基本户」作为各类付款申请的默认带出来源
- 约束条件：不加联行号（2026-12-14 拍板沿用）；基本户全局唯一；停用账户不参与默认带出；已提交付款单不受基本户切换影响

需求拆解：
1. [付款账户档案管理页面] — 功能新增 — P0 — 验收：基础资料菜单新增「付款账户管理」，支持新增/编辑/删除/搜索，户名/开户行/账号必填，账号格式 6~32 位校验 ✅
2. [基本户标记全局唯一] — 功能新增 — P0 — 验收：「设为基本户」后其余账户自动取消标记；基本户不可删除；停用账户不可设为基本户 ✅
3. [三处付款侧默认带出] — 功能新增 — P1 — 验收：合同付款申请/非合同付款申请新增时付款三要素带出基本户（可手改，未设置基本户兜底公司名）；费用报销出账户名带出基本户户名 ✅
4. [功能说明口径同步] — 优化 — P2 — 验收：合同付款申请帮助「付款银行账号」字段口径更新为基本户带出来源 ✅

方案对比与选型
现状快照：已有——三个付款页面的付款侧三要素字段（payAccountName/payBankName/payBankAccountNo）、OUR_COMPANY_NAME 常量预填；不具备——付款账户档案模块（无类型、无 store、无页面、无菜单）

方案对比：
- 方案 A：档案+联动。实现路径：IPaymentAccount 类型 + store 5 函数 + 管理页面 + 菜单/路由 + 三处付款页 openAdd 默认带出基本户（可手改）。优点：档案统一维护、账号可追溯、带出减少录入错误、保留手改灵活性。缺点：需新增一整套模块（类型/store/页面/菜单/迁移）
- 方案 B：仅常量提取。实现路径：公司名/开户行/账号提为前端常量预填。优点：改动极小。缺点：无管理界面、无法维护多账户、停用/基本户概念缺失
- 方案 C：档案+强制锁定。实现路径：同 A 但带出后不可改。优点：账号强管控。缺点：付款场景常有非默认账户出账，锁定不灵活
推荐方案：方案 A，理由：与项目现有「档案+业务单据引用」模式一致（供应商档案→采购单），兼顾管控与灵活
最终选定：方案 A + 三字段+管理字段（账户别名/是否基本户/状态/备注）（用户 2026-12-15 确认）

改动范围：src/types/index.ts、src/mock/paymentAccountsMock.ts、src/store/useStore.ts、src/components/layout/Sidebar.tsx、src/App.tsx、src/pages/Basic/PaymentAccount.tsx、src/pages/Procurement/ContractPaymentRequestPage.tsx、src/pages/Procurement/NonContractPaymentPage.tsx、src/pages/Procurement/ExpenseReimbursementPage.tsx、src/constants/procurementHelp.ts
不做什么：不加联行号；不改已有付款单数据结构（payAccountName 等字段沿用）；不新增收方向账户档案（对方收款信息仍在合同上维护）；费用报销不改结构仅带出户名

执行记录：
- 2026-12-15：方案 A/B/C 输出，用户确认方案 A + 三字段+管理字段，进入编码
- 2026-12-15：编码完成（commit 1e9e307 功能 + 74a8cb1 changelog，12 文件 +610/-47，persist v42），tsc/build 通过，三通道部署完成（main 74a8cb1 直连 / gh-pages d71f258（顺带修复远程 gh-pages 连续 3 次空树问题、Pages 内容恢复）/ COS 140/140）

改动清单：
- src/types/index.ts — 修改 — 新增 IPaymentAccount 接口（三要素+别名/isPrimary/status/remark，注释含不加联行号口径）
- src/mock/paymentAccountsMock.ts — 新增 — 演示数据 3 条（PAYACC-001 基本户工行会展支行 1901002109200000001 与付款演示单勾稽一致；002 建行启用；003 中行停用）
- src/store/useStore.ts — 修改 — paymentAccounts/add/update/delete/setPrimary（setPrimary 全量重算 isPrimary）+ persist v42 迁移
- src/components/layout/Sidebar.tsx — 修改 — 基础资料菜单加「付款账户管理」
- src/App.tsx — 修改 — /basic/payment-account 路由
- src/pages/Basic/PaymentAccount.tsx — 新增 — 管理页面（搜索[关键词/状态/账户类型]+汇总卡+DataTable+新增编辑 Modal[账号 6~32 位格式校验+设为基本户]+删除拦截）
- src/pages/Procurement/ContractPaymentRequestPage.tsx — 修改 — openAdd 付款三要素默认带出基本户（可手改，未设置兜底公司名）
- src/pages/Procurement/NonContractPaymentPage.tsx — 修改 — 选合同确认后付款三要素带出基本户
- src/pages/Procurement/ExpenseReimbursementPage.tsx — 修改 — openAdd 出账户名带出基本户户名
- src/constants/procurementHelp.ts — 修改 — 合同付款申请「付款银行账号」字段口径更新
- src/constants/changelog.ts — 修改 — 12-15 追加付款账户管理条目（hash 1e9e307）
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 4 项全部落地；基本户唯一性（setPrimary 全量重算）/基本户不可删/停用不参与带出拦截已实现；三处付款侧带出逻辑一致（启用态基本户 → 兜底公司名）；演示数据勾稽闭环（基本户三要素=付款演示单付款侧）；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #18：付款申请财务口径改造 + 财务付款管理菜单（发票管理/影像/普票手填/经办置顶）
提出日期：2026-12-15
状态：已完成

需求原文：
> 支出部门改为经办部门，增加经办人，放在页面上方。
> 去掉费用类型
> 普票时，税率则不能选。税额手填。
> 付款金额与税额放在下面一起。
> 这样的页面结构调整会更符合财务填写要求。
> 所选的合同，需从归档中带出合同影像，便于查看。
> 各个付款页面上的付款账户，要从基础信息中的付款账户管理中去选择。不可手输。页面上的交互要改下。
> 合同付款，操作项增加【影像】，可上传多张，可通过OCR识别。这演示系统则不用实现OCR识别功能。上传的影像，可以在付款申请详情中查看的到。新增付款申请时，上传的附件地方，就要提示这里票据类的附件在操作项中点【影像】去上传。
> （补充）如果附件是发票的话，需传2类dpf,xml。同时还要增加一个发票管理功能，专门用来记录所上传的发票，便于查看和下载。

（附 2 张截图：新增付款申请弹框表单、合同付款申请列表页；"dpf"经确认为"PDF"笔误）

规范化描述：
- 功能背景：付款表单结构不符合财务填写习惯——经办信息不在顶部、普票税额仍自动重算、付款账户手输易错；票据类附件（发票）与普通付款材料混传，无统一台账查看/下载；选合同时看不到合同归档影像
- 核心诉求：①合同付款表单按财务口径重排（经办部门+经办人置顶、付款金额与税额相邻）；②普票税率禁用、税额手填；③三处付款页付款账户从「付款账户管理」下拉选择不可手输；④选合同从归档带出合同影像；⑤操作项【影像】上传票据（多张、OCR 占位），详情可查看，附件区提示票据类走【影像】；⑥发票附件 PDF+XML 成对；⑦新增发票管理集中记录所上传发票（查看/下载）+ 财务付款管理一级菜单归拢付款域
- 约束条件：OCR 演示系统不实现识别功能（按钮占位）；三个付款申请路由位置不动防断链；费用报销仅选户名；影像 ≤20 张；PDF+XML 为软校验（成对提示不强制拦截）；经办信息从合同带出可改

需求拆解：
1. [合同付款表单财务口径重排] — 功能改造 — P0 — 验收：经办部门/经办人置顶首行（选合同从合同带出可改）、费用类型删除、普票税率禁用清空税额手填且金额变化不重算、付款金额与税额相邻 ✅
2. [付款账户三页下拉选择] — 功能改造 — P0 — 验收：三个付款页付款账户从「付款账户管理」下拉选择带出三要素，不可手输；费用报销仅选户名 ✅
3. [选合同带出归档影像] — 功能新增 — P1 — 验收：选中合同后从「合同归档」（审批通过）带出归档影像，表单内点击查看 ✅
4. [操作项【影像】+详情票据附件] — 功能新增 — P0 — 验收：三页操作项新增【影像】（按类别上传、≤20、OCR 占位），详情可查看票据附件，附件区 amber 提示票据类走【影像】 ✅
5. [发票 PDF+XML 双传] — 功能新增 — P0 — 验收：影像弹窗支持发票 PDF/发票 XML/票据影像三类别，PDF 上传后提示成对传 XML，XML 行数量不一致 ⚠ 标记 ✅
6. [发票管理页] — 功能新增 — P0 — 验收：文件级台账实时聚合三类付款单上传的发票 PDF/XML/影像，汇总+筛选+查看/下载 ✅
7. [财务付款管理一级菜单] — 功能改造 — P0 — 验收：新一级菜单下挂发票管理/付款账户管理/三个付款申请；付款申请路由不动、付款账户迁 /finance/payment-account ✅

方案对比与选型
现状快照：已有——三个付款页（合同/非合同/费用报销）、付款账户基本户档案（12-15 上午 v42）、发票三字段登记（12-14 v39 仅要素）、合同归档影像、附件 Attachment 机制；不具备——附件类型区分（票据/材料）、影像上传入口、发票文件台账、财务付款管理菜单分组

方案对比：
- 方案 A：附件类型扩展+发票实时聚合。实现路径：PaymentAttachmentType 加 invoice_pdf/invoice_xml/invoice_image → 三页【影像】弹窗同款上传 → 发票管理页实时从三类单据 attachments 过滤聚合（无双写）。优点：一套存储不重复登记、演示单勾稽直接挂 attachments、改动集中。缺点：发票管理无独立增删（依赖上传源单据）
- 方案 B：独立发票台账（新 store 表+双写）。实现路径：【影像】上传同时写 invoiceRegistry 表，发票管理读写独立台账。优点：台账独立可手工登记。缺点：双写易不一致、多一张表一套 CRUD、演示收益低
推荐方案：方案 A，理由：与「一套数据一处存储」原则一致，聚合页只读查询即可满足"记录所上传的发票，便于查看和下载"
最终选定：方案 A（用户 2026-12-15 确认；子选型三项同轮拍板：发票管理形态=财务付款管理一级菜单、发票范围=全部付款页、非合同/费用报销也加影像项）

改动范围：src/types/index.ts、src/store/useStore.ts、src/components/layout/Sidebar.tsx、src/App.tsx、src/pages/Finance/InvoiceManagementPage.tsx（新增）、src/pages/Procurement/ContractPaymentRequestPage.tsx、src/pages/Procurement/NonContractPaymentPage.tsx、src/pages/Procurement/ExpenseReimbursementPage.tsx、src/mock/invoiceDemoFiles.ts（新增）、src/mock/biddingMockData.ts、src/mock/nonContractPaymentMock.ts、src/mock/expenseReimburseMock.ts、src/constants/procurementHelp.ts、src/constants/changelog.ts
不做什么：不实现 OCR 识别（演示占位 alert）；不做发票登记/核销流转（发票管理页为只读聚合台账）；不改三个付款申请路由位置；不改 12-14 发票三字段登记逻辑（普票口径在其上叠加）；不动其他域页面

执行记录：
- 2026-12-15：Step1 规范化+3 轮澄清（PDF 理解/经办带出/报销仅户名/影像上限/双传/菜单形态/文件级记录/汇入范围）→ Step2 拆解 7 项确认 → Step3 方案 A 拍板，进入编码
- 2026-12-15：编码完成（commit 18c2e4c 功能 + 1f90fed changelog 回填，15 文件，persist v43），tsc 0 错误，build 通过
- 2026-12-15：三通道部署完成（main 直连经本地代理推送 / gh-pages 654f997 临时 index 重建树 / COS 140/140 index.html no-cache+inline）

改动清单：
- src/types/index.ts — 修改 — PaymentAttachmentType 扩展四类型+PAYMENT_ATTACHMENT_TYPE_LABELS；PaymentRequest 删 expenseDepartment/expenseType 加 handlingDepartment/handler；NonContractPayment 加 attachments
- src/store/useStore.ts — 修改 — persist v42→43 迁移（expenseDepartment→handlingDepartment、删 expenseType）
- src/components/layout/Sidebar.tsx — 修改 — 新增「财务付款管理」一级菜单（Wallet，5 子项）；招采区三行付款菜单与基础资料付款账户管理行删除
- src/App.tsx — 修改 — 新增 finance/invoice-management 路由；basic/payment-account 迁 finance/payment-account
- src/pages/Finance/InvoiceManagementPage.tsx — 新增 — 发票管理页（汇总 4 卡+关键词/格式类型/来源页面/日期区间筛选+查看/下载+功能说明）
- src/pages/Procurement/ContractPaymentRequestPage.tsx — 修改 — 表单重排（经办置顶/付款账户下拉/普票口径/金额税额相邻）；选合同带出经办快照与归档影像；操作列【影像】+影像弹窗（三类别/≤20/OCR 占位/成对提示）；搜索与列表列改经办部门；附件区提示与只读票据行
- src/pages/Procurement/NonContractPaymentPage.tsx — 修改 — 付款三要素改下拉选择+只读；操作项【影像】+影像弹窗；详情票据附件区块
- src/pages/Procurement/ExpenseReimbursementPage.tsx — 修改 — 出账户名改按付款账户选择（仅户名）；操作项【影像】+影像弹窗；附件区拆分报销附件（≤10）/票据附件（≤20）
- src/mock/invoiceDemoFiles.ts — 新增 — 演示发票文件（运行时生成最小合规 PDF+数电票 XML+1x1 PNG，data: URI 永久有效）
- src/mock/biddingMockData.ts — 修改 — 12 条演示单 expenseDepartment/expenseType→handlingDepartment/handler；PR-CG-101 挂专票 PDF+XML+影像（与 6% 税额 6792.45 勾稽）
- src/mock/nonContractPaymentMock.ts — 修改 — NHT-20261210-001 挂保证金退还收据影像
- src/mock/expenseReimburseMock.ts — 修改 — BX-20261210-001 挂差旅住宿专票 PDF+XML（HO-01 2280/129.06 勾稽）
- src/constants/procurementHelp.ts — 修改 — contractPaymentRequest 章节全量重写（经办/账户选择/发票口径/影像操作/合同影像/上下游）
- src/constants/changelog.ts — 修改 — 12-15 追加两条（财务付款管理菜单+发票管理、付款财务口径改造）+SCOPE_MENU_MAP/MENU_L1_ORDER 登记财务付款管理
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 7 项全部落地；演示发票勾稽闭环（FK-20261205-101 专票 6% 税额 6792.45 ↔ PDF/XML 要素一致；BX 住宿 HO-01 2280/129.06 一致）；发票管理聚合经 mock 链路核验（三类单据 attachments 过滤）；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #19：非合同付款申请——选合同条件化（仅合同履约保证金退款）+ 付款类发票登记
提出日期：2026-12-15
状态：已完成

需求原文：
> （附 1 张截图：非合同付款申请新增弹窗）出部门改为经办部门，增加经办人，放在页面上方。 去掉费用类型。普票时，税率则不能选。税额手填。付款金额与税额放在下面一起。这样的页面结构调整会更符合财务填写要求。所选的合同，需从归档中带出合同影像，便于查看。只有履约保证金退款需要选合同。押金和其他付款类可以不用选合同。付款类需要增加发票。满足发票相关的要求，上一个需求有提到过的。

规范化描述：
- 功能背景：非合同付款申请原本所有单据强制选合同（保存校验"请先选择合同"），但押金/通用押金退还与保洁费/运输费/咨询费等付款类支出不一定有合同对应；付款类是实际费用支出，按上一需求（#18）确立的发票财务口径需登记发票要素
- 核心诉求：①选合同条件化——仅退款类型=「合同履约保证金」时选合同并必选，押金/通用押金退款与付款类彻底不选（收款信息手填）；②付款类发票三字段+普票口径（税率禁用清空税额手填、付款金额与税额相邻）；③合同履约保证金退款选合同后带出合同归档影像
- 约束条件：前半段重复文本经确认仅为引用上一需求上下文（经办部门/费用类型字段本页不加）；合同付款申请、费用报销两页不动；发票 PDF+XML 走已有【影像】上传汇入发票管理（不重做）；OCR 保持演示占位；三个付款申请路由不动

需求拆解：
1. [选合同条件化] — 功能改造 — P0 — 验收：仅退款类型=「合同履约保证金」显示选合同区块且保存/提交必选；押金/通用押金/付款类隐藏选合同与保证金信息区块，收款/金额手填 ✅
2. [类型结构适配] — 源头修改 — P0 — 验收：NonContractPayment 合同四字段改可选+发票三字段可选；persist v44；无合同单列表/详情/搜索展示正常 ✅
3. [付款类发票三件套+普票口径] — 功能新增 — P0 — 验收：专票选税率自动算税额可手改；普票税率禁用清空、税额手填、金额变化不重算；付款金额与税额相邻；退款类不显示 ✅
4. [归档影像带出] — 功能新增 — P1 — 验收：合同履约保证金退款选合同后带出「合同归档」审批通过的影像（与合同付款申请同款）✅
5. [演示数据补齐] — 数据 — P1 — 验收：新增无合同演示单 2 条（押金退还+付款类带发票），勾稽合法，既有 4 条挂合同演示单保留 ✅
6. [changelog/需求文档同步] — 文档 — P2 — 验收：变更记录追加、本需求章节落盘 ✅

方案对比与选型
现状快照：已有——非合同付款页完整链路（选合同必选、大类两级、保证金带出、付款账户下拉、【影像】+发票管理聚合 v43）、独立底座 nonContractPayments、演示单 4 条全挂合同；不具备——无合同路径（类型 4 个合同字段必填）、发票三字段、普票口径、归档影像带出

方案对比：
- 方案 A：类型可选化+表单条件显隐。实现路径：types 合同四字段改可选+发票三字段 → 页面"先选大类/类型、选合同履约保证金才出选合同区块"流程反转（含切换清空联动）→ 无合同场景手填 → 付款类发票三件套+普票口径（复用合同付款申请同款）→ 归档影像条件带出 → 列表/搜索适配 → mock 补 2 条无合同演示单。优点：改动集中（types+页面+mock），交互语言与合同付款申请一致，无合同数据自洽。缺点：页面三处条件显隐+切换清空联动，分支较多
- 方案 B：拆分独立"通用付款申请"页面。优点：每页逻辑单一。缺点：新菜单/路由/底座/类型全套，改动量大，发票管理再加来源，与"改这个页面"意图不符
- 方案 C：无合同填占位合同。优点：类型零改动。缺点：脏数据假合同，违反"一切数据皆有源"，搜索台账污染。不可取
推荐方案：方案 A，理由：与需求 #18 交互语言一致（普票口径/归档影像/发票列复用同款实现），贴合用户原意
最终选定：方案 A（用户 2026-12-15 确认；四项子口径同轮拍板全选推荐：范围=仅改非合同付款三件事/其余类型彻底不选/发票=三字段+普票口径/履约保证金退款带出归档影像）

改动范围：src/types/index.ts、src/store/useStore.ts、src/pages/Procurement/NonContractPaymentPage.tsx、src/mock/nonContractPaymentMock.ts、src/mock/invoiceDemoFiles.ts、src/constants/changelog.ts
不做什么：不改合同付款申请/费用报销两页；不加经办部门/经办人/费用类型字段；不加 help 按钮（该页维持无 help 现状）；退款类不做发票登记；不新建独立页面；路由不动；OCR 保持占位

执行记录：
- 2026-12-15：现状调研 → 4 轮澄清（范围/不选or可选/发票程度/归档影像）→ 润色确认 → 拆解 6 项确认 → 方案 A 拍板，进入编码
- 2026-12-15：编码完成（commit 9c612a5 功能 + a2f6a84 changelog 回填，6 文件，persist v44），tsc 0 错误，build 通过
- 2026-12-15：三通道部署完成（main 直连经代理 / gh-pages ee658dc 临时 index 重建树一次成功 / COS 140/140）

改动清单：
- src/types/index.ts — 修改 — NonContractPayment.contractSource/contractId/contractNo/contractName 改可选（注释选合同条件化口径）；新增 invoiceIsVat/invoiceTaxRate/invoiceTaxAmount（仅付款类注释）
- src/store/useStore.ts — 修改 — persist v43→44（注入 2 条无合同演示单，按 id 幂等；合同四字段可选化旧数据零影响）
- src/pages/Procurement/NonContractPaymentPage.tsx — 修改 — 表单重排（一付款类型/二选择合同（条件）/三保证金信息+归档影像/四付款信息+发票三件套）；needContract 条件必选校验；大类/退款类型/付款类型切换清空联动；handleAmountWithInvoice 普票不重算；列表发票列+无合同来源徽章+来源筛选「无合同」；保存时 counterpartyName 回填收款户名；openAdd 预填基本户；审批弹窗合同行兜底
- src/mock/nonContractPaymentMock.ts — 修改 — 新增 2 条无合同演示单（NHT-20261209-005 通用押金退还挂收据影像 / NHT-20261211-006 付款类保洁费专票 6% 税额 883.02 挂 PDF+XML）
- src/mock/invoiceDemoFiles.ts — 修改 — 新增 ATT_DEMO_NHT005（押金收取收据影像）/ ATT_DEMO_NHT006（保洁费专票 PDF+XML，14716.98/883.02/15600 勾稽）
- src/constants/changelog.ts — 修改 — 12-15 追加非合同付款条件化条目（hash 9c612a5）
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 6 项全部落地；演示单勾稽闭环（NHT-006 15600÷1.06×6%=883.02 ↔ PDF/XML 要素一致；NHT-005 押金收据 No.DEP-20260301-08 为源）；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #20：借款申请与还款申请 + 费用报销勾选借款单冲抵
提出日期：2026-12-15
状态：已完成

需求原文：
> 在费用报销付款申请菜单下，增加借款与还款申请。
> 借款申请列表必须包含但不限于：部门、经办人、借款金额、事由、附件。已还款金额、剩余未还款金额。
> 还款申请列表必须包含但不限于：部门、经办人、还款金额、事由、附件。
> 报销可以勾选借款单，冲抵借款金额。
> 理解需求，给我方案。要结合费用报销付款申请的功能。

规范化描述：
- 功能背景：员工因公需要事前预借备用金（差旅预借、活动备用金等），目前系统只有费用报销（事后报销），没有借款申请与还款管理，借款余额无法跟踪；报销时也无法与借款冲抵，财务需要手工对账
- 核心诉求：①财务付款管理菜单在费用报销付款申请下方新增「借款申请」「还款申请」；②借款列表列=部门/经办人/借款金额/事由/附件/已还款金额（核销自动累计）/剩余未还款金额（实时计算），表单加预计还款日期+收款账户三要素；③还款列表列=部门/经办人/还款金额/事由/附件+关联借款单，必须核销到未还清借款单；④报销表单可勾选借款单冲抵，报销合计全额优先冲抵（不超余额），冲抵后无差额不打款、超出部分打款给员工（多退少补）
- 约束条件：复用费用报销审批流/单号生成/附件机制/收款信息模式；审批通过时才实际核销（草稿/审批中不占用）；借款打款独立付款闭环（不进合同付款申请表）；还款为公司收款不产生打款

需求拆解：
1. [借款申请模块] — 功能新增 — P0 — 验收：LoanRequest 类型（JK 单号）+底座+页面（列表列/筛选/汇总卡/表单/审批/标记付款），菜单财务付款管理新增 ✅
2. [还款申请模块] — 功能新增 — P0 — 验收：必须关联未还清借款单核销（HK 单号），还款金额默认剩余未还款、校验不超余额，审批通过核销 ✅
3. [报销冲抵借款] — 功能新增 — P0 — 验收：费用报销表单借款冲抵区块（多选未还清借款单、全额优先冲抵、实时显示冲抵/实付），审批通过分摊核销，列表冲抵列 ✅
4. [演示数据勾稽] — 数据 — P1 — 验收：借款 3 条/还款 2 条/报销冲抵 1 条，JK→HK→BX 链路闭环 ✅
5. [persist v45+changelog+需求文档] — 数据/文档 — P1 — 验收：store 新底座+v45 注入；changelog 追加；需求 #20 落盘 ✅

方案对比与选型
现状快照：已有——费用报销完整模式（BX 单号/审批流/明细模板/附件/付款账户选择/影像+发票管理）、财务付款管理菜单（v44）；不具备——借款/还款/冲抵业务全链路（全项目零代码，全新模块）

方案对比：
- 方案 A：独立双模块+报销冲抵联动。实现路径：types 借款（JK）/还款（HK）两单据类型（repaidAmount 核销累计/关联借款单快照）→ store 两底座+v45 → 借款申请页/还款申请页（复用费用报销审批流/筛选/附件模式）→ 费用报销表单借款冲抵区块（多选+实时分摊+审批通过核销）→ 菜单/路由 → 演示单勾稽。优点：业务语义清晰（借款事前预借/还款事后核销/报销冲抵三点闭环），最大化复用费用报销既有模式，核销收口一处。缺点：新增整套模块，改动面较大
- 方案 B：借款作为费用报销的一种报销模板。优点：不加菜单不加底座。缺点：借款是事前预借无费用明细，硬塞报销模板语义混乱；已还款/剩余跟踪与冲抵无法自然实现。不可取
- 方案 C：借款/还款合并一页双 Tab。优点：少一个页面。缺点：与"两个申请"菜单预期不符，双 Tab 列表筛选互相干扰
推荐方案：方案 A，理由：三点业务闭环落在统一底座，财务口径清晰，与费用报销模式同构
最终选定：方案 A（用户 2026-12-15 确认；四项子口径同轮拍板全选推荐：报销冲抵=全额优先冲抵多退少补/还款必须关联借款单核销/借款单已还款审批通过时累计/借款加预计还款日期+收款账户三要素）

改动范围：src/types/index.ts、src/utils/serialNumber.ts、src/store/useStore.ts、src/pages/Finance/LoanRequestPage.tsx（新增）、src/pages/Finance/RepaymentRequestPage.tsx（新增）、src/pages/Procurement/ExpenseReimbursementPage.tsx、src/components/layout/Sidebar.tsx、src/App.tsx、src/mock/loanMock.ts（新增）、src/mock/repaymentMock.ts（新增）、src/mock/expenseReimburseMock.ts、src/constants/changelog.ts
不做什么：不改合同付款申请/非合同付款申请/发票管理/付款账户管理；不做借款利息与额度管控；不做工资代扣自动还款；借款打款不进合同付款申请表（独立 payStatus 闭环同费用报销）；OCR 保持占位；不加 help 按钮（新页维持项目现状）

执行记录：
- 2026-12-15：现状调研（全项目无借款/还款代码）→ 4 轮澄清 → 润色确认 → 拆解 5 项确认 → 方案 A 拍板，进入编码
- 2026-12-15：编码完成（commit eb40ba8 功能 + 9980602 changelog 回填，13 文件其中新增 4，persist v45），tsc 0 错误，build 通过
- 2026-12-15：三通道部署完成（main d207867..9980602 / gh-pages 2704233 / COS 140/140）

改动清单：
- src/types/index.ts — 修改 — ILoanRequest（JK/repaidAmount/预计还款日期/收款三要素）/IRepaymentRequest（HK/loanId+loanNo 快照）+ LoanStatus + ExpenseReimbursement.offsetLoanIds/offsetAmount
- src/utils/serialNumber.ts — 修改 — LOAN JK / REPAYMENT HK 单号配置（日粒度 3 位）
- src/store/useStore.ts — 修改 — loanRequests/repaymentRequests 底座与 6 个 CRUD 函数 + persist v44→45（借款/还款演示单全量注入、BX-20261212-006 排重替换）
- src/pages/Finance/LoanRequestPage.tsx — 新增 — 借款申请页（汇总 4 卡/8 项筛选/列表含已还款与剩余未还款（已还清徽章）/新增编辑详情弹窗（预计还款日期+收款三要素+附件≤10）/审批/标记付款）
- src/pages/Finance/RepaymentRequestPage.tsx — 新增 — 还款申请页（必须关联未还清借款单、还款金额默认剩余、校验不超余额、审批通过核销）
- src/pages/Procurement/ExpenseReimbursementPage.tsx — 修改 — 新增「五、借款冲抵」区块（多选未还清借款单、offsetPlan 实时分摊、报销合计/冲抵金额/本次实付实时显示）、报销附件改「六」、保存冲抵快照、审批通过分摊核销、列表「借款冲抵」列
- src/mock/loanMock.ts — 新增 — 3 条借款演示单（L-01 借款 8000 余 3000/L-02 借款 15000 未还清/L-03 借款 6000 已还清）
- src/mock/repaymentMock.ts — 新增 — 2 条还款演示单（HK-20261208-001 还 3000 核销 L-01/HK-20261125-002 还 6000 核销 L-03 结清）
- src/mock/expenseReimburseMock.ts — 修改 — +BX-20261212-006（办公费 2000 全额冲抵 L-01，实付 0）
- src/components/layout/Sidebar.tsx — 修改 — 财务付款管理菜单费用报销下方加借款申请（HandCoins）/还款申请（PiggyBank）
- src/App.tsx — 修改 — finance/loan-request、finance/repayment-request 路由
- src/constants/changelog.ts — 修改 — 12-15 追加借款还款条目（hash eb40ba8）
- docs/requirements.md — 追加 — 本需求章节

自检结果：
- 已完成：拆解 5 项全部落地；演示勾稽闭环（JK-20261201-001 借款 8000 = HK 还款 3000 + BX-20261212-006 冲抵 2000 → 剩余 3000；L-03 已还清不在冲抵候选）；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #21：发票管理新增「上传发票」直传登记（管理自有发票）
提出日期：2026-12-15
状态：已完成

需求原文：
> 这个发票管理，还要能在这新增上传。来管理一些自己上传的发票。（附发票管理页截图）

规范化描述：
- 功能背景：发票管理页此前为只读实时聚合台账（仅展示三类付款申请【影像】上传的发票文件），没有新增入口；不挂付款单的自有发票（纸质发票扫描件、进项发票等）无处集中登记
- 核心诉求：发票管理页新增「上传发票」直传登记，自行上传发票文件并登记发票要素，与付款单汇入的发票合并展示，统一查看/下载/管理
- 约束条件：付款单汇入发票保持单一数据源（不独立存储）、本页不可删（去源头付款单【影像】管理）；直传登记不挂付款单、要素均选填；PDF+XML 成对归档软提示沿用；不改变 #18/#19/#20 已有发票口径

需求拆解：
1. [直传登记弹窗（格式类型三选+文件选择+要素六字段选填）] — [功能新增] — [P0] — 验收标准：可在发票管理页上传 PDF/XML/影像文件并登记要素，保存后出现在列表 ✓
2. [直传与付款单汇入记录合并聚合展示] — [功能新增] — [P0] — 验收标准：直传记录来源页面显示「发票管理直传」、来源付款单显示 -，两类记录同列表混排按上传时间排序 ✓
3. [删除权限二分（直传可删/汇入不可删）] — [功能新增] — [P0] — 验收标准：直传记录操作列有红色删除（confirm 确认后消失），付款单汇入记录无删除按钮 ✓
4. [关键词与来源筛选扩展] — [优化] — [P1] — 验收标准：关键词可搜发票号码/销方单位，来源筛选含「发票管理直传」✓
5. [PDF 成对提示 + 演示数据] — [优化] — [P1] — 验收标准：登记 PDF 后提示补登 XML；演示注入 2 条直传发票（PDF+XML 成对、5000=4716.98+283.02 勾稽）✓

方案对比与选型

现状快照：已有 发票管理只读聚合页（三类付款单实时聚合+汇总卡+搜索筛选+查看/下载）/ 不具备 新增上传入口、独立发票存储、删除能力

方案对比：
- 方案 A：独立直传底座 manualInvoices + 页面合并聚合。实现路径：IManualInvoice 新类型+store CRUD+persist v46，页面 useMemo 合并聚合。优点：付款单数据零侵入、单一数据源不被破坏、直传记录可独立增删、改动范围小。缺点：直传发票与付款单暂无勾稽关系（后续如需关联可在付款侧扩展）
- 方案 B：直传挂虚拟付款单混入 paymentRequests。实现路径：造虚拟单据复用聚合逻辑。优点：复用单一聚合链路。缺点：污染付款申请业务数据、列表/汇总/导出被虚拟单干扰、违背「一切数据皆有源」，不可取
- 方案 C：全量改纯台账双写。实现路径：付款单发票也落 manualInvoices 单表。优点：单表统一管理。缺点：推翻 #18 拍板的「单一数据源」口径、双写一致性风险、改动量大

推荐方案：方案 A，理由：零侵入既有付款链路、口径与 #18 拍板一致、直传可独立删除
最终选定：方案 A（用户 2026-12-15 确认）

改动范围：src/types/index.ts、src/store/useStore.ts、src/mock/manualInvoiceMock.ts（新建）、src/mock/invoiceDemoFiles.ts、src/pages/Finance/InvoiceManagementPage.tsx、src/constants/changelog.ts
不做什么：不改三类付款申请的影像上传逻辑、不给付款单汇入记录加删除、不实现 OCR 真实识别、不做直传发票与付款单的关联勾选（后续需求另议）

执行记录：
- 2026-12-15：方案确认，用户选定方案 A，进入编码
- 2026-12-15：编码完成，tsc + build 通过；三通道部署成功（main 5686ceb / gh-pages 35c2505 / COS 140:140）

改动清单：
- src/types/index.ts — 修改 — 新增 IManualInvoice 接口（直传发票底座）
- src/store/useStore.ts — 修改 — manualInvoices 状态 + add/update/deleteManualInvoice + persist v46 迁移
- src/mock/manualInvoiceMock.ts — 新增 — 直传发票演示数据 2 条（MI-01 PDF / MI-02 XML）
- src/mock/invoiceDemoFiles.ts — 修改 — 新增 MANUAL_INVOICE_DEMO_FILES（PDF+XML 成对生成）
- src/pages/Finance/InvoiceManagementPage.tsx — 修改 — 「上传发票」弹窗 + 合并聚合 + 删除权限二分 + 搜索/来源筛选扩展
- src/constants/changelog.ts — 修改 — 追加需求 #21 条目（commit cae02b5）
自检结果：
- 已完成：拆解 5 项全部落地；tsc/build 通过；演示发票金额税额勾稽（25301100005555666677 含税 5000 = 4716.98 + 283.02，6% 价税分离）；三通道部署成功
- 有遗漏：无

---

需求 #22：付款表单部门/经办人默认当前账户 + 部门清单统一 + 功能操作说明全覆盖
提出日期：2026-12-15
状态：已完成

需求原文：
> 你这些所有付款申请还款申请等，部门和经办人都是取当前账户的。不用再空置了。再坚持整个财务付款管理的功能，是否有BUG。处理完后，在各页面上补齐功能操作说明。（附新增借款申请弹窗截图：部门显示"请选择部门"空置）

规范化描述：
- 功能背景：付款/借款/还款等表单的部门与经办人字段初始空置（截图：借款申请部门下拉显示「请选择部门」），财务填写时每次都要手选；财务付款管理模块经 #18~#21 连续四轮改造，需要一次整体 BUG 排查；非合同付款/费用报销/借款/还款四页缺「功能操作说明」按钮
- 核心诉求：①所有付款申请、借款、还款表单的部门与经办人默认取当前登录账户，不再空置；②整体检查财务付款管理模块是否有 BUG；③各页面补齐功能操作说明
- 约束条件：合同付款选合同后仍由合同快照带出经办信息（可改）——不破坏既有带出逻辑；不改变审批流/核销等已验证正确的业务链路

需求拆解：
1. [部门/经办人默认取当前账户] — [功能优化] — [P0] — 验收标准：报销/合同付款新增时默认当前账户；借款/还款已默认生效 ✓
2. [部门清单 BUG 修复] — [Bug修复] — [P0] — 验收标准：四处部门清单统一 14 项含综合管理部，默认值在下拉中正常显示 ✓
3. [财务付款管理模块 BUG 排查] — [优化] — [P0] — 验收标准：核销分摊/金额校验/迁移顺序/勾稽逐块验证，缺陷清零 ✓
4. [四页补功能操作说明] — [功能新增] — [P1] — 验收标准：非合同付款/费用报销/借款/还款挂 FeatureHelpButton，procurementHelp 新增 4 章节，7 页全覆盖 ✓

方案对比与选型

现状快照：已有 借款/还款 openAdd 已默认部门+经办人（但部门值不在下拉 options 显示空置）/ 不具备 报销与合同付款的默认值、统一部门清单、四页功能操作说明

方案对比：
- 方案 A：openAdd 默认值 + 部门清单逐页补齐 + procurementHelp 集中新增章节。实现路径：四处 EXPENSE_DEPARTMENTS 统一 14 项、两处 openAdd 补默认、procurementHelp 新增 4 章节+4 页挂按钮。优点：最小改动、不动业务链路、说明文案集中维护与 #18 惯例一致。缺点：部门常量仍四处重复（可后续重构）
- 方案 B：部门常量抽取为全局共享模块。实现路径：新建 constants/departments.ts 四页引用。优点：彻底消除重复。缺点：涉及面广、超出本次范围

推荐方案：方案 A，理由：最小改动直击根因、不动已验证正确的业务链路
最终选定：方案 A（用户 2026-12-15 确认）

改动范围：src/pages/Procurement/ContractPaymentRequestPage.tsx、src/pages/Procurement/ExpenseReimbursementPage.tsx、src/pages/Procurement/NonContractPaymentPage.tsx、src/pages/Finance/LoanRequestPage.tsx、src/pages/Finance/RepaymentRequestPage.tsx、src/constants/procurementHelp.ts、src/constants/changelog.ts
不做什么：不改非合同付款表单结构（无部门/经办人输入项）、不改审批流/冲抵核销逻辑（已验证正确）、不抽取全局部门常量（后续重构另议）

执行记录：
- 2026-12-15：方案确认，用户选定方案 A（「确认执行」），进入编码
- 2026-12-15：编码完成（8 文件 +160/-7），tsc + build 通过；三通道部署成功（main db77523 / gh-pages e374f2c / COS 140:140）
- 2026-12-17：口径修正——用户拍板「经办部门/经办人不是从合同中取出的，是取当前账号的」：合同付款申请选/换合同不再从合同带出覆盖经办字段（openAdd 默认当前账号可改），label「（从合同带出可改）」改「（默认当前账号，可改）」，功能操作说明与类型注释同步改口径（commit eb2a679 + 1bd8b0b 回填，三通道重新部署 main 1bd8b0b / gh-pages 165c475 / COS 140:140）

改动清单：
- src/pages/Procurement/ContractPaymentRequestPage.tsx — 修改 — 部门清单 14 项 + openAdd 经办部门/经办人默认当前账户
- src/pages/Procurement/ExpenseReimbursementPage.tsx — 修改 — 部门清单去重补齐 14 项 + openAdd 部门默认当前账户 + 挂功能操作说明
- src/pages/Finance/LoanRequestPage.tsx — 修改 — 部门清单补齐 14 项 + 挂功能操作说明
- src/pages/Finance/RepaymentRequestPage.tsx — 修改 — 部门清单补齐 14 项 + 挂功能操作说明
- src/pages/Procurement/NonContractPaymentPage.tsx — 修改 — 挂功能操作说明
- src/constants/procurementHelp.ts — 修改 — 新增 nonContractPayment/expenseReimbursement/loanRequest/repaymentRequest 4 章节
- src/constants/changelog.ts — 修改 — 追加需求 #22 条目（commit cfc406c）

自检结果：
- 已完成：拆解 4 项全部落地；BUG 根因（综合管理部不在 options）修复；报销清单「销售运营部」重复项顺带去重；模块排查其余链路验证无缺陷；tsc/build 通过；三通道部署成功
- 有遗漏：无

---

需求 #23：招采计划管理改造——月度按客户模板 30 列绿白双部门填写 + 年度分工调整 + 拆申请/确认两页
提出日期：2026-12-25
状态：已完成

需求原文：
> 针对招采计划管理功能。客户发了一个表，
> 月度计划：绿色的由需求部门填写。白色是由综合管理部填。
> 年度计划：招采计划，采购方式调整为非必填。招标采购准备阶段及后面的招标采购阶段由综合管理部填。
> 因为要改成俩部门填写，所有计划管理的功能改造需要按照招采需求申请管理与招采需求确认管理俩块。
> 理解需求，给我方案。先不用直接改，等我确认后再改。（附《内部招标采购计划表（模版）.xlsx》）

澄清后口径（2026-12-25 三轮 AskUserQuestion 用户拍板）：
- 月度计划：明细字段按客户模板 30 列对齐（审查制/报备制同构），绿色表头列=需求部门填、白色表头列=综合管理部填；招采方式/供应商征集方式为绿色=需求部门填
- 年度计划：保持现有四阶段 14 列结构；需求部门只填「项目基本信息+招标采购前置阶段」；「招标采购准备阶段+招标采购阶段」全部归综合管理部填；采购方式改为非必填（去掉提交必填校验）
- 改造形态：方案 A 拆两页——原招采计划页改「招采计划申请管理」（需求部门），新增「招采计划确认管理」页（综合管理部），仿需求申请/确认管理双页样板；同一数据底座，状态流 草稿→待综合管理部确认→（可驳回回需求部门）→待审批→已审批/已退回
- 同步范围：汇总页、CSV 导入导出、mock+persist v47 迁移全部同步

客户模板 30 列与绿白划分（按表头填充色 FF92D050 解析）：
- 🟩 绿=需求部门填（B~Q）：立项项目名称/项目实施单位/采购实施（牵头）单位/合同主体/计划名称/项目类别/投资预算（元）/资金来源/是否建有资源库/计划启动时间/计划完成时间/项目负责人/是否框架协议采购/框架协议阶段/招采方式/供应商征集方式
- 🟩 绿=需求部门填（W~X、AA~AD）：直接委托单位/邀请供应商单位/直接采购情形/是否为承接经营项目后向下游的再次采购/项目名称/备注
- ⬜ 白=综合管理部填（R~V）：评标办法/专家组成/是否委托业主评委/业主评委/业主评委类别；（Y~Z）：供应商抽取库/是否委托招标代理
- 中性：A 序号
- 模板示例枚举：项目类别=非工程-服务类/工程-施工类/非工程-货物及设备类；招采方式=国企采购：法定招标/询比采购-公开（单项合同估算价≥30万元）/询比采购-邀请/竞价采购/直接采购（单项合同估算价≥30万元）/直接采购（单项合同估算价＜30万元）/电子商城采购/框架协议采购-第二阶段-供应商目录内比价；供应商征集方式=公开/邀请；资金来源=企业自筹/政府投资；框架协议阶段=一阶段/二阶段；直接采购情形=集团内部单位间直接采购/董事办公会审批

需求拆解：
1. [月度计划明细字段按模板 30 列对齐] — [功能新增] — [P0] — 验收标准：月度明细含模板全部列与枚举选项，审查制与报备制同构 ✓
2. [月度计划双部门分页填报+状态流转] — [功能新增] — [P0] — 验收标准：申请页只可编辑绿列、确认页只可编辑白列；状态流正常流转 ✓
3. [年度计划分工调整+采购方式非必填] — [功能修改] — [P0] — 验收标准：年度明细保持现有结构；准备+采购阶段列归综合管理部；提交不再校验采购方式必填 ✓
4. [菜单/路由：新增招采计划确认管理] — [功能新增] — [P0] — 验收标准：招采计划管理菜单下出现申请管理+确认管理两项 ✓
5. [汇总页同步] — [优化] — [P1] — 验收标准：汇总列/筛选覆盖月度新字段与两部门状态 ✓
6. [CSV 导入导出同步] — [优化] — [P1] — 验收标准：月度模板/导出按 30 列，年度按调整后口径 ✓
7. [mock 演示单+persist v47 迁移] — [优化] — [P1] — 验收标准：月度/年度演示单按新分工勾稽，老数据迁移无丢失 ✓
8. [changelog+功能操作说明] — [优化] — [P1] — 验收标准：变更记录条目 + plan/新增确认页章节 ✓

方案对比与选型

现状快照：已有 招采计划页（审批/报备制、月度/年度、明细四阶段分组表头 14 列、CSV 导入导出、多节点审批流）/汇总页/需求侧双页样板（需求申请→需求确认）/经办字段默认当前账号口径 / 不具备 模板 16 个新字段、两部门分页填报与状态流转、采购方式非必填

方案对比：
- 方案 A：拆两页（申请管理/确认管理）仿需求模块样板。实现路径：原页改申请填报+新建确认页+状态流转扩展。优点：权限职责清晰、与样板一致、审批流复用。缺点：新增 1 页面+1 菜单、改动量中等
- 方案 B：单页按账号角色切换可编辑字段。实现路径：不拆页。优点：改动小。缺点：与样板不一致、角色判断硬编码、新手难理解

推荐方案：方案 A，理由：与用户拍板的需求双页协作样板一致
最终选定：方案 A（用户 2026-12-25 确认，同时确认口径：月度按模板/年度按口述/汇总-导入导出-mock 全同步）

改动范围：src/types/index.ts、src/pages/Procurement/ProcurementPlanPage.tsx、ProcurementPlanConfirmPage.tsx（新建）、src/components/layout/Sidebar.tsx、src/App.tsx、src/store/useStore.ts、mock 演示计划数据、src/pages/Procurement/ProcurementPlanSummaryPage.tsx、src/constants/procurementHelp.ts、src/constants/changelog.ts
不做什么：不动审批流引擎与既有审批配置、不动需求申请/确认两模块本身、不动需求台账与合同付款链路、不动报备制/审批制既有 planMode 语义

执行记录：
- 2026-12-25：需求提出（附客户模板），三轮澄清确认完成（分工口径/改造形态/字段范围/同步范围），方案 A 拍板，进入编码
- 2026-12-27：编码完成——types（PlanDetail 扩 15 个月度模板字段+状态 dept_pending、ProcurementPlan 扩确认人/时间/意见）、mock 6 条演示单按新口径改造（PL-DEMO2-01 dept_pending 双部门流转演示、04 报备制备案带确认人、05 年度草稿准备采购阶段留空、06 新增月度草稿完整绿列示例）、store persist v47 迁移（按 id 排重替换 plans）、申请页月度 30 列绿白双区表格+年度分工只读化+采购方式非必填+CSV 月度 30 列双轨、新建确认管理页（白列/准备采购阶段补填+送审/备案/驳回）、菜单路由+汇总页状态筛选与统一招采方式列、help plan 重写+planConfirm 新章节、changelog 4 条目；tsc 通过、build 通过
- 2026-12-27：commit c8a5b4b（编码）+ 6bff10d（changelog hash 回填）；COS 部署成功（140/140，index.html Cache-Control: no-cache + Content-Disposition: inline 线上验证通过）；GitHub push（main 3 个 commit + gh-pages 20bfb80）因本机代理未启动暂挂起，待代理恢复后补推

自检结果：
- 已完成：拆解 8 项全部落地（月度 30 列对齐/双部门分页填报与状态流转/年度分工+采购方式非必填/菜单路由/汇总同步/CSV 双轨/mock+v47/help+changelog）
- 有遗漏：GitHub 远端推送待代理恢复补推（本地 commit 齐全，COS 线上已生效，不影响功能使用）

---

需求 #24：新增调拨出库页「作业项汇总」增加作业项目总数/调拨领料总数可点击查看汇总明细
提出日期：2026-12-27
状态：已完成

需求原文：
> 你读取会展项目源码。这就是会展仓库管理模块网页版的实际开发开发出来的项目。
> 现在要在新增调拨出库页面中的作业项汇总数据中，作业项目的总数，调拨领料的总数。点击查看到各个作业项的汇总数，各个调拨领料物资的汇总数。理解需求，给我方案。

规范化描述：
- 功能背景：展会物资调拨管理→调拨出库→新增调拨单·领料全屏页已有「作业项汇总」折叠抽屉（统计条：已选 N 项 · 合计 M 种物资 · X 项库存不足 · Y 项未配置物资），统计数字为纯文字不可点击，无法查看每个作业项/每种物资的汇总明细
- 核心诉求：在作业项汇总数据中增加「作业项目总数」「调拨领料总数」两个可点击入口；点击分别查看各个作业项的汇总数、各个调拨领料物资的汇总数（弹窗 Modal 展示）
- 约束条件：仅改新增调拨出库页面（编辑调拨单复用同一视图）；数据由当前编辑中的明细实时反算，不新增持久化字段；不改现有作业项汇总分组与库存校验逻辑；不动打印、调拨入库/还库、列表页

口径（用户 2026-12-27 AskUserQuestion 拍板）：
- 作业项目总数 = 两个都展示：作业项个数（workItemSummary.length，按 workItemName 去重、仅含有关联工单的作业项）+ 作业数量合计（Σ workItemSummary[].workItemQty）
- 调拨领料总数 = 两个都展示：物资种数（按 productId 去重，含手工添加物资）+ 调拨数量合计（Σ d.quantity，与底部栏「合计 X 件」同源）
- 查看方式 = 弹窗 Modal 表格展示
- 汇总表列 = 名称+数量+来源：各作业项（序号/作业项目/汇总数量/来源工单号）；各物资（序号/物资名称/规格/单位/汇总调拨数量）

需求拆解：
1. [作业项目总数入口] — [功能新增] — [P0] — 验收标准：统计条显示「作业项目总数：N 项 · 作业数量合计 X」，可点击打开「各作业项汇总」弹窗
2. [调拨领料总数入口] — [功能新增] — [P0] — 验收标准：统计条显示「调拨领料总数：M 种 · 调拨数量合计 Y 件」，可点击打开「各调拨领料物资汇总」弹窗
3. [各作业项汇总弹窗] — [功能新增] — [P0] — 验收标准：弹窗表格列 = 序号 | 作业项目 | 汇总数量（作业数量）| 来源工单号；顶部小计与统计条一致
4. [各调拨领料物资汇总弹窗] — [功能新增] — [P0] — 验收标准：弹窗表格列 = 序号 | 物资名称 | 规格 | 单位 | 汇总调拨数量（同一物资跨作业项合并为一行）；顶部小计与统计条一致
5. [原有逻辑不动] — [约束] — [P0] — 验收标准：折叠抽屉原表格、状态点（✓/缺/未配）、库存不足/未配置计数、删除/清空/追加物资行为全部不变

方案对比与选型

现状快照：
- 已有：作业项汇总折叠抽屉（统计条 + 展开表格：作业项目/数量/来源工单/状态/操作）；workItemSummary 按作业项名称分组（workItemQty/workOrderCodes/workOrderIds）；details 明细含 productId/productName/规格/单位/quantity/workOrderId/workItemName/workOrderQty；底部栏「共 N 个作业项 · M 种物资 · 合计 totalQuantity 件」
- 不具备：作业项目总数/调拨领料总数的可点击入口；两个汇总弹窗；按 productId 聚合的物资汇总（当前为"作业项 × 物资"行，同一物资跨作业项重复）
- 参考（实际项目源码 exhibition-web）：transferOrderPrintTemplate.js 打印「一、作业项汇总」= 序号/作业项目/作业分类/工单号/作业数量/摊位号，「二、领取物资汇总」= 物资编码/物资名称/规格型号/单位/数量/备注；transferOrder/index.vue 调拨单弹窗为工单明细表 + 调拨明细表结构

方案对比：
- 方案 A：统计条两个总数做成可点击统计块。实现路径：把「已选 N 项」「合计 M 种物资」升级为两个可点击块（作业项目总数 N 项·数量合计 X / 调拨领料总数 M 种·数量合计 Y），点击分别弹 Modal。优点：入口就在用户指出的汇总位置、改动集中（1 文件）、不破坏现有布局与折叠交互。缺点：统计条文案略多、窄屏可能换行
- 方案 B：抽屉内新增两张统计卡片。实现路径：作业项汇总抽屉体顶部加两张数字卡片，点击卡片弹 Modal。优点：更醒目、看板感强。缺点：需展开抽屉才看到、占垂直空间、改动稍大
- 方案 C：标题条右侧加两个按钮。实现路径：+ 工单/清空旁加汇总按钮，点击弹 Modal。优点：左侧统计条不动。缺点：按钮含义不直观、右侧按钮变多

推荐方案：方案 A，理由：入口就在用户红框圈出的作业项汇总数据位置，改动小、与现有 Modal 风格一致
最终选定：方案 A（用户 2026-12-27 AskUserQuestion 确认，同时确认物资种数按 productId 去重、作业数量合计=Σ 作业项数量）

改动范围：src/pages/Stock/ExhibitionTransferOutbound.tsx（统计条改造 + materialSummary/作业数量合计计算 + 2 个汇总 Modal + helpContent 补充说明）、src/constants/changelog.ts（变更记录条目）
不做什么：不动调拨入库/调拨还库/打印模板/列表页；不改 workItemSummary 原分组口径与库存校验；不新增 store/types/mock 字段

执行记录：
- 2026-12-27：需求提出，现状调研（ExhibitionTransferOutbound.tsx + exhibition-web 实际项目源码），两轮 AskUserQuestion 澄清口径并拍板方案 A，进入编码
- 2026-12-27：编码完成——ExhibitionTransferOutbound.tsx：新增 workItemQtyTotal（Σ 作业项作业数量）与 materialSummary（按 productId 去重聚合：物资名称/规格/单位/合计数量，含无工单手工物资）；作业项汇总统计条原「已选 N 项 · 合计 M 种物资」升级为两个可点击统计块「作业项目总数 N 项 · 作业数量合计 X」「调拨领料总数 M 种 · 数量合计 Y 件」（按钮阻止冒泡不触发抽屉折叠）；新增「各作业项汇总」Modal（序号/作业项目/汇总数量/来源工单号+合计行）与「各调拨领料物资汇总」Modal（序号/物资名称/规格/单位/汇总调拨数量+合计行）；helpContent 新增「作业项汇总与汇总明细」章节；changelog 2026-12-27 组追加调拨出库条目；tsc 通过、build 通过
- 2026-12-27：commit 039806e（编码）+ 125deaa（changelog hash 回填）；COS 部署成功（140/140，index.html no-cache+inline；线上资源已更新为 index-BAMSYLqd.js）；GitHub push（main 039806e/125deaa 等 + gh-pages 0c68f55）因本机代理未启动暂挂起，待代理恢复后补推

改动清单：
- src/pages/Stock/ExhibitionTransferOutbound.tsx — 修改 — 统计条两个可点击总数块 + workItemQtyTotal/materialSummary 计算 + 两个汇总 Modal + helpContent 新章节
- src/constants/changelog.ts — 修改 — 2026-12-27 组追加调拨出库条目（commit 039806e）+ 当日摘要更新
- docs/requirements.md — 修改 — 需求 #24 章节落盘

自检结果：
- 已完成：拆解 5 项全部落地（作业项目总数入口/调拨领料总数入口/各作业项汇总弹窗/各调拨领料物资汇总弹窗/原有逻辑不动）；口径按用户拍板（两个都展示、物资按 productId 去重、作业数量合计=Σ 作业项数量、Modal 查看、名称+数量+来源列）；tsc/build 通过；COS 线上验证通过
- 有遗漏：GitHub 远端推送待代理恢复补推（本地 commit 齐全，COS 线上已生效，不影响功能使用）

---

需求 #25：新增调拨出库页「调拨领料总数」拆分显示电箱总数/其他总数（去合计数字）
提出日期：2026-12-27
状态：已完成

需求原文：
> 调拨领料中要把电箱单独显示出来多少。电箱总数多少，其他的总数多少。不用合计多少。理解需求，给我方案。（附截图红框圈住「调拨领料总数 18 种 · 数量合计 130 件」）

规范化描述：
- 功能背景：新增调拨单·领料页「作业项汇总」统计条的「调拨领料总数」块目前显示「N 种 · 数量合计 Y 件」，所有物资混在一起统计，看不出电箱类物资占多少
- 核心诉求：把「调拨领料总数」里的物资拆成电箱与其他两类分别显示数量总数（电箱总数多少、其他总数多少），不再显示合计数字
- 约束条件：仅改新增调拨出库页面（编辑调拨单共用）；数据由当前编辑明细实时反算；不动作业项目总数块、作业项表格、库存不足/未配置计数、弹窗底部合计行、明细编辑逻辑

口径（用户 2026-12-27 AskUserQuestion 拍板）：
- 电箱识别 = 物资名称含「电箱」（智慧电箱/配电箱/电箱…），排除配件（名称含「插销/螺丝」等配件词的，如移动电箱门插销、移动电箱零地排螺丝）
- 统计维度 = 按数量合计（件）：电箱类物资调拨数量合计 / 其他物资调拨数量合计（X+Y=原数量合计）
- 「不用合计多少」= 统计块去掉「数量合计 Y 件」合计数字，只显示电箱总数和其他总数
- 弹窗同步分类 = 弹窗物资汇总表增加「类别」列（电箱/其他徽章），电箱行排在前面

需求拆解：
1. [调拨领料总数统计块拆分电箱/其他] — [功能修改] — [P0] — 验收标准：统计块由「调拨领料总数 18 种 · 数量合计 130 件」改为「调拨领料总数 电箱 X 件 · 其他 Y 件」（去掉种数与合计数字），点击仍打开「各调拨领料物资汇总」弹窗
2. [电箱识别口径] — [功能新增] — [P0] — 验收标准：物资名称含「电箱」（智慧电箱/配电箱/电箱…）算电箱，名称含「插销/螺丝」等配件的排除；X+Y=原数量合计
3. [弹窗物资汇总表同步分类] — [功能优化] — [P1] — 验收标准：弹窗表格增加「类别」列（电箱/其他徽章），电箱行排在前面；顶部小计同步显示 共 N 种物资 · 电箱 X 件 · 其他 Y 件
4. [原有逻辑不动] — [约束] — [P0] — 验收标准：作业项目总数块、作业项表格、库存不足/未配置计数、弹窗底部合计行、明细编辑全部不变

方案对比与选型

现状快照：已有「调拨领料总数」可点击统计块（N 种 · 数量合计 Y 件）与「各调拨领料物资汇总」弹窗（序号/物资名称/规格/单位/汇总调拨数量+合计行）；materialSummary 按 productId 聚合；物资数据里名称含"电箱"的有智慧电箱/配电箱（本体）与移动电箱门插销/移动电箱零地排螺丝（配件）

方案对比：
- 方案 A：统计块内直接拆分。实现路径：统计块文案改为「电箱 X 件 · 其他 Y 件」；新增 isBoxMaterial 判定与 boxQty/otherQty 计算；弹窗加「类别」列并电箱排前。优点：就在用户红框圈住的调拨领料总数块内、直观、改动集中。缺点：统计块文案变长一点
- 方案 B：拆成两个独立统计块（电箱总数/其他总数，各自可点击弹窗）。优点：可分别看明细。缺点：统计条更挤、多两个弹窗、偏离用户原话
- 方案 C：只在弹窗加类别列、统计块不改。优点：改动最小。缺点：统计条上看不到电箱多少，不满足诉求

推荐方案：方案 A，理由：用户要求"调拨领料中把电箱单独显示出来"，入口就在调拨领料总数块里，点击弹窗仍可看全部物资明细并按类别区分
最终选定：方案 A（用户 2026-12-27 AskUserQuestion 确认，同时确认弹窗电箱排前）

改动范围：src/pages/Stock/ExhibitionTransferOutbound.tsx（统计块文案 + isBoxMaterial/boxQty/otherQty 计算 + 弹窗类别列/排序/小计 + helpContent 补充）、src/constants/changelog.ts（变更记录条目）
不做什么：不改作业项目总数块、作业项表格、库存不足/未配置计数、弹窗底部合计行、明细编辑逻辑；不新增 store/types/mock 字段

执行记录：
- 2026-12-27：需求提出（附截图），AskUserQuestion 两轮澄清口径（电箱=名称含电箱排除配件、按数量合计件、去合计数字、弹窗同步分类、电箱排前）并拍板方案 A，落盘 docs/requirements.md 需求 #25 章节
- 2026-12-27：编码完成（bb325e6），npx tsc --noEmit 通过，npm run build 构建成功，changelog hash 回填 ae9ef88
- 2026-12-27：COS 部署 140/140 成功（线上 index-BkjKYdDV.js 校验通过：统计条「调拨领料总数 电箱 X 件 · 其他 Y 件」、isBoxMaterial 排除词表、弹窗小计/类别列/电箱橙色徽章/其他灰色徽章/排序/colSpan=5 合计行均在）；GitHub main 推送 ae9ef88、gh-pages 4e58f37 forced update，GitHub Pages 线上 JS 校验通过
- 2026-12-27：回填需求文档执行记录/改动清单/自检结果

改动清单：
- src/pages/Stock/ExhibitionTransferOutbound.tsx — 修改 — 新增 isBoxMaterial 电箱判定（名称含「电箱」且排除插销/螺丝/配件）；新增 boxQty/otherQty/sortedMaterialSummary 计算；统计条「调拨领料总数」改「电箱 X 件 · 其他 Y 件」（去种数与合计数字）；物资汇总弹窗顶部小计改「共 N 种物资 · 电箱 X 件 · 其他 Y 件」、表格加「类别」列（电箱橙色徽章/其他灰色徽章）、电箱行排前、tfoot colSpan 4→5（保留合计行）；helpContent「作业项汇总与汇总明细」章节同步电箱/其他口径
- src/constants/changelog.ts — 修改 — 2026-12-27 组追加调拨出库条目（bb325e6）+ 当日摘要补需求 #25
- src/constants/changelog.generated.ts — 修改 — 构建自动生成（含 4caf70d 提交明细与生成时间）
- docs/requirements.md — 修改 — 需求 #25 章节落盘与执行记录/改动清单/自检结果回填

自检结果：
- 已完成：需求拆解 4 条全部落地——①统计块改「调拨领料总数 电箱 X 件 · 其他 Y 件」去种数与合计数字、点击仍弹窗；②isBoxMaterial 名称含「电箱」且排除插销/螺丝/配件，boxQty+otherQty=原数量合计；③弹窗顶部小计同步、加「类别」列徽章、电箱行排前、底部合计行保留（colSpan=5）；④作业项目总数块/作业项表格/库存不足与未配置计数/明细编辑逻辑未动；tsc/build 通过，COS/GitHub main/gh-pages 三通道线上校验通过
- 有遗漏：无

---

需求 #26：作业项汇总统计同步按电箱/其他拆分显示（作业项名称含「电箱」）
提出日期：2026-12-27
状态：已完成

需求原文：
> 作业项中的电箱在统计时，也要做同样的处理。理解需求，给我方案。

规范化描述：
- 功能背景：需求 #25 已把「调拨领料总数」拆成电箱/其他两类并同步物资汇总弹窗，但同一统计条上的「作业项目总数 N 项 · 作业数量合计 X」仍混在一起统计，看不出作业项里电箱有多少
- 核心诉求：把「作业项目总数」也做同样处理——电箱单独显示多少、其他多少，不再显示合计数字；点击弹窗「各作业项汇总」同步按类别区分
- 约束条件：仅改新增/编辑调拨单·领料页的作业项汇总统计条与各作业项汇总弹窗；不改调拨领料总数块（#25 已完成）、作业项折叠抽屉表格、库存不足/未配置计数、底部栏、打印、明细编辑逻辑；不新增 store/types/mock 字段

口径（用户 2026-12-27 AskUserQuestion 拍板）：
- 电箱识别 = 作业项名称含「电箱」（电箱220V室内/电箱220V室外/电箱380V/400A/电箱配置…），其余（智慧模块/智能模块/音响调试/投影仪作业…）算其他
- 统计维度 = 按作业项个数（项）：电箱类作业项个数 / 其他类作业项个数（X+Y=原作业项总数 N），统计块去掉「N 项 · 作业数量合计 X」
- 弹窗同步分类 = 弹窗顶部小计按项数拆分「共 N 个作业项 · 电箱 X 项 · 其他 Y 项」；表格加「类别」列（电箱/其他徽章）；电箱作业项排前；底部合计行保留（作业数量合计）

需求拆解：
1. [作业项目总数统计块拆分电箱/其他项数] — [功能修改] — [P0] — 验收标准：统计条「作业项目总数 N 项 · 作业数量合计 X」改为「作业项目总数 电箱 X 项 · 其他 Y 项」，X+Y=N，点击仍打开「各作业项汇总」弹窗
2. [作业项电箱判定] — [功能新增] — [P0] — 验收标准：新增 isBoxWorkItem(name)（作业项名称含「电箱」算电箱），智慧模块/智能模块/音响调试等算其他
3. [各作业项汇总弹窗同步分类] — [功能优化] — [P1] — 验收标准：顶部小计改「共 N 个作业项 · 电箱 X 项 · 其他 Y 项」；表格加「类别」列（电箱橙色徽章/其他灰色徽章）；电箱作业项排前；底部合计行保留（作业数量合计不变，colSpan 2→3）
4. [原有逻辑不动] — [约束] — [P0] — 验收标准：调拨领料总数块（#25）、作业项折叠抽屉表格、库存不足/未配置计数、底部栏、明细编辑全部不变

方案对比与选型

现状快照：已有「作业项目总数 N 项 · 作业数量合计 X」可点击统计块 + 「各作业项汇总」Modal（序号/作业项目/汇总数量/来源工单+合计行）；workItemSummary 按 workItemName 去重聚合；物资侧已有 isBoxMaterial 与电箱/其他徽章样式可复用；不具备作业项分类判定、分类计数、弹窗类别列与排序

方案对比：
- 方案 A：复用需求 #25 同款改造模式。实现路径：模块级新增 isBoxWorkItem(name)（名称含「电箱」）；基于 workItemSummary 计算 boxItemCount/otherItemCount（项数）与 sortedWorkItemSummary（电箱排前）；统计块改「作业项目总数 电箱 X 项 · 其他 Y 项」；弹窗顶部小计/类别列/排序/tfoot colSpan 2→3 同步。优点：与 #25 完全同款设计语言、改动集中在单文件、交互入口不变。缺点：统计块文案略长
- 方案 B：统计块拆成两个独立按钮（电箱作业项 X 项 / 其他作业项 Y 项），各自点击弹分类明细。优点：可直接看分类明细。缺点：统计条更挤、需多弹窗或过滤逻辑，偏离 #25 已定同款处理
- 方案 C：只在弹窗加类别列，统计块不改。优点：改动最小。缺点：统计条看不到电箱项数，不满足诉求

推荐方案：方案 A，理由：与需求 #25 方案 A 同款交互与视觉，改动集中、入口不变，弹窗仍可看全量并按类别区分
最终选定：方案 A（用户 2026-12-27 AskUserQuestion 确认；弹窗顶部小计按项数口径）

改动范围：src/pages/Stock/ExhibitionTransferOutbound.tsx（isBoxWorkItem + boxItemCount/otherItemCount/sortedWorkItemSummary + 统计块文案 + 各作业项汇总弹窗类别列/小计/排序/tfoot + helpContent 同步）、src/constants/changelog.ts（追加条目）
不做什么：不改调拨领料总数块（#25）、作业项折叠抽屉表格、库存不足/未配置计数、底部栏、打印、明细编辑逻辑；不新增 store/types/mock 字段

执行记录：
- 2026-12-27：需求提出，AskUserQuestion 两轮澄清（电箱=名称含电箱、按项数拆分、弹窗同步分类、方案 A、弹窗小计按项数），落盘需求 #26 章节，进入编码
- 2026-12-27：编码完成（4acfbe9），npx tsc --noEmit 通过，npm run build 构建成功，changelog hash 回填 fba5add
- 2026-12-27：COS 部署 140/140 成功（线上 index-oZmefhoM.js 校验通过：统计条「作业项目总数 电箱 X 项 · 其他 Y 项」、isBoxWorkItem 编译函数、弹窗小计/类别列/电箱橙色徽章/其他灰色徽章/排序/colSpan=3 合计行均在）；GitHub main 推送 fba5add、gh-pages 0e9c31b forced update，Actions 部署成功，Pages 线上 JS（index-C8weRH4E.js）校验通过
- 2026-12-27：回填需求文档执行记录/改动清单/自检结果

改动清单：
- src/pages/Stock/ExhibitionTransferOutbound.tsx — 修改 — 新增 isBoxWorkItem 电箱作业项判定（名称含「电箱」）；新增 boxItemCount/otherItemCount/sortedWorkItemSummary 计算；统计条「作业项目总数」改「电箱 X 项 · 其他 Y 项」（按项数，去作业数量合计）；各作业项汇总弹窗顶部小计改「共 N 个作业项 · 电箱 X 项 · 其他 Y 项」、表格加「类别」列（电箱橙色徽章/其他灰色徽章）、电箱作业项排前、tfoot colSpan 2→3（保留合计行：作业数量合计）；helpContent「作业项汇总与汇总明细」章节同步作业项电箱/其他口径
- src/constants/changelog.ts — 修改 — 2026-12-27 组追加调拨出库条目（4acfbe9）+ 当日摘要补需求 #26
- src/constants/changelog.generated.ts — 修改 — 构建自动生成
- docs/requirements.md — 修改 — 需求 #26 章节落盘与执行记录/改动清单/自检结果回填

自检结果：
- 已完成：需求拆解 4 条全部落地——①统计块改「作业项目总数 电箱 X 项 · 其他 Y 项」，X+Y=原作业项总数 N，点击仍弹窗；②isBoxWorkItem 作业项名称含「电箱」算电箱（电箱220V室内/室外、电箱380V/400A、电箱配置等），智慧模块/智能模块/音响调试等算其他；③弹窗顶部小计按项数拆分、加「类别」列徽章、电箱作业项排前、底部合计行保留（colSpan=3，作业数量合计不变）；④调拨领料总数块（#25）/作业项折叠抽屉表格/库存不足与未配置计数/底部栏/明细编辑逻辑未动；tsc/build 通过，COS/GitHub main/gh-pages/Actions Pages 线上校验通过
- 有遗漏：无
