import React, { useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert } from 'react-native';
import { ScreenWrapper } from '@/components/ui/ScreenWrapper';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Colors } from '@/constants/colors';

const FOODS: Record<string, number> = {
  Rice: 130,
  Bread: 265,
  Egg: 155,
  'Chicken breast': 165,
  Beef: 250,
  Fish: 150,
  Milk: 61,
  Yogurt: 59,
  Apple: 52,
  Banana: 89,
  Orange: 47,
  Potato: 77,
  'Sweet potato': 86,
  Oats: 389,
  Pasta: 131,
  Cheese: 402,
  Butter: 717,
  'Olive oil': 884,
  Almonds: 579,
  Sugar: 387,
};

type MealItem = { id: string; food: string; grams: number; calories: number };

export function CalorieEst() {
  const [selectedFood, setSelectedFood] = useState<string | null>(null);
  const [grams, setGrams] = useState('100');
  const [meal, setMeal] = useState<MealItem[]>([]);

  const foodNames = Object.keys(FOODS);

  function handleAdd() {
    if (!selectedFood) {
      Alert.alert('Select a food', 'Please tap a food item first.');
      return;
    }
    const g = parseFloat(grams);
    if (isNaN(g) || g <= 0) {
      Alert.alert('Invalid amount', 'Enter a positive number of grams.');
      return;
    }
    const cal = Math.round((FOODS[selectedFood] * g) / 100);
    const item: MealItem = {
      id: `${Date.now()}-${Math.random()}`,
      food: selectedFood,
      grams: g,
      calories: cal,
    };
    setMeal(prev => [...prev, item]);
  }

  function removeItem(id: string) {
    setMeal(prev => prev.filter(i => i.id !== id));
  }

  function clearAll() {
    Alert.alert('Clear all?', 'Remove all items from the meal?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => setMeal([]) },
    ]);
  }

  const total = meal.reduce((sum, i) => sum + i.calories, 0);
  const previewCal = selectedFood
    ? Math.round((FOODS[selectedFood] * (parseFloat(grams) || 0)) / 100)
    : 0;

  return (
    <ScreenWrapper>
      <Card>
        <Text style={styles.title}>Calorie Estimator</Text>
        <Text style={styles.subtitle}>Select food · enter grams · add to meal</Text>
      </Card>

      {/* Food Picker */}
      <Card>
        <Text style={styles.sectionLabel}>Select Food</Text>
        <View style={styles.foodGrid}>
          {foodNames.map(name => (
            <TouchableOpacity
              key={name}
              style={[styles.foodChip, selectedFood === name && styles.foodChipActive]}
              onPress={() => setSelectedFood(name)}
            >
              <Text style={[styles.foodChipText, selectedFood === name && styles.foodChipTextActive]}>
                {name}
              </Text>
              <Text style={styles.foodCalPer}>{FOODS[name]} kcal/100g</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Portion + Add */}
      <Card>
        <Text style={styles.sectionLabel}>Portion (grams)</Text>
        <View style={styles.portionRow}>
          <TextInput
            style={styles.gramsInput}
            value={grams}
            onChangeText={setGrams}
            keyboardType="numeric"
            placeholderTextColor={Colors.dim}
            placeholder="100"
          />
          <Button
            label="Add to Meal"
            color={Colors.accent.green}
            onPress={handleAdd}
            style={styles.addBtn}
          />
        </View>
        {selectedFood && (
          <Text style={styles.previewText}>
            {selectedFood} · {grams || '0'}g ≈ {previewCal} kcal
          </Text>
        )}
      </Card>

      {/* Meal List */}
      {meal.length > 0 && (
        <Card>
          <View style={styles.mealHeader}>
            <Text style={styles.sectionLabel}>Meal ({meal.length} items)</Text>
            <TouchableOpacity onPress={clearAll}>
              <Text style={styles.clearText}>Clear all</Text>
            </TouchableOpacity>
          </View>
          {meal.map(item => (
            <View key={item.id} style={styles.mealItem}>
              <View style={styles.mealInfo}>
                <Text style={styles.mealName}>{item.food}</Text>
                <Text style={styles.mealDetails}>{item.grams}g · {item.calories} kcal</Text>
              </View>
              <TouchableOpacity onPress={() => removeItem(item.id)} style={styles.removeBtn}>
                <Text style={styles.removeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
        </Card>
      )}

      {/* Total */}
      <Card style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total Calories</Text>
        <Text style={styles.totalValue}>{total}</Text>
        <Text style={styles.totalUnit}>kcal</Text>
      </Card>
    </ScreenWrapper>
  );
}

const styles = StyleSheet.create({
  title:              { color: Colors.text, fontSize: 20, fontWeight: '700' },
  subtitle:           { color: Colors.muted, fontSize: 13, marginTop: 4 },
  sectionLabel:       { color: Colors.muted, fontSize: 12, marginBottom: 10 },
  foodGrid:           { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  foodChip:           { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: Colors.border, backgroundColor: 'rgba(255,255,255,0.03)' },
  foodChipActive:     { borderColor: Colors.accent.orange, backgroundColor: 'rgba(249,115,22,0.15)' },
  foodChipText:       { color: Colors.muted, fontSize: 13, fontWeight: '600' },
  foodChipTextActive: { color: Colors.accent.orange },
  foodCalPer:         { color: Colors.dim, fontSize: 10, marginTop: 2 },
  portionRow:         { flexDirection: 'row', gap: 10, alignItems: 'center' },
  gramsInput:         { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 12, paddingVertical: 10, color: Colors.text, fontSize: 16 },
  addBtn:             { flex: 1 },
  previewText:        { color: Colors.muted, fontSize: 13, marginTop: 10, textAlign: 'center' },
  mealHeader:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  clearText:          { color: Colors.accent.red, fontSize: 13 },
  mealItem:           { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: Colors.border },
  mealInfo:           { flex: 1 },
  mealName:           { color: Colors.text, fontSize: 14, fontWeight: '600' },
  mealDetails:        { color: Colors.muted, fontSize: 12, marginTop: 2 },
  removeBtn:          { padding: 6 },
  removeBtnText:      { color: Colors.accent.red, fontSize: 14 },
  totalCard:          { alignItems: 'center', borderColor: Colors.accent.yellow, backgroundColor: 'rgba(234,179,8,0.08)' },
  totalLabel:         { color: Colors.muted, fontSize: 13, marginBottom: 4 },
  totalValue:         { color: Colors.accent.yellow, fontSize: 52, fontWeight: '700' },
  totalUnit:          { color: Colors.muted, fontSize: 16 },
});
