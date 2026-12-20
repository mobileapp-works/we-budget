/**
 * 設定画面の「広告のプライバシー設定」を出すかどうか。
 * 同意が必要な地域（欧州など）のユーザーにだけ出す。画面を開くたびに確かめ直す
 * （起動時の同意フローより先に設定を開いた場合にも追いつくため）。
 */
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { isAdPrivacyOptionsRequired, showAdPrivacyOptions } from '@/lib/adsConsent';

export function useAdPrivacyOptions() {
  const [required, setRequired] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      isAdPrivacyOptionsRequired().then((r) => {
        if (active) setRequired(r);
      });
      return () => {
        active = false;
      };
    }, [])
  );

  const open = useCallback(async () => {
    await showAdPrivacyOptions();
    setRequired(await isAdPrivacyOptionsRequired());
  }, []);

  return { required, open };
}
