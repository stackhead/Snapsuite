'use client';

import { useState } from 'react';
import { Plus, Trash2, ArrowRight } from 'lucide-react';

interface Expense {
  id: number;
  description: string;
  amount: string;
  paidBy: string;
}

interface Settlement {
  from: string;
  to: string;
  amount: number;
}

function simplifyDebts(people: string[], expenses: Expense[]): Settlement[] {
  const balance: Record<string, number> = {};
  people.forEach(p => (balance[p] = 0));

  for (const exp of expenses) {
    const amt = parseFloat(exp.amount);
    if (isNaN(amt) || amt <= 0 || !exp.paidBy) continue;
    const share = amt / people.length;
    balance[exp.paidBy] = (balance[exp.paidBy] || 0) + amt;
    people.forEach(p => {
      balance[p] = (balance[p] || 0) - share;
    });
  }

  const creditors: { name: string; amount: number }[] = [];
  const debtors: { name: string; amount: number }[] = [];

  Object.entries(balance).forEach(([name, amt]) => {
    if (amt > 0.001) creditors.push({ name, amount: amt });
    else if (amt < -0.001) debtors.push({ name, amount: -amt });
  });

  const settlements: Settlement[] = [];

  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  let ci = 0, di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const transfer = Math.min(c.amount, d.amount);
    if (transfer > 0.001) {
      settlements.push({ from: d.name, to: c.name, amount: transfer });
    }
    c.amount -= transfer;
    d.amount -= transfer;
    if (c.amount < 0.001) ci++;
    if (d.amount < 0.001) di++;
  }

  return settlements;
}

const accent = 'rgb(16,185,129)';

export function BillSplitter() {
  const [people, setPeople] = useState<string[]>(['Alice', 'Bob']);
  const [newPerson, setNewPerson] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newPaidBy, setNewPaidBy] = useState('Alice');
  const [nextId, setNextId] = useState(1);

  const addPerson = () => {
    const name = newPerson.trim();
    if (!name || people.includes(name)) return;
    setPeople(prev => [...prev, name]);
    setNewPerson('');
    if (people.length === 0) setNewPaidBy(name);
  };

  const removePerson = (name: string) => {
    if (people.length <= 1) return;
    setPeople(prev => prev.filter(p => p !== name));
    setExpenses(prev => prev.filter(e => e.paidBy !== name));
    if (newPaidBy === name) setNewPaidBy(people.find(p => p !== name) || '');
  };

  const addExpense = () => {
    const amt = parseFloat(newAmount);
    if (!newDesc.trim() || isNaN(amt) || amt <= 0) return;
    setExpenses(prev => [...prev, { id: nextId, description: newDesc.trim(), amount: newAmount, paidBy: newPaidBy }]);
    setNextId(n => n + 1);
    setNewDesc('');
    setNewAmount('');
  };

  const removeExpense = (id: number) => setExpenses(prev => prev.filter(e => e.id !== id));

  const settlements = simplifyDebts(people, expenses);
  const total = expenses.reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  const inputCls = 'bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors';

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Bill Splitter</h2>
        <p className="text-sm text-muted-foreground mt-1">Split expenses fairly among friends</p>
      </div>

      {/* People */}
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground font-medium">People</p>
        <div className="flex flex-wrap gap-2">
          {people.map(p => (
            <div
              key={p}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border"
              style={{ backgroundColor: `${accent}18`, borderColor: `${accent}40`, color: accent }}
            >
              {p}
              {people.length > 1 && (
                <button onClick={() => removePerson(p)} className="text-current opacity-60 hover:opacity-100 transition-opacity">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            className={`${inputCls} flex-1`}
            placeholder="Add person…"
            value={newPerson}
            onChange={e => setNewPerson(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addPerson()}
          />
          <button
            onClick={addPerson}
            className="px-3 py-2 rounded-lg text-sm font-medium text-foreground transition-all hover:opacity-90"
            style={{ backgroundColor: accent }}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Add expense */}
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground font-medium">Add Expense</p>
        <div className="grid grid-cols-2 gap-2">
          <input
            className={`${inputCls} col-span-2`}
            placeholder="Description"
            value={newDesc}
            onChange={e => setNewDesc(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="Amount ($)"
            type="number"
            min="0"
            step="0.01"
            value={newAmount}
            onChange={e => setNewAmount(e.target.value)}
          />
          <select
            className={`${inputCls} bg-card`}
            style={{ colorScheme: 'dark' }}
            value={newPaidBy}
            onChange={e => setNewPaidBy(e.target.value)}
          >
            {people.map(p => <option key={p} value={p}>{p} paid</option>)}
          </select>
        </div>
        <button
          onClick={addExpense}
          className="w-full py-2.5 rounded-xl text-sm font-semibold text-foreground transition-all hover:opacity-90"
          style={{ backgroundColor: accent }}
        >
          Add Expense
        </button>
      </div>

      {/* Expense list */}
      {expenses.length > 0 && (
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <p className="text-muted-foreground font-medium">Expenses</p>
            <span className="text-foreground font-semibold">Total: ${total.toFixed(2)}</span>
          </div>
          {expenses.map(exp => (
            <div key={exp.id} className="flex items-center justify-between bg-muted/50 rounded-lg px-3 py-2.5 border border-border">
              <div className="min-w-0">
                <p className="text-sm text-foreground font-medium truncate">{exp.description}</p>
                <p className="text-xs text-muted-foreground">{exp.paidBy} paid</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm font-semibold text-foreground">${parseFloat(exp.amount).toFixed(2)}</span>
                <button onClick={() => removeExpense(exp.id)} className="text-muted-foreground hover:text-red-600 transition-colors">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Settlements */}
      {expenses.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground font-medium">Settlements</p>
          {settlements.length === 0 ? (
            <div className="text-center py-4 text-sm text-muted-foreground bg-muted/50 rounded-xl border border-border">
              Everyone is even!
            </div>
          ) : (
            settlements.map((s, i) => (
              <div key={i} className="flex items-center gap-3 bg-muted/50 rounded-xl px-4 py-3 border border-border">
                <span className="text-foreground font-medium text-sm">{s.from}</span>
                <ArrowRight className="h-4 w-4 shrink-0" style={{ color: accent }} />
                <span className="text-foreground font-medium text-sm flex-1">{s.to}</span>
                <span className="font-bold text-sm" style={{ color: accent }}>${s.amount.toFixed(2)}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
