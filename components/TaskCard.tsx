import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Task, TaskCategory } from '../types';
import { useApp } from '../context/AppContext';
import { usePerformance } from '../context/PerformanceContext';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../constants/theme';

interface TaskCardProps {
  task: Task;
  onEdit?: (task: Task) => void;
}

const getCategoryDetails = (cat: TaskCategory) => {
  switch (cat) {
    case 'kamar_mandi':
      return { name: 'Kamar Mandi', icon: 'water-outline', color: COLORS.catKamarMandi };
    case 'dapur':
      return { name: 'Dapur', icon: 'restaurant-outline', color: COLORS.catDapur };
    case 'ruang_tamu':
      return { name: 'Ruang Tamu', icon: 'home-outline', color: COLORS.catRuangTamu };
    case 'sampah':
      return { name: 'Sampah', icon: 'trash-outline', color: COLORS.catSampah };
    case 'halaman':
      return { name: 'Halaman', icon: 'leaf-outline', color: COLORS.catHalaman };
    default:
      return { name: 'Lainnya', icon: 'sparkles-outline', color: COLORS.catLainnya };
  }
};

const getPriorityStyle = (priority: string) => {
  switch (priority) {
    case 'Tinggi':
      return { bg: '#FEE2E2', text: COLORS.danger };
    case 'Sedang':
      return { bg: '#FEF3C7', text: COLORS.warning };
    default:
      return { bg: '#E0E7FF', text: COLORS.primary };
  }
};

const TaskCardComponent: React.FC<TaskCardProps> = ({ task }) => {
  const { toggleTaskComplete, deleteTask, roommates, themeColors } = useApp();
  const { recordRender } = usePerformance();

  recordRender('TaskCard');

  const assignedRoommate = useMemo(
    () => roommates.find((r) => r.id === task.assignedRoommateId),
    [roommates, task.assignedRoommateId]
  );

  const catDetails = useMemo(() => getCategoryDetails(task.category), [task.category]);
  const priorityStyle = useMemo(() => getPriorityStyle(task.priority), [task.priority]);

  const handleToggle = useCallback(() => {
    void toggleTaskComplete(task.id);
  }, [task.id, toggleTaskComplete]);

  const handleDelete = useCallback(() => {
    void deleteTask(task.id);
  }, [task.id, deleteTask]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: themeColors.surface, borderColor: themeColors.surfaceBorder },
        task.isCompleted && styles.completedContainer,
      ]}
    >
      {/* Checkbox Button */}
      <Pressable 
        onPress={handleToggle} 
        style={styles.checkTouchable}
        hitSlop={8}
      >
        <View style={[styles.checkbox, task.isCompleted && styles.checkboxActive]}>
          {task.isCompleted && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
        </View>
      </Pressable>

      {/* Main Task Content */}
      <View style={styles.content}>
        <View style={styles.topRow}>
          {/* Category Chip */}
          <View style={[styles.categoryChip, { backgroundColor: catDetails.color + '1A' }]}>
            <Ionicons name={catDetails.icon as any} size={12} color={catDetails.color} style={{ marginRight: 4 }} />
            <Text style={[styles.categoryText, { color: catDetails.color }]}>
              {catDetails.name}
            </Text>
          </View>

          {/* Priority Badge */}
          <View style={[styles.priorityBadge, { backgroundColor: priorityStyle.bg }]}>
            <Text style={[styles.priorityText, { color: priorityStyle.text }]}>
              {task.priority}
            </Text>
          </View>
        </View>

        {/* Task Title */}
        <Text
          style={[
            styles.title,
            { color: themeColors.text },
            task.isCompleted && styles.completedTitle,
          ]}
        >
          {task.title}
        </Text>

        {/* Meta Info Row */}
        <View style={styles.metaRow}>
          {/* Assigned Person */}
          <View style={styles.personContainer}>
            <View style={[styles.avatarDot, { backgroundColor: assignedRoommate?.avatarColor || COLORS.primary }]}>
              <Text style={styles.avatarInitial}>
                {(assignedRoommate?.name || 'P')[0]}
              </Text>
            </View>
            <Text style={[styles.personName, { color: themeColors.textSecondary }]} numberOfLines={1}>
              {assignedRoommate ? assignedRoommate.name : 'Penghuni'}
            </Text>
          </View>

          {/* Day & Time */}
          <View style={[styles.timeContainer, { backgroundColor: themeColors.background }]}>
            <Ionicons name="time-outline" size={12} color={themeColors.textMuted} style={{ marginRight: 3 }} />
            <Text style={[styles.timeText, { color: themeColors.textSecondary }]}>
              {task.assignedDay} • {task.time}
            </Text>
          </View>
        </View>
      </View>

      {/* Delete / Actions */}
      <Pressable 
        onPress={handleDelete} 
        style={styles.deleteBtn}
        hitSlop={6}
      >
        <Ionicons name="trash-outline" size={18} color={themeColors.textMuted} />
      </Pressable>
    </View>
  );
};

export const TaskCard = React.memo(TaskCardComponent);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    ...SHADOWS.small,
  },
  completedContainer: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.75,
  },
  checkTouchable: {
    paddingRight: SPACING.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.textMuted,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  checkboxActive: {
    backgroundColor: COLORS.secondary,
    borderColor: COLORS.secondary,
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
    marginRight: 8,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '700',
  },
  priorityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: '800',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 8,
    lineHeight: 20,
  },
  completedTitle: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  personContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  avatarDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  avatarInitial: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  personName: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  deleteBtn: {
    padding: 6,
    marginLeft: 6,
  },
});
