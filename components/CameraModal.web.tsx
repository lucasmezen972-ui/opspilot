import { X, Camera, CircleCheck as CheckCircle } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Image,
} from 'react-native';

import { colors } from '../shared/styles/tokens';

interface CameraModalProps {
  visible: boolean;
  onClose: () => void;
  onPhotoTaken: (
    uri: string,
    analysis?: undefined,
    annotations?: string[],
  ) => void;
  auditType?: string;
}

export default function CameraModal({
  visible,
  onClose,
  onPhotoTaken,
}: CameraModalProps) {
  const [previewUri, setPreviewUri] = useState<string | null>(null);

  const isE2ECameraMode =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('opspilot_e2e_camera') === '1';

  const importFromFile = () => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      setPreviewUri(url);
    };
    input.click();
  };

  const handleClose = () => {
    setPreviewUri(null);
    onClose();
  };

  const confirmPhoto = () => {
    if (previewUri) {
      onPhotoTaken(previewUri, undefined, []);
      setPreviewUri(null);
      onClose();
    }
  };

  if (visible && isE2ECameraMode) {
    return (
      <Modal visible animationType="none">
        <View style={styles.permissionContainer}>
          <Camera size={64} color="#2563EB" />
          <Text style={styles.permissionTitle}>Photo de contrôle E2E</Text>
          <TouchableOpacity
            testID="camera-e2e-photo-button"
            style={styles.permissionButton}
            onPress={() => {
              onPhotoTaken('data:image/png;base64,b3BzcGlsb3QtZTJl');
              onClose();
            }}
          >
            <Text style={styles.permissionButtonText}>Joindre la photo</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    );
  }

  if (previewUri) {
    return (
      <Modal visible={visible} animationType="slide">
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>Photo d'audit</Text>
            <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
              <X size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.previewContainer}>
            <Image source={{ uri: previewUri }} style={styles.previewImage} />
          </View>

          <View style={styles.previewActions}>
            <TouchableOpacity
              style={styles.retakeButton}
              onPress={() => setPreviewUri(null)}
            >
              <Text style={styles.retakeButtonText}>Changer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="camera-confirm-button"
              style={styles.confirmButton}
              onPress={confirmPhoto}
            >
              <CheckCircle size={20} color="#FFFFFF" />
              <Text style={styles.confirmButtonText}>Confirmer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide">
      <View style={styles.permissionContainer}>
        <Camera size={64} color={colors.primary} />
        <Text style={styles.permissionTitle}>Photo d'audit</Text>
        <Text style={styles.permissionText}>
          Importez une photo depuis votre appareil pour documenter l'audit.
        </Text>
        <TouchableOpacity
          testID="camera-import-button"
          style={styles.permissionButton}
          onPress={importFromFile}
        >
          <Text style={styles.permissionButtonText}>Importer une photo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelButton} onPress={handleClose}>
          <Text style={styles.cancelButtonText}>Fermer</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
    backgroundColor: '#000000',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewContainer: {
    flex: 1,
    position: 'relative',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  previewActions: {
    flexDirection: 'row',
    padding: 20,
    backgroundColor: '#000000',
    gap: 12,
  },
  retakeButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
  },
  retakeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
  },
  confirmButton: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#F8FAFC',
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 24,
    maxWidth: 400,
  },
  permissionButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  permissionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    paddingVertical: 8,
  },
  cancelButtonText: {
    color: '#6B7280',
    fontSize: 16,
  },
});
