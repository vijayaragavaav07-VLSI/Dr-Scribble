import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

export type ScanFilterMode = 'original' | 'enhanced' | 'grayscale' | 'bw';

const SCANS_DIR = `${FileSystem.documentDirectory ?? ''}mediscan_pages/`;

async function ensureScansDir(): Promise<void> {
  if (!FileSystem.documentDirectory) return;
  const info = await FileSystem.getInfoAsync(SCANS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(SCANS_DIR, { intermediates: true });
  }
}

export async function persistImageLocally(sourceUri: string): Promise<string> {
  if (!FileSystem.documentDirectory) return sourceUri;
  await ensureScansDir();
  const filename = `scan_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`;
  const dest = `${SCANS_DIR}${filename}`;
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  return dest;
}

export async function rotateImage90(uri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ rotate: 90 }],
    { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG }
  );
  return result.uri;
}

/**
 * Performs a clean document center-crop (removes outer 8% border margin)
 * to simulate automatic prescription boundary trimming.
 */
export async function autoCropDocument(
  uri: string,
  width: number,
  height: number
): Promise<{ uri: string; width: number; height: number }> {
  const marginX = Math.round(width * 0.06);
  const marginY = Math.round(height * 0.06);
  const cropWidth = Math.max(100, width - marginX * 2);
  const cropHeight = Math.max(100, height - marginY * 2);

  const result = await ImageManipulator.manipulateAsync(
    uri,
    [
      {
        crop: {
          originX: marginX,
          originY: marginY,
          width: cropWidth,
          height: cropHeight,
        },
      },
    ],
    { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG }
  );
  return { uri: result.uri, width: result.width, height: result.height };
}

export async function optimizeForExport(
  uri: string,
  format: 'jpeg' | 'png',
  maxWidth = 1400,
  compress = 0.92
): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: maxWidth } }],
    {
      compress,
      format:
        format === 'png'
          ? ImageManipulator.SaveFormat.PNG
          : ImageManipulator.SaveFormat.JPEG,
    }
  );
  return result.uri;
}
