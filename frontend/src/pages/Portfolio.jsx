import { useApi } from '@/hooks/useApi';
import { api } from '@/api/client';
import { Loader, Badge, Modal } from '@/components/common';
import { fmt, fmtUSD, fmtPct } from '@/utils/formatters';
import { useState, useMemo } from 'react';
import clsx from 'clsx';

const TRANSACTION_TYPES = ['BUY', 'SELL', 'DEPOSIT', 'WITHDRAW', 'DIVIDEND', 'SPLIT'];

const TYPE_COLORS = {
  BUY: 'bg-green-900 text-green-200 border-green-700',
  SELL: 'bg-red-900 text-red-200 border-red-700',
  DEPOSIT: 'bg-blue-900 text-blue-200 border-blue-700',
  WITHDRAW: 'bg-yellow-900 text-yellow-200 border-yellow-700',
  DIVIDEND: 'bg-purple-900 text-purple-200 border-purple-700',
  SPLIT: 'bg-cyan-900 text-cyan-200 border-cyan-700',
};

export default function Portfolio() {
  const { data: transactions, loading, refetch } = useApi('/transactions?limit=200', 60000);
  const [filterText, setFilterText] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    type: 'BUY',
    date: new Date().toISOString().split('T')[0],
    ticker: '',
    shares: '',
    price: '',
    fees: '',
    notes: '',
  });

  // Filter transactions
  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    return transactions.filter((tx) => {
      const search = filterText.toLowerCase();
      return (
        tx.ticker.toLowerCase().includes(search) ||
        tx.type.toLowerCase().includes(search) ||
        (tx.notes && tx.notes.toLowerCase().includes(search))
      );
    });
  }, [transactions, filterText]);

  // Load transaction for editing
  const handleEdit = (transaction) => {
    setFormData({
      type: transaction.type,
      date: transaction.date.split('T')[0],
      ticker: transaction.ticker,
      shares: transaction.shares.toString(),
      price: transaction.price.toString(),
      fees: (transaction.fees || 0).toString(),
      notes: transaction.notes || '',
    });
    setEditingId(transaction.id);
    setShowModal(true);
  };

  // Open add modal
  const handleAddNew = () => {
    setFormData({
      type: 'BUY',
      date: new Date().toISOString().split('T')[0],
      ticker: '',
      shares: '',
      price: '',
      fees: '',
      notes: '',
    });
    setEditingId(null);
    setShowModal(true);
  };

  // Delete transaction
  const handleDelete = async (id) => {
    if (
      window.confirm(
        'Are you sure you want to delete this transaction? This action cannot be undone.'
      )
    ) {
      try {
        await api.delete(`/transactions/${id}`);
        await refetch();
      } catch (error) {
        console.error('Delete failed:', error);
        alert('Failed to delete transaction');
      }
    }
  };

  // Submit form
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation
    if (!formData.ticker.trim()) {
      alert('Ticker is required');
      return;
    }
    if (!formData.shares || isNaN(formData.shares)) {
      alert('Valid shares quantity is required');
      return;
    }
    if (!formData.price || isNaN(formData.price)) {
      alert('Valid price is required');
      return;
    }

    const payload = {
      type: formData.type,
      date: formData.date,
      ticker: formData.ticker.toUpperCase(),
      shares: parseFloat(formData.shares),
      price: parseFloat(formData.price),
      fees: formData.fees ? parseFloat(formData.fees) : 0,
      notes: formData.notes,
    };

    try {
      if (editingId) {
        await api.put(`/transactions/${editingId}`, payload);
      } else {
        await api.post('/transactions', payload);
      }
      await refetch();
      setShowModal(false);
    } catch (error) {
      console.error('Submit failed:', error);
      alert('Failed to save transaction');
    }
  };

  const handleFieldChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Calculate amount for display
  const amount =
    formData.shares && formData.price
      ? (parseFloat(formData.shares) * parseFloat(formData.price) +
          (formData.fees ? parseFloat(formData.fees) : 0)).toFixed(2)
      : '-';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Transaction Ledger</h1>
          <p className="mt-1 text-sm text-gray-400">
            {transactions?.length || 0} transactions
          </p>
        </div>
        <button onClick={handleAddNew} className="btn btn-primary">
          + Add Transaction
        </button>
      </div>

      {/* Filter Input */}
      <div>
        <input
          type="text"
          placeholder="Search by ticker, type, or notes..."
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          className="input w-full"
        />
      </div>

      {/* Transactions Table */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader />
        </div>
      ) : (
        <div className="card">
          <div className="card-inner">
            {filteredTransactions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-700">
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">Date</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">Type</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">Ticker</th>
                      <th className="text-right py-3 px-4 text-gray-400 font-medium">Shares</th>
                      <th className="text-right py-3 px-4 text-gray-400 font-medium">Price</th>
                      <th className="text-right py-3 px-4 text-gray-400 font-medium">Fees</th>
                      <th className="text-right py-3 px-4 text-gray-400 font-medium">Amount</th>
                      <th className="text-left py-3 px-4 text-gray-400 font-medium">Notes</th>
                      <th className="text-right py-3 px-4 text-gray-400 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.map((transaction) => (
                      <tr
                        key={transaction.id}
                        className="border-b border-gray-800 hover:bg-gray-800/30 transition-colors"
                      >
                        <td className="py-3 px-4 text-gray-300">
                          {new Date(transaction.date).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            label={transaction.type}
                            className={clsx(
                              'border',
                              TYPE_COLORS[transaction.type] || 'bg-gray-700 text-gray-200'
                            )}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-white">{transaction.ticker}</span>
                        </td>
                        <td className="text-right py-3 px-4 text-gray-300">
                          {fmt(transaction.shares, 'number')}
                        </td>
                        <td className="text-right py-3 px-4 text-gray-300">
                          {fmtUSD(transaction.price)}
                        </td>
                        <td className="text-right py-3 px-4 text-gray-300">
                          {fmtUSD(transaction.fees || 0)}
                        </td>
                        <td className="text-right py-3 px-4 text-white font-medium">
                          {fmtUSD(transaction.amount)}
                        </td>
                        <td className="py-3 px-4">
                          {transaction.notes ? (
                            <span className="text-xs text-gray-400 max-w-xs truncate inline-block">
                              {transaction.notes}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-600">-</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleEdit(transaction)}
                              className="btn btn-ghost text-xs py-1 px-2"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(transaction.id)}
                              className="btn btn-danger text-xs py-1 px-2"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-12 text-center text-gray-500">
                {transactions && transactions.length > 0
                  ? 'No transactions match your filter'
                  : 'No transactions yet'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <Modal
          title={editingId ? 'Edit Transaction' : 'Add Transaction'}
          onClose={() => setShowModal(false)}
          onConfirm={handleSubmit}
          confirmText={editingId ? 'Update' : 'Add'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Type</label>
                <select
                  value={formData.type}
                  onChange={(e) => handleFieldChange('type', e.target.value)}
                  className="input w-full"
                >
                  {TRANSACTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Date</label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => handleFieldChange('date', e.target.value)}
                  className="input w-full"
                  required
                />
              </div>

              {/* Ticker */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Ticker</label>
                <input
                  type="text"
                  value={formData.ticker}
                  onChange={(e) => handleFieldChange('ticker', e.target.value.toUpperCase())}
                  placeholder="e.g., AAPL"
                  className="input w-full"
                  required
                />
              </div>

              {/* Shares */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Shares</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.shares}
                  onChange={(e) => handleFieldChange('shares', e.target.value)}
                  placeholder="0.00"
                  className="input w-full"
                  required
                />
              </div>

              {/* Price */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Price</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.price}
                  onChange={(e) => handleFieldChange('price', e.target.value)}
                  placeholder="0.00"
                  className="input w-full"
                  required
                />
              </div>

              {/* Fees */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Fees</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.fees}
                  onChange={(e) => handleFieldChange('fees', e.target.value)}
                  placeholder="0.00"
                  className="input w-full"
                />
              </div>
            </div>

            {/* Amount Display */}
            <div className="bg-gray-800/50 rounded-lg p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-400">Total Amount</span>
                <span className="text-lg font-semibold text-white">{fmtUSD(amount)}</span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Notes</label>
              <textarea
                value={formData.notes}
                onChange={(e) => handleFieldChange('notes', e.target.value)}
                placeholder="Optional notes..."
                rows="3"
                className="input w-full resize-none"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
