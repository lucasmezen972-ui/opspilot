import { Camera, Keyboard, ScanLine, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { normalizeBarcode, validateBarcode } from './barcode';
import { colors, radius, spacing } from '../../shared/styles/tokens';

type BarcodeDetectorResult = { rawValue?: string };
type BarcodeDetectorInstance = {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>;
};
type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorInstance;

interface BarcodeScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => Promise<void> | void;
}

const BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'qr_code',
];

export function BarcodeScannerModal({
  visible,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const { height } = useWindowDimensions();
  const cameraHeight = Math.min(330, Math.max(200, height * 0.4));
  const [manualCode, setManualCode] = useState('');
  const [detected, setDetected] = useState(false);
  const [webStatus, setWebStatus] = useState<
    'idle' | 'starting' | 'active' | 'unsupported' | 'denied'
  >('idle');
  const webPreviewRef = useRef<View>(null);
  const cleanupWebCameraRef = useRef<(() => void) | null>(null);

  const e2eBarcode =
    typeof localStorage !== 'undefined' &&
    localStorage.getItem('opspilot_e2e_barcode');

  useEffect(() => {
    if (!visible) {
      cleanupWebCameraRef.current?.();
      cleanupWebCameraRef.current = null;
      setManualCode('');
      setDetected(false);
      setWebStatus('idle');
    }
  }, [visible]);

  useEffect(
    () => () => {
      cleanupWebCameraRef.current?.();
    },
    [],
  );

  const submitBarcode = async (value: string) => {
    const barcode = normalizeBarcode(value);
    if (!barcode || detected) return;
    setDetected(true);
    cleanupWebCameraRef.current?.();
    cleanupWebCameraRef.current = null;
    onClose();
    await onDetected(barcode);
  };

  const startWebCamera = async () => {
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setWebStatus('unsupported');
      return;
    }

    const Detector = (
      window as typeof window & {
        BarcodeDetector?: BarcodeDetectorConstructor;
      }
    ).BarcodeDetector;

    setWebStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      const host = webPreviewRef.current as unknown as HTMLElement | null;
      if (!host) {
        stream.getTracks().forEach((track) => track.stop());
        setWebStatus('denied');
        return;
      }

      const video = document.createElement('video');
      video.autoplay = true;
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'cover';
      host.replaceChildren(video);
      await video.play();

      if (Detector) {
        const detector = new Detector({ formats: BARCODE_FORMATS });
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const scanFrame = async () => {
          if (stopped || detected) return;
          try {
            const results = await detector.detect(video);
            const barcode = results.find((result) => result.rawValue)?.rawValue;
            if (barcode) {
              await submitBarcode(barcode);
              return;
            }
          } catch {
            // No barcode in this frame — keep scanning.
          }
          timer = setTimeout(scanFrame, 250);
        };

        cleanupWebCameraRef.current = () => {
          stopped = true;
          if (timer) clearTimeout(timer);
          stream.getTracks().forEach((track) => track.stop());
          video.remove();
        };
        setWebStatus('active');
        scanFrame().catch(() => setWebStatus('denied'));
      } else {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoElement(
          video,
          (result) => {
            const text = result?.getText();
            if (text) {
              submitBarcode(text).catch(() => setWebStatus('denied'));
            }
          },
        );

        cleanupWebCameraRef.current = () => {
          controls.stop();
          stream.getTracks().forEach((track) => track.stop());
          video.remove();
        };
        setWebStatus('active');
      }
    } catch {
      setWebStatus('denied');
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        testID="barcode-scanner-modal"
      >
        <View style={styles.modal} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={styles.title}>
                Scanner un produit
              </Text>
              <Text style={styles.subtitle}>
                Placez le code-barres dans le cadre.
              </Text>
            </View>
            <TouchableOpacity
              accessibilityLabel="Fermer le scanner"
              accessibilityRole="button"
              style={styles.closeButton}
              onPress={onClose}
            >
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          <ScrollView
            style={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {e2eBarcode ? (
              <View style={styles.cameraFallback}>
                <ScanLine size={58} color="#2563EB" />
                <Text style={styles.fallbackTitle}>Scanner de test</Text>
                <TouchableOpacity
                  testID="barcode-e2e-scan"
                  accessibilityRole="button"
                  style={styles.primaryButton}
                  onPress={() => submitBarcode(e2eBarcode)}
                >
                  <Text style={styles.primaryButtonText}>
                    Simuler le code {e2eBarcode}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View
                  ref={webPreviewRef}
                  style={[
                    styles.webPreview,
                    { height: cameraHeight },
                    webStatus !== 'active' && styles.webPreviewInactive,
                  ]}
                >
                  {webStatus !== 'active' && (
                    <View style={styles.cameraFallback}>
                      <Camera size={52} color="#2563EB" />
                      <Text style={styles.fallbackTitle}>
                        {webStatus === 'unsupported'
                          ? 'Scan cam\u00e9ra non pris en charge'
                          : webStatus === 'denied'
                            ? 'Acc\u00e8s cam\u00e9ra refus\u00e9'
                            : 'Cam\u00e9ra web'}
                      </Text>
                      <Text style={styles.fallbackText}>
                        {webStatus === 'unsupported'
                          ? "Ce navigateur ne donne pas acc\u00e8s \u00e0 la cam\u00e9ra. Utilisez la saisie manuelle."
                          : webStatus === 'denied'
                            ? "Autorisez la cam\u00e9ra dans le navigateur ou saisissez le code manuellement."
                            : "Activez la cam\u00e9ra pour d\u00e9tecter automatiquement un code-barres."}
                      </Text>
                      {webStatus !== 'unsupported' &&
                        webStatus !== 'denied' && (
                          <TouchableOpacity
                            testID="barcode-web-camera-button"
                            accessibilityRole="button"
                            accessibilityState={{
                              disabled: webStatus === 'starting',
                              busy: webStatus === 'starting',
                            }}
                            style={styles.primaryButton}
                            onPress={startWebCamera}
                            disabled={webStatus === 'starting'}
                          >
                            <Text style={styles.primaryButtonText}>
                              {webStatus === 'starting'
                                ? 'Activation...'
                                : 'Activer la cam\u00e9ra'}
                            </Text>
                          </TouchableOpacity>
                        )}
                    </View>
                  )}
                </View>
                <ManualBarcodeForm
                  value={manualCode}
                  onChange={setManualCode}
                  onSubmit={() => submitBarcode(manualCode)}
                />
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ManualBarcodeForm({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const validation = validateBarcode(value);
  const touched = normalizeBarcode(value).length > 0;
  const showError = touched && !validation.valid;

  const handleSubmit = () => {
    if (validation.valid) onSubmit();
  };

  return (
    <View style={styles.manualSection}>
      <View style={styles.manualTitleRow}>
        <Keyboard size={18} color="#6B7280" />
        <Text style={styles.manualTitle}>Saisie manuelle</Text>
      </View>
      <Text style={styles.manualLabel}>Code-barres</Text>
      <View style={styles.manualRow}>
        <TextInput
          testID="barcode-manual-input"
          accessibilityLabel="Code-barres"
          style={[styles.manualInput, showError && styles.manualInputError]}
          value={value}
          onChangeText={onChange}
          keyboardType="numeric"
          placeholder="Ex : 3000000000001"
          onSubmitEditing={handleSubmit}
        />
        <TouchableOpacity
          testID="barcode-manual-submit"
          accessibilityRole="button"
          accessibilityState={{ disabled: !validation.valid }}
          style={[
            styles.manualSubmit,
            !validation.valid && styles.buttonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={!validation.valid}
        >
          <Text style={styles.manualSubmitText}>Rechercher</Text>
        </TouchableOpacity>
      </View>
      {showError && (
        <Text
          accessibilityRole="alert"
          style={styles.manualError}
          testID="barcode-manual-error"
        >
          {validation.reason}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modal: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: spacing.lg,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerText: { flex: 1 },
  content: { flexShrink: 1 },
  title: { color: '#111827', fontSize: 20, fontWeight: '700' },
  subtitle: { color: '#6B7280', fontSize: 13, marginTop: 3 },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webPreview: {
    height: 330,
    backgroundColor: '#111827',
    overflow: 'hidden',
  },
  webPreviewInactive: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  cameraFallback: {
    flex: 1,
    minHeight: 200,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  fallbackTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 12,
    textAlign: 'center',
  },
  fallbackText: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
    maxWidth: 430,
  },
  primaryButton: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: 16,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '700' },
  manualSection: {
    padding: 18,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  manualTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },
  manualTitle: { color: '#374151', fontSize: 14, fontWeight: '700' },
  manualLabel: {
    color: colors.textStrong,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#111827',
    fontSize: 16,
  },
  manualSubmit: {
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: colors.trustGreen,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  manualSubmitText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  buttonDisabled: { opacity: 0.45 },
  manualInputError: {
    borderColor: '#DC2626',
  },
  manualError: {
    marginTop: 8,
    color: '#DC2626',
    fontSize: 12.5,
  },
});
