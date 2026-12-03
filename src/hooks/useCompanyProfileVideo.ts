import { useCallback, useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CompanyProfileVideoConfig } from '../types';
import {
  COMPANY_PROFILE_VIDEO_SETTING_ID,
  DEFAULT_COMPANY_PROFILE_VIDEO,
  isSafeMediaUrl,
} from '../data/companyProfileVideo';

function mergeWithDefaults(raw?: Partial<CompanyProfileVideoConfig> | null): CompanyProfileVideoConfig {
  if (!raw) return DEFAULT_COMPANY_PROFILE_VIDEO;

  return {
    settingId: COMPANY_PROFILE_VIDEO_SETTING_ID,
    videoUrl: isSafeMediaUrl(raw.videoUrl)
      ? raw.videoUrl!.trim()
      : DEFAULT_COMPANY_PROFILE_VIDEO.videoUrl,
    thumbnailUrl:
      raw.thumbnailUrl && isSafeMediaUrl(raw.thumbnailUrl)
        ? raw.thumbnailUrl.trim()
        : raw.thumbnailUrl === ''
        ? ''
        : DEFAULT_COMPANY_PROFILE_VIDEO.thumbnailUrl,
    landingTitle: raw.landingTitle?.trim() || DEFAULT_COMPANY_PROFILE_VIDEO.landingTitle,
    landingSubtitle: raw.landingSubtitle?.trim() || DEFAULT_COMPANY_PROFILE_VIDEO.landingSubtitle,
    loginTitle: raw.loginTitle?.trim() || DEFAULT_COMPANY_PROFILE_VIDEO.loginTitle,
    loginDescription: raw.loginDescription?.trim() || DEFAULT_COMPANY_PROFILE_VIDEO.loginDescription,
    durationLabel: raw.durationLabel?.trim() || DEFAULT_COMPANY_PROFILE_VIDEO.durationLabel,
    updatedByUid: raw.updatedByUid,
    updatedByName: raw.updatedByName,
    updatedAt: raw.updatedAt,
  };
}

export function useCompanyProfileVideo() {
  const [config, setConfig] = useState<CompanyProfileVideoConfig>(DEFAULT_COMPANY_PROFILE_VIDEO);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDoc(
        doc(db, 'public_settings', COMPANY_PROFILE_VIDEO_SETTING_ID)
      );
      if (snap.exists()) {
        setConfig(mergeWithDefaults(snap.data() as Partial<CompanyProfileVideoConfig>));
      } else {
        setConfig(DEFAULT_COMPANY_PROFILE_VIDEO);
      }
    } catch (err) {
      console.warn('Using default Company Profile video settings:', err);
      setConfig(DEFAULT_COMPANY_PROFILE_VIDEO);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const saveConfig = useCallback(
    async (
      next: Omit<CompanyProfileVideoConfig, 'settingId' | 'updatedAt'>,
      actorUid: string,
      actorName: string
    ) => {
      const payload = {
        settingId: COMPANY_PROFILE_VIDEO_SETTING_ID,
        videoUrl: next.videoUrl.trim().slice(0, 1024),
        thumbnailUrl: (next.thumbnailUrl || '').trim().slice(0, 1024),
        landingTitle: next.landingTitle.trim().slice(0, 200),
        landingSubtitle: next.landingSubtitle.trim().slice(0, 600),
        loginTitle: next.loginTitle.trim().slice(0, 200),
        loginDescription: next.loginDescription.trim().slice(0, 600),
        durationLabel: (next.durationLabel || '').trim().slice(0, 32),
        updatedByUid: actorUid,
        updatedByName: actorName.slice(0, 256),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'public_settings', COMPANY_PROFILE_VIDEO_SETTING_ID), payload);
      setConfig(mergeWithDefaults(payload));
    },
    []
  );

  return { config, loading, refresh, saveConfig };
}
