import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { TOOLS } from '@/constants/tools';
import { Colors } from '@/constants/colors';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';

// Tool components
import { PasswordTool } from '@/components/tools/utils/PasswordTool';
import { BillSplitter } from '@/components/tools/utils/BillSplitter';
import { CurrencyConverter } from '@/components/tools/utils/CurrencyConverter';
import { SleepCalc } from '@/components/tools/utils/SleepCalc';
import { BmiCalc } from '@/components/tools/utils/BmiCalc';
import { SpinWheel } from '@/components/tools/utils/SpinWheel';
import { PomodoroTimer } from '@/components/tools/utils/PomodoroTimer';
import { QuickNotes } from '@/components/tools/utils/QuickNotes';
import { ReadingTime } from '@/components/tools/utils/ReadingTime';
import { HabitTracker } from '@/components/tools/utils/HabitTracker';
import { TipCalc } from '@/components/tools/utils/TipCalc';
import { LoanCalc } from '@/components/tools/utils/LoanCalc';
import { SavingsGoal } from '@/components/tools/utils/SavingsGoal';
import { AgeCalc } from '@/components/tools/utils/AgeCalc';
import { WaterTracker } from '@/components/tools/health/WaterTracker';
import { CalorieEst } from '@/components/tools/health/CalorieEst';
import { WorldClock } from '@/components/tools/daily/WorldClock';
import { CountdownTimer } from '@/components/tools/daily/CountdownTimer';
import { NamePicker } from '@/components/tools/daily/NamePicker';
import { QrGenerator } from '@/components/tools/daily/QrGenerator';
import { ColorTool } from '@/components/tools/daily/ColorTool';
import { WordCounter } from '@/components/tools/dev/WordCounter';
import { JsonFormatter } from '@/components/tools/dev/JsonFormatter';
import { Base64Tool } from '@/components/tools/dev/Base64Tool';
import { RegexTester } from '@/components/tools/dev/RegexTester';
import { CoinDice } from '@/components/tools/fun/CoinDice';
import { NumberGuess } from '@/components/tools/fun/NumberGuess';
import { ZodiacFinder } from '@/components/tools/fun/ZodiacFinder';

const TOOL_COMPONENTS: Record<string, React.FC> = {
  password:  PasswordTool,
  bill:      BillSplitter,
  currency:  CurrencyConverter,
  sleep:     SleepCalc,
  bmi:       BmiCalc,
  spin:      SpinWheel,
  pomodoro:  PomodoroTimer,
  notes:     QuickNotes,
  readtime:  ReadingTime,
  habit:     HabitTracker,
  tip:       TipCalc,
  loan:      LoanCalc,
  savings:   SavingsGoal,
  age:       AgeCalc,
  water:     WaterTracker,
  calories:  CalorieEst,
  worldclock:WorldClock,
  countdown: CountdownTimer,
  namepick:  NamePicker,
  qr:        QrGenerator,
  color:     ColorTool,
  wordcount: WordCounter,
  json:      JsonFormatter,
  base64:    Base64Tool,
  regex:     RegexTester,
  coindice:  CoinDice,
  numguess:  NumberGuess,
  zodiac:    ZodiacFinder,
};

export default function ToolScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const meta = TOOLS.find(t => t.id === id);
  const ToolComponent = TOOL_COMPONENTS[id ?? ''];

  if (!ToolComponent) {
    return (
      <ScreenWrapper>
        <Text style={{ color: Colors.muted, textAlign: 'center', marginTop: 40 }}>Tool not found</Text>
      </ScreenWrapper>
    );
  }

  return <ToolComponent />;
}
