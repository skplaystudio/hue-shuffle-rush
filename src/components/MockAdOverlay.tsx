import React, { useEffect, useState } from 'react';
import {
  resolveMockInterstitial,
  resolveMockRewarded,
  subscribeMockAds,
  type MockAdState,
} from '../bridge/gameBridge';

export const MockAdOverlay: React.FC = () => {
  const [adState, setAdState] = useState<MockAdState>({
    bannerVisible: false,
    interstitialOpen: false,
    rewardedOpen: false,
  });
  const [interstitialCountdown, setInterstitialCountdown] = useState(2);
  const [rewardedCountdown, setRewardedCountdown] = useState(3);

  useEffect(() => {
    return subscribeMockAds(setAdState);
  }, []);

  useEffect(() => {
    if (!adState.interstitialOpen) return;
    setInterstitialCountdown(2);
    const timer = window.setInterval(() => {
      setInterstitialCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adState.interstitialOpen]);

  useEffect(() => {
    if (!adState.rewardedOpen) return;
    setRewardedCountdown(3);
    const timer = window.setInterval(() => {
      setRewardedCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          resolveMockRewarded(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adState.rewardedOpen]);

  return (
    <>
      {adState.bannerVisible && (
        <div className="mock-banner-ad" role="region" aria-label="Test Banner Ad">
          <span>Test Banner Ad</span>
        </div>
      )}

      {adState.interstitialOpen && (
        <div className="mock-ad-fullscreen" role="dialog" aria-modal="true" aria-label="Test Interstitial Ad">
          <div className="mock-ad-card">
            <div className="mock-ad-label">PREVIEW AD</div>
            <h2 className="mock-ad-title">Test Interstitial Ad</h2>
            <p className="mock-ad-sub">
              Simulated full-screen ad between levels.
            </p>
            <button
              type="button"
              className="btn-primary"
              disabled={interstitialCountdown > 0}
              onClick={resolveMockInterstitial}
              style={{ opacity: interstitialCountdown > 0 ? 0.55 : 1, width: '100%' }}
            >
              {interstitialCountdown > 0
                ? `Close in ${interstitialCountdown}s`
                : 'Close Ad'}
            </button>
          </div>
        </div>
      )}

      {adState.rewardedOpen && (
        <div className="mock-ad-fullscreen" role="dialog" aria-modal="true" aria-label="Test Rewarded Ad">
          <div className="mock-ad-card">
            <div className="mock-ad-label">REWARDED PREVIEW</div>
            <h2 className="mock-ad-title">Test Rewarded Ad</h2>
            <p className="mock-ad-sub">
              Reward unlocks in {rewardedCountdown}s...
            </p>
            <div className="mock-ad-progress-track">
              <div
                className="mock-ad-progress-fill"
                style={{ width: `${((3 - rewardedCountdown) / 3) * 100}%` }}
              />
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => resolveMockRewarded(false)}
              style={{ width: '100%' }}
            >
              Close Early (No Reward)
            </button>
          </div>
        </div>
      )}
    </>
  );
};
