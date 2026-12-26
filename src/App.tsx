import { useEffect } from "react";
import { HashRouter as Router, Routes, Route } from "react-router-dom";
import { useStore } from "@/store/useStore";
import { build1125Demo, build1126Demo } from "@/mock/data";
import AppLayout from "@/components/layout/AppLayout";
import WarehousePage from "@/pages/Basic/Warehouse";
import PositionPage from "@/pages/Basic/Position";
import CategoryPage from "@/pages/Basic/Category";
import ProductPage from "@/pages/Basic/Product";
import ProductApplicationPage from "@/pages/Basic/ProductApplication";
import ImplementationProjectPage from "@/pages/Basic/ImplementationProjectPage";
import ServiceProjectPage from "@/pages/Basic/ServiceProjectPage";
import WorkOrderProductConfigPage from "@/pages/Basic/WorkOrderProductConfig";
import ServiceCategoryPage from "@/pages/Basic/ServiceCategory";
import ServiceProductPage from "@/pages/Basic/ServiceProduct";
import ServiceApplicationPage from "@/pages/Basic/ServiceApplication";
import PaymentAccountPage from "@/pages/Basic/PaymentAccount";
import InvoiceManagementPage from "@/pages/Finance/InvoiceManagementPage";
import InboundPage from "@/pages/Inbound/InboundPage";
import OutboundPage from "@/pages/Outbound/OutboundPage";
import ReturnPage from "@/pages/Outbound/ReturnPage";
import ReturnStockPage from "@/pages/Outbound/ReturnStockPage";
import ScrapOutboundPage from "@/pages/Outbound/ScrapOutboundPage";
import DamagedOutboundPage from "@/pages/Outbound/DamagedOutboundPage";
import StockQueryPage from "@/pages/Stock/StockQuery";
import StockCheckPage from "@/pages/Stock/StockCheck";
import StockTransactionPage from "@/pages/Stock/StockTransaction";
import StockTransferPage from "@/pages/Stock/StockTransfer";
import ExhibitionTransferOutboundPage from "@/pages/Stock/ExhibitionTransferOutbound";
import ExhibitionTransferInboundPage from "@/pages/Stock/ExhibitionTransferInbound";
import ExhibitionTransferReturnPage from "@/pages/Stock/ExhibitionTransferReturn";
import ExhibitionTransferApprovalOutboundPage from "@/pages/Stock/ExhibitionTransferApprovalOutbound";
import ExhibitionTransferApprovalInboundPage from "@/pages/Stock/ExhibitionTransferApprovalInbound";
import StockReportPage from "@/pages/Report/StockReport";
import InboundReportPage from "@/pages/Report/InboundReport";
import OutboundReportPage from "@/pages/Report/OutboundReport";
import InboundDetailReport from "@/pages/Report/InboundDetailReport";
import OutboundDetailReport from "@/pages/Report/OutboundDetailReport";
import LowValueAgingReportPage from "@/pages/Report/LowValueAgingReport";
import StockSluggishReportPage from "@/pages/Report/StockSluggishReport";
import AssetListPage from "@/pages/Report/Asset/AssetList";
import AssetInboundPage from "@/pages/Report/Asset/AssetInbound";
import AssetRequisitionPage from "@/pages/Report/Asset/AssetRequisition";
import AssetReturnPage from "@/pages/Report/Asset/AssetReturn";
import AssetTransferPage from "@/pages/Report/Asset/AssetTransfer";
import AssetScrapPage from "@/pages/Report/Asset/AssetScrap";
import AssetLossPage from "@/pages/Report/Asset/AssetLoss";

import AssetReportPage from "@/pages/Report/Asset/AssetReport";
import MeetingNotesPage from "@/pages/Report/Asset/MeetingNotes";
import ExhibitionRequisitionReport from "@/pages/Report/ExhibitionRequisitionReport";
import ExhibitionRequisitionDetailReport from "@/pages/Report/ExhibitionRequisitionDetailReport";
import BusinessFlowChart from "@/pages/Report/BusinessFlowChart";
// 采购管理模块
import ProcurementPlanPage from "@/pages/Procurement/ProcurementPlanPage";
import ProcurementPlanConfirmPage from "@/pages/Procurement/ProcurementPlanConfirmPage";
import ProcurementDemandPage from "@/pages/Procurement/ProcurementDemandPage";
import ProcurementDemandConfirmPage from "@/pages/Procurement/ProcurementDemandConfirmPage";
import ProcurementDemandLedgerPage from "@/pages/Procurement/ProcurementDemandLedgerPage";
import ProcurementBiddingLedgerPage from "@/pages/Procurement/ProcurementBiddingLedgerPage";
import ContractLedgerPage from "@/pages/Procurement/ContractLedgerPage";
import ContractIncomeLedgerPage from "@/pages/Procurement/ContractIncomeLedgerPage";
import ContractExpenseLedgerPage from "@/pages/Procurement/ContractExpenseLedgerPage";
import ContractProcurementPage from "@/pages/Procurement/ContractProcurementPage";
import ContractNonProcurementPage from "@/pages/Procurement/ContractNonProcurementPage";
import ContractExhibitionPage from "@/pages/Procurement/ContractExhibitionPage";
import ContractPaymentRequestPage from "@/pages/Procurement/ContractPaymentRequestPage";
import ExpenseReimbursementPage from "@/pages/Procurement/ExpenseReimbursementPage";
import LoanRequestPage from "@/pages/Finance/LoanRequestPage";
import RepaymentRequestPage from "@/pages/Finance/RepaymentRequestPage";
import NonContractPaymentPage from "@/pages/Procurement/NonContractPaymentPage";
import SupplierAgentPage from "@/pages/Procurement/SupplierAgentPage";
import ContractArchivePage from "@/pages/Procurement/ContractArchivePage";
import ContractPerformancePage from "@/pages/Procurement/ContractPerformancePage";
import EvaluationRecordPage from "@/pages/Procurement/EvaluationRecordPage";
import ProcurementOrderPage from "@/pages/Procurement/ProcurementOrderPage";
import SupplierPage from "@/pages/Procurement/SupplierPage";
import ProcurementInspectionPage from "@/pages/Procurement/ProcurementInspectionPage";
import CompetitiveBiddingPage from "@/pages/Procurement/CompetitiveBiddingPage";
import SupplierQuotePage from "@/pages/Procurement/SupplierQuotePage";
import SupplierQuoteSimulator from "@/pages/Procurement/SupplierQuoteSimulator";
import WebsiteInfoPage from "@/pages/Procurement/WebsiteInfoPage";
import ContractTemplatePage from "@/pages/Procurement/ContractTemplatePage";
import ProcurementAlertDashboard from "@/pages/Procurement/ProcurementAlertDashboard";
import ProcurementFunctionDocs from "@/pages/Procurement/ProcurementFunctionDocs";
import ChangelogPage from "@/pages/ChangelogPage";
import ApprovalFlowConfigPage from "@/pages/Procurement/ApprovalFlowConfigPage";
import ApprovalFlowInstancePage from "@/pages/Procurement/ApprovalFlowInstancePage";
import ContractPurchaseOrderPage from "@/pages/Procurement/ContractPurchaseOrderPage";
import ProcurementPlanSummaryPage from "@/pages/Procurement/ProcurementPlanSummaryPage";
import EvaluationTemplatePage from "@/pages/Procurement/EvaluationTemplatePage";
import EvaluationExecutePage from "@/pages/Procurement/EvaluationExecutePage";

export default function App() {
  // 🆕 1125 测试数据启动注入：无论 localStorage 缓存什么版本，store 里没有 1125 数据就自动补齐
  // 覆盖：需求(明细级多中标) → 工单(报价+定标) → 合同(按中标记录签约，前5条已占用用于验证锁定)
  useEffect(() => {
    const s = useStore.getState();
    const existing = s.procurementDemands.filter((d) => d.id.startsWith("DEM-1125"));
    if (existing.length >= 10) return;
    const demo = build1125Demo();
    useStore.setState({
      suppliers: [...s.suppliers.filter((x) => !x.id.startsWith("SUP-1125")), ...demo.suppliers] as any,
      procurementDemands: [...s.procurementDemands.filter((x) => !x.id.startsWith("DEM-1125")), ...demo.demands] as any,
      biddings: [...s.biddings.filter((x) => !x.id.startsWith("BID-1125")), ...demo.biddings] as any,
      contractLedgers: [...s.contractLedgers.filter((x) => !x.id.startsWith("CL-1125")), ...demo.contracts] as any,
    } as any);
  }, []);

  // 🆕 1126 测试数据启动注入：报价「明细级采纳」三端联动演示（工单×2 + 报价单×5，部分采纳 partial 场景）
  useEffect(() => {
    const s = useStore.getState();
    if (s.procurementDemands.some((d) => d.id.startsWith("DEM-1126"))) return;
    const demo = build1126Demo();
    useStore.setState({
      procurementDemands: [...s.procurementDemands.filter((x) => !x.id.startsWith("DEM-1126")), ...demo.demands] as any,
      biddings: [...s.biddings.filter((x) => !x.id.startsWith("BID-1126")), ...demo.biddings] as any,
      supplierQuotes: [...(s.supplierQuotes || []).filter((x: any) => !String(x.id).startsWith("SQ-1126")), ...demo.quotes] as any,
    } as any);
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<StockQueryPage />} />

          {/* 基础资料 */}
          <Route path="basic/warehouse" element={<WarehousePage />} />
          <Route path="basic/position" element={<PositionPage />} />
          <Route path="basic/category" element={<CategoryPage />} />
          <Route path="basic/product" element={<ProductPage />} />
          <Route path="basic/product-application" element={<ProductApplicationPage />} />
          <Route path="basic/implementation-project" element={<ImplementationProjectPage />} />
          <Route path="basic/service-project" element={<ServiceProjectPage />} />
          <Route path="basic/workorder-product-config" element={<WorkOrderProductConfigPage />} />
          <Route path="basic/service-category" element={<ServiceCategoryPage />} />
          <Route path="basic/service-product" element={<ServiceProductPage />} />
          <Route path="finance/payment-account" element={<PaymentAccountPage />} />
          <Route path="finance/loan-request" element={<LoanRequestPage />} />
          <Route path="finance/repayment-request" element={<RepaymentRequestPage />} />
          <Route path="finance/invoice-management" element={<InvoiceManagementPage />} />
          <Route path="basic/service-application" element={<ServiceApplicationPage />} />

          {/* 入库管理 */}
          <Route path="inbound/purchase" element={<InboundPage type="purchase" />} />
          <Route path="inbound/production" element={<InboundPage type="production" />} />
          <Route path="inbound/return-inbound" element={<ReturnPage />} />
          <Route path="inbound/return-stock" element={<ReturnStockPage />} />

          {/* 出库管理 */}
          <Route path="outbound/lowvalue" element={<OutboundPage type="lowvalue" />} />
          <Route path="outbound/exhibition" element={<OutboundPage type="exhibition" />} />
          <Route path="outbound/scrap" element={<ScrapOutboundPage />} />
          <Route path="outbound/damaged" element={<DamagedOutboundPage />} />

          {/* 库存管理 */}
          <Route path="stock/query" element={<StockQueryPage />} />
          <Route path="stock/check" element={<StockCheckPage />} />
          <Route path="stock/transaction" element={<StockTransactionPage />} />
          <Route path="stock/exhibition-transfer-outbound" element={<ExhibitionTransferOutboundPage />} />
          <Route path="stock/exhibition-transfer-inbound" element={<ExhibitionTransferInboundPage />} />
          <Route path="stock/exhibition-transfer-return" element={<ExhibitionTransferReturnPage />} />
          <Route path="stock/exhibition-transfer-approval-outbound" element={<ExhibitionTransferApprovalOutboundPage />} />
          <Route path="stock/exhibition-transfer-approval-inbound" element={<ExhibitionTransferApprovalInboundPage />} />
          <Route path="stock/transfer" element={<StockTransferPage />} />

          {/* 固定资产管理 */}
          <Route path="asset/list" element={<AssetListPage />} />
          <Route path="asset/inbound" element={<AssetInboundPage />} />
          <Route path="asset/requisition" element={<AssetRequisitionPage />} />
          <Route path="asset/return" element={<AssetReturnPage />} />
          <Route path="asset/transfer" element={<AssetTransferPage />} />
          <Route path="asset/scrap" element={<AssetScrapPage />} />
          <Route path="asset/loss" element={<AssetLossPage />} />
          <Route path="asset/report" element={<AssetReportPage />} />
          <Route path="asset/meeting-notes" element={<MeetingNotesPage />} />

          {/* 采购管理 */}
          <Route path="procurement/plan" element={<ProcurementPlanPage />} />
          <Route path="procurement/plan-confirm" element={<ProcurementPlanConfirmPage />} />
          <Route path="procurement/plan-summary" element={<ProcurementPlanSummaryPage />} />
          <Route path="procurement/flow-instance" element={<ApprovalFlowInstancePage />} />
          <Route path="procurement/demand" element={<ProcurementDemandPage />} />
          <Route path="procurement/demand-confirm" element={<ProcurementDemandConfirmPage />} />
          <Route path="procurement/demand-ledger" element={<ProcurementDemandLedgerPage />} />
          <Route path="procurement/contract" element={<ContractLedgerPage />} />
          <Route path="procurement/contract-income" element={<ContractIncomeLedgerPage />} />
          <Route path="procurement/contract-expense" element={<ContractExpenseLedgerPage />} />
          <Route path="procurement/contract-procurement" element={<ContractProcurementPage />} />
          <Route path="procurement/contract-non-procurement" element={<ContractNonProcurementPage />} />
          <Route path="procurement/contract-exhibition" element={<ContractExhibitionPage />} />
          <Route path="procurement/contract-performance" element={<ContractPerformancePage />} />
          <Route path="procurement/contract-eval-record" element={<EvaluationRecordPage defaultType="contract_performance" />} />
          <Route path="procurement/contract-archive" element={<ContractArchivePage />} />
          <Route path="procurement/contract-purchase-order" element={<ContractPurchaseOrderPage />} />
          <Route path="procurement/contract-payment-request" element={<ContractPaymentRequestPage />} />
          <Route path="procurement/expense-reimbursement" element={<ExpenseReimbursementPage />} />
          <Route path="procurement/non-contract-payment" element={<NonContractPaymentPage />} />
          <Route path="procurement/supplier-agent" element={<SupplierAgentPage />} />
          <Route path="procurement/order" element={<ProcurementOrderPage />} />
          <Route path="procurement/supplier" element={<SupplierPage />} />
          <Route path="procurement/inspection" element={<ProcurementInspectionPage />} />
          <Route path="procurement/bidding" element={<CompetitiveBiddingPage />} />
          <Route path="procurement/supplier-quote" element={<SupplierQuotePage />} />
          <Route path="procurement/supplier-quote/simulator" element={<SupplierQuoteSimulator />} />
          <Route path="procurement/bidding-ledger" element={<ProcurementBiddingLedgerPage />} />
          <Route path="procurement/website-info" element={<WebsiteInfoPage />} />
          <Route path="alert/dashboard" element={<ProcurementAlertDashboard />} />
          <Route path="procurement/contract-template" element={<ContractTemplatePage />} />
          <Route path="procurement/function-docs" element={<ProcurementFunctionDocs />} />
          <Route path="changelog" element={<ChangelogPage />} />
          <Route path="procurement/approval-flow" element={<ApprovalFlowConfigPage />} />
          <Route path="procurement/evaluation-template" element={<EvaluationTemplatePage />} />
          <Route path="procurement/evaluation-execute" element={<EvaluationExecutePage />} />
          <Route path="procurement/evaluation-record" element={<EvaluationRecordPage />} />

          {/* 报表管理 */}
          <Route path="report/stock" element={<StockReportPage />} />
          <Route path="report/inbound" element={<InboundReportPage />} />
          <Route path="report/outbound" element={<OutboundReportPage />} />
          <Route path="report/exhibition-requisition" element={<ExhibitionRequisitionReport />} />
          <Route path="report/exhibition-requisition-detail" element={<ExhibitionRequisitionDetailReport />} />
          <Route path="report/inbound-detail" element={<InboundDetailReport />} />
          <Route path="report/outbound-detail" element={<OutboundDetailReport />} />
          <Route path="report/aging" element={<LowValueAgingReportPage />} />
          <Route path="report/sluggish" element={<StockSluggishReportPage />} />
          <Route path="report/business-flow" element={<BusinessFlowChart />} />
        </Route>
      </Routes>
    </Router>
  );
}
