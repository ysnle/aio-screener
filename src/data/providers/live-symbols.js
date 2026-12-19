// The quote coverage registry: every symbol a screen shows a live price for. AIO.registerLiveSymbol (js/aio-core.js)
// appends to this array, and the coverage audits read it; quote requests take their symbols from the screens, not from here.
export const LIVE_SYMBOLS = [
  // ── 주요 지수 ──────────────────────────────────────────────────
  '^GSPC','^IXIC','^NDX','^VIX','^VVIX','^RUT','^DJI','^FTSE','^N225','^HSI',
  'ES=F','NQ=F','YM=F','RTY=F','VXX',
  // ── 한국 지수 ──────────────────────────────────────────────────
  '^KS11','^KQ11',
  '091160.KS','305720.KS','091220.KS','244580.KS',
  // ── 한국 KR_SUB_THEMES 전수 커버 (.KS = KOSPI, .KQ = KOSDAQ 정식 분리) ──
  // 반도체/HBM — KOSPI 2 + KOSDAQ 6 + KOSPI 1
  '005930.KS','000660.KS',                                     // 삼성전자·SK하이닉스 (KOSPI)
  '042700.KS','403870.KQ','058470.KQ','357780.KQ','240810.KQ','039030.KQ','272290.KQ',  // 반도체 소부장 (KOSDAQ)
  // 로봇/자동화 — 두산로보틱스(KOSPI) + 현대로템(KOSPI) + KOSDAQ 4
  '454910.KS','064350.KS',
  '277810.KQ','108490.KQ','090360.KQ','388720.KQ','090710.KQ',
  // AI/SW — KOSPI 4 + KOSDAQ 2
  '035420.KS','018260.KS','035720.KS',
  '030520.KQ','304100.KQ',
  // 의료기기/AI진단 — 전원 KOSDAQ
  '214150.KQ','328130.KQ','338220.KQ','322510.KQ','049950.KQ','145720.KQ',
  // 조선/해양 — 전원 KOSPI
  '009540.KS','010140.KS','329180.KS','042660.KS',
  // 전력기기/변압기 — KOSPI 5 + KOSDAQ 1(제룡전기)
  '298040.KS','267260.KS','010120.KS','062040.KS','103590.KS',
  '033100.KQ',
  // 원전/SMR — KOSPI 2 + KOSDAQ 3
  '034020.KS','052690.KS',
  '006910.KQ','032820.KQ','083650.KQ',
  // K-뷰티 — KOSPI 3 + KOSDAQ 3
  '090430.KS','192820.KS','051900.KS',
  '278470.KS','257720.KQ','237880.KQ',
  // K-푸드 — 전원 KOSPI
  '003230.KS','097950.KS','271560.KS','004370.KS','280360.KS',
  // 금융/밸류업 — 전원 KOSPI
  '105560.KS','055550.KS','086790.KS','316140.KS','138040.KS','032830.KS','006800.KS',
  // 자동차/SDV — 전원 KOSPI
  '005380.KS','000270.KS','012330.KS','204320.KS','161390.KS',
  // 바이오/제약 — KOSPI 5 + KOSDAQ 2(알테오젠·리가켐)
  '207940.KS','068270.KS','000100.KS','326030.KS','128940.KS',
  '196170.KQ','141080.KQ',
  // 방산/항공우주 — 전원 KOSPI
  '012450.KS','047810.KS','272210.KS','079550.KS','103140.KS',
  // 에너지/정유 — KOSPI 3 + KOSDAQ 1(흥구석유)
  '010950.KS','096770.KS','078930.KS',
  '024060.KQ',
  // 2차전지 — KOSPI 4 + KOSDAQ 3(에코프로비엠·엘앤에프·에코프로)
  '373220.KS','006400.KS','051910.KS','005490.KS','003670.KS',
  '247540.KQ','066970.KQ','086520.KQ',
  // K-엔터/콘텐츠 — KOSPI 1(하이브) + KOSDAQ 5
  '352820.KS',
  '041510.KQ','035900.KQ','122870.KQ','035760.KQ','253450.KQ',
  // 게임 — KOSPI 3 + KOSDAQ 3
  '259960.KS','036570.KS','251270.KS',
  '293490.KQ','263750.KQ','112040.KQ',
  // 드론/UAM — KOSPI 1(퍼스텍, 나머지는 방산 중복)
  '010820.KS',
  // 리츠/부동산 — KOSPI 5 + KOSDAQ 1(에이리츠)
  '293940.KS','357430.KS','365550.KS','330590.KS','448730.KS',
  // 건설/인프라 — 전원 KOSPI
  '000720.KS','375500.KS','028260.KS','006360.KS','047040.KS',
  // 여행/항공 — 전원 KOSPI (호텔신라·진에어, 아시아나/한온 제거)
  '003490.KS','008770.KS','089590.KS','272450.KS','039130.KS',
  // ── 채권 금리 ──────────────────────────────────────────────────
  '^IRX','^FVX','^TNX','^TYX',
  // VIX 기간구조 (sentiment 페이지 요약)
  '^VIX9D','^VIX3M','^VIX6M','^SKEW',
  // 채권변동성 MOVE 자동 fetch (Yahoo ^MOVE 응답 확인 — 기존 정적 → live)
  '^MOVE',
  // ── 외환 ────────────────────────────────────────────────────────
  'KRW=X','JPY=X','EURUSD=X','GBPUSD=X','CNY=X','AUDUSD=X',
  'DX-Y.NYB',
  // ── 원자재 ──────────────────────────────────────────────────────
  'CL=F','BZ=F','GC=F','NG=F','SI=F','HG=F','PL=F','PA=F',
  'ZC=F','ZW=F',
  // ── 크립토 ──────────────────────────────────────────────────────
  'BTC-USD','ETH-USD','SOL-USD','BNB-USD',
  // ── 대형주·AI·반도체 ─────────────────────────────────────────────
  'NVDA','AAPL','TSLA','MSFT','AMZN','GOOGL','META','AMD','AVGO','TSM',
  'MU','ARM','INTC','QCOM','ASML','SMCI','PLTR','CRWD','PANW','CRM',
  'LMT','RTX','NOC','GD','HII',                 // 방산
  'XOM','CVX','COP','OXY','SLB',                // 에너지
  'JPM','GS','MS','BLK','WFC',                   // 금융
  'LLY','JNJ','MRK','PFE','ABBV',               // 헬스케어
  'RKLB','ASTS','HOOD','COIN','MARA',            // 성장·크립토
  // ── 섹터 ETF (GICS 11 + 서브섹터) ──────────────────────────────────
  'XLK','XLF','XLE','XLV','XLI','XLY','XLP','XLRE','XLB','XLU','XLC',
  'ITA','OIH','IGV','SOXX','ARKK','HACK','GDX','SMH','XBI','URA',
  'AMLP','XOP','JETS','IBB','XHB','ITB','CIBR','BOTZ','ICLN','TAN',
  'LIT','KWEB','EWZ','EWJ','EFA','EEM','VNQ',
  // ── 테마 리더 티커 (주도주/대장주) ──────────────────────────────────
  'NET','DDOG','SNOW','ZS','FTNT','NOW','ADBE','ORCL',       // SW/Cloud
  'DELL','HPE','NTAP','STX','WDC',                            // Storage/HW
  'KO','PEP','COST','PG','MCD','CL','MNST',                   // Staples leaders
  'DUK','NEE','CEG','AEP','EXC',                              // Utilities leaders
  'VRTX','REGN','GILD','MRNA','BIIB',                         // Biotech leaders
  'CAT','HON','UNP','FDX','UPS','WAB',                        // Industrials leaders
  'PLD','O','SPG','VTR','EQIX',                               // REIT leaders
  'KMI','WMB','TRGP','DVN','FANG','BKR','HAL',               // Energy leaders
  'HWM','LHX','TXT',                                          // Defense extra
  'LITE','COHR','CIEN','AAOI','GLW',                          // Photonics (no ETF)
  'BRK-B','MA','UNH','HD','PG','ABBV',                  // DOW30 + Large cap
  'NFLX','PEP','KO','MCD','T','NEE',                    // Consumer + Utilities
  'ADBE','ORCL','CSCO','IBM','INTU',                     // Enterprise SW
  'BAC','WFC','MS','BLK','AXP','SPGI',                  // Financials
  'TMO','ISRG','VRTX','REGN','GILD','AMGN',             // Healthcare/Biotech
  'ASML','AMAT','LRCX','KLAC','SNPS','CDNS','MRVL',     // Semis equipment+design
  'LOW','SBUX','DIS','BA','NKE','VZ',                    // Consumer + DOW30
  'NOC','GD','HII','GE','HON','MMM',                     // Industrials + Defense
  'LIN','COP','DOW','TRV',                               // Materials + Insurance
  'UBER','MELI','DDOG','SNOW','ZS','TTD','FTNT','SMCI', // Growth SaaS
  'SOFI','AFRM','UPST','JOBY','CAVA','SOUN',            // Small cap growth
  'RGTI','QUBT','LUNR','RDW','DNA','IREN','DM',         // Russell 2000
  'CCJ','SMR','VST','NRG',                                    // Nuclear/Uranium
  'MSTR','RIOT',                                               // Crypto extra
  // ── HOT/Trending 종목 (소형·중형 성장주) ──────────────────────────
  'HIMS','AEHR','RDDT','PINS','SNAP','RBLX','SPOT',            // Social/Consumer
  'TEM','AI','PATH','CFLT','CRSP',                              // AI SW / Biotech
  'MDB','GTLB','ESTC','WDAY','MNDY',                           // Cloud/SaaS
  'SQ','OKLO','TLN',                                            // Fintech/Nuclear
  'RIVN','LCID','GM','F',                                       // Auto/EV
  'TTWO','DECK','CELH','ONON',                                  // Gaming/Consumer
  'URI','NUE',                                                   // Industrial/Mining
  'SHOP','ABNB','DASH','ROKU','DUOL',                           // E-commerce/Streaming
  'APP','AXON','TOST','GRAB','SE',                              // Tech/Platforms
  'GME','AMC','IWM','DIA',                                      // Meme/Index ETF
  // ── 채권·크레딧·안전자산 ETF ──────────────────────────────────────
  'SPY','RSP','QQQ','GLD','SLV','TLT','IEF','SHY','HYG','LQD','EMB',
  // ── 변동성·크레딧 모니터 ─────────────────────────────────────────
  'UVXY','SQQQ','SH',
  // ── Top 200 시총 확장 종목 ──
  'ABT','ADI','ADP','AFL','AIG','AON','APH','AZO','BK','BMY','BSX','CARR','CI','CME','CMG','CNC','COF','CTAS','CTSH','DD','DE','DHR','EBAY','ECL','EFX','EOG','FI','GPN','HCA','HUBB','HUM','ICE','IDXX','IQV','KEYS','KHC','MAR','MCK','MCO','MDLZ','MET','MMC','MSCI','MSI','NXPI','ORLY','OTIS','PAYX','PGR','PRU','PSA','RMD','ROP','SCHW','SHW','SRE','STE','STZ','SYK','TDG','TGT','TJX','TROW','VRSK','WEC','WELL','WM','YUM',
  // ── KR_SUB_THEMES·SUB_THEMES Critical 수정 반영 신규 종목 ──
  '000660.KS','005930.KS',                                    // 한국 메모리 KRX 보통주 (SK하이닉스/삼성전자)
  'SNDK',                                                      // SanDisk (WDC 분사 재상장)
  'IRDM','NXT','ARRY','SHLS',                                 // 위성/트래커/인버터
  'NNE','LEU','SMR','OKLO','BWXT','CEG','VST',                // 원전/SMR
  'SYM','MOD','NVT',                                           // 물류자동화/냉각/전력부품
  'ALNY','CRSP',                                               // Biotech 유전자편집
  'FBTC','ARKB','BITB','HODL','IBIT','BITO',                  // BTC 현물 ETF
  'FLNC','BE','PLUG','FCEL',                                  // 수소/ESS
  'NU','XYZ','HOOD','SOFI','AFRM','PYPL','MSTR','COIN',       // 핀테크/크립토
  'DRIV','IYZ','ICLN','URA','HACK','BOTZ','SMH','SOXX','XSD','XBI', // ETF (XSD 추가 — theme-detail 페이지 placeholder)
  'FSLR','ENPH','RUN','SEDG',                                 // 태양광
  'TSM','UMC','GFS','INTC',                                    // 파운드리
  'ASML','AMAT','LRCX','KLAC','TER','ONTO','CDNS','SNPS',      // 반도체 장비/EDA
  'VRTX','REGN','AMGN','GILD','MRNA','BIIB',                  // Biotech leaders
  'LITE','COHR','CIEN','AAOI','GLW','VIAV','ANET','POET',      // Photonics
  'ALAB','CRDO','CSCO',                                        // DC Network
  'VRT','ETN','EME','CLS','HPE',                              // DC Infra
  'IREN','CRWV','NBIS','CIFR','WULF','CLSK',                  // Neocloud
  'CBRS','ONDS','GOOG',
  'CRM','NOW','ADBE','INTU','WDAY','DDOG','SNOW','MDB','TTD',  // SaaS/AI Platform
  'NET','S','CYBR',                                            // Cybersec extra
  'XOM','CVX','COP','VLO','MPC','PSX','DVN','FANG','TPL','EOG','OXY',  // Oil major
  'SLB','HAL','BKR','FTI','NOV','WHD',                        // Oil service
  'WMB','TRGP','ET','KMI','EPD','OKE',                        // MLP
  'DUK','AEP','EXC','ETR','ES','FE','EVRG','XEL','EIX','NEE',  // Utilities
  'JPM','GS','MS','BAC','WFC','C',                             // Big bank
  'BX','KKR','APO','BLK',                                      // Asset mgmt
  'BRK-B','PGR','ALL','MET','TRV','CB',                        // Insurance
  'LLY','JNJ','MRK','ABBV','PFE','BMY','AZN','NVO','VKTX',     // Pharma/GLP-1
  'ABT','ISRG','BSX','SYK','MDT','EW','GEHC',                 // Medtech
  'RTX','LMT','GD','GE','NOC','LHX','HWM','HII','LDOS',        // Defense (PLTR 제외됨)
  'RKLB','ASTS','LUNR','PL','RDW','BA',                        // Space
  'CAT','HON','UNP','FDX','UPS','WAB','PH','EMR',              // Industrial
  'ISRG','ROK','TER','EMR','TSLA','FANUY',                     // Robotics
  'IONQ','RGTI','QUBT','QBTS','GOOGL','IBM',                   // Quantum
  'AMZN','SHOP','WMT','COST','SHOP','CPNG','TGT','EBAY',       // Ecommerce
  'PG','KO','PEP','MCD','NKE','SBUX','LULU','MNST','DG',       // Consumer brand
  'TSLA','RIVN','GM','F','LCID','MBLY','APTV','ON',            // EV/Auto
  'BKNG','ABNB','MAR','HLT','DAL','UAL','LUV','CCL','RCL',     // Travel
  'UBER','DASH','LYFT','SE','GRAB','TOST','CPNG',              // Delivery
  'NFLX','DIS','SPOT','ROKU','SKYD',                           // Streaming (WBD acquired 10/6; PSKY now SKYD)
  'META','GOOGL','TTD','APP','SNAP','PINS','RDDT',             // Social ad
  'TTWO','RBLX','NTDOY',                                        // Gaming (DKNG은 sports_betting; EA went private 8/4)
  'DKNG','FLUT','MGM','PENN','CZR','WYNN',                      // Sports Betting/Casino
  'VLO','MPC','PSX','DINO','DK',                                // Oil Refining
  'T','VZ','TMUS',                                              // Telecom
  'EQIX','DLR','AMT','CCI','SBAC',                             // REITs
  'AEM','NEM','B','WPM','FNV','GFI','KGC',                    // Gold mining (Barrick = B)
  'FCX','LIN','APD','AA','MP','LAC','ALB','CTVA','ADM',        // Materials
  // ── v48.53: Themes/SUB_THEMES 전수 커버리지 누락 13종 보충 ──
  'ROBO','WCLD','BUG','VIG','DGRO','SCHD',                    // 테마 ETF (aio-explain 언급)
  'ACLS','AVAV','CRAK','ENTG','GEV','KTOS','UCTT'             // SUB_THEMES 개별 종목 (반도체 장비/방산/정유/전력)
];
