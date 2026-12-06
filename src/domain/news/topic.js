// The news topic vocabulary and classifier. Split from selection.js and selection-keywords.js so the boot set carries
// only the topic keys (the news signal, the backstop and the chat read classifyTopic before the selection module loads).
import { keywordHit } from './keyword-match.js';

// 토픽 키워드 분류
export const TOPIC_KEYWORDS = {
  macro:    ['Fed','FOMC','rate','CPI','PCE','GDP','inflation','deflation','recession','treasury','bond','yield curve',
              'dollar','DXY','yen','euro','yuan','tariff','trade war','sanction','export ban','reciprocal tariff','Section 301','de minimis','USMCA','customs duty','상호관세','보복관세','관세율','무역분쟁',
              '금리','인플레','경기침체','환율','채권',
              'monetary policy','fiscal','stimulus','quantitative easing','quantitative tightening','central bank','beige book','dot plot','jackson hole',
              'PMI','ISM','consumer confidence','retail sales','industrial production','nonfarm','payroll','employment','unemployment',
              '통화정책','재정','소비자물가','생산자물가','고용','실업률','경상수지','무역수지','한국은행','금통위',
              'ECB','BOJ','BOE','PBOC','BOK','RBA',
              // JP모건 유가/크로스에셋
              'oil shock','demand destruction','gasoline price','K-shaped','stagflation',
              'quality growth','cross-asset','energy exporter','energy importer','relief rally',
              'bear flattener','term structure','유가 충격','수요 파괴','스태그플레이션','K자형',
              // v48.16 (integrate 2026-04-18): 데이터센터 규제·주 정책 + 통화정책 체계 전환
              'data center ban','DC moratorium','data center regulation','grid connection delay',
              'Maine DC','Virginia DC','Ohio DC','state moratorium','DC siting',
              'data dependence','forward guidance failure','2% inflation target','mid-inflation',
              '데이터센터 금지','DC 규제','전력망 부하','주 정책','모라토리엄',
              '중물가','2% 물가목표','평균물가목표','데이터 디펜던스'],
  geo:      ['war','attack','sanction','geopolitical','conflict','military','missile','iran','russia','ukraine','china',
              'taiwan','north korea','nato','전쟁','지정학','분쟁','미중','한반도',
              'Red Sea','Houthi','Suez','Panama Canal','shipping disruption','embargo','SWIFT',
              'Taiwan Strait','South China Sea','AUKUS','nuclear','ICBM','hypersonic',
              'rare earth','critical minerals','chip war','tech decoupling','friendshoring','nearshoring',
              '홍해','후티','수에즈','대만해협','남중국해','기술패권','디커플링','핵심광물','희토류',
              'ceasefire','escalation','airstrike','invasion','defense spending',
              // 중동 전쟁·지정학 키워드 보강
              'israel','lebanon','hezbollah','hormuz','strait','blockade','CENTCOM','drone','drone strike',
              'IRGC','proxy','oil tanker','tanker seizure','shipping lane','oil embargo',
              '이란','이스라엘','레바논','헤즈볼라','호르무즈','봉쇄','공습','드론','유조선','해상봉쇄'],
  'market-note': ['market note','market tape','risk-on','risk off','risk appetite','breadth lag','rotation','positioning',
              'short squeeze','liquidity','vol crush','volatility crush','mega-cap led','equal weight','factor rotation',
              'FOMO','crowding','gamma','dealers','market microstructure','rebound rally','relief rally'],
  'ai-policy': ['AI policy','AI regulation','export control','Commerce Department','Fable','Mythos','sovereign AI',
              'model export','nationality-based access','AI access','frontier model','compute governance','AI security',
              'foreign national','G7 AI','dual-use AI','AI sanctions','model weights','AI licensing'],
  semi:     ['semiconductor','chip','AI','GPU','HBM','TSMC','NVDA','AMD','AVGO','SMCI','memory','foundry',
              'Blackwell','H100','H200','CoWoS','EUV','ASML','반도체','파운드리','HBM',
              'wafer','fab','advanced packaging','chiplet','2nm','3nm','1.4nm','GAA',
              'DRAM','NAND','DDR5','CXL','AI server','data center','hyperscaler',
              'AI accelerator','inference','training','AI infrastructure','AI spending',
              'Micron','Intel','Qualcomm','Broadcom','Marvell','ARM','Samsung foundry','SK Hynix',
              '삼성전자','SK하이닉스','AI 서버','데이터센터','웨이퍼','선단공정','메모리',
              // 첨단패키징·인터커넥트·AI신패러다임
              'CPO','co-packaged optics','silicon photonics','glass substrate','유리기판','광패키징',
              'BSPDN','backside power','interposer','HBM4','HBM3E',
              'agentic AI','에이전틱AI','multi-agent','reasoning model','on-device AI','AI PC',
              'sovereign AI','소버린AI','custom silicon','ASIC','Trainium','Inferentia',
              'liquid cooling','immersion cooling','액침냉각','수냉',
              'InfiniBand','NVLink','Ultra Ethernet',
              // 메모리 CapEx/HBM/AGI (SemiAnalysis/AMD/Altman)
              'HBM sold out','HBM shortage','HBM4E','custom HBM','memory CapEx',
              'DRAM price','LPDDR5','memory inflation','memory supercycle',
              'VVP pricing','server price increase','B200 server',
              'AGI timeline','automated researcher','compute crunch','Sora',
              'data sovereignty','데이터 주권',
              'HBM 매진','메모리 인플레이션','메모리 CapEx','서버 가격 인상',
              '휴머노이드','humanoid','Figure','Optimus',
              // 메가캡 테크 · AI 기업 · 주요 이벤트
              'NVIDIA','Apple','AAPL','Microsoft','MSFT','Google','GOOGL','Alphabet','Amazon','AMZN',
              'Meta','META','Tesla','TSLA','GTC','WWDC','Google I/O','Build','re:Invent','CES',
              'OpenAI','ChatGPT','GPT','Anthropic','Claude','xAI','Grok','Mistral','Perplexity',
              'FSD','Robotaxi','Optimus','Terafab','Vision Pro','Copilot','AWS','Azure',
              'LLM','large language model','foundation model','AGI',
              '엔비디아','테슬라','애플','마이크로소프트','구글','아마존','메타',
              '오픈AI','앤트로픽','자율주행','로보택시','비전프로',
              // v48.16 (integrate 2026-04-18): 커스텀 실리콘 + 광학 + 신규 AI 이벤트
              'MTIA','Meta MTIA','Rubin CPX','Vera Rubin','NVLink Fusion','CX9',
              'HBF','high bandwidth flash','DustPhotonics','ZR optical','x402',
              'Google Cloud Next','Google I/O','Marketing Live','Brandcast','Ask Maps',
              'Search Live','Personal Intelligence','OpenAI TAC','Project Glasswing','Trust Access',
              // 위성통신·D2D·LEO (Globalstar/AMZN LEO 보강)
              'satellite','D2D','Direct-to-Device','LEO','low earth orbit','SpaceX Starlink',
              'Globalstar','Amazon LEO','Project Kuiper','spectrum allocation',
              '위성통신','위성 인프라','저궤도','스페이스X'],
  earnings: ['earnings','EPS','revenue','guidance','quarterly','beat','miss','Q1','Q2','Q3','Q4','실적','가이던스',
              'profit','net income','operating income','margin','outlook','forecast','consensus','estimate',
              'revenue growth','earnings surprise','earnings call','conference call','10-K','10-Q',
              '매출','영업이익','순이익','컨센서스','전망','실적 발표','어닝'],
  energy:   ['oil','brent','WTI','OPEC','LNG','gas','crude','energy','원유','천연가스','에너지',
              'refinery','pipeline','drilling','shale','offshore','upstream','downstream','midstream',
              'oil supply','oil demand','oil inventory','SPR','strategic petroleum','OPEC+',
              'natural gas','Henry Hub','TTF','coal','carbon','emission','carbon credit',
              'nuclear','uranium','SMR','solar','wind','renewable','clean energy','hydrogen',
              // 데이터센터 전력·EV 800V·배터리
              'data center power','AI power demand','nuclear data center','grid infrastructure',
              '800V','SiC','solid state battery','LFP','sodium-ion','EV battery',
              'liquid cooling','immersion cooling','power density',
              '정유','시추','셰일','원전','우라늄','태양광','풍력','수소','재생에너지',
              '데이터센터전력','800V','전고체배터리','액침냉각','전력반도체'],
  crypto:   ['bitcoin','BTC','ETH','crypto','blockchain','defi','NFT','코인','비트코인',
              'stablecoin','USDT','USDC','mining','hashrate','halving','on-chain',
              'crypto ETF','spot ETF','futures ETF','Coinbase','Binance',
              'DeFi','DEX','TVL','staking','validator','layer 2','rollup',
              'SEC crypto','crypto regulation','MiCA',
              '이더리움','솔라나','스테이블코인','채굴','온체인','디파이','크립토 ETF'],
  optical:  ['optical','photonics','silicon photonics','CPO','NPO','co-packaged optics','EML','CW laser','DFB laser',
              'VCSEL','InP','indium phosphide','OCS','optical circuit switch','1.6T optics','3.2T optics',
              'Celestial','NVLink Fusion','Lumentum','Coherent','AAOI','Applied Optoelectronics','Lightmatter','Ayar Labs',
              'DustPhotonics','scale-up optical','scale-out optical','optical capacity lock','laser bottleneck'],
  power:    ['power grid','grid','HVDC','800V HVDC','SOFC','solid oxide fuel cell','fuel cell','onsite power',
              'behind-the-meter','time-to-power','transformer','substation','switchgear','data center power',
              'AI power demand','rack power','power density','grid bottleneck','PPA','power purchase agreement',
              'Bloom Energy','Vertiv','Eaton','Quanta Services','Schneider Electric','gas turbine'],
  memory:   ['memory','DRAM','NAND','HBM','HBM4','HBM4E','HBM3E','SOCAMM','DDR5','LPDDR','eSSD','HBF',
              'Micron','MU','SK Hynix','Samsung memory','Kioxia','SanDisk','Western Digital','Seagate',
              'memory supercycle','DRAM ASP','NAND ASP','contract price','memory LTA'],
  materials:['WF6','tungsten hexafluoride','MLCC','silicon capacitor','glass substrate','glass core','CoPoS',
              'ABF','CCL','copper clad laminate','photoresist','EUV mask','photomask','InP substrate',
              'Kanto Denka','Central Glass','Samsung Electro-Mechanics','Murata','TDK'],
  analyst:  ['price target','target price','upgrades to','downgrades to','initiates coverage','overweight','underweight',
              'buy rating','sell rating','목표주가','투자의견'],
  // ── v31.8: 신규 토픽 추가
  bond:     ['bond','treasury','yield','credit spread','investment grade','high yield','junk bond',
              'corporate bond','sovereign bond','municipal bond','TIPS','TLT','HYG','LQD',
              'duration','convexity','coupon','maturity','issuance','auction',
              '채권','국채','회사채','하이일드','크레딧','스프레드','듀레이션','국고채','금리'],
  credit:   ['credit spread','credit spreads','corporate bond','corporate bonds','investment grade',
              'high yield','junk bond','IG OAS','HY OAS','ICE BofA OAS','OAS','LQD','HYG','CDS',
              'credit default swap','funding cost','funding costs','capex funding','AI capex funding',
              'data center financing','project finance','debt financing','debt issuance','bond issuance',
              'rating downgrade','rating downgrades','credit rating downgrade','private credit',
              'credit stress','default risk','loan spread','bank lending standards',
              'credit crunch','financing conditions','capital markets access',
              'company debt','hyperscaler debt','AI infrastructure financing',
              'company bond','credit downgrade','funding pressure','financing pressure'],
  fx:       ['forex','FX','currency','exchange rate','dollar index','DXY',
              'USD/JPY','EUR/USD','GBP/USD','USD/KRW','USD/CNY',
              'carry trade','intervention','capital flow','hot money',
              'devaluation','revaluation','peg','float',
              '환율','원달러','엔달러','유로달러','위안','캐리트레이드','외환','외환보유고'],
  defense:  ['defense','defence','military','weapon','arms','missile','fighter jet',
              'Lockheed','Raytheon','Northrop','General Dynamics','BAE','Boeing defense',
              'NATO','defense budget','defense spending','arms deal','procurement',
              'space','satellite','rocket','launch','SpaceX','Rocket Lab',
              // 골든돔·드론방어·우주방위
              'Golden Dome','Iron Dome','missile defense','missile shield','hypersonic defense',
              'drone defense','counter-drone','directed energy','laser weapon','space defense',
              'DARPA','AUKUS','Palantir defense','Anduril','Shield AI',
              // 트럼프 FY2027 국방예산 $1.5T
              'FY2027','defense budget','national defense','defense wish list',
              'Virginia-class','submarine','F-35 procurement','weapons production',
              'Indo-Pacific','munitions','stockpile','무기 재고','국방예산','버지니아급',
              '골든돔','아이언돔','미사일방어','극초음속방어','드론방어','레이저무기','우주방위',
              '방산','방위산업','무기','군수','한화에어로','한국항공우주','LIG넥스원',
              '우주','위성','발사체','로켓'],
  equity:   ['stock','share','equity','index','rally','sell-off','correction','bull market','bear market',
              'market cap','IPO','buyback','dividend','split','listing',
              'S&P 500','Nasdaq','Dow','Russell','KOSPI','KOSDAQ',
              '주식','주가','시장','상승','하락','급등','급락','시가총액','상장',
              '코스피','코스닥','나스닥','다우',
              // 기업 이벤트 · 금융 기업 보강
              'acquisition','merger','M&A','antitrust','DOJ','FTC',
              'product launch','keynote','investor day','analyst day',
              'CEO','management change','restructuring','layoff','cost cutting',
              'JPMorgan','Goldman Sachs','Morgan Stanley','Bank of America','Citigroup',
              'Berkshire','Buffett','Netflix','NFLX','Disney','DIS','Uber','UBER','Airbnb','ABNB',
              'Visa','Mastercard','Salesforce','CrowdStrike','Palantir','Snowflake',
              '인수합병','경영권','구조조정','해고','인원감축',
              'JP모건','골드만삭스','버크셔','버핏','넷플릭스','디즈니'],
  // ── v37.7: 헬스케어/바이오 토픽 신설
  healthcare:['GLP-1','Wegovy','Ozempic','Mounjaro','Zepbound','semaglutide','tirzepatide',
              'obesity drug','weight loss drug','anti-obesity','oral GLP-1',
              'Novo Nordisk','NVO','Eli Lilly','LLY','Amgen',
              'ADC','antibody drug conjugate','bispecific','CAR-T','cell therapy','gene therapy',
              'mRNA','CRISPR','gene editing','RNA therapeutics','biosimilar',
              'FDA','FDA approval','clinical trial','Phase 3','PDUFA','NDA','BLA',
              'oncology','immunotherapy','PD-1','checkpoint inhibitor','orphan drug',
              'drug pricing','patent cliff','loss of exclusivity',
              'biotech','pharmaceutical','pharma M&A',
              '비만치료제','GLP-1','위고비','오젬픽','마운자로',
              '바이오','신약','임상','FDA','식약처','바이오시밀러',
              '항체약물접합체','ADC','이중항체','CAR-T','세포치료','유전자치료',
              '알테오젠','에이비엘바이오','삼성바이오로직스','셀트리온'],
  // ── v37.7: 조선·해운 토픽 신설
  shipbuilding:['shipbuilding','shipyard','newbuild','vessel','order book',
              'LNG carrier','tanker','container ship','bulk carrier',
              'warship','naval vessel','frigate','destroyer','submarine',
              'HD Hyundai','Hanwha Ocean','Samsung Heavy',
              'shipping','freight rate','BDI','Baltic Dry','SCFI','container rate',
              'IMO','decarbonization','LNG bunkering','methanol fuel','ammonia fuel',
              '조선','LNG선','컨테이너선','벌크선','해운','군함','수주',
              'HD현대중공업','한화오션','삼성중공업','HD현대미포',
              '해운운임','BDI','친환경선박','메탄올추진','암모니아추진'],
  // ── v37.7: 우주·위성 토픽 신설
  space:    ['space','satellite','LEO','low earth orbit','Starlink','SpaceX',
              'Rocket Lab','RKLB','Blue Origin','AST SpaceMobile','ASTS',
              'Iridium','Globalstar','Planet Labs','L3Harris','Northrop Grumman',
              'launch','rocket','orbit','space station','space economy',
              'direct-to-cell','satellite internet','satellite constellation',
              'space debris','space defense','DARPA','Space Force',
              '우주','위성','발사체','저궤도','스타링크','우주경제',
              '누리호','우주항공청','우주방위'],
  // ── v37.7: 양자컴퓨팅 토픽 신설
  quantum:  ['quantum computing','quantum computer','qubit','quantum advantage',
              'quantum supremacy','quantum error correction','topological qubit',
              'IONQ','IonQ','Rigetti','D-Wave','IBM Quantum','Google Willow','Quantinuum',
              'quantum networking','quantum cryptography','post-quantum','PQC',
              '양자컴퓨팅','양자컴퓨터','큐비트','양자우위','양자암호'],
};

/* ── classifyTopic(): 뉴스 토픽 분류 ── */
export function classifyTopic(item) {
  const text = ((item.title || '') + ' ' + (item.desc || '')).toLowerCase();
  let bestTopic = 'general';
  let bestScore = 0;
  Object.entries(TOPIC_KEYWORDS).forEach(([topic, keywords]) => {
    const hits = keywords.filter((kw) => keywordHit(text, kw)).length; // 'AI' not inside 'said', 'Meta' not inside 'metal'
    if (hits > bestScore) {
      bestScore = hits;
      bestTopic = topic;
    }
  });
  // 소스 제공 topics 태그는 우리 TOPIC_KEYWORDS 어휘에 실제로 있는 값이고 자체 매칭이 0건일 때만 채택한다.
  // 그렇지 않으면 정직하게 'general'로 둔다 (SCOTUS 기사가 소스의 넓은 'AI Policy' 분류만으로 반도체·AI가 되던 문제).
  if (bestScore === 0 && item.topics && item.topics.length > 0 && Object.prototype.hasOwnProperty.call(TOPIC_KEYWORDS, item.topics[0])) {
    bestTopic = item.topics[0];
  }
  return bestTopic;
}
