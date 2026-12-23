import { Alert, Platform } from 'react-native';

export interface ConfirmActionOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

/**
 * Cross-platform confirmation dialog:
 * Uses native Alert.alert on iOS/Android, and window.confirm on Web
 * (where react-native-web Alert.alert ignores action button callbacks).
 */
export function confirmAction({
  title,
  message,
  confirmLabel = 'Ya',
  cancelLabel = 'Batal',
  destructive = true,
  onConfirm,
}: ConfirmActionOptions): void {
  if (Platform.OS === 'web') {
    const confirmed =
      typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`${title}\n\n${message}`)
        : true;
    if (confirmed) {
      void onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    {
      text: confirmLabel,
      style: destructive ? 'destructive' : 'default',
      onPress: () => {
        void onConfirm();
      },
    },
  ]);
}
