/* Word Dark – Service Worker (wird beim Build aus dieser Vorlage erzeugt). */
const VERSION = 'd4f615578b96';
const ASSETS = ["./","./assets/index-UOPiAD0v.js","./assets/FindReplaceSurface-CTqfooWe.es-DEWkMsEW.js","./assets/FloatingComments-BbmuC9yh.es-x90IwwfG.js","./assets/PasswordPromptSurface-IJTkmRBI.es-CmK2R3gK.js","./assets/PdfViewer-DE_FLs_B.es-9RdjSMYZ.js","./assets/docx-engine-CbLT9dH4.js","./assets/docx-engine-DW2ZAA80.js","./assets/docx-engine.es--6ueEYkS.js","./assets/format-painter-paragraph-B3gSXu2c.es-criUDFIs.js","./assets/paragraph-command-reads-CkJtet0Z.es-DMELiiNR.js","./assets/pdf-CffjGXan.js","./assets/pdf.worker.min-t-CYmkGJ.es-BIB1aa7o.js","./assets/ArchivoBlack-Regular-CEvWMWNS.woff2","./assets/BacasimeAntique-Regular-uC-C_6GG.woff2","./assets/C059-BdIta-2i7cYQRH.woff2","./assets/C059-Bold-BX4LcXIU.woff2","./assets/C059-Italic-BsKJL_NE.woff2","./assets/C059-Roman-9SSQjxdJ.woff2","./assets/Caladea-Bold-DoKcmuXG.woff2","./assets/Caladea-BoldItalic-DF7QfQoY.woff2","./assets/Caladea-Italic-CoLO_7C4.woff2","./assets/Caladea-Regular-rARFrQqf.woff2","./assets/Caprasimo-Regular-CFD_MttN.woff2","./assets/Cardo-Bold-B_DhVDEZ.woff2","./assets/Cardo-Italic-D2l8RRJJ.woff2","./assets/Cardo-Regular-Cn2VXb-4.woff2","./assets/Carlito-Bold-CON6kagT.woff2","./assets/Carlito-BoldItalic-DT5dcuSS.woff2","./assets/Carlito-Italic-BBgGkK-p.woff2","./assets/Carlito-Regular-DLcwYYIv.woff2","./assets/ComicRelief-Bold-Bm0Ye6Rn.woff2","./assets/ComicRelief-Regular-CGV-iV9o.woff2","./assets/Gelasio-Bold-AdBDlG2x.woff2","./assets/Gelasio-BoldItalic-DRmygbUw.woff2","./assets/Gelasio-Italic-clq84E2w.woff2","./assets/Gelasio-Regular-Dcug9y2m.woff2","./assets/InconsolataSemiExpanded-Bold-BHgryf4d.woff2","./assets/InconsolataSemiExpanded-Regular-Bnx9qtQ6.woff2","./assets/LiberationMono-Bold-h_WDhqUj.woff2","./assets/LiberationMono-BoldItalic-Cxpcw1_S.woff2","./assets/LiberationMono-Italic-DeTPzGax.woff2","./assets/LiberationMono-Regular-BGLSEkZz.woff2","./assets/LiberationSans-Bold-CjLKyBlV.woff2","./assets/LiberationSans-BoldItalic-B3a-sK4h.woff2","./assets/LiberationSans-Italic-N7GWcnQa.woff2","./assets/LiberationSans-Regular-2lXMaMe_.woff2","./assets/LiberationSansNarrow-Bold-Dpf-9ZYl.woff2","./assets/LiberationSansNarrow-BoldItalic-D12K86iR.woff2","./assets/LiberationSansNarrow-Italic-CFK37y1U.woff2","./assets/LiberationSansNarrow-Regular-mZ0-ORmD.woff2","./assets/LiberationSerif-Bold-KojRccje.woff2","./assets/LiberationSerif-BoldItalic-Pw1L_q_z.woff2","./assets/LiberationSerif-Italic-CI-Q-2Lr.woff2","./assets/LiberationSerif-Regular-sCgykiNt.woff2","./assets/NotoSans-Bold-CkoW7IIu.woff2","./assets/NotoSans-BoldItalic-CZZUS5WX.woff2","./assets/NotoSans-Italic-Dz3MR8hn.woff2","./assets/NotoSans-Regular-CJQs236Y.woff2","./assets/NotoSansMono-Bold-Dlfyt8RD.woff2","./assets/NotoSansMono-Regular-BiIDEO0E.woff2","./assets/OreganoItalic-Regular-Bzb0pmSX.woff2","./assets/PTSans-Bold-B_X6ue3Q.woff2","./assets/PTSans-BoldItalic-CsrJ2Jxr.woff2","./assets/PTSans-Italic-X5RZ1Y81.woff2","./assets/PTSans-Regular-BoF7YJXg.woff2","./assets/PTSansNarrow-Bold-ByOM8EAN.woff2","./assets/PTSansNarrow-Regular-BfAIXJ0z.woff2","./assets/Selawik-Bold-3deakQ5A.woff2","./assets/Selawik-Regular-CPm2ZfVD.woff2","./assets/TeXGyreBonum-Bold-DPZu-Jkt.woff2","./assets/TeXGyreBonum-BoldItalic-r4BGMRjF.woff2","./assets/TeXGyreBonum-Italic-h_BQp57y.woff2","./assets/TeXGyreBonum-Regular-CgSCXIh3.woff2","./assets/URWGothic-Book-XxT36zmS.woff2","./assets/URWGothic-BookOblique-KOXJ4FT3.woff2","./assets/URWGothic-Demi-BR07CRS7.woff2","./assets/URWGothic-DemiOblique-Blorhhy8.woff2","./assets/docx-zip-worker-BpixXu99-C8UUiv_K.js","./assets/eb-garamond-latin-400-italic-DSEbMgZu.woff2","./assets/eb-garamond-latin-400-normal-BCNrxLz_.woff2","./assets/eb-garamond-latin-700-italic-Db6TyVBE.woff2","./assets/eb-garamond-latin-700-normal-D7LhwqnD.woff2","./assets/ibm-plex-sans-latin-400-italic-CZTNEAuW.woff2","./assets/ibm-plex-sans-latin-400-normal-CDDApCn2.woff2","./assets/ibm-plex-sans-latin-700-italic-KpevCRgq.woff2","./assets/ibm-plex-sans-latin-700-normal-Bxkt5Cjx.woff2","./assets/index-B18lAV2q.css","./assets/index-D1VzPVHL.aff","./assets/index-lis--7Zr.dic","./assets/inter-cyrillic-ext-wght-normal-BOeWTOD4.woff2","./assets/inter-cyrillic-wght-normal-DqGufNeO.woff2","./assets/inter-greek-ext-wght-normal-DlzME5K_.woff2","./assets/inter-greek-wght-normal-CkhJZR-_.woff2","./assets/inter-latin-400-italic-D1l0FflY.woff2","./assets/inter-latin-400-normal-C38fXH4l.woff2","./assets/inter-latin-700-italic-BsEzapPQ.woff2","./assets/inter-latin-700-normal-Yt3aPRUw.woff2","./assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2","./assets/inter-latin-wght-normal-Dx4kXJAl.woff2","./assets/inter-vietnamese-wght-normal-CBcvBZtf.woff2","./assets/lato-latin-400-italic-Dc0B1559.woff2","./assets/lato-latin-400-normal-BEhtfm5r.woff2","./assets/lato-latin-700-italic-Jzc1y7Yy.woff2","./assets/lato-latin-700-normal-BUGMgin4.woff2","./assets/lora-latin-400-italic-DYjZp4sZ.woff2","./assets/lora-latin-400-normal-DnxXpLNu.woff2","./assets/lora-latin-700-italic-BzqHDNuv.woff2","./assets/lora-latin-700-normal-BHK4Pzk4.woff2","./assets/merriweather-latin-400-italic-CuD3zK4B.woff2","./assets/merriweather-latin-400-normal-G4kZaoXi.woff2","./assets/merriweather-latin-700-italic-D8D7WEYy.woff2","./assets/merriweather-latin-700-normal-DoUP8Ce-.woff2","./assets/montserrat-latin-400-italic-CnlIvBC9.woff2","./assets/montserrat-latin-400-normal-BLhwKU8k.woff2","./assets/montserrat-latin-700-italic-CBaAd72i.woff2","./assets/montserrat-latin-700-normal-BdjcYUrC.woff2","./assets/open-sans-latin-400-italic-oaOkCnEp.woff2","./assets/open-sans-latin-400-normal-Bk63H6sG.woff2","./assets/open-sans-latin-700-italic-BB5Hhhk8.woff2","./assets/open-sans-latin-700-normal-CceUhp2e.woff2","./assets/roboto-latin-400-italic-CSuqwwKr.woff2","./assets/roboto-latin-400-normal-BqEyEoaF.woff2","./assets/roboto-latin-700-italic-Cb9agdGy.woff2","./assets/roboto-latin-700-normal-BZpUvMxY.woff2","./assets/source-code-pro-latin-400-italic-DYG06lEw.woff2","./assets/source-code-pro-latin-400-normal-DEXWLoHG.woff2","./assets/source-code-pro-latin-700-italic-BOltGXhd.woff2","./assets/source-code-pro-latin-700-normal-DKwZGtZT.woff2","./assets/source-sans-3-latin-400-italic-bFKvakRX.woff2","./assets/source-sans-3-latin-400-normal-DQi5PRDE.woff2","./assets/source-sans-3-latin-700-italic-Dk-Fvm9i.woff2","./assets/source-sans-3-latin-700-normal-CkzU-mV9.woff2","./assets/source-serif-4-latin-400-italic-0j97Jm6B.woff2","./assets/source-serif-4-latin-400-normal-DJ5YJwmz.woff2","./assets/source-serif-4-latin-700-italic-JqVfbRzb.woff2","./assets/source-serif-4-latin-700-normal-CGGdTIBe.woff2","./assets/spell.worker-DxiDWXLK.js","./icons/icon-192.png","./icons/icon-512.png","./icons/icon-maskable-512.png","./manifest.webmanifest","./thesaurus/de.txt","./thesaurus/LICENSE-OpenThesaurus.txt","./vorlagen/bericht.docx","./vorlagen/bewerbung.docx","./vorlagen/brief-din5008.docx","./vorlagen/lebenslauf.docx","./vorlagen/leer.docx","./vorlagen/protokoll.docx"];
const CACHE = `word-dark-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  // Kein automatisches skipWaiting: Die App fragt, bevor sie die neue Version aktiviert.
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('word-dark-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // SuperDoc prüft Schriften per HEAD – offline aus dem Cache beantworten.
  if (req.method === 'HEAD') {
    event.respondWith((async () => {
      const cached = await caches.match(req.url, { ignoreSearch: true, ignoreVary: true });
      if (cached) return new Response(null, { status: 200, headers: cached.headers });
      return fetch(req);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('./', { ignoreSearch: true, ignoreVary: true }).then((r) => r || fetch(req)));
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
    return res;
  })());
});
