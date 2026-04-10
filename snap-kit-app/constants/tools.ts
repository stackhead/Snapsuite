export type ToolCategory = 'Utils' | 'Health' | 'Daily Life' | 'Text & Dev' | 'Fun';

export interface ToolMeta {
  id: string;
  label: string;
  icon: string;
  category: ToolCategory;
  color: string;
  description: string;
}

export const TOOLS: ToolMeta[] = [
  // Utils
  { id: 'password',   label: 'Password',      icon: '🔑', category: 'Utils',      color: '#6366F1', description: 'Generate secure passwords' },
  { id: 'bill',       label: 'Bill Splitter',  icon: '🧾', category: 'Utils',      color: '#10B981', description: 'Split bills evenly' },
  { id: 'currency',   label: 'Currency',       icon: '💱', category: 'Utils',      color: '#3B82F6', description: 'Convert currencies' },
  { id: 'sleep',      label: 'Sleep Calc',     icon: '😴', category: 'Utils',      color: '#8B5CF6', description: 'Find best sleep times' },
  { id: 'bmi',        label: 'BMI',            icon: '⚖️', category: 'Utils',      color: '#14B8A6', description: 'Calculate your BMI' },
  { id: 'spin',       label: 'Spin Wheel',     icon: '🎡', category: 'Utils',      color: '#F97316', description: 'Random decision spinner' },
  { id: 'pomodoro',   label: 'Pomodoro',       icon: '⏱️', category: 'Utils',      color: '#EF4444', description: '25/5 focus timer' },
  { id: 'notes',      label: 'Quick Notes',    icon: '📝', category: 'Utils',      color: '#EAB308', description: 'Jot notes instantly' },
  { id: 'readtime',   label: 'Reading Time',   icon: '📖', category: 'Utils',      color: '#10B981', description: 'Estimate reading time' },
  { id: 'habit',      label: 'Habits',         icon: '🎯', category: 'Utils',      color: '#A855F7', description: 'Track daily habits' },
  { id: 'tip',        label: 'Tip Calc',       icon: '💰', category: 'Utils',      color: '#EAB308', description: 'Calculate tips & split' },
  { id: 'loan',       label: 'Loan / EMI',     icon: '🏦', category: 'Utils',      color: '#10B981', description: 'Monthly loan payment' },
  { id: 'savings',    label: 'Savings Goal',   icon: '🐷', category: 'Utils',      color: '#6366F1', description: 'Time to reach your goal' },
  { id: 'age',        label: 'Age Calc',       icon: '🎂', category: 'Utils',      color: '#14B8A6', description: 'Your age in detail' },
  // Health
  { id: 'water',      label: 'Water Intake',   icon: '💧', category: 'Health',     color: '#3B82F6', description: 'Daily hydration tracker' },
  { id: 'calories',   label: 'Calories',       icon: '🔥', category: 'Health',     color: '#EF4444', description: 'Estimate food calories' },
  // Daily Life
  { id: 'worldclock', label: 'World Clock',    icon: '🌍', category: 'Daily Life', color: '#3B82F6', description: 'Multiple city times' },
  { id: 'countdown',  label: 'Countdown',      icon: '⏰', category: 'Daily Life', color: '#EF4444', description: 'Event countdown timers' },
  { id: 'namepick',   label: 'Name Picker',    icon: '👥', category: 'Daily Life', color: '#A855F7', description: 'Pick random names/teams' },
  { id: 'qr',         label: 'QR Code',        icon: '📷', category: 'Daily Life', color: '#14B8A6', description: 'Generate QR codes' },
  { id: 'color',      label: 'Color Picker',   icon: '🎨', category: 'Daily Life', color: '#EC4899', description: 'Pick and convert colors' },
  // Text & Dev
  { id: 'wordcount',  label: 'Word Counter',   icon: '📊', category: 'Text & Dev', color: '#3B82F6', description: 'Count words & characters' },
  { id: 'json',       label: 'JSON Format',    icon: '{ }', category: 'Text & Dev', color: '#EAB308', description: 'Format and minify JSON' },
  { id: 'base64',     label: 'Base64',         icon: '🔡', category: 'Text & Dev', color: '#A855F7', description: 'Encode & decode Base64' },
  { id: 'regex',      label: 'Regex Tester',   icon: '🔍', category: 'Text & Dev', color: '#14B8A6', description: 'Test regex patterns live' },
  // Fun
  { id: 'coindice',   label: 'Coin & Dice',    icon: '🎲', category: 'Fun',        color: '#EAB308', description: 'Flip coins, roll dice' },
  { id: 'numguess',   label: 'Number Game',    icon: '#️⃣', category: 'Fun',        color: '#EF4444', description: 'Guess the number' },
  { id: 'zodiac',     label: 'Zodiac',         icon: '⭐', category: 'Fun',        color: '#A855F7', description: 'Western & Chinese zodiac' },
];

export const CATEGORIES: ToolCategory[] = ['Utils', 'Health', 'Daily Life', 'Text & Dev', 'Fun'];

export function getToolsByCategory(cat: ToolCategory) {
  return TOOLS.filter(t => t.category === cat);
}
