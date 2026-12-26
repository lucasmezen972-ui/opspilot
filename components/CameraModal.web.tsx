import Constants from 'expo-constants';
import {
  X,
  Camera,
  RotateCcw,
  Sparkles,
  CircleCheck as CheckCircle,
} from 'lucide-react-native';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Image,
  PanResponder,
  Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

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
  const [paths, setPaths] = useState<string[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const pathRef = useRef('');
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        pathRef.current = `M ${locationX} ${locationY}`;
        setCurrentPath(pathRef.current);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        pathRef.current += ` L ${locationX} ${locationY}`;
        setCurrentPath(pathRef.current);
      },
      onPanResponderRelease: () => {
        if (pathRef.current) {
          setPaths((prev) => [...prev, pathRef.current]);
          pathRef.current = '';
          setCurrentPath('');
        }
      },
    }),
  ).current;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment',
  );

  const isE2ECameraMode =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('opspilot_e2e_camera') === '1';

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  useEffect(() => {
    if (!visible) {
      stopStream();
    }
  }, [visible, stopStream]);

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      logger.warn('Caméra web indisponible:', err);
      setCameraError(
        "La caméra n\u2019est pas disponible. Vous pouvez importer une photo existante.",
      );
    }
  };

  const toggleFacing = async () => {
    stopStream();
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: next },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError('Impossible de changer de caméra.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    stopStream();
    setPhotoUri(dataUrl);
    analyzePhoto(dataUrl);
  };

  const analyzePhoto = async (uri: string) => {
    setAnalyzing(true);
    try {
      const aiAnalysis = await analyzeAuditImage(uri, auditType);
      setAnalysis(aiAnalysis);
    } catch (error) {
      logger.warn('Analyse IA indisponible:', error);
    } finally {
      setAnalyzing(false);
    }
  };

  const importFromFile = () => {
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      onPhotoTaken(url);
      onClose();
    };
    input.click();
  };

  const confirmPhoto = () => {
    if (photoUri) {
      onPhotoTaken(photoUri, analysis ?? undefined, paths);
      resetState();
      onClose();
    }
  };

  const retakePhoto = () => {
    setPhotoUri(null);
    setAnalysis(null);
    setPaths([]);
    setCurrentPath('');
    startCamera();
  };

  const resetState = () => {
    setPhotoUri(null);
    setAnalysis(null);
    setAnalyzing(false);
    setPaths([]);
    setCurrentPath('');
    pathRef.current = '';
    stopStream();
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const clearAnnotations = () => {
    setPaths([]);
    setCurrentPath('');
    pathRef.current = '';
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
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              {paths.map((p, index) => (
                <Path
                  key={index}
                  d={p}
                  stroke="#F59E0B"
                  strokeWidth={3}
                  fill="none"
                />
              ))}
              {currentPath !== '' && (
                <Path
                  d={currentPath}
                  stroke="#F59E0B"
                  strokeWidth={3}
                  fill="none"
                />
              )}
            </Svg>
            <View
              style={StyleSheet.absoluteFill}
              {...panResponder.panHandlers}
            />

            {analyzing && (
              <View style={styles.analysisOverlay}>
                <Sparkles size={32} color="#FFFFFF" />
                <Text style={styles.analysisText}>Analyse IA en cours...</Text>
              </View>
            )}
          </View>

          {analysis && !analyzing && (
            <View style={styles.analysisResults}>
              <Text style={styles.analysisTitle}>🤖 Analyse IA</Text>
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
              style={styles.clearButton}
              onPress={clearAnnotations}
            >
              <Text style={styles.clearButtonText}>Effacer</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.retakeButton} onPress={retakePhoto}>
              <Text style={styles.retakeButtonText}>Reprendre</Text>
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
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Prendre une photo</Text>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <X size={24} color="#6B7280" />
          </TouchableOpacity>
        </View>

        {cameraActive ? (
          <View style={styles.camera}>
            <video
              ref={(el) => {
                videoRef.current = el;
              }}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
            <View style={styles.cameraOverlay} pointerEvents="none">
              <View style={styles.cameraGrid}>
                <View style={styles.gridLine} />
                <View style={[styles.gridLine, styles.gridLineVertical]} />
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.startContainer}>
            <Camera size={64} color="#2563EB" />
            <Text style={styles.startTitle}>Caméra web</Text>
            {cameraError ? (
              <Text style={styles.startHint}>{cameraError}</Text>
            ) : (
              <Text style={styles.startHint}>
                Activez la caméra pour prendre une photo d'audit.
              </Text>
            )}
            <TouchableOpacity
              testID="camera-permission-button"
              style={styles.permissionButton}
              onPress={startCamera}
            >
              <Text style={styles.permissionButtonText}>
                Activer la caméra
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.cameraControls}>
          {cameraActive && (
            <View style={styles.controlsRow}>
              <TouchableOpacity
                style={styles.flipButton}
                onPress={toggleFacing}
              >
                <RotateCcw size={24} color="#FFFFFF" />
              </TouchableOpacity>

              <TouchableOpacity
                testID="camera-capture-button"
                style={styles.captureButton}
                onPress={capturePhoto}
              >
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>

              <View style={styles.placeholder} />
            </View>
          )}

          <Text style={styles.cameraHint}>
            {cameraActive
              ? "Centrez l'élément à auditer dans le cadre"
              : ''}
          </Text>

          <TouchableOpacity
            testID="camera-import-button"
            style={styles.importInline}
            onPress={importFromFile}
          >
            <Text style={styles.importInlineText}>
              Ou importer une photo existante
            </Text>
          </TouchableOpacity>

          <View style={styles.aiHint}>
            <Sparkles size={16} color="#F59E0B" />
            <Text style={styles.aiHintText}>
              Analyse IA automatique activée
            </Text>
          </View>
        </View>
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
  camera: {
    flex: 1,
    position: 'relative' as const,
    overflow: 'hidden' as const,
  },
  cameraOverlay: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraGrid: {
    width: '80%',
    height: '60%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 8,
  },
  gridLine: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    top: '33%',
  },
  gridLineVertical: {
    width: 1,
    height: '100%',
    left: '33%',
    top: 0,
  },
  startContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    gap: 16,
  },
  startTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  startHint: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 320,
  },
  cameraControls: {
    padding: 30,
    backgroundColor: '#000000',
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
  },
  flipButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
  },
  placeholder: {
    width: 50,
    height: 50,
  },
  cameraHint: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 10,
  },
  aiHint: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  aiHintText: {
    color: '#F59E0B',
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '500',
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
  clearButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
  },
  clearButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '500',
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
  importInline: {
    marginTop: 4,
    paddingVertical: 6,
  },
  importInlineText: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
