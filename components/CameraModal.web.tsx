import Constants from 'expo-constants';
import {
  X,
  Camera,
  Sparkles,
  CircleCheck as CheckCircle,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Image,
} from 'react-native';

import { analyzeAuditImage, type AuditAnalysis } from '../lib/openai';
import { colors, shadow } from '../shared/styles/tokens';
import { logger } from '../utils/logger';

interface CameraModalProps {
  visible: boolean;
  onClose: () => void;
  onPhotoTaken: (
    uri: string,
    analysis?: AuditAnalysis,
    annotations?: string[],
  ) => void;
  auditType?: string;
}

export default function CameraModal({
  visible,
  onClose,
  onPhotoTaken,
  auditType = 'general',
}: CameraModalProps) {
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AuditAnalysis | null>(null);

  const isE2ECameraMode =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('opspilot_e2e_camera') === '1';

  const importFromFile = () => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      setPhotoUri(url);
      setAnalyzing(true);
      try {
        const aiAnalysis = await analyzeAuditImage(url, auditType);
        setAnalysis(aiAnalysis);
      } catch (error) {
        logger.warn('Analyse IA indisponible:', error);
      } finally {
        setAnalyzing(false);
      }
    };
    input.click();
  };

  const confirmPhoto = () => {
    if (photoUri) {
      onPhotoTaken(photoUri, analysis ?? undefined, []);
      resetState();
      onClose();
    }
  };

  const resetState = () => {
    setPhotoUri(null);
    setAnalysis(null);
    setAnalyzing(false);
  };

  const handleClose = () => {
    resetState();
    onClose();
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

  if (photoUri) {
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
            <Image source={{ uri: photoUri }} style={styles.previewImage} />

            {analyzing && (
              <View style={styles.analysisOverlay}>
                <Sparkles size={32} color="#FFFFFF" />
                <Text style={styles.analysisText}>Analyse IA en cours...</Text>
              </View>
            )}
          </View>

          {analysis && !analyzing && (
            <View style={styles.analysisResults}>
              <Text style={styles.analysisTitle}>Analyse IA</Text>
              <Text style={styles.analysisScore}>
                Score: {analysis.overall_score}/100
              </Text>
              <Text style={styles.analysisSummary}>{analysis.summary}</Text>
              {analysis.issues.length > 0 && (
                <View style={styles.issuesList}>
                  <Text style={styles.issuesTitle}>Problèmes détectés:</Text>
                  {analysis.issues.slice(0, 2).map((issue, index) => (
                    <Text key={index} style={styles.issueItem}>
                      • {issue.description}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          )}

          <View style={styles.previewActions}>
            <TouchableOpacity
              style={styles.retakeButton}
              onPress={() => {
                setPhotoUri(null);
                setAnalysis(null);
              }}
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
        <Camera size={64} color="#2563EB" />
        <Text style={styles.permissionTitle}>Prendre une photo</Text>
        <Text style={styles.permissionText}>
          Importez une photo depuis votre appareil pour l'ajouter à l'audit.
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
    paddingTop: (Constants.statusBarHeight ?? 44) + 16,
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
  analysisOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  analysisText: {
    color: '#FFFFFF',
    fontSize: 16,
    marginTop: 12,
    fontWeight: '500',
  },
  analysisResults: {
    backgroundColor: '#FFFFFF',
    margin: 20,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    ...shadow.card,
  },
  analysisTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  analysisScore: {
    fontSize: 14,
    fontWeight: '500',
    color: '#059669',
    marginBottom: 8,
  },
  analysisSummary: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 12,
  },
  issuesList: {
    marginTop: 8,
  },
  issuesTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#DC2626',
    marginBottom: 4,
  },
  issueItem: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 2,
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
