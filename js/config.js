/* MarketPulse Pro - deployment settings (2.9.0). Public values only: an OAuth *web* client ID is not a secret.
 * GOOGLE_CLIENT_ID: OAuth 2.0 web client from the owning Google Cloud project.
 * GitHub Pages origins: https://brassberrynine.github.io, https://brassberrythree-cpu.github.io, (3.01) https://brassberryeight.github.io and (4.02) https://hellorajiv1008.github.io.
 * Each origin must be listed under Authorized JavaScript origins of this client in Google Cloud Console, or sign-in fails there.
 * Leave it '' to run local-only (the app then shows "Google sign-in not set up yet").
 * While the consent screen is in Testing, only Gmail addresses added as test users can sign in.
 * 7.10: Firebase Hosting serves the app too: add https://marketpulse-pro-acc36.web.app and https://marketpulse-pro-acc36.firebaseapp.com
 * to the Authorized JavaScript origins (owner steps in docs/SETUP.md). */
((root => {
  'use strict';
  const MARKETPULSE_CONFIG = {
    GOOGLE_CLIENT_ID: '251686329970-ike0ldsa01ad29cnau1lpo8knkd4usab.apps.googleusercontent.com',
    DRIVE_FILE: 'dugar-portfolio.enc',
    PROFILE_FILE: 'dugar-portfolio-profile.json',
    // 7.11: Firebase project marketpulse-pro-acc36 (owner brassberry@gmail.com, Spark plan; the Google client above is safelisted in its Google provider).
    // 7.05: Firebase web config (public values; access is limited by Firestore rules to each user's own folder)
    FIREBASE: {
      apiKey: 'AIzaSyBbLettTOmVe-vW8l-b6dQktEJgPkIn5BE',
      authDomain: 'marketpulse-pro-acc36.firebaseapp.com',
      projectId: 'marketpulse-pro-acc36',
      appId: '1:111135553618:web:f7947265768d68515e078b',
      // 7.10: phone alerts (Firebase Cloud Messaging web push). messagingSenderId is the project number (public).
      // vapidKey: Firebase console › Project settings › Cloud Messaging › Web Push certificates › Generate key pair, then
      // paste the PUBLIC key here. While it is '' Settings › Phone alerts says "Notifications not set up yet".
      messagingSenderId: '111135553618',
      vapidKey: 'BNptCVfDIEpdiMUPPMgts4Yz26qB7_4g2OiOqHrS7h8ILv-npe3667RWdnFRTxXSIxi2ZnJ-dN7jgFaUtfjJ_Kk'
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = MARKETPULSE_CONFIG;
  else root.MARKETPULSE_CONFIG = MARKETPULSE_CONFIG;
}))(typeof window !== 'undefined' ? window : this);
