import React, { useState, useEffect, useMemo } from 'react';
import type { RentalItem, RentalAgreement, RentalStatus } from '../types';

type Tab = 'dashboard' | 'inventory' | 'new-rental' | 'rentals' | 'history';

const today = () => new Date().toISOString().split('T')[0];

const diffDays = (start: string, end: string) => {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Math.max(1, Math.ceil(ms / 86_400_000));
};

const statusColor: Record<RentalStatus, string> = {
  active: 'text-green-400',
  returned: 'text-gray-500',
  overdue: 'text-red-400',
};

const statusBadge: Record<RentalStatus, string> = {
  active: 'bg-green-500/10 text-green-400 border border-green-500/30',
  returned: 'bg-gray-800 text-gray-400 border border-gray-700',
  overdue: 'bg-red-500/10 text-red-400 border border-red-500/30',
};

const inputCls = 'w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-200 focus:outline-none focus:border-green-500/60';
const labelCls = 'block text-xs text-gray-400 mb-1';

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className="text-2xl font-bold text-green-400">{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

export default function RentalManagement() {
  const [tab, setTab] = useState<Tab>('dashboard');

  const [items, setItems] = useState<RentalItem[]>(() => {
    try { return JSON.parse(localStorage.getItem('rentalItems') || '[]'); } catch { return []; }
  });

  const [agreements, setAgreements] = useState<RentalAgreement[]>(() => {
    try { return JSON.parse(localStorage.getItem('rentalAgreements') || '[]'); } catch { return []; }
  });

  useEffect(() => { localStorage.setItem('rentalItems', JSON.stringify(items)); }, [items]);
  useEffect(() => { localStorage.setItem('rentalAgreements', JSON.stringify(agreements)); }, [agreements]);

  // Auto-mark overdue
  useEffect(() => {
    const t = today();
    setAgreements(prev => prev.map(a =>
      a.status === 'active' && a.endDate < t ? { ...a, status: 'overdue' } : a
    ));
  }, []);

  // ── Item form ──
  const blankItem = (): Omit<RentalItem, 'id'> => ({
    name: '', sku: '', category: '', dailyRate: 0, totalQty: 1, availableQty: 1, notes: '',
  });
  const [itemForm, setItemForm] = useState(blankItem());
  const [editItemId, setEditItemId] = useState<string | null>(null);

  const setIF = (k: keyof typeof itemForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const v = e.target.type === 'number' ? Number(e.target.value) : e.target.value;
    setItemForm(f => ({ ...f, [k]: v }));
  };

  const saveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.name.trim()) return;
    if (editItemId) {
      setItems(prev => prev.map(i => i.id === editItemId ? { ...itemForm, id: editItemId } : i));
      setEditItemId(null);
    } else {
      setItems(prev => [...prev, { ...itemForm, id: `item-${Date.now()}` }]);
    }
    setItemForm(blankItem());
  };

  const editItem = (item: RentalItem) => {
    const { id, ...rest } = item;
    setItemForm(rest);
    setEditItemId(id);
    setTab('inventory');
  };

  const deleteItem = (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  };

  // ── Rental form ──
  const blankRental = () => ({
    itemId: items[0]?.id || '',
    customerName: '',
    customerContact: '',
    quantity: 1,
    startDate: today(),
    endDate: today(),
    notes: '',
  });
  const [rentalForm, setRentalForm] = useState(blankRental());

  const setRF = (k: keyof typeof rentalForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.type === 'number' ? Number(e.target.value) : e.target.value;
    setRentalForm(f => ({ ...f, [k]: v }));
  };

  const selectedItem = items.find(i => i.id === rentalForm.itemId);
  const rentalDays = diffDays(rentalForm.startDate, rentalForm.endDate);
  const estimatedCost = (selectedItem?.dailyRate || 0) * rentalDays * rentalForm.quantity;

  const createRental = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || !rentalForm.customerName.trim()) return;
    if (rentalForm.quantity > selectedItem.availableQty) return;

    const agreement: RentalAgreement = {
      id: `rent-${Date.now()}`,
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      itemSku: selectedItem.sku,
      customerName: rentalForm.customerName,
      customerContact: rentalForm.customerContact,
      quantity: rentalForm.quantity,
      startDate: rentalForm.startDate,
      endDate: rentalForm.endDate,
      dailyRate: selectedItem.dailyRate,
      totalCost: estimatedCost,
      status: 'active',
      notes: rentalForm.notes,
    };

    setAgreements(prev => [agreement, ...prev]);
    setItems(prev => prev.map(i =>
      i.id === selectedItem.id ? { ...i, availableQty: i.availableQty - rentalForm.quantity } : i
    ));
    setRentalForm(blankRental());
    setTab('rentals');
  };

  const returnRental = (id: string) => {
    setAgreements(prev => prev.map(a => {
      if (a.id !== id) return a;
      return { ...a, status: 'returned', returnedDate: today() };
    }));
    const a = agreements.find(x => x.id === id);
    if (a) {
      setItems(prev => prev.map(i =>
        i.id === a.itemId ? { ...i, availableQty: i.availableQty + a.quantity } : i
      ));
    }
  };

  const deleteRental = (id: string) => {
    const a = agreements.find(x => x.id === id);
    if (a && a.status !== 'returned') {
      setItems(prev => prev.map(i =>
        i.id === a.itemId ? { ...i, availableQty: i.availableQty + a.quantity } : i
      ));
    }
    setAgreements(prev => prev.filter(x => x.id !== id));
  };

  // ── Stats ──
  const stats = useMemo(() => {
    const active = agreements.filter(a => a.status === 'active');
    const overdue = agreements.filter(a => a.status === 'overdue');
    const revenue = agreements
      .filter(a => a.status === 'returned')
      .reduce((s, a) => s + a.totalCost, 0);
    const outstanding = [...active, ...overdue].reduce((s, a) => s + a.totalCost, 0);
    return { active: active.length, overdue: overdue.length, revenue, outstanding, items: items.length };
  }, [agreements, items]);

  const activeAgreements = agreements.filter(a => a.status === 'active' || a.status === 'overdue');
  const historyAgreements = agreements.filter(a => a.status === 'returned');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: '~/dashboard' },
    { id: 'inventory', label: '~/inventory' },
    { id: 'new-rental', label: '~/new-rental' },
    { id: 'rentals', label: `~/active${stats.overdue > 0 ? ` [${stats.overdue}!]` : ''}` },
    { id: 'history', label: '~/history' },
  ];

  return (
    <div className="space-y-6">
      {/* Tab bar */}
      <div className="flex flex-wrap gap-1 border-b border-gray-800 pb-0">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-mono rounded-t transition-colors ${
              tab === t.id
                ? 'bg-gray-900 text-green-400 border border-b-0 border-gray-700'
                : 'text-gray-500 hover:text-gray-300'
            } ${t.id === 'rentals' && stats.overdue > 0 ? 'text-red-400' : ''}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Dashboard */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Active Rentals" value={stats.active} />
            <StatCard label="Overdue" value={stats.overdue} sub={stats.overdue > 0 ? 'Needs attention' : 'All on time'} />
            <StatCard label="Revenue Collected" value={`$${stats.revenue.toFixed(2)}`} />
            <StatCard label="Outstanding" value={`$${stats.outstanding.toFixed(2)}`} />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-3 font-mono">// inventory_status</p>
              {items.length === 0 ? (
                <p className="text-gray-600 text-sm">No items in inventory.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-500 border-b border-gray-800">
                      <th className="text-left pb-2 font-normal">Item</th>
                      <th className="text-right pb-2 font-normal">Available</th>
                      <th className="text-right pb-2 font-normal">Rate/day</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(item => (
                      <tr key={item.id} className="border-b border-gray-800/50">
                        <td className="py-2">
                          <p className="text-gray-200">{item.name}</p>
                          <p className="text-xs text-gray-600 font-mono">{item.sku}</p>
                        </td>
                        <td className="py-2 text-right">
                          <span className={item.availableQty === 0 ? 'text-red-400' : 'text-green-400'}>
                            {item.availableQty}/{item.totalQty}
                          </span>
                        </td>
                        <td className="py-2 text-right text-gray-300">${item.dailyRate.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <p className="text-xs text-gray-500 mb-3 font-mono">// active_rentals</p>
              {activeAgreements.length === 0 ? (
                <p className="text-gray-600 text-sm">No active rentals.</p>
              ) : (
                <div className="space-y-2">
                  {activeAgreements.slice(0, 5).map(a => (
                    <div key={a.id} className="flex items-center justify-between border-b border-gray-800/50 pb-2">
                      <div>
                        <p className="text-sm text-gray-200">{a.customerName}</p>
                        <p className="text-xs text-gray-500">{a.itemName} × {a.quantity}</p>
                      </div>
                      <div className="text-right">
                        <span className={`text-xs px-2 py-0.5 rounded font-mono ${statusBadge[a.status]}`}>
                          {a.status}
                        </span>
                        <p className="text-xs text-gray-500 mt-1">due {a.endDate}</p>
                      </div>
                    </div>
                  ))}
                  {activeAgreements.length > 5 && (
                    <p className="text-xs text-gray-600">+{activeAgreements.length - 5} more</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inventory */}
      {tab === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-2">
            <p className="text-xs text-gray-500 mb-3 font-mono">// {editItemId ? 'edit_item' : 'add_item'}</p>
            <form onSubmit={saveItem} className="space-y-3">
              <div>
                <label className={labelCls}>Item Name *</label>
                <input className={inputCls} value={itemForm.name} onChange={setIF('name')} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>SKU</label>
                  <input className={inputCls} value={itemForm.sku} onChange={setIF('sku')} />
                </div>
                <div>
                  <label className={labelCls}>Category</label>
                  <input className={inputCls} value={itemForm.category} onChange={setIF('category')} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Daily Rate ($)</label>
                  <input className={inputCls} type="number" min="0" step="0.01" value={itemForm.dailyRate} onChange={setIF('dailyRate')} />
                </div>
                <div>
                  <label className={labelCls}>Total Qty</label>
                  <input className={inputCls} type="number" min="1" value={itemForm.totalQty} onChange={setIF('totalQty')} />
                </div>
                <div>
                  <label className={labelCls}>Available</label>
                  <input className={inputCls} type="number" min="0" value={itemForm.availableQty} onChange={setIF('availableQty')} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Notes</label>
                <textarea className={inputCls} rows={2} value={itemForm.notes} onChange={setIF('notes')} />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 bg-green-500 text-gray-900 rounded text-sm font-medium">
                  {editItemId ? 'Update Item' : 'Add Item'}
                </button>
                {editItemId && (
                  <button type="button" onClick={() => { setEditItemId(null); setItemForm(blankItem()); }}
                    className="px-4 py-2 bg-gray-800 text-gray-400 rounded text-sm">
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
          <div className="lg:col-span-3">
            <p className="text-xs text-gray-500 mb-3 font-mono">// catalog ({items.length})</p>
            {items.length === 0 ? (
              <p className="text-gray-600 text-sm">No items yet. Add one to get started.</p>
            ) : (
              <div className="space-y-2">
                {items.map(item => (
                  <div key={item.id} className="bg-gray-900 border border-gray-800 rounded-lg p-3 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-gray-200 font-medium truncate">{item.name}</p>
                        {item.sku && <span className="text-xs text-green-400 font-mono shrink-0">{item.sku}</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-1">
                        {item.category && <span className="text-xs text-gray-500">{item.category}</span>}
                        <span className="text-xs text-gray-400">${item.dailyRate.toFixed(2)}/day</span>
                        <span className={`text-xs ${item.availableQty === 0 ? 'text-red-400' : 'text-green-400'}`}>
                          {item.availableQty}/{item.totalQty} avail.
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => editItem(item)}
                        className="text-xs px-2 py-1 bg-gray-800 hover:bg-gray-700 text-gray-400 rounded">
                        Edit
                      </button>
                      <button onClick={() => deleteItem(item.id)}
                        className="text-xs px-2 py-1 bg-gray-800 hover:bg-red-900/40 text-gray-500 hover:text-red-400 rounded">
                        Del
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* New Rental */}
      {tab === 'new-rental' && (
        <div className="max-w-xl">
          <p className="text-xs text-gray-500 mb-4 font-mono">// create_rental_agreement</p>
          {items.length === 0 ? (
            <p className="text-gray-500 text-sm">Add inventory items first before creating a rental.</p>
          ) : (
            <form onSubmit={createRental} className="space-y-4">
              <div>
                <label className={labelCls}>Item *</label>
                <select className={inputCls} value={rentalForm.itemId} onChange={setRF('itemId')} required>
                  <option value="">Select an item…</option>
                  {items.map(i => (
                    <option key={i.id} value={i.id} disabled={i.availableQty === 0}>
                      {i.name} {i.sku ? `[${i.sku}]` : ''} — {i.availableQty} avail. @ ${i.dailyRate}/day
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Customer Name *</label>
                  <input className={inputCls} value={rentalForm.customerName} onChange={setRF('customerName')} required />
                </div>
                <div>
                  <label className={labelCls}>Contact (phone/email)</label>
                  <input className={inputCls} value={rentalForm.customerContact} onChange={setRF('customerContact')} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Quantity</label>
                  <input className={inputCls} type="number" min="1"
                    max={selectedItem?.availableQty || 1}
                    value={rentalForm.quantity} onChange={setRF('quantity')} />
                </div>
                <div>
                  <label className={labelCls}>Start Date</label>
                  <input className={inputCls} type="date" value={rentalForm.startDate} onChange={setRF('startDate')} />
                </div>
                <div>
                  <label className={labelCls}>End Date</label>
                  <input className={inputCls} type="date" value={rentalForm.endDate} min={rentalForm.startDate} onChange={setRF('endDate')} />
                </div>
              </div>
              <div>
                <label className={labelCls}>Notes</label>
                <textarea className={inputCls} rows={2} value={rentalForm.notes} onChange={setRF('notes')} />
              </div>
              {selectedItem && (
                <div className="bg-gray-900 border border-green-500/20 rounded p-3 text-sm font-mono">
                  <p className="text-gray-400">
                    {rentalDays} day{rentalDays !== 1 ? 's' : ''} × ${selectedItem.dailyRate.toFixed(2)}/day × {rentalForm.quantity} unit{rentalForm.quantity !== 1 ? 's' : ''}
                  </p>
                  <p className="text-green-400 text-lg mt-1">Total: ${estimatedCost.toFixed(2)}</p>
                </div>
              )}
              <button type="submit"
                disabled={!rentalForm.itemId || !rentalForm.customerName.trim() || (selectedItem?.availableQty || 0) < rentalForm.quantity}
                className="px-4 py-2 bg-green-500 text-gray-900 rounded text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed">
                Create Rental
              </button>
            </form>
          )}
        </div>
      )}

      {/* Active Rentals */}
      {tab === 'rentals' && (
        <div>
          <p className="text-xs text-gray-500 mb-4 font-mono">// active_rentals ({activeAgreements.length})</p>
          {activeAgreements.length === 0 ? (
            <p className="text-gray-600 text-sm">No active rentals.</p>
          ) : (
            <div className="space-y-3">
              {activeAgreements.map(a => (
                <div key={a.id} className={`bg-gray-900 border rounded-lg p-4 ${a.status === 'overdue' ? 'border-red-500/30' : 'border-gray-800'}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-gray-200 font-medium">{a.customerName}</span>
                        <span className={`text-xs px-2 py-0.5 rounded font-mono ${statusBadge[a.status]}`}>{a.status}</span>
                      </div>
                      <p className="text-sm text-gray-400 mt-1">{a.itemName} {a.itemSku ? `[${a.itemSku}]` : ''} × {a.quantity}</p>
                      <div className="flex flex-wrap gap-4 mt-2 text-xs text-gray-500 font-mono">
                        <span>{a.startDate} → {a.endDate}</span>
                        {a.customerContact && <span>{a.customerContact}</span>}
                        <span className="text-gray-300">${a.totalCost.toFixed(2)}</span>
                      </div>
                      {a.notes && <p className="text-xs text-gray-600 mt-1">{a.notes}</p>}
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => returnRental(a.id)}
                        className="text-xs px-3 py-1.5 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/30 rounded">
                        Return
                      </button>
                      <button onClick={() => deleteRental(a.id)}
                        className="text-xs px-2 py-1.5 bg-gray-800 hover:bg-red-900/40 text-gray-500 hover:text-red-400 rounded">
                        Del
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* History */}
      {tab === 'history' && (
        <div>
          <p className="text-xs text-gray-500 mb-4 font-mono">// rental_history ({historyAgreements.length})</p>
          {historyAgreements.length === 0 ? (
            <p className="text-gray-600 text-sm">No completed rentals yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-500 border-b border-gray-800 text-left">
                    <th className="pb-2 font-normal pr-4">Customer</th>
                    <th className="pb-2 font-normal pr-4">Item</th>
                    <th className="pb-2 font-normal pr-4">Period</th>
                    <th className="pb-2 font-normal pr-4">Returned</th>
                    <th className="pb-2 font-normal text-right">Total</th>
                    <th className="pb-2 font-normal"></th>
                  </tr>
                </thead>
                <tbody>
                  {historyAgreements.map(a => (
                    <tr key={a.id} className="border-b border-gray-800/50 hover:bg-gray-900/50">
                      <td className="py-2 pr-4">
                        <p className="text-gray-200">{a.customerName}</p>
                        {a.customerContact && <p className="text-xs text-gray-600">{a.customerContact}</p>}
                      </td>
                      <td className="py-2 pr-4">
                        <p className="text-gray-300">{a.itemName} × {a.quantity}</p>
                        {a.itemSku && <p className="text-xs text-green-400/70 font-mono">{a.itemSku}</p>}
                      </td>
                      <td className="py-2 pr-4 text-xs text-gray-500 font-mono">{a.startDate}<br />{a.endDate}</td>
                      <td className="py-2 pr-4 text-xs text-gray-500 font-mono">{a.returnedDate || '—'}</td>
                      <td className="py-2 text-right text-green-400">${a.totalCost.toFixed(2)}</td>
                      <td className="py-2 pl-4">
                        <button onClick={() => deleteRental(a.id)}
                          className="text-xs text-gray-600 hover:text-red-400">Del</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-gray-700">
                    <td colSpan={4} className="pt-2 text-xs text-gray-500 font-mono">// total_revenue</td>
                    <td className="pt-2 text-right font-bold text-green-400">
                      ${historyAgreements.reduce((s, a) => s + a.totalCost, 0).toFixed(2)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
