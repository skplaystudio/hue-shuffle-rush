import React, { useState } from 'react';
import { remoteUi, socialList, type SocialLink } from '../bridge/remoteConfig';
import { APP_VERSION, GAME_NAME, ABOUT_URL, LICENSES_URL, PRIVACY_URL, REWARDS, STUDIO_NAME, TERMS_URL } from '../config';
import type { GameSettings } from '../types';
import { CoinIcon, GiftIcon, TvAdIcon } from './Icons';

interface SettingsDialogProps {
  settings: GameSettings;
  onUpdateSetting: <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

function socialIcon(l: SocialLink): string {
  if (l.iconUrl) return l.iconUrl;
  try {
    const host = new URL(l.url).hostname.toLowerCase().replace(/^www\./, '');
    const brands: [string[], string, string][] = [
      [['youtube.com', 'youtu.be'], 'youtube', 'FF0000'],
      [['t.me', 'telegram.me'], 'telegram', '26A5E4'],
      [['instagram.com'], 'instagram', 'E4405F'],
      [['facebook.com', 'fb.com'], 'facebook', '0866FF'],
      [['discord.com', 'discord.gg'], 'discord', '5865F2'],
      [['x.com', 'twitter.com'], 'x', 'FFFFFF'],
      [['whatsapp.com', 'wa.me'], 'whatsapp', '25D366'],
    ];
    for (const [domains, slug, color] of brands) {
      if (domains.some((d) => host === d || host.endsWith('.' + d))) return `https://cdn.simpleicons.org/${slug}/${color}`;
    }
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
  } catch {
    return '';
  }
}

const SocialIcon: React.FC<{ link: SocialLink }> = ({ link }) => {
  const [failed, setFailed] = useState(false);
  const src = socialIcon(link);
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="social-btn"
      aria-label={link.title}
      title={link.title}
    >
      {src && !failed ? (
        <img src={src} alt="" className="social-img" onError={() => setFailed(true)} />
      ) : (
        <span>{(link.title || '?').slice(0, 2).toUpperCase()}</span>
      )}
    </a>
  );
};

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  settings,
  onUpdateSetting,
  onResetProgress,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Settings" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">Settings</h2>

        {!confirmReset ? (
          <>
            <div className="settings-list">
              <label className="setting-row">
                <span className="setting-label">Sound Effects</span>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={settings.sound}
                  onChange={(e) => onUpdateSetting('sound', e.target.checked)}
                />
              </label>

              <label className="setting-row">
                <span className="setting-label">Background Music</span>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={settings.music}
                  onChange={(e) => onUpdateSetting('music', e.target.checked)}
                />
              </label>

              <label className="setting-row">
                <span className="setting-label">Vibration (Haptics)</span>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={settings.haptics}
                  onChange={(e) => onUpdateSetting('haptics', e.target.checked)}
                />
              </label>

              <label className="setting-row">
                <span className="setting-label">Color-Blind Symbols</span>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={settings.colorBlind}
                  onChange={(e) => onUpdateSetting('colorBlind', e.target.checked)}
                />
              </label>
            </div>

            <div className="settings-links">
              <button
                type="button"
                className="btn-danger-outline"
                onClick={() => setConfirmReset(true)}
              >
                Reset Progress
              </button>

              {remoteUi.showPrivacy && (
              <a
                href={PRIVACY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary link-btn"
              >
                Privacy Policy
              </a>
              )}

              {remoteUi.showTerms && (
              <a
                href={TERMS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary link-btn"
              >
                Terms &amp; Conditions
              </a>
              )}
              {remoteUi.showAbout && (
                <a href={ABOUT_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary link-btn">
                  About Us
                </a>
              )}
              {remoteUi.showLicenses && (
                <a href={LICENSES_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary link-btn">
                  Licenses
                </a>
              )}
              {remoteUi.showContact && remoteUi.supportEmail && (
                <a href={`mailto:${remoteUi.supportEmail}`} className="btn-secondary link-btn">
                  Contact Us
                </a>
              )}
            </div>

            {remoteUi.showSocialLinks && socialList.length > 0 && (
              <div className="social-row" aria-label="Follow us">
                {socialList.map((l) => (
                  <SocialIcon key={l.url} link={l} />
                ))}
              </div>
            )}

            <div className="settings-version">{GAME_NAME} · Version {APP_VERSION}<br />by {STUDIO_NAME}</div>

            <button type="button" className="btn-primary modal-full-btn" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <div className="confirm-box">
            <p className="modal-sub">
              Reset all levels, stars, coins, and unlocked skins back to default?
            </p>
            <div className="modal-btn-row">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                  onClose();
                }}
              >
                Yes, Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface DailyRewardDialogProps {
  available: boolean;
  adsEnabled: boolean;
  onClaimNormal: () => void;
  onClaimTripleAd: () => void;
  onClose: () => void;
}

export const DailyRewardDialog: React.FC<DailyRewardDialogProps> = ({
  available,
  adsEnabled,
  onClaimNormal,
  onClaimTripleAd,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Daily Reward" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-hero-icon">
          <GiftIcon size={40} />
        </div>
        <h2 className="modal-title">Daily Reward</h2>
        {available ? (
          <>
            <p className="modal-sub">
              Welcome back! Claim your daily coin gift.
            </p>
            <div className="reward-amount-box">
              <CoinIcon size={28} />
              <span className="tabular-nums">+{REWARDS.dailyRewardCoins}</span>
            </div>
            <div className="modal-stack">
              {adsEnabled && (
                <button type="button" className="btn-primary modal-full-btn" onClick={onClaimTripleAd}>
                  <TvAdIcon size={18} />
                  <span>
                    x{REWARDS.dailyRewardAdMultiplier} Coins (+
                    {REWARDS.dailyRewardCoins * REWARDS.dailyRewardAdMultiplier})
                  </span>
                </button>
              )}
              <button
                type="button"
                className={adsEnabled ? 'btn-secondary modal-full-btn' : 'btn-primary modal-full-btn'}
                onClick={onClaimNormal}
              >
                <span>Claim +{REWARDS.dailyRewardCoins} Coins</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="modal-sub">
              You already claimed today&apos;s gift. Come back tomorrow for more coins!
            </p>
            <button type="button" className="btn-primary modal-full-btn" onClick={onClose}>
              OK
            </button>
          </>
        )}
      </div>
    </div>
  );
};

interface ExitDialogProps {
  onConfirmExit: () => void;
  onCancel: () => void;
}

export const ExitDialog: React.FC<ExitDialogProps> = ({ onConfirmExit, onCancel }) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Exit game" onClick={onCancel}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">Exit game?</h2>
        <p className="modal-sub">Your progress is automatically saved.</p>
        <div className="modal-btn-row">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Stay
          </button>
          <button type="button" className="btn-primary" onClick={onConfirmExit}>
            Yes, Exit
          </button>
        </div>
      </div>
    </div>
  );
};
