import { useState, useMemo } from 'react';
import { ColumnDef } from '@/components/common/DataTable';
import DataTable from '@/components/common/DataTable';
import { PrimaryButton, TextButton } from '@/components/common/Button';
import Button from '@/components/common/Button';
import { SearchBar, SearchField } from '@/components/common/SearchField';
import Input from '@/components/common/Input';
import Select from '@/components/common/Select';
import Modal from '@/components/common/Modal';
import Badge from '@/components/common/Badge';
import Card from '@/components/common/Card';
import FeatureHelpButton from '@/components/common/FeatureHelpButton';
import { useStore } from '@/store/useStore';
import { generateId } from '@/utils';
import type { IPaymentAccount } from '@/types';

/**
 * 付款账户基本户管理（基础资料）
 *
 * 业务规则（一切数据皆有源）：
 * 1. 我方出账银行账户档案：付款户名 / 付款开户行 / 付款银行账号三要素统一维护
 * 2. isPrimary=true 的账户为「基本户」（全局唯一），是合同付款申请 / 非合同付款 / 费用报销
 *    付款账户三要素的默认带出来源（新增付款单时自动预填，可手改）
 * 3. 「设为基本户」全局唯一：设置后其余账户自动取消基本户标记
 * 4. 基本户不可删除（防止付款单默认带出落空）；停用账户不参与默认带出
 * 5. 口径沿用 2026-12-14 拍板：不加联行号
 *
 * ⚠️ 本为 COS 静态演示原型：数据保存在浏览器 localStorage，仅同浏览器同源演示。
 */

const helpContent = {
  title: '付款账户管理 - 功能操作说明',
  description: '付款账户管理用于维护我方对公出账银行账户（付款户名、付款开户行、付款银行账号）。标记为「基本户」的账户是各类付款申请（合同付款 / 非合同付款 / 费用报销）默认带出的付款账户来源。',
  sections: [
    {
      heading: '一、账户档案概述',
      items: [
        '记录内容：账户别名、付款户名（对公户名）、付款开户行（含支行）、付款银行账号、是否基本户、状态、备注',
        '基本户唯一：全局只能有一个「基本户」，新增付款申请时默认带出基本户三要素（可手改）',
        '账户类型：基本户 = 日常付款主账户；一般户 = 专项资金等辅助账户',
        '口径说明：不维护联行号（2026-12-14 拍板沿用）'
      ]
    },
    {
      heading: '二、状态说明',
      items: [
        '启用（绿色标签）：账户可用，可参与付款申请默认带出',
        '停用（灰色标签）：账户停用（如已销户），不再参与默认带出，仅留档',
        '基本户（紫色徽章）：默认付款账户，全局唯一，不可删除'
      ]
    },
    {
      heading: '三、操作说明',
      items: [
        '新增账户：填写户名 / 开户行 / 银行账号（必填），别名、备注选填；新增时可勾选「设为基本户」',
        '设为基本户：列表操作列点击后，该账户成为全局唯一基本户，其余账户自动取消标记',
        '编辑：除创建时间外均可修改；若勾选基本户则同时切换全局基本户标记',
        '删除：基本户不可删除（保障付款单默认带出）；一般户删除前请二次确认',
        '联动范围：合同付款申请 / 非合同付款申请 / 费用报销 的新增付款账户预填'
      ]
    },
    {
      heading: '四、注意事项',
      items: [
        '银行账号录入请仔细核对，账号错误将导致付款失败',
        '建议停用而非删除不再使用的账户，保留历史可追溯性',
        '切换基本户后，仅影响之后新增的付款申请，已提交单据不变'
      ]
    }
  ]
};

const emptyForm = {
  alias: '',
  accountName: '',
  bankName: '',
  bankAccountNo: '',
  isPrimary: false,
  status: 'active' as 'active' | 'disabled',
  remark: '',
};

export default function PaymentAccountPage() {
  const paymentAccounts = useStore((s) => s.paymentAccounts);
  const addPaymentAccount = useStore((s) => s.addPaymentAccount);
  const updatePaymentAccount = useStore((s) => s.updatePaymentAccount);
  const deletePaymentAccount = useStore((s) => s.deletePaymentAccount);
  const setPrimaryPaymentAccount = useStore((s) => s.setPrimaryPaymentAccount);

  // ========== 搜索筛选 ==========
  const [f, setF] = useState({ keyword: '', status: '', primary: '' });
  const [applied, setApplied] = useState({ keyword: '', status: '', primary: '' });

  const filteredData = useMemo(() => {
    return [...paymentAccounts]
      .sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0) || (a.createTime || '').localeCompare(b.createTime || ''))
      .filter((r) => {
        if (applied.keyword) {
          const kw = applied.keyword.toLowerCase();
          const hit =
            (r.alias || '').toLowerCase().includes(kw) ||
            r.accountName.toLowerCase().includes(kw) ||
            r.bankName.toLowerCase().includes(kw) ||
            r.bankAccountNo.toLowerCase().includes(kw);
          if (!hit) return false;
        }
        if (applied.status && (r.status || 'active') !== applied.status) return false;
        if (applied.primary === 'yes' && !r.isPrimary) return false;
        if (applied.primary === 'no' && r.isPrimary) return false;
        return true;
      });
  }, [paymentAccounts, applied]);

  // ========== 顶部汇总 ==========
  const primaryAccount = paymentAccounts.find((a) => a.isPrimary);
  const summary = useMemo(() => ({
    total: paymentAccounts.length,
    active: paymentAccounts.filter((a) => (a.status || 'active') === 'active').length,
  }), [paymentAccounts]);

  // ========== 弹窗 ==========
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<IPaymentAccount | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');

  const update = (patch: Partial<typeof emptyForm>) => setForm((p) => ({ ...p, ...patch }));

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (row: IPaymentAccount) => {
    setEditing(row);
    setForm({
      alias: row.alias || '',
      accountName: row.accountName,
      bankName: row.bankName,
      bankAccountNo: row.bankAccountNo,
      isPrimary: !!row.isPrimary,
      status: row.status || 'active',
      remark: row.remark || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = () => {
    const accountName = form.accountName.trim();
    const bankName = form.bankName.trim();
    const bankAccountNo = form.bankAccountNo.replace(/\s+/g, '');
    if (!accountName || !bankName || !bankAccountNo) {
      setFormError('请填写必填项：付款户名、付款开户行、付款银行账号');
      return;
    }
    if (!/^[0-9A-Za-z-]{6,32}$/.test(bankAccountNo)) {
      setFormError('付款银行账号格式不正确：6~32 位数字/字母/连字符，不含空格');
      return;
    }
    setFormError('');
    if (editing) {
      updatePaymentAccount(editing.id, {
        alias: form.alias.trim(),
        accountName,
        bankName,
        bankAccountNo,
        isPrimary: form.isPrimary,
        status: form.status,
        remark: form.remark.trim(),
      });
      if (form.isPrimary && !editing.isPrimary) setPrimaryPaymentAccount(editing.id);
    } else {
      const id = 'PAYACC-' + Date.now() + Math.random().toString(36).slice(2, 5);
      addPaymentAccount({
        id,
        alias: form.alias.trim(),
        accountName,
        bankName,
        bankAccountNo,
        isPrimary: form.isPrimary,
        status: form.status,
        remark: form.remark.trim(),
        createTime: new Date().toISOString().slice(0, 19).replace('T', ' '),
      });
      if (form.isPrimary) setPrimaryPaymentAccount(id);
    }
    setModalOpen(false);
  };

  const handleSetPrimary = (row: IPaymentAccount) => {
    if (row.isPrimary) return;
    if ((row.status || 'active') === 'disabled') {
      alert('停用状态的账户不能设为基本户，请先启用！');
      return;
    }
    if (confirm(`确定将「${row.alias || row.bankName}」设为基本户吗？原基本户将自动取消标记。`)) {
      setPrimaryPaymentAccount(row.id);
    }
  };

  const handleDelete = (row: IPaymentAccount) => {
    if (row.isPrimary) {
      alert('基本户不可删除！付款申请默认带出依赖基本户，请先将其他启用账户设为基本户后再删除。');
      return;
    }
    if (confirm(`确定删除账户「${row.alias || row.bankName}」吗？删除后不可恢复。`)) {
      deletePaymentAccount(row.id);
    }
  };

  // ========== 列定义 ==========
  const columns: ColumnDef<IPaymentAccount>[] = [
    {
      key: 'alias',
      title: '账户别名',
      width: '140px',
      render: (row) => row.alias ? <span className="font-medium text-slate-700">{row.alias}</span> : <span className="text-slate-400">-</span>,
    },
    {
      key: 'accountName',
      title: '付款户名',
      render: (row) => <span className="text-slate-700">{row.accountName}</span>,
    },
    {
      key: 'bankName',
      title: '付款开户行',
      render: (row) => <span className="text-slate-700">{row.bankName}</span>,
    },
    {
      key: 'bankAccountNo',
      title: '付款银行账号',
      width: '200px',
      render: (row) => <span className="font-mono text-[13px] text-slate-600">{row.bankAccountNo}</span>,
    },
    {
      key: 'isPrimary',
      title: '是否基本户',
      width: '110px',
      align: 'center',
      render: (row) => row.isPrimary
        ? <Badge variant="primary">基本户</Badge>
        : <span className="text-slate-400">一般户</span>,
    },
    {
      key: 'status',
      title: '状态',
      width: '90px',
      align: 'center',
      render: (row) => (
        <Badge variant={(row.status || 'active') === 'active' ? 'success' : 'default'}>
          {(row.status || 'active') === 'active' ? '启用' : '停用'}
        </Badge>
      ),
    },
    {
      key: 'remark',
      title: '备注',
      width: '180px',
      render: (row) => row.remark || <span className="text-slate-400">-</span>,
    },
    {
      key: 'createTime',
      title: '创建时间',
      width: '160px',
      render: (row) => <span className="text-slate-400 text-xs">{row.createTime || '-'}</span>,
    },
    {
      key: 'actions',
      title: '操作',
      width: '170px',
      render: (row) => (
        <div className="flex items-center gap-1 flex-wrap">
          {!row.isPrimary && (
            <TextButton onClick={() => handleSetPrimary(row)}>设为基本户</TextButton>
          )}
          <TextButton onClick={() => openEdit(row)}>编辑</TextButton>
          <TextButton type="danger" onClick={() => handleDelete(row)}>删除</TextButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#303133]">付款账户管理</h2>
          <FeatureHelpButton content={helpContent} />
        </div>
        <PrimaryButton onClick={openAdd}>新增账户</PrimaryButton>
      </div>

      {/* 汇总卡片 */}
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">账户总数</div>
            <div className="text-2xl font-bold text-slate-800">{summary.total}</div>
          </div>
        </Card>
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">启用账户</div>
            <div className="text-2xl font-bold text-emerald-600">{summary.active}</div>
          </div>
        </Card>
        <Card>
          <div className="px-5 py-4">
            <div className="text-xs text-slate-400 mb-1">当前基本户</div>
            {primaryAccount ? (
              <div className="text-sm font-medium text-slate-700 truncate" title={`${primaryAccount.bankName} ${primaryAccount.bankAccountNo}`}>
                <span className="text-indigo-600">{primaryAccount.alias || '基本户'}</span>
                <span className="ml-2 text-slate-500">{primaryAccount.bankName}</span>
              </div>
            ) : (
              <div className="text-sm text-amber-600">未设置（付款申请将使用固定预填）</div>
            )}
          </div>
        </Card>
      </div>

      <SearchBar
        onSearch={() => setApplied({ ...f })}
        onReset={() => {
          setF({ keyword: '', status: '', primary: '' });
          setApplied({ keyword: '', status: '', primary: '' });
        }}
      >
        <SearchField
          label="关键词"
          placeholder="搜索别名/户名/开户行/账号"
          value={f.keyword}
          onChange={(v: string) => setF({ ...f, keyword: v })}
          type="input"
          width="w-[260px]"
        />
        <SearchField
          label="状态"
          value={f.status}
          onChange={(v: string) => setF({ ...f, status: v })}
          options={[
            { value: '', label: '全部' },
            { value: 'active', label: '启用' },
            { value: 'disabled', label: '停用' },
          ]}
          type="select"
        />
        <SearchField
          label="账户类型"
          value={f.primary}
          onChange={(v: string) => setF({ ...f, primary: v })}
          options={[
            { value: '', label: '全部' },
            { value: 'yes', label: '基本户' },
            { value: 'no', label: '一般户' },
          ]}
          type="select"
        />
      </SearchBar>

      <DataTable
        data={filteredData}
        columns={columns}
        pageSize={10}
        showPageSizeSelect
        striped
      />

      {/* 新增/编辑弹窗 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? '编辑付款账户' : '新增付款账户'}
        size="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="账户别名"
              value={form.alias}
              onChange={(e) => update({ alias: e.target.value })}
              placeholder="如：基本户 / 一般户-建行"
            />
            <Select
              label="状态"
              value={form.status}
              onChange={(e) => update({ status: e.target.value as 'active' | 'disabled' })}
              options={[
                { value: 'active', label: '启用' },
                { value: 'disabled', label: '停用' },
              ]}
            />
          </div>
          <Input
            label="付款户名 *"
            value={form.accountName}
            onChange={(e) => update({ accountName: e.target.value })}
            placeholder="对公户名，如：长沙国际会展中心管理有限公司"
          />
          <Input
            label="付款开户行 *"
            value={form.bankName}
            onChange={(e) => update({ bankName: e.target.value })}
            placeholder="含支行，如：中国工商银行长沙会展支行"
          />
          <Input
            label="付款银行账号 *"
            value={form.bankAccountNo}
            onChange={(e) => update({ bankAccountNo: e.target.value })}
            placeholder="6~32 位数字/字母/连字符"
          />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">备注</label>
            <textarea
              className="w-full h-20 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              value={form.remark}
              onChange={(e) => update({ remark: e.target.value })}
              placeholder="选填，备注说明"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="w-4 h-4 accent-indigo-600"
              checked={form.isPrimary}
              onChange={(e) => update({ isPrimary: e.target.checked })}
            />
            <span className="text-sm text-slate-700">
              设为基本户
              <span className="ml-2 text-xs text-slate-400">全局唯一默认付款账户，付款申请新增时自动带出（可手改）</span>
            </span>
          </label>
          {formError && (
            <div className="text-xs text-red-500">{formError}</div>
          )}
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              取消
            </Button>
            <Button onClick={handleSave}>
              保存
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
