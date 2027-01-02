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
    '3ddesigns.codelove.in',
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
    '3ddesigns.codelove.in': { ga: ['ok', 'via Google Tag (gtag.js) G-22D3C48C1P'] },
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

  // YouTube page: live numbers of the channels (codeloveYouTube, youtube-for-me/functions/src/codelove/youtube.ts;
  // the list of channels is in that file), and the app where a channel is connected.
  youtubeApi: 'https://asia-south1-fir-4b5dc.cloudfunctions.net/codeloveYouTube',
  youtubeApp: 'https://myyoutube.codelove.in/youtube',
  // names to show when a channel can't be loaded
  youtubeNames: {
    'UCO8HhGsyQqAjG1KEHzJA4iA': 'CodeLove',
    'UCtlDeUnpHcZ6aZ2pxfXKqAQ': 'Ulagam Ippo',
    'UCaT75hXNwrj_v7qwbZezg2w': 'Decrypted Things',
    'UC33c06OlIA1U-vrY04hN3WQ': 'Eppadi Nu Paarkalam',
    'UC_cRjxI0DDXmxxXp44Zz6Dg': '3D Kathaigal',
  },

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
    '3ddesigns.codelove.in': '3D Designs (Animated)',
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
    '3ddesigns.codelove.in': 'three-d-designs',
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
    'voltarc.codelove.in': 'playgama.codelove',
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
    'codelove.in': ['codelove', 'code love', 'code with love', 'what is a glb file', 'codelove tools', 'free online tools', 'free video tools', 'gowtham codelove'],
    'models.codelove.in': ['glb file download', '.glb 3d models', 'free glb models', 'download glb file free', 'free animated glb models', 'glb character download', 'free 3d models', 'free gltf models', 'rigged 3d characters', 'three.js models', 'free car 3d models', 'codelove 3d models', 'free glb viewer', '3d scene builder'],
    '3ddesigns.codelove.in': ['free animated 3d models', 'animated glb download', 'new year 2027 3d model', '2027 3d balloon', 'firework 3d model', 'diwali cracker 3d model', '3d number models', 'indian temple 3d model', 'train 3d model free', 'animated animal 3d models', '3d model for powerpoint', 'codelove 3d designs'],
    'games.codelove.in': ['free 3d games', 'free 3d games online', '3d games free no download', 'free online games no download', 'browser games', 'three.js games', 'codelove games'],
    'downloader.codelove.in': ['insta downloader', 'instagram downloader', 'instagram reels downloader', 'download instagram video', 'reels downloader', 'pinterest downloader', 'pinterest video downloader', 'multi url video downloader', 'codelove downloader'],
    'linkinbio.codelove.in': ['link in bio india', 'link in bio free', 'free link in bio for instagram', 'link in bio', 'bio link maker', 'free linktree alternative', 'whatsapp link in bio', 'codelove link in bio'],
    'videotogif.codelove.in': ['video to gif', 'video to gif converter free', 'mp4 to gif', 'gif maker free', 'compress gif online free', 'gif to mp4'],
    'videotoimages.codelove.in': ['video compressor', 'compress video', 'reduce video size online', 'video size compressor', 'online video compressor', 'video to frames', 'extract frames from video', 'image compression', 'image compressor'],
    'utubeflow.codelove.in': ['free youtube automation', 'youtube automation free', 'free youtube automation tool', 'youtube scheduler free', 'schedule youtube videos free', 'youtube shorts scheduler', 'bulk upload youtube videos', 'utubeflow'],
    'javaplay.codelove.in': ['javaplay', 'java play', 'java games online', 'j2me emulator', 'play java games online', 'keypad phone games', 'java game emulator', 'old nokia games'],
    'videocut.codelove.in': ['videocut', 'video cut', 'cut video editor online', 'video shorts cutter', 'free video cutter', 'youtube shorts cutter', 'split video into parts', 'landscape to shorts converter'],
    'videomaker.codelove.in': ['free video maker', 'ai video maker', 'free ai video maker', 'text to video ai free', 'cartoon video maker', 'talking cartoon maker', 'youtube shorts maker', 'tamil cartoon video maker'],
    'apps.codelove.in': ['download instagram downloader apk', 'insta downloader apk', 'insta downloader app apk', 'instagram post download apk', 'kingdom clash game', 'order up game', 'codelove apps', 'free android games'],
    'gowtham.codelove.in': ['gowtham', 'gowthamraj', 'gowtham codelove', 'creative web developer', '3d portfolio', 'three.js portfolio'],
    'webly.codelove.in': ['url rank tracker', 'page checker', 'google rank tracker free', 'site audit online', 'free google rank checker', 'webly', 'website analytics'],
    'satisfying-video-maker.codelove.in': ['satisfying video maker', 'asmr video generator', 'bouncing ball simulation', 'marble race generator', 'ring escape simulator', 'hydraulic press simulation', 'kinetic sand simulator', 'codelove satisfying maker'],
    'voltarc.codelove.in': ['voltarc', 'runic games', 'hookabooio', 'squish jar', 'ragdoll playground unblocked', 'mechanic simulator car repair', 'free browser games', 'play online games no download'],
    'toolkit.codelove.in': ['word to pdf', 'convert word to pdf online', 'excel to pdf', 'pdf unlock', 'pdf protect', 'image resizer', 'jpg to png', 'sql formatter', 'merge pdf', 'compress pdf', 'codelove toolkit'],
    'minisites.codelove.in': ['minisites', 'free small website builder', 'instant landing page builder', 'one page website maker free', 'codelove minisites'],
    'noiseremover.codelove.in': ['noise remover', 'remove background noise from audio', 'ai noise remover', 'free noise remover online', 'voice enhancer', 'remove noise from video', 'mp3 cutter'],
    'audiototext.codelove.in': ['audio to text', 'tamil audio to text', 'video to text', 'tanglish audio to text', 'speech to text online free', 'mp3 to text', 'srt subtitle generator', 'whatsapp voice note to text'],
    'audiotranslator.codelove.in': ['tamil audio to english', 'malayalam audio to english', 'kannada to english voice translation', 'audio translator', 'translate tamil video to english', 'english subtitles for tamil video', 'ai dubbing free'],
    'icons.codelove.in': ['free svg icons', 'svg icons download', 'react svg icons', 'css loading spinners', 'tailwind ui components', 'duotone icons', 'isometric 3d icons', 'svg optimizer online'],
    'hdri.codelove.in': ['free hdri', 'free cc0 hdri', 'hdri skies download', 'blender hdri free', 'three.js environment map', 'studio lighting hdri', '32 bit hdr download', 'cubemap generator'],
    'pbr-textures.codelove.in': ['free pbr textures', 'cc0 3d textures', 'seamless textures', 'image to normal map', 'blender textures free', 'unity materials free', '3d model texturer', 'glb texturer online'],
  },

  // Independent per-site SEO & Growth configuration for all 24 websites (nothing shared silently).
  // priority: 1 (highest = models.codelove.in) .. 4; targetCtr: minimum healthy CTR for pos <= 10;
  // subfolderHub: route future utility pages under codelove.in/tools/... instead of new subdomains.
  seoSites: {
    'models.codelove.in': { priority: 1, category: '3D Assets', targetCtr: 0.08, role: 'primary-growth', notes: 'Highest priority: GLB/GLTF models, viewer, scene builder, category SEO, mobile lazy 3D.' },
    '3ddesigns.codelove.in': { priority: 2, category: '3D Assets', targetCtr: 0.06, role: 'index-discovery', notes: 'New on 2026-12-27: 621 animated GLB models. Submit the sitemap; New Year 2027, firework and number pages first; link from models.codelove.in.' },
    'codelove.in': { priority: 1, category: 'Hub', targetCtr: 0.08, role: 'authority-hub', subfolderRule: '/tools/', notes: 'Parent hub + /tools/... future utilities + /learn/ guides.' },
    'apps.codelove.in': { priority: 2, category: 'Apps', targetCtr: 0.06, role: 'ctr-quick-win', notes: 'Push /apps/insta-downloader/ (Pos 11.93, 1.3% CTR) into Top 5.' },
    'games.codelove.in': { priority: 2, category: 'Games', targetCtr: 0.08, role: 'ctr-quick-win', notes: 'Pos 4.43 with 4.85% CTR — add play-instant CTA in titles.' },
    'voltarc.codelove.in': { priority: 2, category: 'Games', targetCtr: 0.07, role: 'scale-catalog', notes: 'High impressions on individual game pages (hookabooio, runic-curse, squish-jar) with 0% CTR.' },
    'toolkit.codelove.in': { priority: 2, category: 'Tools', targetCtr: 0.04, role: 'migration-recovery', notes: 'Recover 2,541 impr stranded on iloveconvert.codelove.in; pivot PDF tools to long-tail.' },
    'videotoimages.codelove.in': { priority: 2, category: 'Video', targetCtr: 0.04, role: 'long-tail-pivot', notes: '/video-compressor has 851 impr at Pos 72.3; target Discord/WhatsApp/no-quality-loss intent.' },
    'webly.codelove.in': { priority: 2, category: 'SEO Tools', targetCtr: 0.04, role: 'long-tail-pivot', notes: '1,327 impr at Pos 70.3; pivot rank tracker & audit tools to specific niches.' },
    'javaplay.codelove.in': { priority: 3, category: 'Games', targetCtr: 0.08, role: 'technical-fix', notes: 'Strong 9.8% CTR; needs sitemap.xml, robots.txt, JSON-LD, and static t.js.' },
    'videomaker.codelove.in': { priority: 3, category: 'Video', targetCtr: 0.08, role: 'content-expansion', notes: '17.5% CTR on low volume; expand AI cartoon/Shorts landing pages.' },
    'audiotranslator.codelove.in': { priority: 3, category: 'Audio AI', targetCtr: 0.05, role: 'ctr-quick-win', notes: '125 impr across Tamil/Malayalam pages with 0 clicks; tighten titles & FAQ schema.' },
    'linkinbio.codelove.in': { priority: 3, category: 'Creators', targetCtr: 0.04, role: 'long-tail-pivot', notes: '149 impr at Pos 59.3; focus on Indian creators / WhatsApp bio link.' },
    'videocut.codelove.in': { priority: 3, category: 'Video', targetCtr: 0.05, role: 'ctr-quick-win', notes: '104 impr at Pos 24.5; optimize Shorts cutter / landscape-to-vertical copy.' },
    'satisfying-video-maker.codelove.in': { priority: 3, category: 'Video', targetCtr: 0.08, role: 'internal-linking', notes: '30.8% CTR; feed internal links from hub and video sites.' },
    'utubeflow.codelove.in': { priority: 3, category: 'Creators', targetCtr: 0.07, role: 'content-expansion', notes: 'Pos 2.76 on brand/core; add feature landing pages.' },
    'videotogif.codelove.in': { priority: 3, category: 'Video', targetCtr: 0.06, role: 'technical-fix', notes: 'Add static sitemap.xml & boost CTR for pos 2.2 impressions.' },
    'downloader.codelove.in': { priority: 4, category: 'Media', targetCtr: 0.05, role: 'technical-fix', notes: 'No AdSense on purpose; add robots.txt & optimize /instagram/ and /pinterest/.' },
    'noiseremover.codelove.in': { priority: 4, category: 'Audio AI', targetCtr: 0.04, role: 'long-tail-pivot', notes: 'Pos 60.8; add robots.txt and long-tail voice/podcast cleanup guides.' },
    'gowtham.codelove.in': { priority: 4, category: 'Profile', targetCtr: 0.06, role: 'maintain', notes: 'Personal portfolio; maintain clean structured data.' },
    'minisites.codelove.in': { priority: 3, category: 'Creators', targetCtr: 0.05, role: 'index-discovery', notes: '0 GSC impressions in export; add robots.txt, verify indexing & cross-links.' },
    'audiototext.codelove.in': { priority: 3, category: 'Audio AI', targetCtr: 0.05, role: 'index-discovery', notes: '0 GSC impressions in export; add robots.txt, target Tamil/Tanglish transcription.' },
    'icons.codelove.in': { priority: 2, category: 'Design', targetCtr: 0.06, role: 'index-discovery', notes: '0 GSC impressions in export; add robots.txt & link from codelove.in + models.' },
    'hdri.codelove.in': { priority: 2, category: '3D Assets', targetCtr: 0.06, role: 'index-discovery', notes: '0 GSC impressions in export; add robots.txt & link heavily from models.codelove.in.' },
    'pbr-textures.codelove.in': { priority: 2, category: '3D Assets', targetCtr: 0.06, role: 'index-discovery', notes: '0 GSC impressions in export; add robots.txt & link heavily from models.codelove.in.' },
  },

  // Google Search → "Index status": pages are read from each site's sitemap.xml + pages Google showed in
  // search. Add paths here for pages that are in neither (e.g. 'linkinbio.codelove.in': ['/new-page']).
  indexPages: {},

  // IndexNow key (key file /<key>.txt is at every site's root). Used by "Ping IndexNow" (Bing, Yandex…; not Google).
  indexNowKey: '2c7c5ee4ac3ac04bee95a85d3a1eb7e2',

  // AdMaven (#/admaven, admaven.js). The zones per site come from adsStatus below (zones here are only extras). The API key is NOT here (this repo is public): it is pasted on the AdMaven →
  // Setup page and kept in the owner-only Firestore doc keys/ads (+ localStorage). zones = the lzcod id in each site's AdMaven script.
  // floors = minimum CPM (USD) per country that AdMaven agreed to on 8 Dec 2026.
  admaven: {
    account: '907803',
    since: '2026-12-08',
    dash: 'https://publishers.ad-maven.com/statistics',
    zones: [
      { host: 'downloader.codelove.in', id: '1738974', format: 'Pop' },
      { host: 'downloader.codelove.in', id: '1738975', format: 'In-page push' },
      { host: 'downloader.codelove.in', id: '1739101', format: 'Interstitial' },
      { host: 'downloader.codelove.in', id: '1739102', format: 'LightBox' },
      { host: 'models.codelove.in', id: '1738976', format: 'Pop' },
    ],
    floors: { US: 2, IN: 0.5, BR: 0.5, HK: 1, SG: 1 },
    // Daily revenue shows ₹ under every $. The live rate comes from open.er-api.com once a day; this one is used
    // only when that fails and nothing was saved yet (rate on 2026-12-15). Ads → Setup can set your own rate.
    usdInr: 92.27,
    // Day the AdMaven ads went live on each site (IST). "Before vs after ads" compares traffic around it.
    started: { 'models.codelove.in': '2026-12-08', 'downloader.codelove.in': '2026-12-08', '3ddesigns.codelove.in': '2027-01-02' },
  },

  // Ads → Ads status (#/admaven/status, adstatus.js): which ads run on every site, and why.
  // >>> UPDATE THIS WHEN YOU SWITCH ADS ON A SITE (on/off, a new zone, AdSense added or removed). <<<
  // ads: t = floater | pop | push (In-page push) | inter (Interstitial) | lightbox | adsense | game (Playgama / GameMonetize)
  //      zone = AdMaven zone id (the lzcod / wbbcd number), on = live now. on: false = the zone exists but is switched off.
  //      pending = text: in the repo but not on the live site yet (counts as off; "Check live" tells you when it lands).
  // why / note / warn are plain text shown on the page: edit freely. switch = repo/file with the site's DEFAULTS.
  // Since 2026-12-16 every AdMaven zone can also be switched on/off from the admin (Ads → AdMaven / Ads status), without a
  // deploy: the sites load admin.codelove.in/am.js, which reads Firestore mt/admaven_switch. on here = the site's default.
  // "Check live" reads each home page and compares what it finds with this list. Daily revenue (By site) uses these zones too.
  // Checked against the live home pages on 2026-12-15.
  // 2026-12-19: the 17 Floater-only sites (linkinbio … pbr-textures) are switched off in mt/admaven_switch (off: 1).
  // `on` below is still the site's code default; models + downloader keep their ads.
  adsStatus: [
    { host: 'codelove.in', since: '',
      ads: [{ t: 'adsense', on: true, id: 'ca-pub-1282068947061740' }],
      why: 'Main site kept clean for the AdSense review: no AdMaven here, ever. AdSense rejected it for "low value content"; the re-apply is pending, so no ads actually show yet.',
      switch: 'codelove-parent-domain/src/app/layout.tsx (AdSense tag)' },
    { host: 'models.codelove.in', since: '2026-12-08',
      ads: [{ t: 'pop', zone: '1738976', on: true }, { t: 'floater', zone: '1738977', on: true }, { t: 'adsense', on: false }],
      why: 'Biggest traffic site: the ads pay for its hosting. The owner wants Pop + Floater both on here (2026-12-15); the AdSense tag was removed so it never sits next to a popunder. It shows a small "ads note" popup that explains why there are ads.',
      switch: 'three-d-models/public/am-boot.js (AdSense: src/lib/adsense.ts)' },
    { host: '3ddesigns.codelove.in', since: '2027-01-02',
      ads: [{ t: 'pop', zone: '1744880', on: true }, { t: 'floater', zone: '1744881', on: true }, { t: 'adsense', on: false }],
      why: 'The owner wants Pop + Floater both on here, like 3D Models (2027-01-02). No AdSense tag, and codelove.in does not link to this site.',
      switch: 'three-d-designs/src/lib/admaven.ts' },
    { host: 'downloader.codelove.in', since: '2026-12-08',
      ads: [{ t: 'pop', zone: '1738974', on: true }, { t: 'push', zone: '1738975', on: true }, { t: 'inter', zone: '1739101', on: true }, { t: 'lightbox', zone: '1739102', on: true }, { t: 'adsense', on: false }],
      why: 'AdSense is never allowed here (a downloader is a copyright-policy risk for the whole account), so AdMaven runs every format (the owner wants the Pop and the Floater-style 1738975 both on). This was the first AdMaven test site.',
      switch: 'downloader/src/lib/admaven.ts (all off: ADMAVEN_ENABLED in src/lib/adsense.ts)' },
    { host: 'linkinbio.codelove.in', since: '2026-12-14',
      ads: [{ t: 'floater', zone: '1740449', on: true }, { t: 'pop', zone: '1740447', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      note: 'No ads on people\'s /u/ pages.',
      switch: 'link-in-bio/src/lib/admaven.ts' },
    { host: 'videomaker.codelove.in', since: '2026-12-14',
      ads: [{ t: 'floater', zone: '1740427', on: true }, { t: 'pop', zone: '1740426', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'video-maker/src/lib/admaven.ts' },
    { host: 'minisites.codelove.in', since: '2026-12-14',
      ads: [{ t: 'floater', zone: '1740451', on: true }, { t: 'pop', zone: '1740450', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      note: 'No ads on users\' own sites.',
      switch: 'minisites-codelove/src/lib/admaven.ts' },
    { host: 'apps.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740414', on: true }, { t: 'pop', zone: '1740413', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      note: 'No ads inside the CodeLove Android app.',
      switch: 'apps-codelove/src/lib/admaven.js' },
    { host: 'toolkit.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740416', on: true }, { t: 'pop', zone: '1740415', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'i-love-convert/src/lib/admaven.js' },
    { host: 'videotogif.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740418', on: true }, { t: 'pop', zone: '1740417', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'video-to-gif/lib/admaven.ts' },
    { host: 'videotoimages.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740420', on: true }, { t: 'pop', zone: '1740419', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'video-to-images/src/lib/admaven.ts' },
    { host: 'videocut.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740424', on: true }, { t: 'pop', zone: '1740423', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'video-cut/src/lib/admaven.ts' },
    { host: 'satisfying-video-maker.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740435', on: true }, { t: 'pop', zone: '1740434', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'satisfying-video-maker/src/lib/admaven.ts' },
    { host: 'utubeflow.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740437', on: true }, { t: 'pop', zone: '1740436', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'youtube-for-all/public/admaven.js (ENABLED / POP / FLOATER)' },
    { host: 'noiseremover.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740439', on: true }, { t: 'pop', zone: '1740438', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'noise-remover/src/lib/admaven.ts' },
    { host: 'audiototext.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740443', on: true }, { t: 'pop', zone: '1740442', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'audiototext-codelove/src/lib/admaven.ts' },
    { host: 'audiotranslator.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740446', on: true }, { t: 'pop', zone: '1740444', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'audiotranslator-codelove/src/lib/admaven.ts' },
    { host: 'webly.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740453', on: true }, { t: 'pop', zone: '1740452', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'webly-codelove/site/admaven.js (ENABLED / POP / FLOATER)' },
    { host: 'icons.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740455', on: true }, { t: 'pop', zone: '1740454', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'icons-codelove/src/lib/admaven.ts' },
    { host: 'hdri.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740458', on: true }, { t: 'pop', zone: '1740456', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'hdri-codelove/src/lib/admaven.ts' },
    { host: 'pbr-textures.codelove.in', since: '2026-12-15',
      ads: [{ t: 'floater', zone: '1740460', on: true }, { t: 'pop', zone: '1740459', on: false }, { t: 'adsense', on: false }],
      why: 'Floater switched OFF from the admin on 2026-12-19 (it earned about $0). The code stays in the site, so the switch can turn it back on; once AdSense approves, all AdMaven code gets removed. Pop was already off (the owner rejected popunders). AdSense tag is still off.',
      switch: 'pbr-textures/src/lib/admaven.ts' },
    { host: 'games.codelove.in', since: '',
      ads: [{ t: 'pop', zone: '1740405', on: false }, { t: 'floater', zone: '1740406', on: false }, { t: 'adsense', on: false }],
      why: 'Owner\'s choice: no ads on the games sites. The AdMaven zones exist but are switched off, and the AdSense tag was removed too (2026-12-15).',
      switch: 'games.codelove.in/src/lib/admaven.ts (AdSense: src/lib/adsense.ts)' },
    { host: 'voltarc.codelove.in', since: '',
      ads: [{ t: 'pop', zone: '1740407', on: false }, { t: 'floater', zone: '1740408', on: false }, { t: 'adsense', on: false }, { t: 'game', on: true }],
      why: 'Owner\'s choice: no AdMaven ads on games sites. It is a game portal, so the games carry their own Playgama / GameMonetize in-game ads (see Games → Overview). AdSense tag removed (2026-12-15).',
      switch: 'playgama.codelove/src/lib/admaven.ts (AdSense: src/app/layout.tsx)' },
    { host: 'javaplay.codelove.in', since: '',
      ads: [{ t: 'pop', zone: '1740410', on: false }, { t: 'floater', zone: '1740412', on: false }, { t: 'adsense', on: false }],
      why: 'Owner\'s choice: no ads on the games sites. The AdMaven zones are switched off and AdSense is off in assets/site-tags.js (2026-12-15).',
      switch: 'java-game-emu/web/assets/admaven.js (AdSense: web/assets/site-tags.js)' },
    { host: 'gowtham.codelove.in', since: '',
      ads: [],
      why: 'Personal portfolio: kept free of ads.',
      switch: '' },
    { host: 'admin.codelove.in', since: '',
      ads: [],
      why: 'This private admin dashboard: never ads.',
      switch: '' },
  ],
};
