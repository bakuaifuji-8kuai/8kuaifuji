import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import Modal from '@/components/common/Modal';
import { PrimaryButton, DefaultButton } from '@/components/common/Button';
import type { ContractLedger, EvaluationRecord } from '@/types';

interface ContractPickerModalProps {
  open: boolean;
  onClose: () => void;
  /** 候选合同（外部先过滤好）：performance 模式=勾选履约评价且评估通过；general 模式=招采/非招采中资金流出且执行中 */
  contracts: ContractLedger[];
  /** 履约评估记录（performance 模式用于展示每份合同的最新评估状态；general 模式可省略） */
  evaluationRecords?: EvaluationRecord[];
  /** 已经选中的合同 id */
  selectedId: string | null;
  /** 确认选择，返回选中的合同 id（单选） */
  onConfirm: (id: string | null) => void;
  title?: string;
  /** 🆕 弹框模式：performance=非合同付款（履约评价视角，默认，向后兼容）；general=合同付款申请（支出类执行中合同）；non_contract=非合同付款申请（招采履约评价合格 + 非招采收取履约保证金混合候选） */
  mode?: 'performance' | 'general' | 'non_contract';
}

/**
 * 合同选择弹框（单选）：
 * - performance 模式（默认）：候选 = 勾选了履约评价 且 履约评估记录（contract_performance）已审批通过的合同
 * - general 模式：候选 = 招采/非招采中资金流向为流出（支出）且执行中的合同
 * - non_contract 模式：候选 = 招采类（履约评价 + 评估合格）+ 非招采类（收取履约保证金）混合列表，来源徽章区分
 * 支持关键字模糊搜索（合同编号/名称/供应商单位），表格勾选。
 */
export default function ContractPickerModal({
  open,
  onClose,
  contracts,
  evaluationRecords,
  selectedId,
  onConfirm,
  title = '选择合同（非合同付款）',
  mode = 'performance',
}: ContractPickerModalProps) {
  const [keyword, setKeyword] = useState('');
  const [tempSelected, setTempSelected] = useState<string | null>(selectedId);

  // 每次 open 时重置搜索与勾选
  useMemo(() => {
    if (open) {
      setKeyword('');
      setTempSelected(selectedId);
    }
  }, [open, selectedId]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return contracts.filter((c) => {
      if (!kw) return true;
      return (
        c.contractNo.toLowerCase().includes(kw) ||
        (c.contractName || '').toLowerCase().includes(kw) ||
        (c.counterpartyName || '').toLowerCase().includes(kw)
      );
    });
  }, [contracts, keyword]);

  /** 该合同最新的履约评估记录（contract_performance）——仅 performance 模式使用 */
  const latestPerfRecord = (contractId: string) =>
    (evaluationRecords || [])
      .filter((r) => r.contractId === contractId && r.type === 'contract_performance')
      .sort((a, b) => (b.evaluationDate || '').localeCompare(a.evaluationDate || ''))[0];

  const isGeneral = mode === 'general';
  const isNcp = mode === 'non_contract';

  /** 该合同最新的「合格」履约评估记录（contract_performance + pass）——non_contract 模式招采类展示用 */
  const latestPassRecord = (contractId: string) =>
    (evaluationRecords || [])
      .filter((r) => r.contractId === contractId && r.type === 'contract_performance' && r.result === 'pass' && r.status === 'approved')
      .sort((a, b) => (b.evaluationDate || '').localeCompare(a.evaluationDate || ''))[0];

  const toggle = (id: string) => setTempSelected((prev) => (prev === id ? null : id));

  const handleConfirm = () => onConfirm(tempSelected);

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      width="max-w-[950px]"
      footer={
        <>
          <span className="text-xs text-slate-500 mr-auto">
            已选 <b className="text-indigo-600">{tempSelected ? 1 : 0}</b> 份合同
            <span className="ml-3">
              候选 {contracts.length} 份
              {isGeneral
                ? '（招采/非招采中资金流向为流出且执行中）'
                : isNcp
                  ? '（招采履约评价合格 + 非招采收取履约保证金）'
                  : '（勾选履约评价且履约评估已审批通过）'}
            </span>
          </span>
          <DefaultButton onClick={onClose}>取消</DefaultButton>
          <PrimaryButton onClick={handleConfirm}>确定</PrimaryButton>
        </>
      }
    >
      {/* 可选范围说明 */}
      {isGeneral ? (
        <div className="mb-2 text-xs text-slate-500">
          可选范围：<b className="text-slate-700">招采类 / 非招采类合同</b>中，
          <b className="text-slate-700">资金流向为流出（支出）</b>且<b className="text-slate-700">状态为执行中</b> 的合同
        </div>
      ) : isNcp ? (
        <div className="mb-2 text-xs text-slate-500">
          可选范围：① <b className="text-slate-700">招采类合同</b>——勾选「履约评价(保证金/质保金)」且履约评估记录<b className="text-slate-700">考核合格</b>；
          ② <b className="text-slate-700">非招采类合同</b>——勾选「<b className="text-slate-700">是否收取履约保证金</b>」（保证金金额默认填入付款金额）
        </div>
      ) : (
        <div className="mb-2 text-xs text-slate-500">
          可选范围：招采类 / 非招采类合同中，<b className="text-slate-700">勾选了「履约评价(保证金/质保金)」</b>且
          <b className="text-slate-700">履约评估记录中已有审批通过记录</b> 的合同
        </div>
      )}
      {/* 搜索 */}
      <div className="mb-3 relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="输入关键字模糊搜索：合同编号 / 合同名称 / 供应商单位"
          className="w-full h-8 pl-8 pr-2 border border-[#dcdfe6] rounded text-xs focus:outline-none focus:border-[#2f54eb]"
        />
      </div>

      {/* 表格 */}
      <div className="border border-[#ebeef5] rounded max-h-[440px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#f5f7fa] sticky top-0 z-10">
            <tr>
              <th className="w-10 py-2.5 text-center border-b border-[#ebeef5]"></th>
              <th className="py-2.5 text-left border-b border-[#ebeef5] text-slate-600">合同编号</th>
              <th className="py-2.5 text-left border-b border-[#ebeef5] text-slate-600">合同名称</th>
              <th className="py-2.5 text-left border-b border-[#ebeef5] text-slate-600">供应商单位</th>
              {isGeneral ? (
                <>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">合同性质</th>
                  <th className="py-2.5 text-right border-b border-[#ebeef5] text-slate-600">合同金额</th>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">敞口</th>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">状态</th>
                </>
              ) : isNcp ? (
                <>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">合同来源</th>
                  <th className="py-2.5 text-left border-b border-[#ebeef5] text-slate-600">履约评价 / 保证金</th>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">状态</th>
                </>
              ) : (
                <>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">履约评价类型</th>
                  <th className="py-2.5 text-center border-b border-[#ebeef5] text-slate-600">评估状态</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={isGeneral ? 8 : isNcp ? 7 : 6} className="py-8 text-center text-slate-400 text-xs">
                  {keyword
                    ? '没有匹配的合同'
                    : isGeneral
                      ? '暂无可选合同（需为招采/非招采中资金流向为流出且执行中的合同）'
                      : isNcp
                        ? '暂无可选合同（招采类需履约评价+考核合格；非招采类需勾选收取履约保证金）'
                        : '暂无可选合同（需勾选履约评价且履约评估已审批通过）'}
                </td>
              </tr>
            )}
            {filtered.map((c) => {
              const checked = tempSelected === c.id;
              const perf = latestPerfRecord(c.id);
              const bondLabel =
                c.guaranteeEvaluation?.guaranteeType === '质保金'
                  ? '质保金'
                  : '履约保证金';
              return (
                <tr
                  key={c.id}
                  onClick={() => toggle(c.id)}
                  className={`border-t border-[#ebeef5] cursor-pointer hover:bg-indigo-50/40 ${
                    checked ? 'bg-indigo-50/60' : ''
                  }`}
                >
                  <td className="py-2 text-center">
                    <input
                      type="checkbox"
                      className="rounded accent-indigo-500"
                      checked={checked}
                      onChange={() => toggle(c.id)}
                    />
                  </td>
                  <td className="py-2 font-mono text-xs text-slate-600">{c.contractNo}</td>
                  <td className="py-2 text-slate-800 font-medium">
                    <span className="block max-w-[220px] truncate" title={c.contractName}>{c.contractName}</span>
                  </td>
                  <td className="py-2 text-slate-700">
                    <span className="block max-w-[160px] truncate" title={c.counterpartyName}>{c.counterpartyName || '-'}</span>
                  </td>
                  {isGeneral ? (
                    <>
                      <td className="py-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-xs ${
                            c.contractNature === 'procurement'
                              ? 'bg-blue-50 text-blue-600'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {c.contractNature === 'procurement' ? '招采' : '非招采'}
                        </span>
                      </td>
                      <td className="py-2 text-right text-slate-700">
                        ¥{(c.amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 text-center">
                        {c.isOpenAmount ? (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-orange-50 text-orange-600 border border-orange-200">敞口</span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">非敞口</span>
                        )}
                      </td>
                      <td className="py-2 text-center">
                        <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-600">
                          {c.status === 'active' ? '执行中' : c.status === 'approved' ? '已生效' : c.status}
                        </span>
                      </td>
                    </>
                  ) : isNcp ? (
                    (() => {
                      const isProc = c.contractNature === 'procurement';
                      const pass = latestPassRecord(c.id);
                      const bond = c.performanceBond;
                      return (
                        <>
                          <td className="py-2 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-xs ${
                                isProc ? 'bg-blue-50 text-blue-600' : 'bg-orange-50 text-orange-600'
                              }`}
                            >
                              {isProc ? '招采 · 履约评价' : '非招采 · 收取履约保证金'}
                            </span>
                          </td>
                          <td className="py-2 text-slate-600 text-xs">
                            {isProc
                              ? pass
                                ? `履约保证金 · 考核合格（${(pass.approvalHistory || []).find((h) => h.action === 'approved')?.time?.slice(0, 10) || pass.evaluationDate || ''} 通过）`
                                : '履约评价'
                              : bond?.amount
                                ? <>保证金金额 <b className="text-amber-600">¥{bond.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</b>{bond.receiveDate ? `（${bond.receiveDate} 收取）` : ''}</>
                                : '履约保证金'}
                          </td>
                          <td className="py-2 text-center">
                            <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-600">
                              {c.status === 'active' ? '执行中' : c.status === 'approved' ? '已生效' : c.status}
                            </span>
                          </td>
                        </>
                      );
                    })()
                  ) : (
                    <>
                      <td className="py-2 text-center">
                        <span className="px-2 py-0.5 rounded text-xs bg-indigo-50 text-indigo-600">{bondLabel}</span>
                      </td>
                      <td className="py-2 text-center">
                        <span className="px-2 py-0.5 rounded-full text-xs bg-emerald-50 text-emerald-600">
                          {perf ? '已审批通过' : '已审批通过'}
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
