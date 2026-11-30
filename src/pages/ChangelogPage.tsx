import { useState, useMemo, useRef, useEffect } from 'react';
import { CHANGELOG, getScopeMenu, MENU_L1_ORDER, type ChangeType } from '@/constants/changelog';
import { AUTO_CHANGELOG, AUTO_GENERATED_AT, HELP_STALE } from '@/constants/changelog.generated';
import Badge from '@/components/common/Badge';
import {
  PackagePlus, Wrench, RefreshCw, FileText,
  CalendarDays, Tag, Filter, Hash, Zap, AlertTriangle, ChevronDown, X,
} from 'lucide-react';

const TYPE_META: Record<ChangeType, { label: string; variant: any; icon: any; color: string }> = {
  feat:    { label: '新增',   variant: 'primary',   icon: PackagePlus,  color: 'from-indigo-500 to-violet-500' },
  fix:     { label: '修复',   variant: 'warning',   icon: Wrench,       color: 'from-amber-500 to-orange-500' },
  refactor:{ label: '重构',   variant: 'secondary', icon: RefreshCw,    color: 'from-slate-500 to-slate-600' },
  docs:    { label: '文档',   variant: 'info',      icon: FileText,     color: 'from-blue-500 to-indigo-500' },
};

const SCOPE_CHIP_VARIANT: Record<string, any> = {
  '招采执行': 'primary',
  '采购需求': 'primary',
  '招采计划': 'primary',
  '招采流程': 'primary',
  '合同': 'info',
  '资产': 'success',
  '档案': 'success',
  '库存': 'success',
  '供应商': 'warning',
  '验收': 'warning',
  '调拨': 'warning',
  '服务': 'info',
  '基础': 'default',
  '构建': 'default',
  '文档': 'default',
};

export default function ChangelogPage() {
  const [typeFilter, setTypeFilter] = useState<ChangeType | 'all'>('all');
  // 🆕 模块筛选：一级/二级菜单级联多选（空数组=全部）
  const [menuL1, setMenuL1] = useState<string[]>([]);
  const [menuL2, setMenuL2] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // 点击面板外部自动收起
  useEffect(() => {
    if (!panelOpen) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setPanelOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [panelOpen]);

  // 全部条目（两区合计），供菜单选项与计数使用
  const allEntries = useMemo(
    () => [
      ...CHANGELOG.flatMap((d) => d.entries),
      ...AUTO_CHANGELOG.flatMap((d) => d.entries),
    ],
    []
  );

  // 一级菜单选项：按侧边栏顺序，仅列出实际有条目归属的一级
  const l1Options = useMemo(
    () => MENU_L1_ORDER.filter((l1) => allEntries.some((e) => getScopeMenu(e.scope).l1 === l1)),
    [allEntries]
  );

  // 一级下可选的二级菜单（按映射表定义顺序去重）
  const l2Options = useMemo(() => {
    const map: Record<string, string[]> = {};
    allEntries.forEach((e) => {
      const m = getScopeMenu(e.scope);
      (map[m.l1] = map[m.l1] || []).push(m.l2);
    });
    Object.keys(map).forEach((k) => { map[k] = Array.from(new Set(map[k])); });
    return map;
  }, [allEntries]);

  // 各一级菜单的条目数
  const l1Counts = useMemo(() => {
    const counts: Record<string, number> = {};
    allEntries.forEach((e) => {
      const l1 = getScopeMenu(e.scope).l1;
      counts[l1] = (counts[l1] || 0) + 1;
    });
    return counts;
  }, [allEntries]);

  // 菜单命中判定：未选一级=全部；选了一级=命中其下；选了二级=需命中所选二级之一
  const matchMenu = (scope: string) => {
    if (menuL1.length === 0) return true;
    const m = getScopeMenu(scope);
    if (!menuL1.includes(m.l1)) return false;
    if (menuL2.length === 0) return true;
    return menuL2.includes(m.l2);
  };

  const toggleL1 = (l1: string) => {
    setMenuL1((prev) => {
      if (prev.includes(l1)) {
        // 取消一级时，联动清掉属于它的二级选中项
        const removedL2 = new Set((l2Options[l1] || []));
        setMenuL2((prev2) => prev2.filter((x) => !removedL2.has(x)));
        return prev.filter((x) => x !== l1);
      }
      return [...prev, l1];
    });
  };

  const toggleL2 = (l2: string) => {
    setMenuL2((prev) => (prev.includes(l2) ? prev.filter((x) => x !== l2) : [...prev, l2]));
  };

  const moduleBtnText = menuL1.length === 0
    ? '全部模块'
    : `已选 ${menuL1.length} 个一级${menuL2.length > 0 ? ` · ${menuL2.length} 个二级` : ''}`;

  // 总条目数（两区合计）
  const totalCount = useMemo(
    () => CHANGELOG.reduce((sum, d) => sum + d.entries.length, 0) +
      AUTO_CHANGELOG.reduce((sum, d) => sum + d.entries.length, 0),
    []
  );

  // 过滤后的数据（两区共用同一组筛选条件）
  const filterDay = (days: typeof CHANGELOG) =>
    days
      .map((day) => ({
        ...day,
        entries: day.entries.filter((e) => {
          if (typeFilter !== 'all' && e.type !== typeFilter) return false;
          if (!matchMenu(e.scope)) return false;
          return true;
        }),
      }))
      .filter((day) => day.entries.length > 0);

  const filteredDays = useMemo(() => filterDay(CHANGELOG), [typeFilter, menuL1, menuL2]);
  const filteredAutoDays = useMemo(() => filterDay(AUTO_CHANGELOG), [typeFilter, menuL1, menuL2]);

  const filteredCount = filteredDays.reduce((s, d) => s + d.entries.length, 0) +
    filteredAutoDays.reduce((s, d) => s + d.entries.length, 0);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* 顶部标题区 */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-md shadow-indigo-500/25">
            <Hash className="text-white" size={20} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800">变更记录</h1>
            <p className="text-xs text-slate-500">
              2026-10-12 起 · 共 {totalCount} 条变更 · 不含部署/CI 构建记录
            </p>
          </div>
        </div>
      </div>

      {/* 过滤 Tab */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          {/* 类型过滤 */}
          <div className="flex items-center gap-2">
            <Filter size={13} className="text-slate-400" />
            <span className="text-xs text-slate-500 font-medium">类型：</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setTypeFilter('all')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                  typeFilter === 'all'
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                全部
              </button>
              {(Object.keys(TYPE_META) as ChangeType[]).map((t) => {
                const meta = TYPE_META[t];
                const Icon = meta.icon;
                return (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    className={`flex items-center gap-1 px-3 py-1 rounded-md text-xs font-medium transition-all ${
                      typeFilter === t
                        ? `bg-gradient-to-r ${meta.color} text-white shadow-sm`
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Icon size={11} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 🆕 模块筛选：一级/二级菜单级联多选（展开面板复选框） */}
          <div className="relative" ref={panelRef}>
            <div className="flex items-center gap-2">
              <Tag size={13} className="text-slate-400" />
              <span className="text-xs text-slate-500 font-medium">模块：</span>
              <button
                onClick={() => setPanelOpen((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border font-medium transition-all ${
                  menuL1.length > 0
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {moduleBtnText}
                <ChevronDown size={12} className={`transition-transform ${panelOpen ? 'rotate-180' : ''}`} />
              </button>
              {menuL1.length > 0 && (
                <button
                  onClick={() => { setMenuL1([]); setMenuL2([]); }}
                  className="flex items-center gap-0.5 px-1.5 py-1 text-[11px] rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all"
                  title="清空模块筛选"
                >
                  <X size={11} /> 清空
                </button>
              )}
            </div>

            {panelOpen && (
              <div className="absolute z-30 mt-1.5 left-7 w-[380px] max-h-[440px] overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-xl p-3">
                {/* 面板顶部说明与全选 */}
                <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                  <span className="text-[11px] text-slate-400">勾选一级菜单联动展开二级 · 不勾二级=该级下全部</span>
                  <button
                    onClick={() => { setMenuL1([]); setMenuL2([]); }}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all"
                  >
                    全部模块
                  </button>
                </div>

                {l1Options.map((l1) => {
                  const checked = menuL1.includes(l1);
                  const l2s = l2Options[l1] || [];
                  return (
                    <div key={l1} className="mb-1">
                      {/* 一级菜单行 */}
                      <label className="flex items-center gap-2 px-1.5 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleL1(l1)}
                          className="w-3.5 h-3.5 rounded accent-indigo-600"
                        />
                        <span className={`text-[13px] font-medium flex-1 ${checked ? 'text-indigo-700' : 'text-slate-700'}`}>
                          {l1}
                          {l2s.length > 1 && <span className="text-slate-300 ml-1.5 text-[11px]">▸ {l2s.length} 个二级</span>}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">{l1Counts[l1] || 0} 条</span>
                      </label>

                      {/* 🆕 二级菜单联动展开（复选 chips） */}
                      {checked && l2s.length > 0 && (
                        <div className="ml-7 mb-1.5 flex flex-wrap gap-1.5">
                          {l2s.map((l2) => {
                            const on = menuL2.includes(l2);
                            return (
                              <button
                                key={l2}
                                onClick={() => toggleL2(l2)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-all ${
                                  on
                                    ? 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white border-transparent shadow-sm'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300 hover:text-indigo-600'
                                }`}
                              >
                                {l2}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 筛选结果计数 */}
          <div className="ml-auto text-xs text-slate-500">
            显示 <span className="font-semibold text-indigo-600">{filteredCount}</span> / {totalCount} 条
          </div>
        </div>
      </div>

      {/* 🛡️ 功能说明防过期护栏（构建时自动检测） */}
      {HELP_STALE.stale && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-start gap-2">
          <AlertTriangle size={16} className="text-amber-500 mt-0.5 shrink-0" />
          <div className="text-[13px] text-amber-800 leading-relaxed">
            <b>功能操作说明待同步：</b>构建时检测到 <b>{HELP_STALE.count}</b> 项功能改动晚于说明文档最后更新（{HELP_STALE.helpDate}），相关功能描述可能过期：
            <ul className="list-disc pl-5 mt-1 space-y-0.5">
              {HELP_STALE.commits.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        </div>
      )}

      {/* 时间线（人工精编 + 自动明细共用同一渲染） */}
      {(() => {
        const renderTimeline = (days: typeof CHANGELOG, emptyText: string) => (
          <>
            {days.length === 0 && (
              <div className="text-center py-12 text-slate-400 text-sm">{emptyText}</div>
            )}
            {days.map((day) => (
              <div key={day.date} className="relative mb-8 last:mb-0">
                {/* 日期节点 */}
                <div className="flex items-center gap-3 mb-4">
                  <div className="relative z-10 w-8 h-8 rounded-full bg-white border-2 border-indigo-400 flex items-center justify-center shadow-sm">
                    <CalendarDays size={14} className="text-indigo-500" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-800">{day.date}</div>
                    {day.summary && (
                      <div className="text-xs text-slate-500 mt-0.5">{day.summary}</div>
                    )}
                  </div>
                  <Badge variant="default" size="sm" className="ml-1">
                    {day.entries.length} 条
                  </Badge>
                </div>

                {/* 当日变更卡片 */}
                <div className="pl-12 space-y-3">
                  {day.entries.map((entry, idx) => {
                    const meta = TYPE_META[entry.type];
                    const Icon = meta.icon;
                    const scopeVariant = SCOPE_CHIP_VARIANT[entry.scope] || 'default';
                    return (
                      <div
                        key={idx}
                        className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-start gap-3">
                          {/* 类型图标 */}
                          <div className={`shrink-0 w-7 h-7 rounded-lg bg-gradient-to-br ${meta.color} flex items-center justify-center shadow-sm`}>
                            <Icon size={13} className="text-white" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <Badge variant={meta.variant} size="sm">{meta.label}</Badge>
                              <Badge variant={scopeVariant} size="sm">{entry.scope}</Badge>
                              {entry.commit && (
                                <span className="text-[11px] text-slate-400 font-mono">{entry.commit}</span>
                              )}
                            </div>
                            <h4 className="text-sm font-medium text-slate-800 leading-snug">
                              {entry.title}
                            </h4>
                            {entry.detail && (
                              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                                {entry.detail}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        );

        return (
          <>
            {/* 区块一：版本亮点（人工精编） */}
            <div className="flex items-center gap-2 mb-4">
              <span className="text-sm font-bold text-slate-700">⭐ 版本亮点</span>
              <span className="text-[11px] text-slate-400">人工精编 · 重点改动解读</span>
            </div>
            <div className="relative">
              <div className="absolute left-[15px] top-2 bottom-2 w-px bg-gradient-to-b from-indigo-200 via-slate-200 to-slate-100" />
              {renderTimeline(filteredDays, '当前筛选条件下暂无人工精编记录')}
            </div>

            {/* 区块二：提交明细（构建时自动生成） */}
            <div className="flex items-center gap-2 mb-4 mt-12">
              <Zap size={15} className="text-emerald-500" />
              <span className="text-sm font-bold text-slate-700">提交明细</span>
              <span className="text-[11px] text-slate-400">
                构建时从提交记录自动生成 · 更新于 {AUTO_GENERATED_AT} · 无需手动维护
              </span>
            </div>
            <div className="relative">
              <div className="absolute left-[15px] top-2 bottom-2 w-px bg-gradient-to-b from-emerald-200 via-slate-200 to-slate-100" />
              {renderTimeline(filteredAutoDays, '当前筛选条件下暂无自动明细')}
            </div>
          </>
        );
      })()}

      {/* 底部说明 */}
      <div className="mt-10 pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
        部署记录、CI 构建日志不在此处展示 · 「提交明细」由构建脚本自动生成（git log → changelog.generated.ts），功能一提交部署即自动出现
      </div>
    </div>
  );
}
