/**
 * 端末・ユーザーの表示設定（テーマ・言語など）を保持する Zustand ストア。
 * AsyncStorage に永続化し、アプリ再起動後も維持する。
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LanguagePref, ThemePref, UUID } from '@/types/models';

/** 支出入力で前回選んだカテゴリ・支払い者（ペアが変わったら使わない）。 */
export interface LastExpenseChoice {
  pairId: UUID;
  categoryId: UUID;
  payer: 'self' | 'partner' | 'shared';
}

interface PreferencesState {
  theme: ThemePref;
  language: LanguagePref;
  /** AI利用同意（OCR等）。未同意ならOCRを使わせない。 */
  aiConsent: boolean;
  /** ATT/UMP 同意フローを表示済みか。 */
  trackingPrompted: boolean;
  /** 支出入力の前回の選択。次の新規入力の初期値にする（端末内だけに保存）。 */
  lastExpenseChoice: LastExpenseChoice | null;
  setTheme: (theme: ThemePref) => void;
  setLanguage: (language: LanguagePref) => void;
  setAiConsent: (consent: boolean) => void;
  setTrackingPrompted: (prompted: boolean) => void;
  setLastExpenseChoice: (choice: LastExpenseChoice) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      language: 'auto',
      aiConsent: false,
      trackingPrompted: false,
      lastExpenseChoice: null,
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setAiConsent: (aiConsent) => set({ aiConsent }),
      setTrackingPrompted: (trackingPrompted) => set({ trackingPrompted }),
      setLastExpenseChoice: (lastExpenseChoice) => set({ lastExpenseChoice }),
    }),
    {
      name: 'webudget-preferences',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
