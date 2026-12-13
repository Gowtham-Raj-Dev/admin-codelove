// Public config (none of these are secrets; access is enforced by Google sign-in + database rules).
window.ADMIN_CONFIG = {
  // Only this Google account may read CodeLove Analytics (also enforced in firestore.rules).
  ownerEmail: 'gowthamraje1221@gmail.com',

  // First day t.js was live on the sites. Days before this are "no data", not zero visitors.
  trackingSince: '2026-11-13',

  // CodeLove Analytics (own tracker) — Firebase project "codelove-analytics", Cloud Firestore.
  firebase: {
    apiKey: 'AIzaSyDxvgBOnJBPpUNgoYk_8Dpk85ahxMrqv5I',
    authDomain: 'codelove-analytics.firebaseapp.com',
    projectId: 'codelove-analytics',
    appId: '1:698568650935:web:aa0e80d4e9a60d96765d32',
  },

  // Google Analytics 4 + Search Console — OAuth 2.0 Web client ID (Google Cloud Console -> Credentials).
  // Its Cloud project needs the GA Data/Admin APIs and the "Google Search Console API" enabled.
  clientId: '781001965138-9crgq57sfveht5kdt5frcieu4ear77l9.apps.googleusercontent.com',
  // Hostnames ending with any of these count as "my sites" in the GA view.
  siteSuffixes: ['codelove.in'],
  // GA properties that are not mine (client/office work on the same Google login): hidden everywhere in the GA view.
  // Matched against the property name and the account name, case ignored. A plain word matches anywhere in the name.
  gaHidden: ['zrubix', 'salemgopi-c3504', 'vesta-tiles', 'nextrubix-zems'],

  // Every site with the tracker. CodeLove Analytics shows a card for each one, even with 0 visitors.
  // Any other *.codelove.in host that sends data shows up too.
  sites: [
    'codelove.in',
    'models.codelove.in',
    'games.codelove.in',
    'downloader.codelove.in',
    'linkinbio.codelove.in',
    'videotogif.codelove.in',
    'videotoimages.codelove.in',
    'utubeflow.codelove.in',
    'javaplay.codelove.in',
    'videocut.codelove.in',
    'videomaker.codelove.in',
    'apps.codelove.in',
    'gowtham.codelove.in',
    'webly.codelove.in',
    'satisfying-video-maker.codelove.in',
    'voltarc.codelove.in',
    'toolkit.codelove.in',
    'minisites.codelove.in',
    'noiseremover.codelove.in',
    'audiototext.codelove.in',
    'audiotranslator.codelove.in',
    'icons.codelove.in',
    'hdri.codelove.in',
    'pbr-textures.codelove.in',
  ],

  // Sites that run without AdSense on purpose. The AdSense "Sites & approval" table shows "Off" (grey) for them
  // instead of a red "Missing", and the reason as a tooltip.
  adsenseOff: {
    'downloader.codelove.in': 'AdSense is off on purpose: a downloader breaks the AdSense copyright policy and could put the whole account at risk.',
  },

  // Site health notes, for checks the page HTML can't show. ['ok', why] = installed but loaded by JavaScript
  // (green), ['skip', why] = not needed on this site (grey "Not needed"). A tag found in the HTML always wins.
  // Checked against each repo on 2026-11-20; update if a site changes how it loads a tag.
  healthNotes: {
    'games.codelove.in': { ga: ['ok', 'via Firebase Analytics (G-65L0LB1CJT + games property G-MEHYR05XXV), added by JavaScript'] },
    'models.codelove.in': { ga: ['ok', 'via Firebase Analytics (G-65L0LB1CJT), added by JavaScript'] },
    'linkinbio.codelove.in': { ga: ['ok', 'via Firebase Analytics (measurement ID from the deploy secret), added by JavaScript'] },
    'videomaker.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) & Firebase Analytics (G-E7XZ96YCVC)'] },
    'apps.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-LKJS3JNLFH'] },
    'gowtham.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-CWT7GZQVP4'] },
    'webly.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-1KTKJD108G'] },
    'satisfying-video-maker.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-W5T5Z7CK5S'] },
    'voltarc.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-BH4LSNBSZC'] },
    'toolkit.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-DDM0V8K3K2'] },
    'noiseremover.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-XT2WW1PRZE'] },
    'audiototext.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-PTPQC1WRLG'] },
    'audiotranslator.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-SYY2JPSHHB'] },
  },

  // Users → Emails → Send: mail goes from this Zoho address through the codeloveSendMail Cloud Function
  // (youtube-for-me/functions/src/codelove/mail.ts, project fir-4b5dc). Empty mailApi hides the Send buttons.
  mailFrom: 'gowtham@codelove.in',
  mailApi: 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveSendMail',
  // Auto welcome mail on a new sign-up (codeloveWelcome, youtube-for-me/functions/src/codelove/welcome.ts; t.js calls it).
  welcomeApi: 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveWelcome',
  // Tools: pages a browser can't read (CORS) and other websites' link status go through this proxy
  // (codeloveFetch, youtube-for-me/functions/src/codelove/fetch.ts), signed in as the owner.
  fetchProxy: 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveFetch',
  // Adsterra stats proxy (youtube-for-me/functions/src/codelove/adsterra.ts): Adsterra's API has no CORS.
  adsterraProxy: 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveAdsterra',

  // {link} in a mail for a source that is not a *.codelove.in host (hosts link to themselves).
  sourceLinks: {
    'Admin / Webly': 'https://webly.codelove.in',
  },

  // Firebase projects whose signed-in accounts show on Users → Emails
  // (scripts/export-firebase-users.mjs → "Import users file"). A host gets the site's icon and name.
  // Only these projects are imported and shown; any other project's imported list is deleted on the Emails page.
  authProjects: {
    'link-in-bio-e5fa5': 'linkinbio.codelove.in',
    'minisites-98ba5': 'minisites.codelove.in',
    'for-all-cd03b': 'utubeflow.codelove.in',
    'd-models-bfb95': 'models.codelove.in',
    'video-maker-e4002': 'videomaker.codelove.in',
    'codelove-analytics': 'Admin / Webly',
  },
  // Sites where people can make an account (sign in with email or Google). Only these show under
  // "Auto welcome mail": 3D Models and Video Maker have no login, so a welcome mail can never go out there.
  loginSites: ['linkinbio.codelove.in', 'minisites.codelove.in', 'utubeflow.codelove.in', 'webly.codelove.in'],
  // Public Firebase Web configs for login sites (used by Network → Login Sites to inspect user pages & edit themes/floater).
  loginApps: {
    'linkinbio.codelove.in': {
      apiKey: 'AIzaSyD5RaJlbbV_NRXo10hvPxmBO3g_cF0ETAk',
      authDomain: 'link-in-bio-e5fa5.firebaseapp.com',
      projectId: 'link-in-bio-e5fa5',
      appId: '1:842856135773:web:0034b40ff109a8517ba1b4',
    },
    'minisites.codelove.in': {
      apiKey: 'AIzaSyAmuyRkhchtbylwG_atCoEhPzAr_0Xlhcs',
      authDomain: 'minisites-98ba5.firebaseapp.com',
      projectId: 'minisites-98ba5',
      appId: '1:172354278939:web:e651c0ce78ae30d461cabe',
    },
    'utubeflow.codelove.in': {
      apiKey: 'AIzaSyD3z-PwK6qjGft7EHRfsKRENGIfBii1iCg',
      authDomain: 'for-all-cd03b.firebaseapp.com',
      projectId: 'for-all-cd03b',
      appId: '1:1097448063845:web:0f9797d7719777f2b4178c',
    },
  },
  // Sites left out of Users → Emails (people seen there by the tracker are not shown either).
  emailsHidden: ['downloader.codelove.in'],

  // Friendly names shown in the site picker (falls back to the subdomain).
  siteNames: {
    'codelove.in': 'CodeLove',
    'models.codelove.in': '3D Models',
    'games.codelove.in': '3D Games',
    'downloader.codelove.in': 'Insta Downloader',
    'linkinbio.codelove.in': 'Link in Bio',
    'videotogif.codelove.in': 'Video to GIF',
    'videotoimages.codelove.in': 'Video to Images',
    'utubeflow.codelove.in': 'UTubeFlow',
    'javaplay.codelove.in': 'JavaPlay',
    'videocut.codelove.in': 'Video Cut',
    'videomaker.codelove.in': 'Video Maker',
    'apps.codelove.in': 'Apps',
    'gowtham.codelove.in': 'Portfolio',
    'webly.codelove.in': 'Webly',
    'satisfying-video-maker.codelove.in': 'Satisfying Video Maker',
    'voltarc.codelove.in': 'VOLTARC (Cloud Arcade)',
    'toolkit.codelove.in': 'Toolkit – Free Online Tools',
    'iloveconvert.codelove.in': 'Toolkit – Free Online Tools', // old host: community posts keep this key
    'minisites.codelove.in': 'Minisites',
    'noiseremover.codelove.in': 'Noise Remover',
    'audiototext.codelove.in': 'Audio to Text',
    'audiotranslator.codelove.in': 'Audio Translator',
    'icons.codelove.in': 'VectorIcons (SVG & UI)',
    'hdri.codelove.in': 'HDRI Studio (3D Skies)',
    'pbr-textures.codelove.in': 'PBR Textures (3D Materials)',
  },

  // Reports → "Copy for AI": where each site's source code lives (folder under repoRoot).
  repoRoot: 'D:\\Gowtham\\My-Live-Websites',
  repoFolders: {
    'codelove.in': 'codelove-parent-domain',
    'models.codelove.in': 'three-d-models',
    'games.codelove.in': 'games.codelove.in',
    'downloader.codelove.in': 'downloader',
    'linkinbio.codelove.in': 'link-in-bio',
    'videotogif.codelove.in': 'video-to-gif',
    'videotoimages.codelove.in': 'video-to-images',
    'utubeflow.codelove.in': 'youtube-for-all',
    'javaplay.codelove.in': 'java-game-emu',
    'videocut.codelove.in': 'video-cut',
    'videomaker.codelove.in': 'video-maker',
    'apps.codelove.in': 'apps-codelove',
    'gowtham.codelove.in': 'gowtham-portfolio',
    'webly.codelove.in': 'webly-codelove',
    'satisfying-video-maker.codelove.in': 'satisfying-video-maker',
    'voltarc.codelove.in': 'voltarc-codelove',
    'toolkit.codelove.in': 'i-love-convert',
    'minisites.codelove.in': 'minisites-codelove',
    'noiseremover.codelove.in': 'noise-remover',
    'audiototext.codelove.in': 'audiototext-codelove',
    'audiotranslator.codelove.in': 'audiotranslator-codelove',
    'icons.codelove.in': 'icons-codelove',
    'hdri.codelove.in': 'hdri-codelove',
    'pbr-textures.codelove.in': 'pbr-textures',
  },

  // Google Search → "Not showing": searches each site should show up for. Edit freely.
  // A target counts as showing when a Google search containing it (any case) got an impression
  // for that site in Search Console. Seeded from each site's own SEO keywords (layout/seo files).
  searchKeywords: {
    'codelove.in': ['codelove', 'code love', 'code with love', 'codelove tools', 'free online tools', 'free video tools', 'web development tutorials', 'gowtham codelove'],
    'models.codelove.in': ['free 3d models', 'free 3d models download', 'free glb models', 'free gltf models', 'free 3d characters', 'rigged 3d characters', 'sketchfab alternative', 'three.js models', 'free car 3d models', 'codelove 3d models'],
    'games.codelove.in': ['free 3d games', 'free 3d games online', '3d games free no download', 'free online games no download', 'browser games', 'three.js games', 'codelove games'],
    'downloader.codelove.in': ['insta downloader', 'instagram downloader', 'instagram reels downloader', 'download instagram video', 'reels downloader', 'pinterest downloader', 'pinterest video downloader', 'multi url video downloader', 'codelove downloader'],
    'linkinbio.codelove.in': ['link in bio', 'free link in bio', 'link in bio for instagram', 'bio link maker', 'linktree alternative', 'free linktree alternative', 'whatsapp link in bio', 'codelove link in bio'],
    'videotogif.codelove.in': ['video to gif', 'video to gif converter free', 'mp4 to gif', 'gif maker free', 'compress gif online free', 'video compressor online', 'compress video for whatsapp', 'gif to mp4'],
    'videotoimages.codelove.in': ['video to frames', 'video to frame converter', 'extract frames from video', 'video frame extractor', 'video compressor online free', 'reduce video size online', 'compress mp4', 'compress video for whatsapp'],
    'utubeflow.codelove.in': ['free youtube automation', 'youtube automation free', 'free youtube automation tool', 'youtube scheduler free', 'schedule youtube videos free', 'youtube shorts scheduler', 'bulk upload youtube videos', 'youtube auto upload', 'utubeflow'],
    'javaplay.codelove.in': ['j2me emulator', 'java games online', 'play java games online', 'free java games', 'java game emulator', 'jar game player', 'old nokia games', 'javaplay'],
    'videocut.codelove.in': ['video cut', 'video shorts cutter', 'free video cutter', 'youtube shorts cutter', 'split video into parts', 'cut video into 30 second clips', 'video splitter online free', 'landscape to shorts converter', 'cut long video into shorts'],
    'videomaker.codelove.in': ['free video maker', 'ai video maker', 'free ai video maker', 'text to video ai free', 'cartoon video maker', 'talking cartoon maker', 'youtube shorts maker', 'tamil cartoon video maker', 'codelove video maker'],
    'apps.codelove.in': ['codelove apps', 'free android games', 'video cutter app', 'video to gif app', 'instagram downloader app', 'java game emulator apk'],
    'gowtham.codelove.in': ['gowtham', 'gowthamraj', 'gowtham codelove', 'creative web developer', '3d portfolio', 'three.js portfolio'],
    'webly.codelove.in': ['webly', 'website analytics', 'seo audit', 'website problem fixer', 'google analytics viewer', 'google search console dashboard', 'site health checker'],
    'satisfying-video-maker.codelove.in': ['satisfying video maker', 'asmr video generator', 'bouncing ball simulation', 'marble race generator', 'ring escape simulator', 'hydraulic press simulation', 'kinetic sand simulator', 'physics simulation games', 'codelove satisfying maker'],
    'voltarc.codelove.in': ['voltarc', 'free browser games', 'instant play games online', 'free html5 games', '3d webgl browser games', 'play online games no download', 'mobile browser games', 'codelove arcade'],
    'toolkit.codelove.in': ['codelove toolkit', 'toolkit codelove', 'free online converter', 'image converter free', 'pdf tools online', 'json formatter', 'base64 encoder', 'qr code generator', 'codelove tools'],
    'noiseremover.codelove.in': ['noise remover', 'remove background noise from audio', 'ai noise remover', 'free noise remover online', 'voice enhancer', 'remove noise from video', 'audio cutter', 'audio joiner', 'mp3 cutter', 'codelove noise remover'],
    'audiototext.codelove.in': ['audio to text', 'tamil audio to text', 'video to text', 'tanglish audio to text', 'speech to text online free', 'mp3 to text', 'srt subtitle generator', 'extract audio from video', 'whatsapp voice note to text', 'codelove audio to text'],
    'audiotranslator.codelove.in': ['audio translator', 'tamil audio to english', 'translate tamil video to english', 'english subtitles for tamil video', 'tamil to english voice', 'hindi audio to english', 'translate voice note to english', 'ai dubbing free', 'codelove audio translator'],
    'icons.codelove.in': ['free svg icons', 'svg icons download', 'react svg icons', 'css loading spinners', 'tailwind ui components', 'duotone icons', 'isometric 3d icons', 'svg optimizer online', 'vectoricons codelove'],
    'hdri.codelove.in': ['free hdri', 'free cc0 hdri', 'hdri skies download', 'blender hdri free', 'three.js environment map', 'studio lighting hdri', '32 bit hdr download', 'cubemap generator', 'hdri studio codelove'],
    'pbr-textures.codelove.in': ['free pbr textures', 'cc0 3d textures', 'seamless textures', 'image to normal map', 'blender textures free', 'unity materials free', '3d model texturer', 'glb texturer online', 'pbr textures codelove'],
  },

  // Google Search → "Index status": pages are read from each site's sitemap.xml + pages Google showed in
  // search. Add paths here for pages that are in neither (e.g. 'linkinbio.codelove.in': ['/new-page']).
  indexPages: {},

  // IndexNow key (key file /<key>.txt is at every site's root). Used by "Ping IndexNow" (Bing, Yandex…; not Google).
  indexNowKey: '2c7c5ee4ac3ac04bee95a85d3a1eb7e2',

  // AdMaven (#/admaven, admaven.js). The API key is NOT here (this repo is public): it is pasted on the AdMaven →
  // Setup page and kept only in that browser's localStorage. zones = the lzcod id in each site's AdMaven script.
  // floors = minimum CPM (USD) per country that AdMaven agreed to on 8 Dec 2026.
  admaven: {
    account: '907803',
    since: '2026-12-08',
    dash: 'https://publishers.ad-maven.com/statistics',
    zones: [
      { host: 'downloader.codelove.in', id: '1738974', format: 'Pop' },
      { host: 'downloader.codelove.in', id: '1738975', format: 'In-page push' },
      { host: 'downloader.codelove.in', id: '1739101', format: 'Interstitial' },
      { host: 'downloader.codelove.in', id: '1739102', format: 'LightBox' },      { host: 'models.codelove.in', id: '1738976', format: 'Pop' },
    ],
    floors: { US: 2, IN: 0.5, BR: 0.5, HK: 1, SG: 1 },
    // Day the AdMaven ads went live on each site (IST). "Before vs after ads" compares traffic around it.
    started: { 'models.codelove.in': '2026-12-08', 'downloader.codelove.in': '2026-12-08' },
  },

  // Adsterra (Ads → Adsterra, adsterra.js). The API token is NOT here either: paste it on Ads → Setup (this browser only).
  // domains = Adsterra website ids; units = ad unit (placement) id → name, from Websites → GET CODE.
  adsterra: {
    account: 'gowthamcodelove',
    since: '2026-12-08',
    dash: 'https://beta.publishers.adsterra.com/',
    domains: [
      { host: 'videomaker.codelove.in', id: '6262404' },
    ],
    units: { '32729453': 'Native banner', '32729454': 'Banner 300×250', '32729455': 'Banner 728×90', '32729456': 'Banner 320×50' },
    // Day the Adsterra ads went live on each site (IST): add it when that site's ad code is pushed.
    started: {},
  },
};
