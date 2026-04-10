import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, TouchableOpacityProps } from 'react-native';
import { Colors } from '@/constants/colors';

interface ButtonProps extends TouchableOpacityProps {
  label: string;
  color?: string;
  loading?: boolean;
  variant?: 'solid' | 'outline' | 'ghost';
}

export function Button({ label, color, loading, variant = 'solid', style, ...props }: ButtonProps) {
  const bg = color ?? Colors.accent.blue;
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      style={[
        styles.base,
        variant === 'solid'   && { backgroundColor: bg },
        variant === 'outline' && { borderWidth: 1, borderColor: bg, backgroundColor: 'transparent' },
        variant === 'ghost'   && { backgroundColor: 'transparent' },
        style,
      ]}
      {...props}
    >
      {loading
        ? <ActivityIndicator color={variant === 'solid' ? '#fff' : bg} size="small" />
        : <Text style={[styles.label, variant !== 'solid' && { color: bg }]}>{label}</Text>
      }
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base:  { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
