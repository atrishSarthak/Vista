import axios from 'axios';
import * as FileSystem from 'expo-file-system/legacy';

import { arrayBufferToBase64 } from './helpers';
import type { LiveValidationResult, ValidationResult } from '../types';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
});

// ─── Validate ─────────────────────────────────────────────────────────────────

export async function validatePhoto(
  imageUri: string,
  countryId: string,
): Promise<ValidationResult> {
  const formData = new FormData();
  formData.append('image', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'photo.jpg',
  } as unknown as Blob);

  const { data } = await apiClient.post<ValidationResult>(`/validate/${countryId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

// ─── Live Frame ───────────────────────────────────────────────────────────────

export async function sendLiveFrame(
  frameBase64: string,
  countryId: string,
): Promise<LiveValidationResult> {
  const formData = new FormData();
  formData.append('frame_b64', frameBase64);
  const { data } = await apiClient.post<LiveValidationResult>(
    `/validate/live/${countryId}`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data;
}

// ─── Process ──────────────────────────────────────────────────────────────────

export async function processPhoto(
  imageUri: string,
  countryId: string,
  timeoutMs = 300_000, // 5 min — first run downloads BiRefNet (~100 MB)
): Promise<string> {
  const formData = new FormData();
  formData.append('image', {
    uri: imageUri,
    type: 'image/jpeg',
    name: 'photo.jpg',
  } as unknown as Blob);
  formData.append('country_id', countryId);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_URL}/process`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
  } catch (e: unknown) {
    clearTimeout(timer);
    const isAbort =
      e instanceof Error && (e.name === 'AbortError' || e.message.includes('abort'));
    throw new Error(
      isAbort
        ? 'Processing timed out — make sure the backend is running and try again'
        : 'Network error — check your WiFi connection',
    );
  }
  clearTimeout(timer);

  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Processing failed' }));
    throw new Error((err as { detail?: string }).detail ?? 'Processing failed');
  }

  const buffer = await response.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const fileUri = `${FileSystem.documentDirectory}processed_${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}

// ─── Print Layout ─────────────────────────────────────────────────────────────

export async function getPrintLayout(processedImageUri: string): Promise<string> {
  const formData = new FormData();
  formData.append('image', {
    uri: processedImageUri,
    type: 'image/png',
    name: 'processed.png',
  } as unknown as Blob);

  const response = await fetch(`${API_URL}/print-layout`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ detail: 'Print layout failed' }));
    throw new Error((err as { detail?: string }).detail ?? 'Print layout failed');
  }

  const buffer = await response.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const fileUri = `${FileSystem.documentDirectory}print_layout_${Date.now()}.png`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}
