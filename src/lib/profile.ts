import type { Profile } from './types';

/**
 * Profile after its text fields were saved. The saved row holds the stored file paths of the
 * avatar and banner, not links a picture can load, so the links already on screen are kept.
 */
export function mergeSavedProfile(shown: Profile, saved: Profile): Profile {
  return { ...shown, ...saved, avatar_url: shown.avatar_url, banner_url: shown.banner_url };
}
